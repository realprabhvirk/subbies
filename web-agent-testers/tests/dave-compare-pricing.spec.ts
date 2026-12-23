// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: dave-compare-pricing
// Trace hash: sha256:c011835db7754885ba00e5a8b7e9abc14f3bf8353a0967509f9d6c6f0500a2c7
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
    await expect(page.getByText("Stop chasing paperwork. Know who's cleared for site.", { exact: true })).toBeVisible(); // s1-visible-1
  });
  await test.step("s2", async () => {
    await page.getByRole("link", { name: "Pricing", exact: true }).nth(0).click();
    await expect(page.getByText("A$39", { exact: true })).toBeVisible(); // s2-visible-1
  });
  await test.step("s3", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s4", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s5", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s6", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s7", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s8", async () => {
    await page.getByText("How does the free trial work?", { exact: true }).click();
  });
  await test.step("s9", async () => {
    await page.getByText("Can I change plan later?", { exact: true }).click();
  });
  await test.step("s10", async () => {
    await page.getByText("Yes. You can change plan any time, and everything you set up carries over.", { exact: true }).click();
  });
  await test.step("s11", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s12", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s13", async () => {
    await page.evaluate(() => window.scrollBy(0, -Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s14", async () => {
    await page.getByText("What currency are prices in?", { exact: true }).click();
    await expect(page.getByText("All prices are in Australian dollars, per month.", { exact: true })).toBeVisible(); // s14-visible-1
  });
});
