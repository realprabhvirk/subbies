// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: sana-privacy-page
// Trace hash: sha256:e1374e9e74b8813c9ab142742cd583773c24d6e771f2b1c350e053dead62f781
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
    await page.goto("/privacy");
    await expect(page.getByText("Privacy Policy", { exact: true })).toBeVisible(); // s2-visible-1
    await expect(page.getByText("This privacy policy is not in use and is not valid.", { exact: true })).toBeVisible(); // s2-visible-2
  });
});
