import { beforeEach, describe, expect, it } from "vitest";
import { signClaimToken, verifyClaimToken } from "../signing";
import {
  checkSpinEligibility,
  executeSingleSpin,
  type RequestIdentityContext,
} from "../spinService";
import { __resetLocalSpinStoreForTests } from "../spinStore";

describe("HMAC Claim Token Signing", () => {
  it("signs and verifies a valid SpinClaim and rejects tampered tokens", () => {
    const claim = {
      prizeId: "free-spins" as const,
      segmentIndex: 1,
      label: "Free Spins",
      spunAt: "2026-12-01T12:00:00.000Z",
      claimCode: "STW-ABCD-1234",
    };

    const token = signClaimToken(claim);
    expect(verifyClaimToken(token)).toEqual(claim);

    // Tamper with payload
    const [payload, sig] = token.split(".");
    const tamperedPayload =
      payload.slice(0, -2) + (payload.endsWith("A") ? "BB" : "AA");
    expect(verifyClaimToken(`${tamperedPayload}.${sig}`)).toBeNull();

    // Tamper with signature
    const tamperedSig = sig.slice(0, -2) + (sig.endsWith("A") ? "BB" : "AA");
    expect(verifyClaimToken(`${payload}.${tamperedSig}`)).toBeNull();
  });
});

describe("Single-Spin Server Enforcement", () => {
  beforeEach(() => {
    __resetLocalSpinStoreForTests();
  });

  it("awards a prize on first spin and blocks repeat spin via signed cookie", async () => {
    const userCtx: RequestIdentityContext = {
      ipAddress: "203.0.113.42",
      userAgent: "Mozilla/5.0 TestBrowser",
      acceptLanguage: "en-US",
      deviceHash: "abcdef1234567890abcdef1234567890",
    };

    const initialStatus = await checkSpinEligibility(userCtx);
    expect(initialStatus.eligible).toBe(true);

    const firstSpin = await executeSingleSpin(userCtx);
    expect(firstSpin.outcome).toBe("awarded");
    expect(firstSpin.claim).not.toBeNull();

    const signedCookie = signClaimToken(firstSpin.claim!);

    const secondSpinWithCookie = await executeSingleSpin({
      ...userCtx,
      cookieToken: signedCookie,
    });
    expect(secondSpinWithCookie.outcome).toBe("already_spun");
    expect(secondSpinWithCookie.enforcementSource).toBe("cookie");
    expect(secondSpinWithCookie.claim).toEqual(firstSpin.claim);
  });

  it("blocks repeat spins even after clearing cookies using IP + device fingerprint hash", async () => {
    const userCtx: RequestIdentityContext = {
      ipAddress: "198.51.100.7",
      userAgent: "Mozilla/5.0 Chrome/130",
      acceptLanguage: "en-GB",
      deviceHash: "11223344556677889900aabbccddeeff",
    };

    const firstSpin = await executeSingleSpin(userCtx);
    expect(firstSpin.outcome).toBe("awarded");

    // Simulate user clearing cookies / opening incognito (no cookieToken)
    const statusAfterCookieClear = await checkSpinEligibility({
      ...userCtx,
      cookieToken: undefined,
    });
    expect(statusAfterCookieClear.eligible).toBe(false);
    expect(statusAfterCookieClear.enforcementSource).toBe("fingerprint");
    expect(statusAfterCookieClear.claim).toEqual(firstSpin.claim);

    const secondSpin = await executeSingleSpin({
      ...userCtx,
      cookieToken: undefined,
    });
    expect(secondSpin.outcome).toBe("already_spun");
    expect(secondSpin.claim).toEqual(firstSpin.claim);
  });

  it("allows a different device on the same shared Wi-Fi IP to spin independently", async () => {
    const sharedIp = "192.0.2.99";

    const deviceA = await executeSingleSpin({
      ipAddress: sharedIp,
      userAgent: "Mozilla/5.0 iPhone",
      acceptLanguage: "en-US",
      deviceHash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    });

    const deviceB = await executeSingleSpin({
      ipAddress: sharedIp,
      userAgent: "Mozilla/5.0 MacBook",
      acceptLanguage: "en-US",
      deviceHash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    });

    expect(deviceA.outcome).toBe("awarded");
    expect(deviceB.outcome).toBe("awarded");
    expect(deviceA.claim?.claimCode).not.toBe(deviceB.claim?.claimCode);
  });
});
