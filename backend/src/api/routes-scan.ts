import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { currentUser, parseOr422, type AppContext } from "./deps.ts";
import { getTechnology, getWeeklyList, listSources, listTechnologies } from "./scan-views.ts";

const ListQuerySchema = z.object({
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export function registerScanRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { db, nowFn } = ctx;

  app.get("/api/list", async (req) => {
    currentUser(ctx, req);
    const query = parseOr422(ListQuerySchema, req.query);
    return getWeeklyList(db, nowFn(), query.week ?? null, ctx.settings.timezone);
  });

  app.get("/api/technologies", async (req) => {
    currentUser(ctx, req);
    return { technologies: listTechnologies(db, nowFn()) };
  });

  app.get<{ Params: { id: string } }>("/api/technologies/:id", async (req) => {
    currentUser(ctx, req);
    return getTechnology(db, Number(req.params.id), nowFn());
  });

  app.get("/api/sources", async (req) => {
    currentUser(ctx, req);
    return { sources: listSources(db, nowFn()) };
  });
}
