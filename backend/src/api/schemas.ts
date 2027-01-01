import { z } from "zod";

export const LoginRequestSchema = z.object({ username: z.string(), password: z.string() });

export type Me = { id: number; username: string; role: "reviewer" | "viewer" };

export function iso(d: Date | null): string | null {
  return d === null ? null : d.toISOString().replace(/\.\d{3}Z$/, "Z");
}
