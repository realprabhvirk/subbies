// Compiled by web-agent-testers from an Explore-Compile-Replay trace.
// https://github.com/pierridotite/web-agent-testers
// Trace: dave-signup-mistakes
// Trace hash: sha256:bb1aa906d414fef720ab07c0f5f994767de5198b1d6b9a395c53f5ee05bad1cc
// Do not edit by hand. Change the trace and compile again.
// Run: BASE_URL=https://your.site npx playwright test <this file>
import { test, expect, devices, type BrowserContext, type Locator, type Page } from "@playwright/test";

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

/** Tab n, counted from 1 in the order the tabs opened, once it is open. The steps after this one act in it. */
async function tab(context: BrowserContext, n: number): Promise<Page> {
  await expect.poll(() => context.pages().length, { message: `tab ${n} should be open` }).toBeGreaterThanOrEqual(n);
  const page = context.pages()[n - 1] as Page;
  await page.bringToFront();
  await page.waitForLoadState("domcontentloaded");
  return page;
}

/** The problems an accessibility measure finds on an element now: none when its check holds. */
async function problems(element: Locator, measure: (el: Element) => Measure): Promise<string[]> {
  // Said as a problem rather than waited for, so that expect.poll measures again until the element is there
  if ((await element.count()) === 0) return ["the element is not on the page"];
  return (await element.evaluate(measure)).problems;
}

test("dave: Work out what Subbies does for managing subcontractor compliance, compare the pricing plans, then start a sign-up and see what it asks for. Recover from mistakes such as an empty field or a badly formatted password.", async ({ page, context }) => {
  await test.step("s1: Open the site", async () => {
    await page.goto("/");
  });
  await test.step("s2: try the trial", async () => {
    await page.getByRole("link", { name: "Start free trial", exact: true }).click();
  });
  await test.step("s3", async () => {
    await page.keyboard.press("Tab");
  });
  await test.step("s4", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s5: what if I submit empty", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s6", async () => {
    await page.getByRole("textbox", { name: "Company name", exact: true }).fill("Test Build Co");
  });
  await test.step("s7", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("dave.test");
  });
  await test.step("s8", async () => {
    await page.getByLabel("Password", { exact: true }).fill("abc");
  });
  await test.step("s9", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s10", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("dave.test@example.com");
  });
  await test.step("s11", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s12", async () => {
    await page.getByLabel("Password", { exact: true }).fill("madeup-pass-123");
  });
  await test.step("s13", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
  });
  await test.step("s14", async () => {
    await page.getByRole("checkbox", { name: "I’m 18 or over, I’m signing up on behalf of a business, and I agree to the Terms of Service and Privacy Policy.", exact: true }).check();
  });
  await test.step("s15", async () => {
    await page.getByRole("link", { name: "Terms of Service", exact: true }).click();
  });
  await test.step("s16", async () => {
    page = await tab(context, 2);
  });
  await test.step("s17", async () => {
    await page.close();
    page = await tab(context, 1);
    await expect(page).toHaveURL(/^[^:]+:\/\/[^/]+\/signup(#.*)?$/); // s17-url-1
  });
  await test.step("s18", async () => {
    await page.goBack();
  });
  await test.step("s19", async () => {
    await page.getByRole("link", { name: "Start free trial", exact: true }).click();
  });
  await test.step("s20", async () => {
    await page.getByRole("textbox", { name: "Company name", exact: true }).fill("Test Build Co");
  });
  await test.step("s21", async () => {
    await page.getByRole("textbox", { name: "Email", exact: true }).fill("dave.test@example.com");
  });
  await test.step("s22", async () => {
    await page.getByLabel("Password", { exact: true }).fill("madeup-pass-123");
  });
  await test.step("s23", async () => {
    await page.getByRole("checkbox", { name: "I’m 18 or over, I’m signing up on behalf of a business, and I agree to the Terms of Service and Privacy Policy.", exact: true }).check();
  });
  await test.step("s24", async () => {
    await page.evaluate(() => window.scrollBy(0, Math.round(window.innerHeight * 0.6)));
  });
  await test.step("s25", async () => {
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    // Known bug s25-notVisible-1: this check was false when the path was recorded.
    await knownBug("s25-notVisible-1", async () => {
      await expect(page.getByText("Failed to fetch", { exact: true }).filter({ visible: true })).toHaveCount(0, { timeout: 2000 });
    });
    // Known bug s25-targetSize-2: this check was false when the path was recorded.
    await knownBug("s25-targetSize-2", async () => {
      await expect.poll(() => problems(page.getByRole("checkbox", { name: "I’m 18 or over, I’m signing up on behalf of a business, and I agree to the Terms of Service and Privacy Policy.", exact: true }), targetSize), { timeout: 2000 }).toEqual([]);
    });
  });
});

// The measures of the accessibility checks above, run in the page. They are copied from
// web-agent-testers (scripts/a11y.ts), so that this test needs nothing but Playwright.

/** What a measure found: the values in words, and the problems (none when the check holds). */
interface Measure {
  /** What was measured, in words: sizes, colours, ratios. */
  measured: string;
  /** Why the check does not hold, one sentence each; empty when it holds. */
  problems: string[];
  /** Where the measured elements are, in CSS px in their document's viewport, to ring them on a screenshot. */
  boxes: { x: number; y: number; w: number; h: number }[];
  /** Why the measure cannot decide, such as a text on a photo: then a check is neither true nor false. */
  unmeasured?: string;
}

/**
 * The size of a target (WCAG 2.5.8): at least 24 by 24 CSS px, as drawn. A link inside a
 * sentence is left out, as the rule does. The rule's spacing exception (a smaller target with
 * nothing else within 24 px) is not applied: a small target is hard to hit wherever it is.
 */
function targetSize(el: Element): Measure {
  const r = el.getBoundingClientRect();
  const px = (n: number): string => String(Math.round(n * 10) / 10);
  const size = `${px(r.width)} x ${px(r.height)} px`;
  const boxes = [{ x: r.left, y: r.top, w: r.width, h: r.height }];
  const text = (e: Element): string => ((e as HTMLElement).innerText ?? e.textContent ?? "").replace(/\s+/g, " ").trim();
  const block = el.closest("p,li,dd,td,blockquote,figcaption");
  const inline = (el.ownerDocument.defaultView as Window).getComputedStyle(el).display === "inline";
  if (el.tagName === "A" && inline && block && text(block).length > text(el).length + 10) {
    return { measured: `${size}, a link inside a sentence: the 24 px rule leaves it out`, problems: [], boxes };
  }
  const short = [r.width < 24 ? "wide" : "", r.height < 24 ? "high" : ""].filter(Boolean).join(" and ");
  return { measured: `${size} (a target needs 24 x 24 px)`, problems: short ? [`the target is ${size}: under 24 px ${short}`] : [], boxes };
}
