const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");
const { chromium } = require("playwright");

const ROOT = require("node:path").resolve(__dirname, "..");
const BASE_URL = "http://127.0.0.1:3100";
const VIEWPORTS = [
  { width: 1536, height: 960, label: "large desktop" },
  { width: 1024, height: 768, label: "small desktop" },
  { width: 768, height: 1024, label: "tablet landscape" },
  { width: 760, height: 1024, label: "tablet breakpoint" },
  { width: 430, height: 932, label: "large phone" },
  { width: 390, height: 844, label: "phone" },
  { width: 360, height: 800, label: "small phone" },
  { width: 320, height: 740, label: "narrow phone" }
];

async function waitForServer(server, timeoutMs = 90_000) {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeoutMs) {
    if (server.exitCode !== null) {
      throw new Error("Next.js dev server exited with code " + server.exitCode);
    }
    try {
      const response = await fetch(BASE_URL);
      if (response.ok) return;
      lastError = new Error("Next.js returned HTTP " + response.status);
    } catch (error) {
      lastError = error;
    }
    await delay(750);
  }
  throw new Error("Next.js did not become ready: " + String(lastError));
}

test("marketing landing is usable across desktop, tablet, and narrow phone viewports", async () => {
  const server = spawn(
    "npm",
    ["run", "dev", "--workspace", "@erd-craft/web", "--", "--port", "3100"],
    {
      cwd: ROOT,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
      stdio: "ignore"
    }
  );

  let browser;
  const pageErrors = [];
  try {
    await waitForServer(server);
    browser = await chromium.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-dev-shm-usage"]
    });
    const page = await browser.newPage();

    page.on("pageerror", (error) => pageErrors.push(error.message));

    for (const viewport of VIEWPORTS) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(BASE_URL, { waitUntil: "domcontentloaded" });
      await page.locator(".marketing-hero h1").waitFor();
      // The page is server-rendered; wait for the client effect that confirms interactive hydration.
      await page.waitForFunction(
        () => document.querySelector(".marketing-menu-toggle")?.getAttribute("data-client-ready") === "true",
        null,
        { timeout: 15_000 }
      );

      const dimensions = await page.evaluate(() => ({
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth
      }));
      assert.ok(
        dimensions.documentWidth <= dimensions.viewportWidth + 1 &&
        dimensions.bodyWidth <= dimensions.viewportWidth + 1,
        viewport.label + " has horizontal overflow: " + JSON.stringify(dimensions)
      );

      const diagramBounds = await page.locator(".marketing-diagram-panel").boundingBox();
      const nodes = await page.locator(".marketing-erd-node").evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        })
      );
      assert.ok(diagramBounds, viewport.label + " should render the ERD preview");
      assert.equal(nodes.length, 4, viewport.label + " should render all four preview tables");
      for (const [index, node] of nodes.entries()) {
        assert.ok(
          node.left >= diagramBounds.x - 1 &&
          node.right <= diagramBounds.x + diagramBounds.width + 1 &&
          node.top >= diagramBounds.y - 1 &&
          node.bottom <= diagramBounds.y + diagramBounds.height + 1,
          viewport.label + " clips ERD table " + index
        );
      }

      const toggle = page.locator(".marketing-menu-toggle");
      const mobileMenu = page.locator(".marketing-nav-links");
      if (viewport.width <= 760) {
        assert.equal(await toggle.isVisible(), true, viewport.label + " should show the menu button");
        await toggle.click();
        const menuState = await page.evaluate(() => {
          const nav = document.querySelector(".marketing-nav-links");
          const button = document.querySelector(".marketing-menu-toggle");
          const rect = nav.getBoundingClientRect();
          const style = getComputedStyle(nav);
          return {
            className: nav.className,
            expanded: button.getAttribute("aria-expanded"),
            display: style.display,
            visibility: style.visibility,
            width: rect.width,
            height: rect.height
          };
        });
        assert.equal(
          await mobileMenu.isVisible(),
          true,
          viewport.label + " should open the mobile menu: " + JSON.stringify(menuState)
        );
        await page.keyboard.press("Escape");
        assert.equal(await mobileMenu.isVisible(), false, viewport.label + " should close the menu with Escape");
        await toggle.click();
        await page.locator('.marketing-nav-links a[href="#features"]').click();
        assert.equal(new URL(page.url()).hash, "#features", viewport.label + " should navigate from the menu");
        assert.equal(await mobileMenu.isVisible(), false, viewport.label + " should close after navigation");
      } else {
        assert.equal(await toggle.isVisible(), false, viewport.label + " should not show the mobile menu button");
        assert.equal(await mobileMenu.isVisible(), true, viewport.label + " should keep desktop navigation visible");
      }
    }

    assert.deepEqual(pageErrors, [], "the landing page should not throw browser runtime errors");
  } finally {
    if (browser) await browser.close();
    if (server && server.exitCode === null) {
      server.kill("SIGTERM");
      await Promise.race([new Promise((resolve) => server.once("exit", resolve)), delay(5_000)]);
      if (server.exitCode === null) server.kill("SIGKILL");
    }
  }
});
