// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: kerry-404-recovery
// Trace hash: sha256:8445339df83cd3642a71bbfafc91f92f0e57dc73c4a890a75827b97311842597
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
  await test.step("s2", async () => {
    await page.goto("/this-page-does-not-exist");
    // Known bug s2-title-1: this check was false when the path was recorded.
    await knownBug("s2-title-1", async () => {
      await expect(page).toHaveTitle("Page not found · Subbies", { timeout: 2000 });
    });
    await expect(page.getByText("This page isn't on the register.", { exact: true })).toBeVisible(); // s2-visible-2
  });
  await test.step("s3: get me back", async () => {
    await page.getByRole("link", { name: "Go home", exact: true }).click();
  });
});
