import crypto from "node:crypto";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./mongo";
import { SESSION_COOKIE, SESSION_DAYS } from "./constants";
import type { SessionUser } from "./types";

/** Public, safe shape of a user document (never includes the password hash). */
export function toSessionUser(u: Record<string, unknown>): SessionUser {
  const a = u.address && typeof u.address === "object" ? (u.address as Record<string, unknown>) : null;
  return {
    id: String(u._id),
    email: String(u.email),
    name: String(u.name || ""),
    role: u.role === "admin" ? "admin" : "customer",
    ...(u.username ? { username: String(u.username) } : {}),
    ...(u.createdAt instanceof Date ? { createdAt: u.createdAt.toISOString() } : {}),
    hasPassword: Boolean(u.passwordHash),
    ...(a
      ? {
          address: {
            fullName: String(a.fullName || ""),
            phone: String(a.phone || ""),
            city: String(a.city || ""),
            address: String(a.address || ""),
            postalCode: String(a.postalCode || ""),
          },
        }
      : {}),
  };
}

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 16) {
    throw new Error("AUTH_SECRET is not configured on the server.");
  }
  return s;
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

function sign(data: string): string {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createSessionToken(userId: string): string {
  const payload = b64url(JSON.stringify({ uid: userId, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return `${payload}.${sign(payload)}`;
}

function verifySessionToken(token: string): string | null {
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (typeof data.uid !== "string" || typeof data.exp !== "number") return null;
    if (Date.now() > data.exp) return null;
    return data.uid;
  } catch {
    return null;
  }
}

export async function setSessionCookie(userId: string): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
}

/** Reads the session cookie and loads the user from the database. Role always comes from the DB. */
export async function getCurrentUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const token = store.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const uid = verifySessionToken(token);
    if (!uid || !ObjectId.isValid(uid)) return null;
    const db = await getDb();
    const user = await db.collection("users").findOne({ _id: new ObjectId(uid) });
    if (!user) return null;
    return toSessionUser(user);
  } catch {
    return null;
  }
}

export async function hashPassword(password: string): Promise<string> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  const bcrypt = await import("bcryptjs");
  return bcrypt.compare(password, hash);
}

export function isValidEmail(email: string): boolean {
  return /^\S+@\S+\.\S+$/.test(email) && email.length <= 120;
}
