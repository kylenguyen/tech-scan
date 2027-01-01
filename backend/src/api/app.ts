import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import cookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance } from "fastify";
import type { Settings } from "../config.ts";
import { utcnow, type Db } from "../db/index.ts";
import { HttpError, type AppContext } from "./deps.ts";
import { registerAuthRoutes } from "./routes-auth.ts";
import { registerReadRoutes } from "./routes-read.ts";
import { registerReviewRoutes } from "./routes-review.ts";
import { registerScanRoutes } from "./routes-scan.ts";

export async function createApp(settings: Settings, db: Db, nowFn: () => Date = utcnow): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(cookie);

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) {
      reply.code(err.status).send({ detail: err.message });
      return;
    }
    const statusCode = err instanceof Error ? (err as { statusCode?: unknown }).statusCode : undefined;
    if (err instanceof Error && typeof statusCode === "number" && statusCode < 500) {
      reply.code(statusCode).send({ detail: err.message });
      return;
    }
    console.error(err);
    reply.code(500).send({ detail: "Internal Server Error" });
  });

  const ctx: AppContext = { settings, db, nowFn };
  registerAuthRoutes(app, ctx);
  registerReadRoutes(app, ctx);
  registerReviewRoutes(app, ctx);
  registerScanRoutes(app, ctx);

  const staticDir = settings.staticDir;
  const hasStatic = staticDir !== null && existsSync(join(staticDir, "index.html"));
  if (staticDir !== null && hasStatic) {
    await app.register(fastifyStatic, { root: resolve(staticDir), wildcard: false });
  }

  app.setNotFoundHandler((req, reply) => {
    const path = req.url.split("?")[0];
    if (path === "/api" || path.startsWith("/api/") || req.method !== "GET") {
      return reply.code(404).send({ detail: "Not Found" });
    }
    if (hasStatic) return reply.sendFile("index.html");
    return reply.code(404).send({ detail: "Not Found" });
  });

  return app;
}
