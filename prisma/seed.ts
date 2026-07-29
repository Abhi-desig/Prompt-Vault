/**
 * Seed data.
 *
 * Deliberately not just a list of prompts: several entries are edited two or
 * three times, and one is restored to an earlier draft. Without real histories
 * the history and diff screens have nothing to show on a fresh clone, which is
 * exactly the part of the app worth looking at first.
 *
 * The seed goes through the service layer rather than raw inserts, so it
 * exercises the same versioning path the app uses — and would fail loudly if
 * that path ever broke.
 */

import { prisma } from "../src/lib/db";
import { createPrompt, restoreVersion, updatePrompt } from "../src/lib/prompts";
import type { CreatePromptRequest, UpdatePromptRequest } from "../src/lib/validation";

interface SeedPrompt {
  create: CreatePromptRequest;
  /** Applied in order, each producing a new version. */
  edits?: UpdatePromptRequest[];
  /** Restore this version number after the edits, appending it as a new one. */
  restoreTo?: number;
  favorite?: boolean;
  trash?: boolean;
}

const SEED: SeedPrompt[] = [
  {
    favorite: true,
    create: {
      title: "Code review — correctness first",
      model: "claude",
      tags: ["coding", "review"],
      note: null,
      body: `Review this diff. Focus on correctness before style.

For each issue, give me:
- the file and line
- what breaks, with a concrete failing input
- the smallest fix

Skip anything a linter would catch. If the diff is fine, say so plainly instead of inventing nits.`,
    },
    edits: [
      {
        note: "ask for a failing input, not just a description",
        body: `Review this diff. Focus on correctness before style.

For each issue, give me:
- the file and line
- what breaks, with a concrete failing input and the wrong output it produces
- the smallest fix that does not change unrelated behavior

Skip anything a linter would catch. If the diff is fine, say so plainly instead of inventing nits.`,
      },
      {
        note: "cap the output so it stays scannable",
        body: `Review this diff. Focus on correctness before style.

For each issue, give me:
- the file and line
- what breaks, with a concrete failing input and the wrong output it produces
- the smallest fix that does not change unrelated behavior

Rank issues most severe first and stop at five. Skip anything a linter would catch. If the diff is fine, say so plainly instead of inventing nits.`,
      },
    ],
  },
  {
    favorite: true,
    create: {
      title: "Aerial drone reveal over pine forest",
      model: "veo",
      tags: ["video", "cinematic", "nature"],
      note: null,
      body: `A slow aerial push over a fog-covered pine forest at first light.

Camera: drone, 35mm equivalent, gentle forward dolly, no yaw.
Light: low sun raking through mist, long shadows between the trunks.
Grade: cool shadows, warm highlights, gentle film halation.
Duration: 8 seconds, no cuts.`,
    },
    edits: [
      {
        note: "add the ridgeline so the shot has somewhere to land",
        body: `A slow aerial push over a fog-covered pine forest at first light, cresting a ridgeline in the final two seconds to reveal a valley below.

Camera: drone, 35mm equivalent, gentle forward dolly, no yaw.
Light: low sun raking through mist, long shadows between the trunks.
Grade: cool shadows, warm highlights, gentle film halation.
Duration: 8 seconds, no cuts.`,
      },
      {
        note: "tried a handheld feel — too busy for the subject",
        body: `A handheld push through a fog-covered pine forest at first light.

Camera: shoulder-mounted, 24mm, visible micro-shake, quick reframes.
Light: low sun raking through mist.
Grade: high contrast, crushed blacks.
Duration: 8 seconds, two cuts.`,
      },
    ],
    // The handheld experiment did not work; go back to the crane-like version.
    restoreTo: 2,
  },
  {
    create: {
      title: "Commit message from a diff",
      model: "gpt",
      tags: ["coding", "git"],
      note: null,
      body: `Write a commit message for this diff.

Subject line: imperative mood, under 60 characters, no trailing period.
Body: wrap at 72 characters, explain why the change was made, not what the diff already shows.
Omit the body entirely for a one-line mechanical change.`,
    },
    edits: [
      {
        note: "stop it inventing motivation it cannot know",
        body: `Write a commit message for this diff.

Subject line: imperative mood, under 60 characters, no trailing period.
Body: wrap at 72 characters, explain why the change was made, not what the diff already shows.
Omit the body entirely for a one-line mechanical change.

If the reason for the change is not visible in the diff, leave it out rather than guessing at it.`,
      },
    ],
  },
  {
    create: {
      title: "Isometric product illustration",
      model: "midjourney",
      tags: ["image", "illustration", "product"],
      note: null,
      body: `Isometric illustration of a compact desk setup: mechanical keyboard, single monitor, small potted plant.

Style: flat vector with subtle paper grain, two-point light source.
Palette: warm neutrals with one saturated accent.
Background: soft off-white, generous negative space.
No text, no logos, no people. --ar 4:5 --style raw`,
    },
  },
  {
    create: {
      title: "Explain a stack trace to a junior dev",
      model: "claude",
      tags: ["coding", "teaching", "debugging"],
      note: null,
      body: `Here is a stack trace. Explain it to someone in their first year of writing code.

Walk through it in this order:
1. The one line that actually caused the failure, and why.
2. Which frames are my code and which are library internals.
3. The two most likely root causes, most likely first.
4. What to check or print next.

Do not paste the trace back to me. Do not suggest a fix until you have named the cause.`,
    },
    edits: [
      {
        note: "reading order matters more than I expected",
        body: `Here is a stack trace. Explain it to someone in their first year of writing code.

Start by telling me which end to read from and why.

Then walk through it in this order:
1. The one line that actually caused the failure, and why.
2. Which frames are my code and which are library internals.
3. The two most likely root causes, most likely first.
4. What to check or print next.

Do not paste the trace back to me. Do not suggest a fix until you have named the cause.`,
      },
    ],
  },
  {
    create: {
      title: "Product launch thread",
      model: "gemini",
      tags: ["writing", "marketing", "social"],
      note: null,
      body: `Write a six-post thread announcing a developer tool.

Post 1 states the problem in one sentence, from the reader's point of view.
Posts 2–5 each show one concrete thing the tool does, with a specific before/after.
Post 6 is the call to action.

No hype adjectives, no emoji, no "game changer". Assume the reader is a skeptical engineer.`,
    },
    edits: [
      {
        note: "shorter, and give it a number to open on",
        body: `Write a five-post thread announcing a developer tool.

Post 1 states the problem in one sentence, from the reader's point of view, and includes one real number.
Posts 2–4 each show one concrete thing the tool does, with a specific before/after.
Post 5 is the call to action.

No hype adjectives, no emoji, no "game changer". Assume the reader is a skeptical engineer.`,
      },
    ],
  },
  {
    create: {
      title: "SQL query explainer",
      model: "claude",
      tags: ["coding", "sql", "teaching"],
      note: null,
      body: `Explain what this SQL query does.

Give me:
- one sentence on the question it answers
- the join order and why it is that way
- any row that would be silently dropped by an inner join
- what I should index if this is slow

Then rewrite it as clearly as you can without changing its results.`,
    },
  },
  {
    create: {
      title: "Slow-motion coffee pour",
      model: "sora",
      tags: ["video", "product", "food"],
      note: null,
      body: `Extreme close-up, slow motion: espresso pouring into a clear glass over ice.

Camera: macro, locked off, shallow depth of field.
Motion: 120fps feel, crema blooming and folding as it hits the ice.
Light: single soft window source from the left, deep falloff to the right.
Duration: 5 seconds, no cuts.`,
    },
    edits: [
      {
        note: "backlight reads better through the glass",
        body: `Extreme close-up, slow motion: espresso pouring into a clear glass over ice.

Camera: macro, locked off, shallow depth of field.
Motion: 120fps feel, crema blooming and folding as it hits the ice.
Light: hard backlight through the glass, rim-lighting the ice, background falling to near black.
Duration: 5 seconds, no cuts.`,
      },
    ],
  },
  {
    create: {
      title: "Refactor without changing behavior",
      model: "claude",
      tags: ["coding", "refactoring"],
      note: null,
      body: `Refactor this function for readability. Behavior must not change.

Rules:
- no new dependencies
- no renamed public functions or exported symbols
- match the naming and comment style already in the file

Show the diff, then list anything you deliberately left alone and why.`,
    },
  },
  {
    create: {
      title: "Lo-fi study beat",
      model: "suno",
      tags: ["audio", "music"],
      note: null,
      body: `Instrumental lo-fi hip hop, 72 BPM, warm tape saturation.

Dusty Rhodes chords, brushed drums low in the mix, upright bass walking under it.
Vinyl crackle throughout, no vocals, no melody hooks that pull attention.
Should sit under a conversation without being noticed.`,
    },
  },
  {
    create: {
      title: "Turn meeting notes into decisions",
      model: "gpt",
      tags: ["writing", "productivity"],
      note: null,
      body: `Turn these raw meeting notes into a decision log.

For each decision: what was decided, who owns it, and the date it was made.
List open questions separately, each with the person who needs to answer it.
Anything that was discussed but not decided goes under "discussed, no decision".

Do not invent owners or dates that are not in the notes.`,
    },
    edits: [
      {
        note: "mark reversibility — it changes how hard to push back",
        body: `Turn these raw meeting notes into a decision log.

For each decision: what was decided, who owns it, the date it was made, and whether it is easily reversible.
List open questions separately, each with the person who needs to answer it.
Anything that was discussed but not decided goes under "discussed, no decision".

Do not invent owners or dates that are not in the notes.`,
      },
    ],
  },
  {
    trash: true,
    create: {
      title: "Old newsletter intro (superseded)",
      model: "gpt",
      tags: ["writing", "marketing"],
      note: null,
      body: `Write a warm two-paragraph intro for this week's newsletter.

Open with a specific detail, not a greeting. End on the single thing the reader should take away.`,
    },
    edits: [
      {
        note: "tightened to one paragraph",
        body: `Write a warm one-paragraph intro for this week's newsletter.

Open with a specific detail, not a greeting. End on the single thing the reader should take away.`,
      },
    ],
  },
];

async function main() {
  const existing = await prisma.prompt.count();
  if (existing > 0) {
    console.log(
      `Database already has ${existing} prompt(s) — leaving it alone.\n` +
        "Run `npm run db:reset` to start from a clean seed."
    );
    return;
  }

  let versionCount = 0;

  for (const entry of SEED) {
    const detail = await createPrompt(entry.create);
    versionCount += 1;

    for (const edit of entry.edits ?? []) {
      const result = await updatePrompt(detail.id, edit);
      if (result.createdVersion) versionCount += 1;
    }

    if (entry.restoreTo !== undefined) {
      const result = await restoreVersion(detail.id, entry.restoreTo);
      if (result.createdVersion) versionCount += 1;
    }

    if (entry.favorite) {
      await prisma.prompt.update({
        where: { id: detail.id },
        data: { isFavorite: true },
      });
    }

    if (entry.trash) {
      await prisma.prompt.update({
        where: { id: detail.id },
        data: { deletedAt: new Date() },
      });
    }
  }

  const tagCount = await prisma.tag.count();
  console.log(
    `Seeded ${SEED.length} prompts, ${versionCount} versions, ${tagCount} tags.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
