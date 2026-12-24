import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { createApp } from "../src/api/app.ts";
import { requireReviewer } from "../src/api/deps.ts";
import { createUser } from "../src/auth.ts";
import type { Settings } from "../src/config.ts";
import type { Db } from "../src/db/index.ts";
import { sessions } from "../src/db/schema.ts";
import { tempDir, testDb, testSettings } from "./helpers.ts";

const PASSWORD = "correct horse battery";
const NOW = new Date("2026-01-15T10:00:00Z");

describe("api auth", () => {
  let db: Db;
  let settings: Settings;
  let now: Date;
  let app: FastifyInstance;

  beforeEach(async () => {
    db = testDb();
    settings = testSettings();
    now = new Date(NOW.getTime());
    createUser(db, "kyle", PASSWORD, "reviewer");
    createUser(db, "vera", PASSWORD, "viewer");
    app = await createApp(settings, db, () => now);
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(username: string, password = PASSWORD) {
    return app.inject({ method: "POST", url: "/api/auth/login", payload: { username, password } });
  }

  it("signs in and sets the cookie", async () => {
    const res = await login("kyle");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: 1, username: "kyle", role: "reviewer" });
    const cookie = res.headers["set-cookie"];
    const header = Array.isArray(cookie) ? cookie.join("\n") : String(cookie);
    expect(header).toContain("ts_session=");
    expect(header).toContain("HttpOnly");
    expect(header).toContain("SameSite=Lax");
    expect(header).toContain("Max-Age=2592000");
    expect(header).toContain("Path=/");
    expect(header).not.toContain("Secure");
  });

  it("rejects a wrong password", async () => {
    const res = await login("kyle", "wrong password");
    expect(res.statusCode).toBe(401);
    expect(res.json()).toEqual({ detail: "Invalid username or password" });
  });

  it("rejects a malformed login", async () => {
    const res = await app.inject({ method: "POST", url: "/api/auth/login", payload: { username: 1 } });
    expect(res.statusCode).toBe(422);
    expect(typeof res.json().detail).toBe("string");
  });

  it("requires a session for me", async () => {
    const anonymous = await app.inject({ method: "GET", url: "/api/auth/me" });
    expect(anonymous.statusCode).toBe(401);
    expect(anonymous.json()).toEqual({ detail: "Not signed in" });

    const res = await login("kyle");
    const token = res.cookies.find((c) => c.name === "ts_session")!.value;
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies: { ts_session: token } });
    expect(me.statusCode).toBe(200);
    expect(me.json().username).toBe("kyle");
  });

  it("signs out", async () => {
    const res = await login("kyle");
    const token = res.cookies.find((c) => c.name === "ts_session")!.value;
    expect(db.select().from(sessions).all()).toHaveLength(1);

    const out = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      cookies: { ts_session: token },
    });
    expect(out.statusCode).toBe(204);
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies: { ts_session: token } });
    expect(me.statusCode).toBe(401);
    expect(db.select().from(sessions).all()).toHaveLength(0);
  });

  it("expires sessions", async () => {
    const res = await login("kyle");
    const token = res.cookies.find((c) => c.name === "ts_session")!.value;
    now = new Date(NOW.getTime() + 31 * 86_400_000);
    const me = await app.inject({ method: "GET", url: "/api/auth/me", cookies: { ts_session: token } });
    expect(me.statusCode).toBe(401);
  });

  it("requires a reviewer", async () => {
    const ctx = { settings, db, nowFn: () => now };
    app.get("/api/test-reviewer", async (req) => {
      requireReviewer(ctx, req);
      return { ok: true };
    });

    const viewerLogin = await login("vera");
    const viewerToken = viewerLogin.cookies.find((c) => c.name === "ts_session")!.value;
    const denied = await app.inject({
      method: "GET",
      url: "/api/test-reviewer",
      cookies: { ts_session: viewerToken },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json()).toEqual({ detail: "Reviewer role required" });

    const reviewerLogin = await login("kyle");
    const reviewerToken = reviewerLogin.cookies.find((c) => c.name === "ts_session")!.value;
    const allowed = await app.inject({
      method: "GET",
      url: "/api/test-reviewer",
      cookies: { ts_session: reviewerToken },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json()).toEqual({ ok: true });
  });
});

describe("api static serving", () => {
  it("serves the dashboard", async () => {
    const dir = tempDir();
    mkdirSync(join(dir, "assets"), { recursive: true });
    const html = "<!doctype html><html><body><div id=\"root\"></div></body></html>";
    writeFileSync(join(dir, "index.html"), html);
    writeFileSync(join(dir, "assets", "app.js"), "console.log('app');");

    const app = await createApp(testSettings({ staticDir: dir }), testDb(), () => NOW);
    try {
      const root = await app.inject({ method: "GET", url: "/" });
      expect(root.statusCode).toBe(200);
      expect(root.body).toBe(html);

      const library = await app.inject({ method: "GET", url: "/library" });
      expect(library.statusCode).toBe(200);
      expect(library.body).toBe(html);

      const asset = await app.inject({ method: "GET", url: "/assets/app.js" });
      expect(asset.statusCode).toBe(200);
      expect(asset.body).toBe("console.log('app');");

      const missing = await app.inject({ method: "GET", url: "/api/nope" });
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toEqual({ detail: "Not Found" });

      const traversal = await app.inject({ method: "GET", url: "/..%2f..%2fetc%2fpasswd" });
      expect(traversal.statusCode).toBe(200);
      expect(traversal.body).toBe(html);
    } finally {
      await app.close();
    }
  });

  it("serves no dashboard without a static dir", async () => {
    const app = await createApp(testSettings({ staticDir: null }), testDb(), () => NOW);
    try {
      const res = await app.inject({ method: "GET", url: "/" });
      expect(res.statusCode).toBe(404);
      expect(res.json()).toEqual({ detail: "Not Found" });
    } finally {
      await app.close();
    }
  });
});
