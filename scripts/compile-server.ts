const outfile = "dist/server";

const result = await Bun.build({
	entrypoints: ["./server.ts"],
	target: "bun",
	compile: { outfile, aot: true },
});

if (!result.success) {
	for (const log of result.logs) console.error(log);
	throw new Error("Compiling server.ts failed");
}

console.log(`Compiled ${outfile}`);

export {};
