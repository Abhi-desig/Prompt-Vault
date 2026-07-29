import path from "node:path";

/**
 * Tests run against their own SQLite file, never `prisma/dev.db`. The path is
 * absolute so the Prisma CLI (which resolves relative paths against the schema
 * directory) and the Prisma client agree on the same file.
 *
 * Imported by both `vitest.config.ts` and `tests/global-setup.ts`, which run in
 * separate processes and must not disagree.
 */
export const TEST_DB_PATH = path.join(process.cwd(), "prisma", "test.db");

export const TEST_DATABASE_URL = `file:${TEST_DB_PATH}`;
