"use server";

import { sendContactEmail } from "@/lib/email/contact";
import { isEmailShaped } from "@/lib/security/email-shape";
import { cleanMultiline, cleanText } from "@/lib/input/text";
import { cleanEmailInput } from "@/lib/input/email";
import {
  checkRateLimit,
  clientIp,
  RATE_LIMITS,
  TOO_MANY_REQUESTS_MESSAGE,
} from "@/lib/rate-limit";

export interface ContactState {
  ok: boolean;
  error?: string;
  fieldErrors?: { name?: string; email?: string; message?: string };
}

export async function submitContact(
  _prev: ContactState | null,
  formData: FormData,
): Promise<ContactState> {
  // Honeypot — real users never fill this hidden field.
  if (String(formData.get("company") ?? "").trim() !== "") {
    return { ok: true };
  }

  // Normalised before the same checks (and before the rate limit, as
  // before): every cleaner is linear-time and bounded, so a 1 MB body costs
  // no more than it did (lib/input/*, see the ReDoS note in email-shape.ts).
  const name = cleanText(String(formData.get("name") ?? ""));
  const email = cleanEmailInput(String(formData.get("email") ?? ""));
  const message = cleanMultiline(String(formData.get("message") ?? ""));

  const fieldErrors: ContactState["fieldErrors"] = {};
  if (!name) fieldErrors.name = "Let us know who you are.";
  else if (name.length > 120) fieldErrors.name = "That's a bit long.";
  if (!email) fieldErrors.email = "We need an email to reply to.";
  else if (!isEmailShaped(email)) fieldErrors.email = "Enter a valid email address.";
  if (!message) fieldErrors.message = "Add a short message.";
  else if (message.length > 4000) fieldErrors.message = "Keep it under 4000 characters.";

  if (Object.keys(fieldErrors).length > 0) return { ok: false, fieldErrors };

  // Per-IP, after validation so a malformed spam flood doesn't even reach the
  // limiter's slots. Fails open (see checkRateLimit).
  const allowed = await checkRateLimit(RATE_LIMITS.contact, await clientIp());
  if (!allowed) return { ok: false, error: TOO_MANY_REQUESTS_MESSAGE };

  const result = await sendContactEmail({ name, email, message });
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.reason === "not_configured"
          ? "The contact form isn't switched on yet. Please email us directly for now."
          : "Something went wrong sending your message. Try again shortly.",
    };
  }

  return { ok: true };
}
