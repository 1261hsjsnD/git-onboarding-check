import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname
    }
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "html"],
      include: [
        "src/lib/advice/dashscope.ts",
        "src/lib/analyzers/**/*.ts",
        "src/lib/archive/**/*.ts",
        "src/lib/scoring/**/*.ts",
        "src/lib/security/repository-url.ts",
        "src/lib/security/redact.ts"
      ],
      thresholds: {
        lines: 80,
        functions: 80,
        statements: 80,
        branches: 75
      }
    }
  }
});
