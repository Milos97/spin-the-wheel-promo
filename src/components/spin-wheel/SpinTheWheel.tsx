"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Loader2,
  Lock,
  RotateCw,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { collectDeviceSignalHash } from "@/lib/wheel/fingerprint";
import { WHEEL_PRIZES, getPrizeById } from "@/lib/wheel/prizes";
import { wheelSound } from "@/lib/wheel/sound";
import type {
  SpinApiResponse,
  SpinClaim,
  WheelPhase,
  WheelStatusResponse,
} from "@/lib/wheel/types";
import {
  PEG_STEP_ANGLE,
  calculateTargetRotation,
  easeOutQuint,
} from "@/lib/wheel/wheelMath";
import { ConfettiBurst } from "./ConfettiBurst";
import { PrizeReveal } from "./PrizeReveal";
import { SecurityInfoDrawer } from "./SecurityInfoDrawer";
import { WheelCanvas } from "./WheelCanvas";

export interface SpinTheWheelProps {
  /** Base path for the wheel status/spin API endpoints (default: "/api/wheel") */
  apiBaseUrl?: string;
  /** Promotional card heading */
  title?: string;
  /** Promotional card subtitle */
  subtitle?: string;
  /** Top badge label */
  badgeText?: string;
  /** Whether to show the collapsible fair-play & single-spin technical drawer */
  showSecurityDetails?: boolean;
  /** Optional callback fired once the winning spin animation finishes */
  onSpinComplete?: (claim: SpinClaim) => void;
  /** Optional wrapper class name for host integration */
  className?: string;
}

const SPIN_DURATION_MS = 4600;
const REDUCED_MOTION_DURATION_MS = 320;
const BROADCAST_CHANNEL_NAME = "stw-promo-spin-sync";

