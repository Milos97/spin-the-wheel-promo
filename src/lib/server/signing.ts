import crypto from "crypto";
import type { SpinClaim } from "@/lib/wheel/types";
import { WHEEL_PRIZES } from "@/lib/wheel/prizes";

export const SPIN_COOKIE_NAME = "stw_spin_claim";
const TOKEN_VERSION = 1;

/**
 * Resolves the server-side HMAC signing secret.
 * In production, set `SPIN_SIGNING_SECRET` as an environment variable.
 * Falls back to a deterministic process/deployment-scoped key for zero-config
 * local demos so signed HttpOnly cookies remain verifiable across requests.
 */
function getSigningSecret(): string {
  const configured =
    process.env.SPIN_SIGNING_SECRET ||
    process.env.VERCEL_PROJECT_ID ||
    "stw-local-dev-signing-secret-replace-in-prod";
  return crypto
    .createHash("sha256")
    .update(`spin-the-wheel:v1:${configured}`)
    .digest("hex");
}

function hmacDigest(payload: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
}

/**
 * Produces a salted, privacy-preserving server-side lookup key.
 * Raw IP addresses and browser headers are never persisted in plaintext.
 */
export function hashServerKey(namespace: string, rawValue: string): string {
  return crypto
    .createHmac("sha256", getSigningSecret())
    .update(`${namespace}:${rawValue}`)
    .digest("hex");
}

interface SignedPayload {
  v: number;
  p: SpinClaim["prizeId"];
  i: number;
  t: string;
  c: string;
}

/**
 * Signs a SpinClaim into a compact `payload.signature` token suitable for an
 * HttpOnly cookie. Any modification invalidates the HMAC signature.
 */
export function signClaimToken(claim: SpinClaim): string {
  const payloadObj: SignedPayload = {
    v: TOKEN_VERSION,
    p: claim.prizeId,
    i: claim.segmentIndex,
    t: claim.spunAt,
    c: claim.claimCode,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payloadObj), "utf8").toString(
    "base64url"
  );
  const signature = hmacDigest(encodedPayload);
  return `${encodedPayload}.${signature}`;
}

/**
 * Verifies a signed claim token using constant-time comparison.
 * Returns null if the token is missing, malformed, or tampered with.
 */
export function verifyClaimToken(token: string | undefined): SpinClaim | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = hmacDigest(encodedPayload);
  const providedBuf = Buffer.from(providedSig, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");

  if (providedBuf.length !== expectedBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encodedPayload, "base64url").toString("utf8")
    ) as Partial<SignedPayload>;

    if (
      parsed.v !== TOKEN_VERSION ||
      typeof parsed.p !== "string" ||
      typeof parsed.i !== "number" ||
      typeof parsed.t !== "string" ||
      typeof parsed.c !== "string"
    ) {
      return null;
    }

    const prize = WHEEL_PRIZES[parsed.i];
    if (!prize || prize.id !== parsed.p) {
      return null;
    }

    return {
      prizeId: prize.id,
      segmentIndex: parsed.i,
      label: prize.label,
      spunAt: parsed.t,
      claimCode: parsed.c,
    };
  } catch {
    return null;
  }
}

export function generateClaimCode(): string {
  const bytes = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `STW-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}
