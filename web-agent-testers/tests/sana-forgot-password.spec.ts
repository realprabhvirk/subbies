// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: sana-forgot-password
// Trace hash: sha256:7036a1a6cc9b6c6a4ee7258c688a5d7eeed1ca704f0b4c3a75ca6d82ed54cafb
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Pixel 7"],
  locale: "en-AU",
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
});

test("sana: Compare the pricing plans, start sign-up, press back mid-form and see what is kept, then try forgot password.", async ({ page }) => {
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
    await page.getByRole("link", { name: "Forgot password?", exact: true }).click();
  });
  await test.step("s6", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("sana@@nope");
  });
  await test.step("s7", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  });
  await test.step("s8", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("sana@nope");
  });
  await test.step("s9", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
  });
  await test.step("s10", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("sana.test@example.com");
  });
  await test.step("s11", async () => {
    await page.getByRole("button", { name: "Send reset link", exact: true }).click();
    await expect(page.getByText("Something went wrong. Try again in a moment.", { exact: true })).toBeVisible(); // s11-visible-1
  });
  await test.step("s12", async () => {
    await page.goBack();
  });
});
