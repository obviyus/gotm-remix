// Page performance benchmark: cold-cache loads via Chromium + CDP.
// Usage: node scripts/perf/bench.mjs <baseUrl> [runs] [routes...]
// Env: PERF_COOKIE (optional __session value), PERF_OUT (json output path), PERF_MOBILE=1
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

const require = createRequire(
	process.env.PLAYWRIGHT_FROM ?? "/Users/obviyus/Developer/oc-native-switch/package.json",
);
const { chromium } = require("playwright");

const [base = "https://pg-gotm.com", runsArg = "3", ...routeArgs] = process.argv.slice(2);
const runs = Number(runsArg);
const routes = routeArgs.length
	? routeArgs
	: ["/", "/history", "/stats", "/jury", "/privacy", "/patience"];
const mobile = process.env.PERF_MOBILE === "1";

const median = (xs) => {
	const s = [...xs].sort((a, b) => a - b);
	return s.length ? s[Math.floor(s.length / 2)] : null;
};

const browser = await chromium.launch();
const results = {};
try {
	for (const route of routes) {
		const samples = [];
		for (let i = 0; i < runs; i++) {
			const ctx = await browser.newContext(
				mobile
					? {
							viewport: { width: 390, height: 844 },
							isMobile: true,
							hasTouch: true,
							deviceScaleFactor: 3,
						}
					: { viewport: { width: 1280, height: 900 } },
			);
			if (process.env.PERF_COOKIE) {
				await ctx.addCookies([{ name: "__session", value: process.env.PERF_COOKIE, url: base }]);
			}
			const page = await ctx.newPage();
			const cdp = await ctx.newCDPSession(page);
			await cdp.send("Network.enable");
			await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
			await cdp.send("Performance.enable");
			if (process.env.PERF_THROTTLE === "1") {
				// "Slow 4G"-ish: 150ms RTT, 1.6Mbps down, 4x CPU
				await cdp.send("Network.emulateNetworkConditions", {
					offline: false,
					latency: 150,
					downloadThroughput: (1.6 * 1024 * 1024) / 8,
					uploadThroughput: (750 * 1024) / 8,
				});
				await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
			}
			let bytes = 0;
			let jsBytes = 0;
			let cssBytes = 0;
			let imgBytes = 0;
			let requests = 0;
			const types = new Map();
			cdp.on("Network.responseReceived", (e) => types.set(e.requestId, e.type));
			cdp.on("Network.loadingFinished", (e) => {
				requests++;
				bytes += e.encodedDataLength;
				const t = types.get(e.requestId);
				if (t === "Script") jsBytes += e.encodedDataLength;
				else if (t === "Stylesheet") cssBytes += e.encodedDataLength;
				else if (t === "Image") imgBytes += e.encodedDataLength;
			});
			await page.addInitScript(() => {
				window.__perf = { cls: 0, lcp: 0, longTasks: 0, tbt: 0 };
				new PerformanceObserver((l) => {
					for (const e of l.getEntries()) if (!e.hadRecentInput) window.__perf.cls += e.value;
				}).observe({ type: "layout-shift", buffered: true });
				new PerformanceObserver((l) => {
					for (const e of l.getEntries()) window.__perf.lcp = e.startTime;
				}).observe({ type: "largest-contentful-paint", buffered: true });
				new PerformanceObserver((l) => {
					for (const e of l.getEntries()) {
						window.__perf.longTasks++;
						window.__perf.tbt += Math.max(0, e.duration - 50);
					}
				}).observe({ type: "longtask", buffered: true });
			});
			const t0 = Date.now();
			const resp = await page.goto(base + route, { waitUntil: "load", timeout: 120000 });
			const loadWall = Date.now() - t0;
			await page.waitForLoadState("networkidle", { timeout: 60000 }).catch(() => {});
			const idleWall = Date.now() - t0;
			await page.waitForTimeout(1500);
			const web = await page.evaluate(() => {
				const nav = performance.getEntriesByType("navigation")[0];
				const fcp = performance.getEntriesByName("first-contentful-paint")[0];
				return {
					ttfb: nav.responseStart - nav.requestStart,
					dns_connect: nav.connectEnd - nav.domainLookupStart,
					html_bytes: nav.encodedBodySize,
					dcl: nav.domContentLoadedEventEnd,
					load: nav.loadEventEnd,
					fcp: fcp?.startTime ?? null,
					...window.__perf,
					dom_nodes: document.getElementsByTagName("*").length,
				};
			});
			const m = Object.fromEntries(
				(await cdp.send("Performance.getMetrics")).metrics.map((x) => [x.name, x.value]),
			);
			samples.push({
				status: resp?.status(),
				...web,
				loadWall,
				idleWall,
				requests,
				kb_total: bytes / 1024,
				kb_js: jsBytes / 1024,
				kb_css: cssBytes / 1024,
				kb_img: imgBytes / 1024,
				cpu_task_ms: m.TaskDuration * 1000,
				cpu_script_ms: m.ScriptDuration * 1000,
				cpu_layout_ms: (m.LayoutDuration + m.RecalcStyleDuration) * 1000,
				heap_mb: m.JSHeapUsedSize / 1048576,
			});
			await ctx.close();
		}
		const keys = Object.keys(samples[0]).filter((k) => typeof samples[0][k] === "number");
		results[route] = Object.fromEntries(keys.map((k) => [k, median(samples.map((s) => s[k]))]));
		results[route].status = samples[0].status;
	}
} finally {
	await browser.close();
}
const cols = [
	"status",
	"ttfb",
	"fcp",
	"lcp",
	"load",
	"idleWall",
	"cls",
	"tbt",
	"requests",
	"kb_total",
	"kb_js",
	"kb_css",
	"kb_img",
	"cpu_task_ms",
	"cpu_script_ms",
	"heap_mb",
	"dom_nodes",
];
console.log(["route", ...cols].join("\t"));
for (const [r, v] of Object.entries(results)) {
	console.log(
		[
			r,
			...cols.map((c) =>
				typeof v[c] === "number"
					? Number.isInteger(v[c])
						? v[c]
						: v[c].toFixed(c === "cls" ? 3 : 1)
					: v[c],
			),
		].join("\t"),
	);
}
if (process.env.PERF_OUT) writeFileSync(process.env.PERF_OUT, JSON.stringify(results, null, 2));
