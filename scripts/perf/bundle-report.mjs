// Per-route client JS (brotli) from the React Router manifest in build/client.
// Usage: node scripts/perf/bundle-report.mjs
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync } from "node:zlib";

const client = join(process.cwd(), "build/client");
const manifestFile = readdirSync(join(client, "assets")).find((f) => /^manifest-.*\.js$/.test(f));
const src = readFileSync(join(client, "assets", manifestFile), "utf8")
	.replace(/^window\.__reactRouterManifest=/, "")
	.replace(/;\s*$/, "");
const manifest = JSON.parse(src);
const size = new Map();
const br = (file) => {
	if (!size.has(file)) size.set(file, brotliCompressSync(readFileSync(join(client, file))).length);
	return size.get(file);
};
const files = (id) => {
	const route = manifest.routes[id];
	return route ? [route.module, ...(route.imports ?? []), ...(route.css ?? [])] : [];
};
const base = new Set([
	manifest.entry.module,
	...manifest.entry.imports,
	...files("root"),
	...files("routes/layout"),
]);
const kb = (set) => ([...set].reduce((total, f) => total + br(f), 0) / 1024).toFixed(1);
console.log(`every page\t${kb(base)} KB`);
for (const id of Object.keys(manifest.routes).sort()) {
	if (id === "root" || id === "routes/layout") continue;
	console.log(`${id}\t${kb(new Set([...base, ...files(id)]))} KB`);
}
