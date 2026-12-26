import { createClient } from "@/lib/supabase/server";
import { requireActiveCompany } from "@/lib/billing/require-active";
import { can, isPlanId } from "@/lib/billing/plans";
import { checkRateLimit, RATE_LIMITS, TOO_MANY_REQUESTS_MESSAGE } from "@/lib/rate-limit";
import { computeProjectCompliance } from "@/lib/compliance/project";
import { loadComplianceInputs } from "@/lib/projects/compliance-data";
import { complianceToday } from "@/lib/time/compliance-today";
import { publicMapboxToken, staticMapUrl } from "@/lib/mapbox/static-map";
import { PROJECT_PHOTOS_BUCKET } from "@/lib/photos/constants";
import { buildReportModel } from "@/lib/pdf/report-model";
import { acceptClientMap, MAX_CLIENT_MAP_BYTES } from "@/lib/pdf/client-map";
import { renderReport } from "@/lib/pdf/render";
import { isUuid } from "@/lib/onboarding";
import { loadProjectLocation } from "@/app/dashboard/projects/[id]/_lib/location";

export const runtime = "nodejs";
export const maxDuration = 30;

const json = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/**
 * Server-side static map, used only when the browser didn't send one. Needs
 * MAPBOX_SERVER_TOKEN, or an unrestricted public token: a URL-restricted
 * public token is refused server-side (no Referer). 4 s timeout, null on any
 * failure.
 */
async function fetchMap(lat: number, lng: number): Promise<Buffer | null> {
  const token = process.env.MAPBOX_SERVER_TOKEN?.trim() || publicMapboxToken();
  if (!token) return null;
  try {
    const res = await fetch(staticMapUrl({ lat, lng, token, width: 640, height: 360, zoom: 15 }), {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return Buffer.from(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/**
 * POST /api/projects/[id]/report: same report, with the map image the
 * browser fetched using the public Mapbox token (multipart field "map",
 * optional). This is what the "Download PDF" button calls.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/projects/[id]/report">) {
  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > MAX_CLIENT_MAP_BYTES + 64_000) return json(413, "That request is too large.");
  let clientMap: Buffer | null = null;
  try {
    const form = await req.formData();
    const file = form.get("map");
    if (file instanceof Blob && file.size <= MAX_CLIENT_MAP_BYTES) {
      clientMap = acceptClientMap(new Uint8Array(await file.arrayBuffer()));
    }
  } catch {
    clientMap = null; // no body or not multipart: build without a browser map
  }
  return report(ctx, clientMap);
}

/**
 * GET /api/projects/[id]/report: the project's compliance report as a PDF
 * (Business and up). Same loader and engine as the workspace, so the PDF
 * matches the screen. A missing map or photo never fails the report.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/projects/[id]/report">) {
  return report(ctx, null);
}

async function report(ctx: RouteContext<"/api/projects/[id]/report">, clientMap: Buffer | null): Promise<Response> {
  const { id: projectId } = await ctx.params;
  if (!isUuid(projectId)) return json(404, "Couldn't find that project.");

  const access = await requireActiveCompany();
  if (!access.ok) return json(403, access.error);
  const company = access.company;

  const plan = isPlanId(access.subscription?.plan) ? access.subscription!.plan : null;
  if (!can(plan, "pdfExport")) return json(403, "PDF reports are on the Business plan.");

  // The limiter and the ownership read run together; both must pass before
  // anything else is loaded.
  const supabase = await createClient();
  const [allowed, { data: project }] = await Promise.all([
    checkRateLimit(RATE_LIMITS.pdfReport, company.id),
    supabase
      .from("projects")
      .select("id, name, address, status, start_date, end_date")
      .eq("id", projectId)
      .eq("company_id", company.id)
      .maybeSingle<{ id: string; name: string; address: string | null; status: string; start_date: string | null; end_date: string | null }>(),
  ]);
  if (!allowed) return json(429, TOO_MANY_REQUESTS_MESSAGE);
  if (!project) return json(404, "Couldn't find that project.");

  // Map and photos are fetched while the compliance rows load; any failure
  // there just leaves the image out.
  const bucket = supabase.storage.from(PROJECT_PHOTOS_BUCKET);
  const loadMap = async () => {
    const location = await loadProjectLocation(projectId, company.id);
    // The browser's map (public token) first; the server fetch is the fallback.
    const map = location ? (clientMap ?? (await fetchMap(location.lat, location.lng))) : null;
    return { location, map };
  };
  const loadPhotos = async () => {
    const { data } = await supabase.from("project_photos").select("storage_path").eq("project_id", projectId).order("position", { ascending: true });
    return Promise.all(
      ((data ?? []) as { storage_path: string }[]).slice(0, 3).map(async (r) => {
        try {
          const { data: file } = await bucket.download(r.storage_path);
          return file ? Buffer.from(await file.arrayBuffer()) : null;
        } catch {
          return null;
        }
      }),
    );
  };
  const [{ byProject, error }, { location, map }, photos] = await Promise.all([
    loadComplianceInputs(supabase, [projectId]),
    loadMap(),
    loadPhotos(),
  ]);
  if (error) return json(500, "Couldn't load the project's compliance. Try again.");
  const inputs = byProject.get(projectId)!;
  const now = complianceToday();
  const compliance = computeProjectCompliance({
    requirements: inputs.requirements,
    contractors: inputs.contractors,
    documents: inputs.documents,
    now,
    mode: can(plan, "requirements") ? "requirements" : "basic",
  });

  const model = buildReportModel({
    companyName: company.name,
    project,
    locationAddress: location?.address ?? null,
    compliance,
    documents: inputs.documents,
    now,
    generatedAt: new Date(),
    map,
    hasLocation: location !== null,
    photos: photos.filter((p) => p !== null) as Buffer[],
  });

  let pdf: Buffer;
  try {
    pdf = await renderReport(model);
  } catch (err) {
    console.error("report: render failed", { err: String(err) });
    return json(500, "Couldn't create the report. Try again.");
  }

  const slug = project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "project";
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Brisbane" }).format(new Date());
  // Streamed in chunks (the platform's response-size cap doesn't apply to streams).
  const CHUNK = 64 * 1024;
  let offset = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= pdf.length) return controller.close();
      controller.enqueue(new Uint8Array(pdf.subarray(offset, offset + CHUNK)));
      offset += CHUNK;
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${slug}-compliance-report-${date}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
