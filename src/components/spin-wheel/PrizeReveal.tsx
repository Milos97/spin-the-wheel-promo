"use client";

import React from "react";
import { CheckCircle2, Lock, Sparkles } from "lucide-react";
import { getPrizeById } from "@/lib/wheel/prizes";
import type { SpinClaim } from "@/lib/wheel/types";

interface PrizeRevealProps {
  claim: SpinClaim;
  isReturningVisitor: boolean;
}

export function PrizeReveal({ claim, isReturningVisitor }: PrizeRevealProps) {
  const prize = getPrizeById(claim.prizeId);

  const formattedDate = React.useMemo(() => {
    try {
      return new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(claim.spunAt));
    } catch {
      return claim.spunAt;
    }
  }, [claim.spunAt]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="stw-reveal-enter relative overflow-hidden rounded-2xl border border-amber-400/35 bg-gradient-to-b from-slate-900/95 via-slate-900/90 to-slate-950/95 p-5 shadow-[0_12px_40px_rgba(0,0,0,0.45)] sm:p-6"
    >
      {/* Top accent shimmer bar */}
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1"
        style={{
          background: `linear-gradient(90deg, transparent, ${prize.accentColor}, #FDE68A, ${prize.accentColor}, transparent)`,
        }}
      />

      <div className="flex flex-col items-center text-center">
        <div
          className="mb-3 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold tracking-wide uppercase"
          style={{
            borderColor: `${prize.accentColor}55`,
            backgroundColor: `${prize.accentColor}1A`,
            color: prize.accentColor,
          }}
        >
          {isReturningVisitor ? (
            <>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Spin Already Claimed</span>
            </>
          ) : (
            <>
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Congratulations — You Won!</span>
            </>
          )}
        </div>

        <h2 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
          {prize.label}
        </h2>

        <p className="mt-1 text-sm font-medium text-amber-300/90">
          {prize.headline}
        </p>

        <p className="mt-2.5 max-w-md text-sm leading-relaxed text-slate-300">
          {prize.description}
        </p>

        {/* Verification metadata strip */}
        <div className="mt-4 flex w-full flex-wrap items-center justify-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/75 px-3.5 py-2.5 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-medium">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            Verified Result
          </span>
          <span aria-hidden="true" className="text-slate-700">
            •
          </span>
          <span>
            Ref:{" "}
            <code className="font-mono font-semibold text-amber-200">
              {claim.claimCode}
            </code>
          </span>
          <span aria-hidden="true" className="hidden text-slate-700 sm:inline">
            •
          </span>
          <span className="w-full text-slate-500 sm:w-auto">{formattedDate}</span>
        </div>

        <p className="mt-3 text-xs text-slate-400">
          Limit of one promotional spin per user/device has been applied.
        </p>
      </div>
    </div>
  );
}
