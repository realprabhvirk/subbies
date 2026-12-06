import { NO_ACCESS_MESSAGE_TEXT } from "../billing/messages.ts";
import { MANAGER_ONLY_MESSAGE } from "./roles.ts";

/**
 * Plain messages for the SUBBIES_* errors the team RPCs in 0024 raise.
 * Codes are matched longest first, so SUBBIES_INVITE_EXISTS never reads as
 * a shorter code it happens to contain.
 */
const MESSAGES: Record<string, string> = {
  SUBBIES_NO_SESSION: "Log in to accept this invite.",
  SUBBIES_NO_COMPANY: "Your session has expired. Reload and try again.",
  SUBBIES_NO_ACCESS: NO_ACCESS_MESSAGE_TEXT,
  SUBBIES_FORBIDDEN: MANAGER_ONLY_MESSAGE,
  SUBBIES_LIMIT_REACHED: "Every seat on your plan is taken. Remove someone, cancel an invite, or upgrade in Settings → Billing.",
  SUBBIES_INVALID_INPUT: "Check the email address and role, then try again.",
  SUBBIES_NOT_FOUND: "That person or invite is no longer here. Refresh and try again.",
  SUBBIES_ALREADY_MEMBER: "That person is already part of a company on Subbies.",
  SUBBIES_INVITE_EXISTS: "There's already an open invite for that email. Resend it instead.",
  SUBBIES_INVITE_INVALID: "This invite link isn't valid. Ask for a new one.",
  SUBBIES_INVITE_USED: "This invite has already been used.",
  SUBBIES_INVITE_REVOKED: "This invite was cancelled. Ask for a new one.",
  SUBBIES_INVITE_EXPIRED: "This invite has expired. Ask for a new one.",
  SUBBIES_INVITE_EMAIL_MISMATCH: "This invite was sent to a different email address.",
  SUBBIES_EMAIL_UNCONFIRMED: "Confirm your email address first, then open the invite again.",
  SUBBIES_CANNOT_CHANGE_OWNER: "The owner can't be removed or changed.",
};

const CODES = Object.keys(MESSAGES).sort((a, b) => b.length - a.length);

export function teamErrorCode(error: { message?: string | null } | null | undefined): string | null {
  const message = error?.message ?? "";
  return CODES.find((c) => message.includes(c)) ?? null;
}

export function teamErrorMessage(error: { message?: string | null } | null | undefined): string {
  const code = teamErrorCode(error);
  return code ? MESSAGES[code] : "Something went wrong. Try again.";
}
