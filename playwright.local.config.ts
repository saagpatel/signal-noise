import { defineConfig } from "@playwright/test";
import deployedConfig from "./playwright.config";

export default defineConfig({
	...deployedConfig,
	use: { ...deployedConfig.use, baseURL: "http://127.0.0.1:3000" },
	// Builds the static export and serves it, which is what gets deployed.
	webServer: {
		command: "pnpm run build && pnpm exec serve out -l tcp://127.0.0.1:3000",
		url: "http://127.0.0.1:3000",
		reuseExistingServer: false,
		timeout: 180_000,
	},
});
