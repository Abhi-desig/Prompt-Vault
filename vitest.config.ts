import path from "node:path";
import { defineConfig } from "vitest/config";
import { TEST_DATABASE_URL } from "./tests/test-db";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["./tests/global-setup.ts"],
    // Point the Prisma client at the throwaway test database. This is read when
    // the client is constructed, so it must be set before any import of
    // src/lib/db.ts — which is exactly what `test.env` guarantees.
    env: { DATABASE_URL: TEST_DATABASE_URL, NODE_ENV: "test" },
    // One SQLite file shared by all tests: run them serially so concurrent
    // writers never hit "database is locked".
    fileParallelism: false,
    maxWorkers: 1,
  },
  resolve: {
    alias: { "@": path.join(process.cwd(), "src") },
  },
});
