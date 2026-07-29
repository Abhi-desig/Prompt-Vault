import { prisma } from "@/lib/db";
import { createPrompt } from "@/lib/prompts";
import type { CreatePromptRequest } from "@/lib/validation";

/**
 * Empty every table between tests. Order matters: the Prompt -> current version
 * foreign key has to be released before versions can be deleted.
 */
export async function resetDatabase(): Promise<void> {
  await prisma.promptVersionTag.deleteMany();
  await prisma.prompt.updateMany({ data: { currentVersionId: null } });
  await prisma.promptVersion.deleteMany();
  await prisma.prompt.deleteMany();
  await prisma.tag.deleteMany();
}

/** Create a prompt with sensible defaults; override only what a test cares about. */
export function makePrompt(overrides: Partial<CreatePromptRequest> = {}) {
  const input: CreatePromptRequest = {
    title: "Cinematic drone shot",
    body: "A slow aerial push over a fog-covered pine forest at dawn.",
    model: "veo",
    tags: ["video"],
    note: null,
    ...overrides,
  };
  return createPrompt(input);
}
