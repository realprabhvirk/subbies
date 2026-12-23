/**
 * The contractor expiry reminder used to put the contact name into the HTML
 * body unescaped. The name is free text a company user types, so markup in
 * it (a fake "log in" link, a hidden form) went out in an email from the
 * Subbies sending domain. Runs the real sendExpiryReminderEmail with only
 * the sender stubbed, and checks the HTML it would send.
 */
import test from "node:test";
import assert from "node:assert/strict";

import { installServerModuleStubs } from "../test-support/server-module-stubs.ts";

const g = globalThis as unknown as { __sent: { html: string; text: string }[] };
g.__sent = [];

installServerModuleStubs({
  "server-only": ``,
  "./resend": `
    export const FROM_ADDRESS = "Subbies <test@subbies.test>";
    export function resolveReplyTo(v){ return v ?? undefined; }
    export function getResend(){ return null; }
  `,
  "./send-cap": `
    export async function sendCappedEmail(_companyId, _kind, msg){
      globalThis.__sent.push(msg);
      return { ok: true, id: "test" };
    }
  `,
});

const { sendExpiryReminderEmail } = await import("../email/expiry.ts");

test("expiry reminder: the contact name is escaped in the HTML body", async () => {
  g.__sent = [];
  const name = `<a href="https://evil.example">Sam</a>`;
  await sendExpiryReminderEmail({
    companyId: "c1",
    to: "sam@sparky.test",
    contactName: name,
    companyName: "Acme <b>Builders</b>",
    documents: [{ documentName: "Public liability", expiryDate: "2027-01-10", daysLeft: 5 }],
    onboardUrl: "https://app.test/onboard/x",
  });
  assert.equal(g.__sent.length, 1);
  const { html, text } = g.__sent[0]!;
  assert.ok(!html.includes(`<a href="https://evil.example">`), "raw markup reached the HTML");
  assert.ok(html.includes("Hi &lt;a href=&quot;https://evil.example&quot;&gt;Sam&lt;/a&gt;,"));
  assert.ok(!html.includes("<b>Builders</b>"));
  // The plain-text part is not HTML, so it keeps the name as typed.
  assert.ok(text.includes(`Hi ${name},`));
});

test("expiry reminder: an ordinary name reads exactly as before", async () => {
  g.__sent = [];
  await sendExpiryReminderEmail({
    companyId: "c1",
    to: "sam@sparky.test",
    contactName: "Sam O'Neil",
    companyName: "Acme",
    documents: [{ documentName: "Public liability", expiryDate: "2027-01-10", daysLeft: 5 }],
    onboardUrl: "https://app.test/onboard/x",
  });
  assert.ok(g.__sent[0]!.html.includes("Hi Sam O'Neil,"));
});
