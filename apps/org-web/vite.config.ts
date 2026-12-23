import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Must equal `WEB_ADMIN_PATH` in shared/org-server/webAdmin.ts; Vite cannot load that file from its config. */
const BASE_PATH = "/admin";
const path = (relative: string): string => new URL(relative, import.meta.url).pathname;

export default defineConfig({
  base: `${BASE_PATH}/`,
  plugins: [react()],
  // The org worker serves `dist` by URL path, so files sit under the same `/admin` prefix they are requested at.
  build: { outDir: `dist${BASE_PATH}`, emptyOutDir: true },
  resolve: {
    // Mirrors tsconfig `paths`; `zod` is pinned so files under ../../shared use this package's copy.
    alias: [
      { find: /^@\/(.*)$/, replacement: `${path("./src/")}$1` },
      { find: /^@shared\/(.*)$/, replacement: `${path("../../shared/")}$1` },
      { find: /^zod$/, replacement: path("./node_modules/zod/index.js") }
    ]
  },
  test: { environment: "node", include: ["test/**/*.test.ts"] }
});
