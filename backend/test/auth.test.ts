import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  SESSION_COOKIE,
  authenticate,
  createSession,
  createUser,
  deleteSession,
  hashPassword,
  userForToken,
  verifyPassword,
} from "../src/auth.ts";
import { sessions } from "../src/db/schema.ts";
import { InputError } from "../src/util.ts";
import { testDb } from "./helpers.ts";

const PASSWORD = "correct horse battery";
const NEW_PASSWORD = "another good password";
const NOW = new Date("2026-01-15T10:00:00Z");

function expectInputError(fn: () => unknown, message: string) {
  let error: unknown;
  try {
    fn();
  } catch (e) {
    error = e;
  }
  expect(error).toBeInstanceOf(InputError);
  expect((error as Error).message).toBe(message);
}

describe("auth", () => {
  it("hashes and verifies passwords", () => {
    const hash = hashPassword(NEW_PASSWORD);
    expect(hash.startsWith("$argon2id$v=19$m=19456,t=2,p=1$")).toBe(true);
    expect(hash).not.toBe(NEW_PASSWORD);
    expect(verifyPassword(hash, NEW_PASSWORD)).toBe(true);
    expect(verifyPassword(hash, PASSWORD)).toBe(false);
    expect(verifyPassword("not a hash", NEW_PASSWORD)).toBe(false);
  });

  it("validates new users", () => {
    const db = testDb();
    expectInputError(
      () => createUser(db, "Al", NEW_PASSWORD, "reviewer"),
      "Username must be 3-32 characters: a-z, 0-9, _ . -",
    );
    expectInputError(
      () => createUser(db, "alice", "123456789", "reviewer"),
      "Password must be at least 10 characters",
    );
    expectInputError(
      () => createUser(db, "alice", NEW_PASSWORD, "admin"),
      "Role must be reviewer or viewer",
    );
    createUser(db, "alice", NEW_PASSWORD, "reviewer");
    expectInputError(
      () => createUser(db, "alice", PASSWORD, "viewer"),
      "User alice already exists",
    );
  });

  it("authenticates", () => {
    const db = testDb();
    const user = createUser(db, "alice", NEW_PASSWORD, "reviewer");
    expect(authenticate(db, "alice", NEW_PASSWORD)).toEqual(user);
    expect(authenticate(db, "alice", PASSWORD)).toBeNull();
    expect(authenticate(db, "nobody", NEW_PASSWORD)).toBeNull();
  });

  it("round-trips a session", () => {
    const db = testDb();
    const user = createUser(db, "alice", NEW_PASSWORD, "viewer");
    const token = createSession(db, user, 30, NOW);
    expect(SESSION_COOKIE).toBe("ts_session");
    const row = db.select().from(sessions).where(eq(sessions.user_id, user.id)).get();
    expect(row?.token_hash).toBe(createHash("sha256").update(token).digest("hex"));
    expect(row?.token_hash).not.toBe(token);
    expect(userForToken(db, token, new Date(NOW.getTime() + 86_400_000))).toEqual(user);
  });

  it("expires sessions", () => {
    const db = testDb();
    const user = createUser(db, "alice", NEW_PASSWORD, "viewer");
    const token = createSession(db, user, 30, NOW);
    const later = new Date(NOW.getTime() + 31 * 86_400_000);
    expect(userForToken(db, token, later)).toBeNull();
    expect(db.select().from(sessions).where(eq(sessions.user_id, user.id)).all()).toEqual([]);
  });

  it("deletes sessions", () => {
    const db = testDb();
    const user = createUser(db, "alice", NEW_PASSWORD, "viewer");
    const token = createSession(db, user, 30, NOW);
    deleteSession(db, token);
    expect(userForToken(db, token, NOW)).toBeNull();
  });
});
