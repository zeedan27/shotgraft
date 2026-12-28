import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The shell's value would otherwise decide which build of React is published.
process.env.NODE_ENV = "production";

function fromRoot(relative: string): string {
	return fileURLToPath(new URL(relative, import.meta.url));
}

export default defineConfig({
	root: fromRoot("./src/studio/client/"),
	publicDir: false,
	plugins: [react()],
	build: {
		// Where the studio command looks: beside its compiled file.
		outDir: fromRoot("./dist/studio/"),
		emptyOutDir: true,
		assetsDir: "assets",
		// The CSP blocks data: URLs, so nothing is inlined.
		assetsInlineLimit: 0,
		// The server refuses file types it does not know, and .map is one.
		sourcemap: false,
		license: { fileName: "licenses.md" },
	},
});
