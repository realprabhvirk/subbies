import "server-only";

import { getResend, FROM_ADDRESS, resolveReplyTo } from "./resend";
import type { SendResult } from "./onboarding";
import { emailShell, emailButton, paragraph, escapeHtml, emailHeading } from "./template";

export interface TeamInviteEmailInput {
  to: string;
  companyName: string;
  /** Who sent it, shown as "Sam at Acme invited you". */
  inviterEmail: string | null;
  role: "manager" | "member";
  inviteUrl: string;
  /** Replies go to the inviter. */
  replyTo?: string | null;
}

/** An invite to join a company's Subbies workspace. The link works for 7 days. */
export async function sendTeamInviteEmail(input: TeamInviteEmailInput): Promise<SendResult> {
  const resend = getResend();
  if (!resend) return { ok: false, reason: "not_configured" };

  const who = input.inviterEmail ? `${input.inviterEmail} has` : "You've been";
  const roleLine = input.role === "manager" ? "as a manager" : "as a team member";
  const text = [
    `${who} invited you to join ${input.companyName} on Subbies ${roleLine}.`,
    "",
    "Subbies is where the team collects and checks contractors' compliance documents.",
    "",
    "Accept the invite (the link works for 7 days):",
    input.inviteUrl,
    "",
    "If you weren't expecting this, you can ignore this email.",
  ].join("\n");

  const html = emailShell({
    preheader: `Join ${input.companyName} on Subbies.`,
    bodyHtml: [
      // emailHeading escapes its own text.
      emailHeading(`Join ${input.companyName} on Subbies`, "Team invite"),
      paragraph(
        input.inviterEmail
          ? `<strong>${escapeHtml(input.inviterEmail)}</strong> has invited you to join <strong>${escapeHtml(input.companyName)}</strong> ${roleLine}.`
          : `You've been invited to join <strong>${escapeHtml(input.companyName)}</strong> ${roleLine}.`,
      ),
      paragraph("Subbies is where the team collects and checks contractors' compliance documents."),
      emailButton(input.inviteUrl, "Accept invite"),
      paragraph("The link works for 7 days. If you weren't expecting this, you can ignore this email.", { muted: true, last: true }),
    ].join("\n"),
  });

  const { data, error } = await resend.emails.send({
    from: FROM_ADDRESS,
    replyTo: resolveReplyTo(input.replyTo),
    to: input.to,
    subject: `Join ${input.companyName} on Subbies`,
    text,
    html,
  });
  if (error) {
    console.error("sendTeamInviteEmail failed", { message: error.message });
    return { ok: false, reason: "send_failed", error: error.message };
  }
  return { ok: true, id: data?.id ?? null };
}
