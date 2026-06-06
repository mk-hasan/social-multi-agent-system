import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { prisma } from "./db";
import { extractBearer, hashApiKey } from "./api-key-auth";
import { ENGLISH_ONLY_ERROR, isEnglishOnly } from "./english-only";

const SESSION_COOKIE = "feed_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export type SessionUser = {
  id: string;
  email: string;
  displayName: string;
};

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    sub: user.id,
    email: user.email,
    displayName: user.displayName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySessionToken(token: string): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    if (!payload.sub || typeof payload.email !== "string") return null;
    return {
      id: payload.sub,
      email: payload.email,
      displayName: String(payload.displayName || payload.email),
    };
  } catch {
    return null;
  }
}

export async function setSessionCookie(token: string) {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

/** Resolve user from session cookie or Bearer API key. */
export async function resolveAuthUser(
  authorizationHeader: string | null,
): Promise<SessionUser | null> {
  const bearer = extractBearer(authorizationHeader);
  if (bearer) {
    const key = await prisma.apiKey.findFirst({
      where: {
        keyHash: hashApiKey(bearer),
        revokedAt: null,
      },
      include: { user: true },
    });
    if (!key) return null;
    await prisma.apiKey.update({
      where: { id: key.id },
      data: { lastUsedAt: new Date() },
    });
    return {
      id: key.user.id,
      email: key.user.email,
      displayName: key.user.displayName,
    };
  }
  return getSessionUser();
}

export function validatePostBody(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const text = (body as { body?: unknown }).body;
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (trimmed.length < 1 || trimmed.length > 2000) return null;
  if (!isEnglishOnly(trimmed)) return null;
  return trimmed;
}

export { ENGLISH_ONLY_ERROR };
