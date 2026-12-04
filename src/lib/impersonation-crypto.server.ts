export interface ImpersonationTokenPayload {
  sessionId: string;
  adminUserId: string;
  adminEmail: string;
  adminName: string;
  targetUserId: string;
  targetRole: "boat" | "buyer";
  targetDisplayName: string;
  targetAccountLabel: string;
  iat: number;
  exp: number;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

function fromBase64Url(input: string): Uint8Array {
  const padded = input
    .replaceAll("-", "+")
    .replaceAll("_", "/")
    .padEnd(Math.ceil(input.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}

export async function signImpersonationToken(
  payload: ImpersonationTokenPayload,
  secret: string,
): Promise<string> {
  if (!secret) {
    throw new Error("Server signing secret is not configured");
  }
  const body = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
  return `${body}.${toBase64Url(sig)}`;
}

export async function verifyImpersonationToken(
  token: string,
  secret: string,
  nowMs: number = Date.now(),
): Promise<
  | { valid: true; payload: ImpersonationTokenPayload }
  | { valid: false; expired: boolean; payload: ImpersonationTokenPayload | null }
> {
  if (!token || !secret) {
    return { valid: false, expired: false, payload: null };
  }
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { valid: false, expired: false, payload: null };
  }

  try {
    const [body, sigB64] = parts;
    const key = await importHmacKey(secret);
    const expectedSig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(body)));
    const actualSig = fromBase64Url(sigB64);

    if (!constantTimeEqual(expectedSig, actualSig)) {
      return { valid: false, expired: false, payload: null };
    }

    const parsed = JSON.parse(decoder.decode(fromBase64Url(body))) as ImpersonationTokenPayload;
    if (
      !parsed ||
      typeof parsed.sessionId !== "string" ||
      typeof parsed.adminUserId !== "string" ||
      typeof parsed.targetUserId !== "string" ||
      (parsed.targetRole !== "boat" && parsed.targetRole !== "buyer") ||
      typeof parsed.exp !== "number"
    ) {
      return { valid: false, expired: false, payload: null };
    }

    if (nowMs >= parsed.exp) {
      return { valid: false, expired: true, payload: parsed };
    }

    return { valid: true, payload: parsed };
  } catch {
    return { valid: false, expired: false, payload: null };
  }
}
