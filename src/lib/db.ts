import { PrismaClient } from "@prisma/client";

// Next's dev server hot-reloads modules on every edit. Without stashing the
// client on globalThis, each reload would construct a new PrismaClient and open
// a new connection pool until SQLite starts refusing them.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Every row belongs to this owner until real authentication is added. */
export const OWNER_ID = "local";
