// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: kerry-google-signin-fallback
// Trace hash: sha256:057c0b05f761f63dad4b8945b5282e274c1145fdba0c3d26b79f122eaf259629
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
  await test.step("s3: try Google sign in", async () => {
    await page.getByRole("button", { name: "Continue with Google", exact: true }).click();
    await expect(page.getByText("We couldn't start Google sign-in. Check your connection and try again, or continue with email.", { exact: true })).toBeVisible(); // s3-visible-1
  });
  await test.step("s4: then use email instead", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s5", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("kerry.test@example.com");
  });
  await test.step("s6: close it", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s7: open again", async () => {
    await page.getByRole("button", { name: "Continue with email", exact: true }).click();
  });
  await test.step("s8: forgot to type password", async () => {
    await page.getByRole("button", { name: "Log in", exact: true }).click();
  });
});
