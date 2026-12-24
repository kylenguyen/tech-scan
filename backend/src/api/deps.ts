import type { FastifyRequest } from "fastify";
import type { z } from "zod";
import { SESSION_COOKIE, userForToken } from "../auth.ts";
import type { Settings } from "../config.ts";
import type { Db } from "../db/index.ts";
import type { User } from "../db/schema.ts";

export type AppContext = { settings: Settings; db: Db; nowFn: () => Date };

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "HttpError";
  }
}

export function currentUser(ctx: AppContext, req: FastifyRequest): User {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) throw new HttpError(401, "Not signed in");
  const user = userForToken(ctx.db, token, ctx.nowFn());
  if (!user) throw new HttpError(401, "Not signed in");
  return user;
}

export function requireReviewer(ctx: AppContext, req: FastifyRequest): User {
  const user = currentUser(ctx, req);
  if (user.role !== "reviewer") throw new HttpError(403, "Reviewer role required");
  return user;
}

export function parseOr422<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issues = result.error.issues.map((issue) => {
    const path = issue.path.join(".");
    return path ? `${path}: ${issue.message}` : issue.message;
  });
  throw new HttpError(422, issues.join("; "));
}
