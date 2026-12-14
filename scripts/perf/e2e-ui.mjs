// E2E checks for the perf refactor (native dialog/popover, lazy charts, images).
// Usage: PERF_COOKIE=... node scripts/perf/e2e-ui.mjs <baseUrl> <phase: playing|voting|nominating>
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(
	process.env.PLAYWRIGHT_FROM ?? "/Users/obviyus/Developer/oc-native-switch/package.json",
);
const { chromium } = require("playwright");
const [base = "http://127.0.0.1:4319", phase = "playing"] = process.argv.slice(2);
const cookie = process.env.PERF_COOKIE;

const browser = await chromium.launch();
const pass = (msg) => console.log(`PASS ${msg}`);
try {
	const ctxFor = async (mobile) => {
		const ctx = await browser.newContext(
			mobile
				? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
				: { viewport: { width: 1280, height: 900 } },
		);
		if (cookie) await ctx.addCookies([{ name: "__session", value: cookie, url: base }]);
		return ctx;
	};
	const errors = [];
	const watch = (page) => page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));

	if (phase === "playing") {
		// Header: mobile menu + profile popover
		{
			const ctx = await ctxFor(true);
			const page = await ctx.newPage();
			watch(page);
			await page.goto(`${base}/jury`, { waitUntil: "networkidle" });
			const toggle = page.getByRole("button", { name: "Open main menu" });
			await toggle.click();
			await page.locator("#mobile-menu").getByRole("link", { name: "History" }).waitFor();
			assert.equal(
				await page.getByRole("button", { name: "Close main menu" }).getAttribute("aria-expanded"),
				"true",
			);
			await page.locator("#mobile-menu").getByRole("link", { name: "History" }).click();
			await page.waitForURL(`${base}/history`);
			assert.equal(await page.locator("#mobile-menu").count(), 0);
			pass("mobile menu opens, navigates, closes");

			if (cookie) {
				await page.getByRole("button", { name: "Open profile details" }).click();
				const pop = page.locator("#profile-details");
				await pop.waitFor({ state: "visible" });
				assert.match(await pop.innerText(), /100000000000000002/);
				const box = await pop.boundingBox();
				assert(box && box.x + box.width <= 390 && box.y > 50, `popover box ${JSON.stringify(box)}`);
				await page.keyboard.press("Escape");
				await pop.waitFor({ state: "hidden" });
				await page.getByRole("button", { name: "Open profile details" }).click();
				await pop.waitFor({ state: "visible" });
				await page.mouse.click(30, 600);
				await pop.waitFor({ state: "hidden" });
				pass("profile popover opens in viewport, Escape + outside click close it");
			}
			await ctx.close();
		}
		// History: images, no viewport prefetch storm
		{
			const ctx = await ctxFor(false);
			const page = await ctx.newPage();
			watch(page);
			const dataReqs = [];
			page.on("request", (r) => r.url().includes(".data") && dataReqs.push(r.url()));
			await page.goto(`${base}/history`, { waitUntil: "networkidle" });
			await page.waitForTimeout(1000);
			assert.equal(dataReqs.length, 0, `history prefetched ${dataReqs.length} .data`);
			const srcs = await page
				.locator("main img")
				.evaluateAll((els) => els.slice(0, 6).map((e) => e.getAttribute("src")));
			assert(
				srcs.length > 0 && srcs.every((s) => /t_cover_small\/.+\.jpg$/.test(s)),
				srcs.join(" "),
			);
			const loaded = await page
				.locator("main img")
				.first()
				.evaluate((img) => img.complete && img.naturalWidth > 0);
			assert(loaded, "first history cover failed to load");
			pass("history: t_cover_small covers load, no viewport prefetch");
			await ctx.close();
		}
		// Home: sankey + pitches dialog
		{
			const ctx = await ctxFor(false);
			const page = await ctx.newPage();
			watch(page);
			await page.goto(`${base}/history/283`, { waitUntil: "networkidle" });
			const canvas = page.locator("canvas").first();
			await canvas.scrollIntoViewIfNeeded();
			await canvas.waitFor({ state: "attached", timeout: 15000 });
			await page.waitForFunction(
				() => !document.body.innerText.includes("Processing results…"),
				null,
				{ timeout: 15000 },
			);
			pass("month sankey renders after scroll");

			const pitches = page.locator("button", { hasText: /pitch/i }).first();
			await pitches.scrollIntoViewIfNeeded();
			await pitches.click();
			const dialog = page.locator("dialog[open]");
			await dialog.waitFor();
			assert.match(await dialog.getByRole("heading").first().innerText(), /Pitches for/);
			assert.equal(await page.evaluate(() => document.documentElement.style.overflow), "hidden");
			await page.keyboard.press("Escape");
			await dialog.waitFor({ state: "detached" });
			assert.equal(await page.evaluate(() => document.documentElement.style.overflow), "");
			await pitches.click();
			await dialog.waitFor();
			await page.mouse.click(5, 5); // backdrop
			await dialog.waitFor({ state: "detached" });
			await pitches.click();
			await dialog.waitFor();
			await dialog.getByRole("button", { name: "Close", exact: true }).first().click();
			await dialog.waitFor({ state: "detached" });
			pass("pitches dialog: open, Escape, backdrop, close button; scroll lock restored");
			await ctx.close();
		}
		// Timelapse frames load only on Play
		{
			const ctx = await ctxFor(false);
			const page = await ctx.newPage();
			watch(page);
			const timelapseReqs = [];
			page.on(
				"request",
				(r) => /\/history\/\d+\/timelapse\?/.test(r.url()) && timelapseReqs.push(r.url()),
			);
			await page.goto(`${base}/history/250`, { waitUntil: "networkidle" });
			assert.equal(timelapseReqs.length, 0, "timelapse fetched before Play");
			const play = page.getByRole("button", { name: "Play timelapse" }).first();
			await play.scrollIntoViewIfNeeded();
			await play.click();
			await page
				.getByText(/^Timelapse \d[\d,]* \/ [\d,]+ votes$/)
				.first()
				.waitFor({ timeout: 15000 });
			assert.equal(timelapseReqs.length, 1);
			await page.getByRole("button", { name: "Stop playback" }).first().click();
			await page.getByRole("button", { name: "Play timelapse" }).first().click();
			await page
				.getByText(/^Timelapse /)
				.first()
				.waitFor();
			assert.equal(timelapseReqs.length, 1, "frames should be reused on replay");
			pass("timelapse frames load on first Play only, playback runs");
			await ctx.close();
		}
		// Stats: charts render lazily
		{
			const ctx = await ctxFor(false);
			const page = await ctx.newPage();
			watch(page);
			await page.goto(`${base}/stats`, { waitUntil: "networkidle" });
			await page.locator("canvas").first().waitFor({ timeout: 15000 });
			const before = await page.locator("canvas").count();
			for (let y = 0; y < (await page.evaluate(() => document.body.scrollHeight)); y += 600) {
				await page.evaluate((top) => window.scrollTo(0, top), y);
				await page.waitForTimeout(150);
			}
			await page.waitForTimeout(1000);
			const after = await page.locator("canvas").count();
			assert(after >= 12, `expected >=12 chart canvases after scroll, got ${after}`);
			pass(`stats charts lazy render (${before} visible at load, ${after} after scroll)`);
			await ctx.close();
		}
	}

	if (phase === "voting") {
		const ctx = await ctxFor(true);
		const page = await ctx.newPage();
		watch(page);
		await page.goto(`${base}/voting`, { waitUntil: "networkidle" });
		await page.locator("button", { hasText: "Add to Ranking" }).first().click();
		await page.locator("button", { hasText: "Remove from Ranking" }).first().waitFor();
		await page.locator("button", { hasText: "Remove from Ranking" }).first().click();
		await page.waitForTimeout(800);
		pass("voting rank/unrank");
		const pitches = page.locator("button", { hasText: /pitch/i }).first();
		await pitches.click();
		await page.locator("dialog[open]").waitFor();
		await page.keyboard.press("Escape");
		await page.locator("dialog[open]").waitFor({ state: "detached" });
		pass("voting pitches dialog");
		await ctx.close();
	}

	if (phase === "top") {
		const ctx = await ctxFor(true);
		const page = await ctx.newPage();
		watch(page);
		await page.goto(`${base}/top`, { waitUntil: "networkidle" });
		await page.getByLabel("Game title").fill("celeste");
		await page.getByRole("button", { name: "Search", exact: true }).click();
		const thumb = page.locator('img[src*="t_cover_small"]').first();
		await thumb.waitFor();
		assert(
			await thumb.evaluate(
				(i) => (i.complete && i.naturalWidth > 0) || new Promise((r) => (i.onload = () => r(true))),
			),
		);
		await page.locator("button", { hasText: /Add$/ }).first().click();
		await page.getByText(/1 of 10 saved/).waitFor();
		const remove = page.getByRole("button", { name: /^Remove / }).first();
		const box = await remove.boundingBox();
		assert(box && box.width > 100, "Remove button should be full width");
		await remove.click();
		await page.getByText(/0 of 10 saved/).waitFor();
		pass("top search thumbs (cover_small), add, full-width red remove");
		await ctx.close();
	}

	assert.deepEqual(errors, [], errors.join("\n"));
	pass(`no page errors (${phase})`);
} finally {
	await browser.close();
}
