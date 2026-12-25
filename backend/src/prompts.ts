import { loadPrompt } from "./llm.ts";
import { PROBLEMS, PROBLEM_NOTES, TECH_AREAS, TECH_AREA_NOTES, type Problem, type TechArea } from "./taxonomy.ts";

function bullets<K extends string>(names: Record<K, string>, notes: Record<K, string>, indent = ""): string {
  return (Object.keys(names) as K[]).map((code) => `${indent}- ${code}: ${names[code]} (${notes[code]})`).join("\n");
}

/** A prompt file with {{problems}} and {{tech_areas}} filled in from the taxonomy, so the lists live in one place. */
export function renderPrompt(name: string): string {
  return loadPrompt(name)
    .replace("{{problems}}", bullets<Problem>(PROBLEMS, PROBLEM_NOTES))
    .replace("{{tech_areas}}", bullets<TechArea>(TECH_AREAS, TECH_AREA_NOTES, "    "));
}