export function SpinTheWheel({
  apiBaseUrl = "/api/wheel",
  title = "Spin & Win Your Welcome Bonus",
  subtitle = "Take your one complimentary promotional spin to unlock an instant reward.",
  badgeText = "VIP Welcome Promotion",
  showSecurityDetails = true,
  onSpinComplete,
  className = "",
}: SpinTheWheelProps) {
  const [phase, setPhase] = useState<WheelPhase>("initializing");
  const [rotation, setRotation] = useState<number>(0);
  const [pointerKick, setPointerKick] = useState<number>(0);
  const [claim, setClaim] = useState<SpinClaim | null>(null);
  const [isReturningVisitor, setIsReturningVisitor] = useState<boolean>(false);
  const [showConfetti, setShowConfetti] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>("");

  const deviceHashRef = useRef<string>("");
  const rotationRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const kickTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinInFlightRef = useRef<boolean>(false);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const onSpinCompleteRef = useRef(onSpinComplete);

  useEffect(() => {
    onSpinCompleteRef.current = onSpinComplete;
  }, [onSpinComplete]);

  const clearAnimationTimers = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (kickTimeoutRef.current !== null) {
      clearTimeout(kickTimeoutRef.current);
      kickTimeoutRef.current = null;
    }
  }, []);

  const applyLockedClaim = useCallback(
    (existingClaim: SpinClaim, returning: boolean) => {
      clearAnimationTimers();
      const restingAngle = calculateTargetRotation({
        currentRotation: 0,
        targetSegmentIndex: existingClaim.segmentIndex,
        fullSpins: 0,
        jitterRatio: 0,
      });
      rotationRef.current = restingAngle;
      setRotation(restingAngle);
      setPointerKick(0);
      setClaim(existingClaim);
      setIsReturningVisitor(returning);
      setPhase("locked");
      setLiveAnnouncement(
        `You have already claimed your promotional spin: ${existingClaim.label}.`
      );
    },
    [clearAnimationTimers]
  );

  // Sync audio engine state
  useEffect(() => {
    wheelSound.setEnabled(soundEnabled);
  }, [soundEnabled]);

  // Initialize device signal hash, fetch server eligibility, and listen for cross-tab claims
  useEffect(() => {
    let active = true;

    async function initialize() {
      setErrorMessage(null);
      try {
        const hash = await collectDeviceSignalHash();
        if (!active) return;
        deviceHashRef.current = hash;

        const response = await fetch(`${apiBaseUrl}/status`, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: {
            "x-device-signal": hash,
          },
        });

        if (!response.ok) {
          throw new Error("Could not verify spin eligibility.");
        }

        const data = (await response.json()) as WheelStatusResponse;
        if (!active) return;

        if (!data.eligible && data.claim) {
          applyLockedClaim(data.claim, true);
        } else {
          setPhase("ready");
        }
      } catch {
        if (!active) return;
        setErrorMessage(
          "We couldn't connect to verify your promotional spin. Please try again."
        );
        setPhase("error");
      }
    }

    initialize();

    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      try {
        const channel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
        channelRef.current = channel;
        channel.onmessage = (event: MessageEvent) => {
          const msg = event.data as {
            type?: string;
            claim?: SpinClaim;
          };
          if (msg?.type === "SPIN_CLAIMED" && msg.claim && !spinInFlightRef.current) {
            applyLockedClaim(msg.claim, true);
          }
        };
      } catch {
        // Ignore if BroadcastChannel is restricted
      }
    }

    return () => {
      active = false;
      clearAnimationTimers();
      channelRef.current?.close();
      channelRef.current = null;
    };
  }, [apiBaseUrl, applyLockedClaim, clearAnimationTimers]);

  const animateWheelToClaim = useCallback(
    (awardedClaim: SpinClaim) => {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

      const startRotation = rotationRef.current;
      // Subtle random landing offset within safe segment bounds (never near a divider)
      const jitterRatio = prefersReducedMotion ? 0 : (Math.random() - 0.5) * 1.4;
      const targetRotation = calculateTargetRotation({
        currentRotation: startRotation,
        targetSegmentIndex: awardedClaim.segmentIndex,
        fullSpins: prefersReducedMotion ? 0 : 7,
        jitterRatio,
      });

      const totalDelta = targetRotation - startRotation;
      const duration = prefersReducedMotion
        ? REDUCED_MOTION_DURATION_MS
        : SPIN_DURATION_MS;
      const startTime = performance.now();
      let lastPegIndex = Math.floor(startRotation / PEG_STEP_ANGLE);

      setPhase("spinning");
      setLiveAnnouncement("Spinning the promotional prize wheel...");

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = easeOutQuint(progress);
        const currentAngle = startRotation + totalDelta * eased;

        rotationRef.current = currentAngle;
        setRotation(currentAngle);

        // Detect peg crossings for tactile pointer bounce + audio click
        if (!prefersReducedMotion) {
          const currentPegIndex = Math.floor(currentAngle / PEG_STEP_ANGLE);
          if (currentPegIndex !== lastPegIndex) {
            lastPegIndex = currentPegIndex;
            const velocityRatio = Math.max(0.25, 1 - progress);
            wheelSound.playTick(velocityRatio);
            setPointerKick(-14 - Math.round(velocityRatio * 10));

            if (kickTimeoutRef.current !== null) {
              clearTimeout(kickTimeoutRef.current);
            }
            kickTimeoutRef.current = setTimeout(() => {
              setPointerKick(0);
            }, 68);
          }
        }

        if (progress < 1) {
          rafRef.current = requestAnimationFrame(step);
        } else {
          rafRef.current = null;
          spinInFlightRef.current = false;
          rotationRef.current = targetRotation;
          setRotation(targetRotation);
          setPointerKick(0);
          setClaim(awardedClaim);
          setIsReturningVisitor(false);
          setPhase("won");
          setShowConfetti(true);
          wheelSound.playWinFanfare();
          setLiveAnnouncement(
            `Congratulations! You won ${awardedClaim.label}. Your promotional spin has been claimed.`
          );
          onSpinCompleteRef.current?.(awardedClaim);
        }
      };

      rafRef.current = requestAnimationFrame(step);
    },
    []
  );

  const handleSpin = useCallback(async () => {
    if (phase !== "ready" || spinInFlightRef.current) return;

    spinInFlightRef.current = true;
    setPhase("requesting");
    setErrorMessage(null);

    try {
      const hash =
        deviceHashRef.current || (await collectDeviceSignalHash());
      deviceHashRef.current = hash;

      const response = await fetch(`${apiBaseUrl}/spin`, {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "x-device-signal": hash,
        },
        body: JSON.stringify({ deviceHash: hash }),
      });

      if (response.status === 429) {
        spinInFlightRef.current = false;
        setPhase("ready");
        setErrorMessage("A spin request is already being processed.");
        return;
      }

      const data = (await response.json()) as SpinApiResponse;

      if (response.status === 409 || data.status === "already_spun") {
        spinInFlightRef.current = false;
        if (data.claim) {
          applyLockedClaim(data.claim, true);
        } else {
          setPhase("locked");
        }
        return;
      }

      if (!response.ok || !data.claim) {
        throw new Error("Spin request failed.");
      }

      // Immediately notify other open tabs so they lock without allowing a second spin
      try {
        channelRef.current?.postMessage({
          type: "SPIN_CLAIMED",
          claim: data.claim,
        });
      } catch {
        // Ignore broadcast errors
      }

      animateWheelToClaim(data.claim);
    } catch {
      spinInFlightRef.current = false;
      setErrorMessage(
        "Unable to complete your spin right now. Please check your connection and try again."
      );
      setPhase("ready");
    }
  }, [animateWheelToClaim, apiBaseUrl, applyLockedClaim, phase]);

  const handleRetryInit = useCallback(() => {
    setPhase("initializing");
    setErrorMessage(null);
    collectDeviceSignalHash()
      .then((hash) => {
        deviceHashRef.current = hash;
        return fetch(`${apiBaseUrl}/status`, {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
          headers: { "x-device-signal": hash },
        });
      })
      .then(async (res) => {
        if (!res.ok) throw new Error("Status retry failed");
        const data = (await res.json()) as WheelStatusResponse;
        if (!data.eligible && data.claim) {
          applyLockedClaim(data.claim, true);
        } else {
          setPhase("ready");
        }
      })
      .catch(() => {
        setErrorMessage(
          "Still unable to connect. Please refresh the page to try again."
        );
        setPhase("error");
      });
  }, [apiBaseUrl, applyLockedClaim]);

  const canSpin = phase === "ready";
  const isBusy = phase === "initializing" || phase === "requesting" || phase === "spinning";
  const isFinished = phase === "won" || phase === "locked";
  const winningPrize = claim ? getPrizeById(claim.prizeId) : null;

  return (
    <section
      aria-labelledby="stw-promo-heading"
      aria-busy={isBusy}
      className={`relative mx-auto w-full max-w-xl overflow-hidden rounded-3xl border border-amber-400/25 bg-gradient-to-b from-[#0E1528]/95 via-[#090E1B]/98 to-[#060912] p-5 shadow-[0_24px_80px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-8 ${className}`}
    >
      {/* Subtle decorative radial sheen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-64 w-96 -translate-x-1/2 rounded-full bg-amber-400/10 blur-3xl"
      />

      {/* Celebratory confetti overlay */}
      <ConfettiBurst
        active={showConfetti}
        accentColor={winningPrize?.accentColor}
      />

      {/* Screen-reader live region */}
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Card Header */}
      <header className="relative z-10 flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 text-center sm:pl-9">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/10 px-3 py-1 text-[11px] font-bold tracking-widest text-amber-300 uppercase">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {badgeText}
          </span>
          <h1
            id="stw-promo-heading"
            className="mt-3 text-2xl font-extrabold tracking-tight text-white sm:text-3xl"
          >
            {title}
          </h1>
          <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-slate-300">
            {subtitle}
          </p>
        </div>

        {/* Audio toggle button */}
        <button
          type="button"
          onClick={() => setSoundEnabled((prev) => !prev)}
          aria-label={soundEnabled ? "Mute wheel sound effects" : "Unmute wheel sound effects"}
          aria-pressed={!soundEnabled}
          title={soundEnabled ? "Sound on" : "Sound muted"}
          className="shrink-0 rounded-full border border-slate-700/80 bg-slate-900/80 p-2.5 text-slate-300 transition-colors hover:border-amber-400/40 hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
        >
          {soundEnabled ? (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          ) : (
            <VolumeX className="h-4 w-4 text-slate-500" aria-hidden="true" />
          )}
        </button>
      </header>

      {/* Wheel Visual */}
      <div className="relative z-10 my-5 sm:my-7">
        <WheelCanvas
          rotation={rotation}
          pointerKick={pointerKick}
          phase={phase}
          winningPrizeId={claim?.prizeId ?? null}
          canSpin={canSpin}
          onWheelClick={handleSpin}
        />
      </div>

      {/* Prize Legend (accessible overview of all 4 segments) */}
      <ul
        aria-label="Available wheel prizes"
        className="relative z-10 mb-5 grid grid-cols-2 gap-2 text-xs sm:mb-6"
      >
        {WHEEL_PRIZES.map((prize) => {
          const isWinner = isFinished && claim?.prizeId === prize.id;
          return (
            <li
              key={prize.id}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 transition-all ${
                isWinner
                  ? "border-amber-400/60 bg-amber-400/12 text-white shadow-[0_0_20px_rgba(251,191,36,0.14)]"
                  : "border-slate-800/90 bg-slate-900/55 text-slate-300"
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white/15"
                style={{ backgroundColor: prize.colorStart }}
              />
              <span className="leading-tight font-semibold">{prize.label}</span>
            </li>
          );
        })}
      </ul>

      {/* Error feedback banner */}
      {errorMessage && (
        <div
          role="alert"
          className="relative z-10 mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-500/40 bg-red-950/50 px-4 py-3 text-sm text-red-200"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{errorMessage}</span>
          </span>
          {phase === "error" && (
            <button
              type="button"
              onClick={handleRetryInit}
              className="shrink-0 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-300"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Primary Action Area or Winning Prize Reveal */}
      <div className="relative z-10">
        {isFinished && claim ? (
          <PrizeReveal claim={claim} isReturningVisitor={isReturningVisitor} />
        ) : (
          <div className="flex flex-col items-center">
            <button
              type="button"
              onClick={handleSpin}
              disabled={!canSpin}
              aria-disabled={!canSpin}
              className={`stw-spin-btn group relative inline-flex min-h-[54px] w-full max-w-sm items-center justify-center gap-2.5 rounded-2xl px-7 py-3.5 text-base font-extrabold tracking-wide uppercase transition-all focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-amber-300 sm:text-lg ${
                canSpin
                  ? "cursor-pointer bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-slate-950 shadow-[0_8px_30px_rgba(245,158,11,0.38),inset_0_1px_0_rgba(255,255,255,0.7)] hover:brightness-105 active:scale-[0.985]"
                  : "cursor-not-allowed border border-slate-700/80 bg-slate-800/80 text-slate-400"
              }`}
            >
              {phase === "initializing" && (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Checking Eligibility…</span>
                </>
              )}
              {phase === "requesting" && (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Starting Spin…</span>
                </>
              )}
              {phase === "spinning" && (
                <>
                  <RotateCw className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Good Luck…</span>
                </>
              )}
              {phase === "ready" && (
                <>
                  <Sparkles className="h-5 w-5 transition-transform group-hover:rotate-12" aria-hidden="true" />
                  <span>Spin the Wheel</span>
                </>
              )}
              {phase === "error" && (
                <>
                  <Lock className="h-5 w-5" aria-hidden="true" />
                  <span>Unavailable</span>
                </>
              )}
            </button>

            <p className="mt-3 text-center text-xs text-slate-400">
              One spin per user/device • Instant prize reveal
            </p>
          </div>
        )}
      </div>

      {/* Collapsible Single-Spin Enforcement Explanation */}
      {showSecurityDetails && (
        <div className="relative z-10">
          <SecurityInfoDrawer />
        </div>
      )}
    </section>
  );
}
