import { NextRequest, NextResponse } from "next/server";
import {
  attachClaimCookie,
  executeSingleSpin,
  extractRequestIdentity,
} from "@/lib/server/spinService";
import type { SpinApiResponse } from "@/lib/wheel/types";

export async function POST(request: NextRequest) {
  let bodyDeviceHash: string | undefined;
  try {
    const body = (await request.json()) as { deviceHash?: unknown };
    if (typeof body?.deviceHash === "string") {
      bodyDeviceHash = body.deviceHash;
    }
  } catch {
    // Allow empty JSON body; header or fallback identity will be used
  }

  const headerDeviceHash = request.headers.get("x-device-signal") ?? undefined;
  const identity = extractRequestIdentity(
    request,
    bodyDeviceHash ?? headerDeviceHash
  );

  const execution = await executeSingleSpin(identity);

  if (execution.outcome === "in_progress") {
    return NextResponse.json(
      { error: "SPIN_IN_PROGRESS", message: "A spin is already in progress." },
      {
        status: 429,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  if (!execution.claim) {
    return NextResponse.json(
      { error: "SPIN_FAILED", message: "Unable to process spin request." },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      }
    );
  }

  const isAlreadySpun = execution.outcome === "already_spun";
  const payload: SpinApiResponse = {
    status: isAlreadySpun ? "already_spun" : "awarded",
    claim: execution.claim,
    enforcementSource: execution.enforcementSource,
  };

  const response = NextResponse.json(payload, {
    status: isAlreadySpun ? 409 : 200,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
    },
  });

  // Always issue/refresh the signed HttpOnly cookie so subsequent visits
  // remain locked even across cold starts.
  attachClaimCookie(response, execution.claim);

  return response;
}
