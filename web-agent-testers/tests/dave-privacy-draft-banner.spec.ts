// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: dave-privacy-draft-banner
// Trace hash: sha256:96bf4cd2fd4baa73938646f0dc93039683841d283f6393e7896c075bccb09e4f
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Chrome"],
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

test("dave: Work out what Subbies does for managing subcontractor compliance, compare the pricing plans, then start a sign-up and see what it asks for. Recover from mistakes such as an empty field or a badly formatted password.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2", async () => {
    await page.goto("/privacy");
    // Known bug s2-notVisible-1: this check was false when the path was recorded.
    await knownBug("s2-notVisible-1", async () => {
      await expect(page.getByText("This privacy policy is not in use and is not valid.", { exact: true }).filter({ visible: true })).toHaveCount(0, { timeout: 2000 });
    });
  });
});
