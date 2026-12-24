import type { FastifyInstance } from "fastify";
import { SESSION_COOKIE, authenticate, createSession, deleteSession } from "../auth.ts";
import type { Me } from "./schemas.ts";
import { LoginRequestSchema } from "./schemas.ts";
import { HttpError, currentUser, parseOr422, type AppContext } from "./deps.ts";

function me(user: { id: number; username: string; role: string }): Me {
  return { id: user.id, username: user.username, role: user.role as Me["role"] };
}

export function registerAuthRoutes(app: FastifyInstance, ctx: AppContext): void {
  const { settings, db, nowFn } = ctx;

  app.post("/api/auth/login", async (req, reply) => {
    const body = parseOr422(LoginRequestSchema, req.body);
    const user = authenticate(db, body.username, body.password);
    if (!user) throw new HttpError(401, "Invalid username or password");
    const token = createSession(db, user, settings.sessionDays, nowFn());
    reply.setCookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: settings.sessionDays * 86400,
      secure: settings.cookieSecure,
    });
    return me(user);
  });

  app.post("/api/auth/logout", async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) deleteSession(db, token);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
    return reply.code(204).send();
  });

  app.get("/api/auth/me", async (req) => me(currentUser(ctx, req)));
}
