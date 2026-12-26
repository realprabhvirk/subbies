// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: kerry-login-mistakes-and-reset
// Trace hash: sha256:36200522b5d22075bba9fcff3a50cd0620e5aa0d0cd3467c02a203e0e3875311
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Edge"],
  locale: "en-AU",
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
});

/** A bug written as a test: reported while it is there, without stopping the path; reported again once fixed. */
async function knownBug(id: string, check: () => Promise<void>): Promise<void> {
  try {
    await check();
  } catch {
    test.info().annotations.push({ type: "known bug", description: `${id} is still there` });
    return;
  }
  test.info().annotations.push({ type: "bug fixed", description: `${id} now holds: record it as held in the trace` });
}

test("kerry: Check whether she can log in or reset a password on her own, try the Continue with Google and email options, and make typing mistakes on the way (wrong email format, empty password, back button mid-form).", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: I want to log in", async () => {
    await page.getByRole("link", { name: "Log in", exact: true }).nth(0).click();
  });
  await test.step("s3: I'd rather use my work email", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s4: oops, pressed log in with nothing filled in", async () => {
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  });
  await test.step("s5", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test");
  });
  await test.step("s6: typed only half my email", async () => {
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  });
  await test.step("s7", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@example.com");
  });
  await test.step("s8", async () => {
    await page.getByLabel("Password", { exact: true }).fill("ab1");
  });
  await test.step("s9: short password", async () => {
    await page.getByRole("button", { name: "Log in", exact: true }).click();
    // Known bug s9-notVisible-1: this check was false when the path was recorded.
    await knownBug("s9-notVisible-1", async () => {
      await expect(page.getByText("Failed to fetch", { exact: true }).filter({ visible: true })).toHaveCount(0, { timeout: 2000 });
    });
  });
  await test.step("s10: I've forgotten my password", async () => {
    await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
  });
  await test.step("s11", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@");
  });
  await test.step("s12", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  });
  await test.step("s13", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@example.com");
  });
  await test.step("s14", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
    await expect(page.getByText("Something went wrong. Try again in a moment.", { exact: true })).toBeVisible(); // s14-visible-1
  });
  await test.step("s15: I'll go back to the login", async () => {
    await page.goBack();
  });
  await test.step("s16: open email again, is my email still there?", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
});
