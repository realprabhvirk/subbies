// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: wei-signup-errors
// Trace hash: sha256:78685df5afd3040cf215fabd9b2617aa19d4a07517f74716804a5dd99fa01b57
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices } from "@playwright/test";

test.use({
  ...devices["Desktop Chrome"],
  locale: "zh-CN",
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

test("wei: Understand what Subbies is and what it costs, find the sign-up, and see whether error messages on the forms are clear enough to fix his mistakes.", async ({ page }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: Sign up", async () => {
    await page.getByRole("link", { name: "Start free trial", exact: true }).click();
  });
  await test.step("s3", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s4: Submit with everything empty to see the errors", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s5", async () => {
    await page.getByRole("textbox", { name: "Company name", exact: true }).fill("Test Build Co");
  });
  await test.step("s6", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("wei@");
  });
  await test.step("s7", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s8", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("wei@example.com");
  });
  await test.step("s9", async () => {
    await page.getByLabel("Password", { exact: true }).fill("abc");
  });
  await test.step("s10: Short password", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s11", async () => {
    await page.getByLabel("Password", { exact: true }).fill("password123x");
  });
  await test.step("s12: Forget to tick the box", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s13", async () => {
    await page.getByRole("checkbox", { name: "I’m 18 or over, I’m signing up on behalf of a business, and I agree to the Terms of Service and Privacy Policy.", exact: true }).check();
  });
  await test.step("s14", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    // Known bug s14-notVisible-1: this check was false when the path was recorded.
    await knownBug("s14-notVisible-1", async () => {
      await expect(page.getByText("Failed to fetch", { exact: true }).filter({ visible: true })).toHaveCount(0, { timeout: 2000 });
    });
  });
});
