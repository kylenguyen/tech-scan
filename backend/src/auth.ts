import { argon2Sync, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Db } from "./db/index.ts";
import { sessions, users, type User } from "./db/schema.ts";
import { ROLES } from "./taxonomy.ts";
import { InputError } from "./util.ts";

export const SESSION_COOKIE = "ts_session";

// OWASP minimum for argon2id: 19 MiB memory, 2 passes, 1 lane.
const MEMORY_KIB = 19456;
const PASSES = 2;
const PARALLELISM = 1;
const TAG_LENGTH = 32;
const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;

function derive(password: string, salt: Buffer, memory: number, passes: number, parallelism: number, tagLength: number) {
  return argon2Sync("argon2id", { message: password, nonce: salt, memory, passes, parallelism, tagLength });
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = derive(password, salt, MEMORY_KIB, PASSES, PARALLELISM, TAG_LENGTH);
  const b64 = (b: Buffer) => b.toString("base64").replace(/=+$/, "");
  return `$argon2id$v=19$m=${MEMORY_KIB},t=${PASSES},p=${PARALLELISM}$${b64(salt)}$${b64(hash)}`;
}

export function verifyPassword(passwordHash: string, password: string): boolean {
  const m = PHC.exec(passwordHash);
  if (!m) return false;
  const expected = Buffer.from(m[5], "base64");
  const actual = derive(password, Buffer.from(m[4], "base64"), Number(m[1]), Number(m[2]), Number(m[3]), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const DUMMY_HASH = hashPassword("dummy-password-for-timing");

const USERNAME = /^[a-z0-9_.-]{3,32}$/;

export function createUser(db: Db, username: string, password: string, role: string): User {
  if (!USERNAME.test(username)) {
    throw new InputError("Username must be 3-32 characters: a-z, 0-9, _ . -");
  }
  if (password.length < 10) {
    throw new InputError("Password must be at least 10 characters");
  }
  if (!ROLES.includes(role as (typeof ROLES)[number])) {
    throw new InputError("Role must be reviewer or viewer");
  }
  const existing = db.select().from(users).where(eq(users.username, username)).get();
  if (existing) {
    throw new InputError(`User ${username} already exists`);
  }
  return db
    .insert(users)
    .values({ username, password_hash: hashPassword(password), role })
    .returning()
    .get();
}

export function authenticate(db: Db, username: string, password: string): User | null {
  const user = db.select().from(users).where(eq(users.username, username)).get();
  if (!user) {
    verifyPassword(DUMMY_HASH, password);
    return null;
  }
  return verifyPassword(user.password_hash, password) ? user : null;
}

function tokenHash(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function createSession(db: Db, user: User, days: number, now: Date): string {
  const token = randomBytes(32).toString("base64url");
  db.insert(sessions)
    .values({
      token_hash: tokenHash(token),
      user_id: user.id,
      created_at: now,
      expires_at: new Date(now.getTime() + days * 86_400_000),
    })
    .run();
  return token;
}

export function userForToken(db: Db, token: string, now: Date): User | null {
  const session = db.select().from(sessions).where(eq(sessions.token_hash, tokenHash(token))).get();
  if (!session) return null;
  if (session.expires_at <= now) {
    db.delete(sessions).where(eq(sessions.id, session.id)).run();
    return null;
  }
  return db.select().from(users).where(eq(users.id, session.user_id)).get() ?? null;
}

export function deleteSession(db: Db, token: string): void {
  db.delete(sessions).where(eq(sessions.token_hash, tokenHash(token))).run();
}
