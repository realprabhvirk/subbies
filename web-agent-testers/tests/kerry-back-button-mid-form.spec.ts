// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: kerry-back-button-mid-form
// Trace hash: sha256:d2ae2f96298dcc75cf263de8bdf4eb956f0c665dfad03add240e10f93d738e26
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Edge"],
  locale: "en-AU",
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
});

test("kerry: Check whether she can log in or reset a password on her own, try the Continue with Google and email options, and make typing mistakes on the way (wrong email format, empty password, back button mid-form).", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2", async () => {
    await page.getByRole("link", { name: "Log in", exact: true }).nth(0).click();
  });
  await test.step("s3", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s4", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@example.com");
  });
  await test.step("s5", async () => {
    await page.getByRole("link", { name: "Create one", exact: true }).click();
  });
  await test.step("s6", async () => {
    await page.getByRole("textbox", { name: "Company name", exact: true }).fill("Kerry Test Builders");
  });
  await test.step("s7", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@example.com");
  });
  await test.step("s8", async () => {
    await page.goBack();
    await expect(page).toHaveURL(/^[^:]+:\/\/[^/]+\/login(#.*)?$/); // s8-url-1
  });
  await test.step("s9", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
});
