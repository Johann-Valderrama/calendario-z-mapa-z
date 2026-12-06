import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const kitComun = fileURLToPath(new URL("../../kit-comun", import.meta.url));

export default defineConfig({
  resolve: { alias: { "@kit-comun": kitComun } },
  test: {
    include: ["src/**/*.test.ts", "../../kit-comun/**/*.test.ts"],
    environment: "node",
    testTimeout: 60000,
  },
});
