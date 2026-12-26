import crypto from "node:crypto";

function encryptionKey(): Buffer {
  const hex = process.env.SHOPLINE_ENCRYPTION_KEY?.trim();
  if (!hex || hex.length < 64) {
    throw new Error("SHOPLINE_ENCRYPTION_KEY is not configured (needs 32-byte hex).");
  }
  return Buffer.from(hex.slice(0, 64), "hex");
}

/** AES-256-GCM encrypt a secret for storage in Postgres. */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptSecret(payload: string | null | undefined): string | null {
  if (!payload) return null;
  try {
    const buf = Buffer.from(payload, "base64");
    if (buf.length < 29) return null;
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch (err) {
    console.error("[crypto] failed to decrypt secret", err);
    return null;
  }
}

export function generateOpaqueToken(prefix = ""): string {
  return `${prefix}${crypto.randomBytes(24).toString("hex")}`;
}
