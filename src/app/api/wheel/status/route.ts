import { NextRequest, NextResponse } from "next/server";
import {
  attachClaimCookie,
  checkSpinEligibility,
  extractRequestIdentity,
} from "@/lib/server/spinService";
import type { WheelStatusResponse } from "@/lib/wheel/types";

export async function GET(request: NextRequest) {
  const deviceHash = request.headers.get("x-device-signal") ?? undefined;
  const identity = extractRequestIdentity(request, deviceHash);
  const eligibility = await checkSpinEligibility(identity);

  const payload: WheelStatusResponse = {
    eligible: eligibility.eligible,
    claim: eligibility.claim,
    enforcementSource: eligibility.enforcementSource,
  };

  const response = NextResponse.json(payload, {
    status: 200,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
    },
  });

  // Self-heal the signed HttpOnly cookie if the user cleared cookies
  // but was matched via server-side device fingerprint registry.
  if (!eligibility.eligible && eligibility.claim && eligibility.enforcementSource === "fingerprint") {
    attachClaimCookie(response, eligibility.claim);
  }

  return response;
}
