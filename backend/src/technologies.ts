import { asc, eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { technologies, type Technology } from "./db/schema.ts";
import { technologyKey } from "./util.ts";

/** The technology with this name's technologyKey, switched on or off, or undefined. */
export function findTechnology(db: Db, name: string): Technology | undefined {
  return db
    .select()
    .from(technologies)
    .where(eq(technologies.name_key, technologyKey(name)))
    .get();
}

/** The prompt text with {{technologies}} replaced by every technology followed: "A"; "B"; "C", ordered by name. */
export function promptWithTechnologies(db: Db, prompt: string): string {
  const names = db
    .select({ name: technologies.name })
    .from(technologies)
    .where(eq(technologies.enabled, true))
    .orderBy(asc(technologies.name))
    .all()
    .map((row) => `"${row.name}"`);
  return prompt.replace("{{technologies}}", names.join("; "));
}
