// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: jake-login-typo
// Trace hash: sha256:72cf18f9be6f9b1b0f299c698ae51a9122870f046abc978e61ebc962d76ca109
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["iPhone SE"],
  defaultBrowserType: "chromium",
  locale: "en-AU",
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
});

test("jake: In under two minutes: find out what Subbies does, what it costs, and start a sign-up or login. Note anything cut off, overlapping or too small to tap.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2", async () => {
    await page.getByRole("button", { name: "Open menu", exact: true }).click();
  });
  await test.step("s3", async () => {
    await page.getByRole("link", { name: "Log in", exact: true }).nth(0).click();
  });
  await test.step("s4", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s5", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("jake.example.com");
  });
  await test.step("s6", async () => {
    await page.keyboard.press("Enter");
  });
  await test.step("s7", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
    await expect(page).toHaveURL(/^[^:]+:\/\/[^/]+\/login(#.*)?$/); // s7-url-1
  });
  await test.step("s8", async () => {
    await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
  });
  await test.step("s9", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
    await expect(page.getByText("Reset your password", { exact: true })).toBeVisible(); // s9-visible-1
  });
});
