"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireManager } from "@/lib/billing/require-active";
import { cleanText } from "@/lib/input/text";
import { parsePhone } from "@/lib/input/phone";

export interface CompanyProfileState {
  ok: boolean;
  error?: string;
  fieldErrors?: { name?: string; address?: string; phone?: string };
}

export async function updateCompanyProfile(
  _prev: CompanyProfileState | null,
  formData: FormData,
): Promise<CompanyProfileState> {
  const access = await requireManager();
  if (!access.ok) return { ok: false, error: access.error };
  const company = access.company;

  // Normalised before the same checks as always (lib/input/*).
  const name = cleanText(String(formData.get("name") ?? ""));
  const address = cleanText(String(formData.get("address") ?? ""));
  const rawPhone = String(formData.get("phone") ?? "").trim();
  // A number saved before canonical storage, submitted unchanged, is kept.
  const keepLegacyPhone = Boolean(company.phone) && rawPhone === company.phone!.trim();
  const phoneResult = keepLegacyPhone ? null : parsePhone(rawPhone);
  const phone = keepLegacyPhone ? company.phone!.trim() : phoneResult?.ok ? phoneResult.value ?? "" : "";

  const fieldErrors: CompanyProfileState["fieldErrors"] = {};
  if (!name) fieldErrors.name = "Company name is required.";
  else if (name.length > 120) fieldErrors.name = "Keep it under 120 characters.";
  if (address.length > 250) fieldErrors.address = "Keep it under 250 characters.";
  if (phoneResult && !phoneResult.ok) fieldErrors.phone = phoneResult.error;
  else if (phone.length > 40) fieldErrors.phone = "Keep it under 40 characters.";

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase
    .from("companies")
    .update({ name, address: address || null, phone: phone || null })
    .eq("id", company.id);

  if (error) {
    console.error("updateCompanyProfile failed", error);
    return { ok: false, error: "Couldn't save your changes. Try again." };
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/settings");
  return { ok: true };
}
