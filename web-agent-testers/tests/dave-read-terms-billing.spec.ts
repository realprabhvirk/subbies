// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: dave-read-terms-billing
// Trace hash: sha256:0d357876a9af21efb35305de9fd707f533266a0936bd880e0073cb780a11efbd
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Chrome"],
  locale: "en-AU",
  baseURL: process.env.BASE_URL ?? "http://localhost:3000",
});

test("dave: Work out what Subbies does for managing subcontractor compliance, compare the pricing plans, then start a sign-up and see what it asks for. Recover from mistakes such as an empty field or a badly formatted password.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2", async () => {
    await page.goto("/terms");
  });
  await test.step("s3", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s4", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s5", async () => {
    await page.getByRole("link", { name: "7. Plans, free trial and billing", exact: true }).click();
  });
  await test.step("s6", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
    await expect(page.getByText("7. Plans, free trial and billing", { exact: true }).nth(0)).toBeVisible(); // s6-visible-1
  });
});
