import { and, asc, desc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { askModel } from "./ask.ts";
import type { Db } from "./db/index.ts";
import { publications, technologies } from "./db/schema.ts";
import { loadPrompt, type LLMClient } from "./llm.ts";

const MAX_LABELS = 30;

const Reply = z.object({ technologies: z.array(z.unknown()) });

const Entry = z.object({
  id: z.number(),
  description: z.string(),
  msf_link: z.enum(["direct", "possible", "none"]),
});

function latestFinding(db: Db, technologyId: number): string {
  const row = db
    .select({ whats_new: publications.whats_new })
    .from(publications)
    .where(and(eq(publications.technology_id, technologyId), eq(publications.check_passed, true)))
    .orderBy(desc(publications.checked_at), desc(publications.id))
    .limit(1)
    .get();
  return row?.whats_new ?? "";
}

/** Returns how many technologies were labelled. Throws ModelError when the model gave no usable reply. */
export async function labelTechnologies(db: Db, llm: LLMClient): Promise<number> {
  const rows = db
    .select()
    .from(technologies)
    .where(
      and(
        eq(technologies.enabled, true),
        or(isNull(technologies.description), isNull(technologies.msf_link)),
      ),
    )
    .orderBy(asc(technologies.id))
    .limit(MAX_LABELS)
    .all();
  if (rows.length === 0) return 0;

  const user = JSON.stringify(
    rows.map((row) => ({
      id: row.id,
      name: row.name,
      finding: latestFinding(db, row.id),
    })),
  );

  const entries = await askModel(db, llm, {
    purpose: "label",
    prompt: "label_v1",
    system: loadPrompt("label_v1"),
    user,
    parse: (data) => Reply.parse(data).technologies,
  });

  const sent = new Set(rows.map((row) => row.id));
  let labelled = 0;
  for (const entry of entries) {
    const result = Entry.safeParse(entry);
    if (!result.success) continue;
    const { id, description, msf_link } = result.data;
    if (!sent.has(id) || description.trim() === "") continue;
    db.update(technologies)
      .set({ description, msf_link })
      .where(eq(technologies.id, id))
      .run();
    labelled += 1;
  }
  return labelled;
}
