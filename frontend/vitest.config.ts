import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: [
      "src/features/**/__tests__/**/*.test.{ts,tsx}",
      "src/app/__tests__/**/*.test.{ts,tsx}",
    ],
    restoreMocks: true,
  },
});
