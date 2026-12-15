import { builtinModules } from "node:module";
import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import babel from "vite-plugin-babel";

const ReactCompilerConfig = {/* ... */};
// Babel only runs the React Compiler; Vite strips types afterwards, so Babel just
// needs to parse TS. vite-plugin-babel resolves its config once without a
// filename, so pick the parser per file here. Ids can carry a query
// (?__react-router-build-client-route), so check the path before it.
const typescriptSyntax = () => ({
	manipulateOptions(opts: { filename?: string }, parserOpts: { plugins: string[] }) {
		const path = opts.filename?.split("?", 1)[0] ?? "";
		if (path.endsWith(".tsx")) parserOpts.plugins.push("typescript", "jsx");
		else if (path.endsWith(".ts")) parserOpts.plugins.push("typescript");
	},
});
const bunExternalModules = [
	"bun",
	...builtinModules,
	...builtinModules.map((name) => `node:${name}`),
];

export default defineConfig(({ command }) => ({
	build: {
		rolldownOptions: {
			external: ["bun"],
		},
	},
	optimizeDeps: {
		exclude: bunExternalModules,
	},
	ssr: {
		external: bunExternalModules,
	},
	plugins: [
		tailwindcss(),
		reactRouter(),
		babel({
			include: /\.[jt]sx?$/,
			// app/server is never rendered by React. The OG card renderer invokes those
			// components directly, so React Compiler's useMemoCache has no dispatcher.
			exclude: [/node_modules/, /app\/server\//],
			babelConfig: {
				babelrc: false,
				configFile: false,
				plugins: [typescriptSyntax, ["babel-plugin-react-compiler", ReactCompilerConfig]],
			},
		}),
	],
	resolve: {
		tsconfigPaths: true,
		...(command === "build"
			? {
					alias: {
						"react-dom/server": "react-dom/server.node",
					},
				}
			: {}),
	},
}));
