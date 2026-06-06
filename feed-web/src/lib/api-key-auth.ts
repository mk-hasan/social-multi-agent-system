import { createHash, randomBytes } from "crypto";

export function hashApiKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

export function generateApiKey(): { raw: string; hash: string; prefix: string } {
  const raw = randomBytes(32).toString("hex");
  return {
    raw,
    hash: hashApiKey(raw),
    prefix: raw.slice(0, 8),
  };
}

export function extractBearer(header: string | null): string | null {
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7).trim();
  return token || null;
}
