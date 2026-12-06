import { createHash, randomBytes } from "node:crypto";

/**
 * Invite tokens: 32 random bytes, base64url (43 characters). Only the
 * sha256 hex is stored (company_invites.token_hash); the raw token exists in
 * the email and the URL. accept_company_invite hashes it the same way in SQL:
 * encode(sha256(convert_to(token, 'UTF8')), 'hex').
 */
export const INVITE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function newInviteToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashInviteToken(token) };
}

export function hashInviteToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function isInviteToken(value: unknown): value is string {
  return typeof value === "string" && INVITE_TOKEN_PATTERN.test(value);
}
