import { execFileSync } from "node:child_process";
import { rmSync } from "node:fs";
import { TEST_DATABASE_URL, TEST_DB_PATH } from "./test-db";

/**
 * Build the test schema once per run, from a guaranteed-clean slate even if a
 * previous run crashed mid-test.
 *
 * The database file is removed directly rather than via `prisma db push
 * --force-reset`: dropping a throwaway, gitignored file is unambiguous, and
 * `migrate deploy` on the empty path also verifies that the committed migrations
 * actually apply — which `db push` would silently bypass.
 */
export default function setup(): void {
  for (const suffix of ["", "-journal", "-wal", "-shm"]) {
    rmSync(`${TEST_DB_PATH}${suffix}`, { force: true });
  }

  execFileSync("npx", ["prisma", "migrate", "deploy"], {
    stdio: "pipe",
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}
