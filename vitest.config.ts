import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  resolve: {
    alias: {
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@": path.resolve(import.meta.dirname, "client", "src"),
    },
  },
  test: {
    globals: true,
    environment: "node",
    include: ["server/**/*.{test,spec}.ts", "shared/**/*.{test,spec}.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "html"],
      include: ["server/**/*.ts"],
      exclude: [
        "server/**/__tests__/**",
        "server/**/*.{test,spec}.ts",
        "server/index.ts",
        "server/vite.ts",
        "server/migrate.js",
      ],
    },
  },
});
