import crypto from "crypto";
import type { NextRequest, NextResponse } from "next/server";
import { WHEEL_PRIZES } from "@/lib/wheel/prizes";
import type { SpinClaim } from "@/lib/wheel/types";
import {
  SPIN_COOKIE_NAME,
  generateClaimCode,
  hashServerKey,
  signClaimToken,
  verifyClaimToken,
} from "./signing";
import { getSpinStore, type SpinStore } from "./spinStore";

export interface RequestIdentityContext {
  ipAddress: string;
  userAgent: string;
  acceptLanguage: string;
  cookieToken?: string;
  deviceHash?: string;
}

/**
 * Extracts client IP and browser metadata from standard proxy/Vercel headers.
 */
export function extractRequestIdentity(
  request: NextRequest,
  deviceHash?: string
): RequestIdentityContext {
  const forwardedFor = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const vercelForwarded = request.headers.get("x-vercel-forwarded-for");

  const rawIp =
    (vercelForwarded?.split(",")[0] ??
      forwardedFor?.split(",")[0] ??
      realIp ??
      "127.0.0.1")
      .trim() || "127.0.0.1";

  const userAgent = (request.headers.get("user-agent") || "unknown-ua")
    .trim()
    .slice(0, 256);
  const acceptLanguage = (request.headers.get("accept-language") || "unknown")
    .trim()
    .slice(0, 128);
  const cookieToken = request.cookies.get(SPIN_COOKIE_NAME)?.value;

  const sanitizedDeviceHash =
    typeof deviceHash === "string" && /^[a-f0-9]{16,128}$/i.test(deviceHash)
      ? deviceHash.toLowerCase()
      : undefined;

  return {
    ipAddress: rawIp,
    userAgent,
    acceptLanguage,
    cookieToken,
    deviceHash: sanitizedDeviceHash,
  };
}

/**
 * Builds server-side hashed enforcement keys.
 *
 * Layer 1 (strongest cross-session match): IP + Client Device Signal Hash
 *   -> Catches cookie clearing AND Incognito/Private windows on the same device
 *      without blocking different devices sharing a home/office Wi-Fi network.
 *
 * Layer 2 (tamper fallback when client signal hash is missing/stripped):
 *   -> IP + User-Agent + Accept-Language
 */
export function deriveEnforcementKeys(ctx: RequestIdentityContext): string[] {
  const keys: string[] = [];

  if (ctx.deviceHash) {
    keys.push(hashServerKey("ip-device", `${ctx.ipAddress}|${ctx.deviceHash}`));
  }

  // Fallback key only used when deviceHash was stripped/unavailable so two
  // distinct people on the same NAT with different devices don't collide unless
  // their device hash is intentionally omitted.
  if (!ctx.deviceHash) {
    keys.push(
      hashServerKey(
        "ip-ua-lang",
        `${ctx.ipAddress}|${ctx.userAgent}|${ctx.acceptLanguage}`
      )
    );
  }

  return keys;
}

export interface EligibilityResult {
  eligible: boolean;
  claim: SpinClaim | null;
  enforcementSource: "cookie" | "fingerprint" | "none";
}

export async function checkSpinEligibility(
  ctx: RequestIdentityContext,
  store: SpinStore = getSpinStore()
): Promise<EligibilityResult> {
  // 1. Verify HMAC-signed HttpOnly cookie first (works across cold starts & regions)
  const cookieClaim = verifyClaimToken(ctx.cookieToken);
  if (cookieClaim) {
    return {
      eligible: false,
      claim: cookieClaim,
      enforcementSource: "cookie",
    };
  }

  // 2. Check server-side fingerprint registry (blocks cookie clears & incognito)
  const keys = deriveEnforcementKeys(ctx);
  if (keys.length > 0) {
    const storedClaim = await store.getByKeys(keys);
    if (storedClaim) {
      return {
        eligible: false,
        claim: storedClaim,
        enforcementSource: "fingerprint",
      };
    }
  }

  return {
    eligible: true,
    claim: null,
    enforcementSource: "none",
  };
}

export interface SpinExecutionResult {
  outcome: "awarded" | "already_spun" | "in_progress";
  claim: SpinClaim | null;
  enforcementSource: "cookie" | "fingerprint" | "new";
}

/**
 * Executes an atomic single-spin check and server-side CSPRNG prize draw.
 */
export async function executeSingleSpin(
  ctx: RequestIdentityContext,
  store: SpinStore = getSpinStore()
): Promise<SpinExecutionResult> {
  // Check signed HttpOnly cookie immediately
  const cookieClaim = verifyClaimToken(ctx.cookieToken);
  if (cookieClaim) {
    return {
      outcome: "already_spun",
      claim: cookieClaim,
      enforcementSource: "cookie",
    };
  }

  const keys = deriveEnforcementKeys(ctx);
  const lockKeys =
    keys.length > 0
      ? keys
      : [hashServerKey("ip-fallback", `${ctx.ipAddress}|${ctx.userAgent}`)];

  if (!store.acquireInFlightLock(lockKeys)) {
    return {
      outcome: "in_progress",
      claim: null,
      enforcementSource: "fingerprint",
    };
  }

  try {
    // Re-check store under lock to prevent concurrent double-spin races
    const existingClaim = await store.getByKeys(lockKeys);
    if (existingClaim) {
      return {
        outcome: "already_spun",
        claim: existingClaim,
        enforcementSource: "fingerprint",
      };
    }

    // Cryptographically secure unbiased uniform prize selection on server
    const segmentIndex = crypto.randomInt(0, WHEEL_PRIZES.length);
    const prize = WHEEL_PRIZES[segmentIndex];

    const newClaim: SpinClaim = {
      prizeId: prize.id,
      segmentIndex,
      label: prize.label,
      spunAt: new Date().toISOString(),
      claimCode: generateClaimCode(),
    };

    await store.saveForKeys(lockKeys, newClaim);

    return {
      outcome: "awarded",
      claim: newClaim,
      enforcementSource: "new",
    };
  } finally {
    store.releaseInFlightLock(lockKeys);
  }
}

/**
 * Attaches the HMAC-signed HttpOnly cookie to the response.
 */
export function attachClaimCookie(
  response: NextResponse,
  claim: SpinClaim
): void {
  const token = signClaimToken(claim);
  response.cookies.set(SPIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // 1 year
  });
}
