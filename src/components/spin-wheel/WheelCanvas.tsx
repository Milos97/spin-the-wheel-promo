"use client";

import React from "react";
import { WHEEL_PRIZES } from "@/lib/wheel/prizes";
import type { PrizeId, WheelPhase } from "@/lib/wheel/types";
import {
  RIM_PEG_COUNT,
  SEGMENT_ANGLE,
  describeSegmentPath,
  polarToCartesian,
} from "@/lib/wheel/wheelMath";

interface WheelCanvasProps {
  rotation: number;
  pointerKick: number;
  phase: WheelPhase;
  winningPrizeId?: PrizeId | null;
  canSpin: boolean;
  onWheelClick?: () => void;
}

const CX = 250;
const CY = 250;
const WHEEL_RADIUS = 208;
const OUTER_BEZEL_RADIUS = 236;
const BULB_COUNT = 16;
const BULB_RADIUS = 222;
const PEG_RADIUS = 201;

function SegmentIcon({ id }: { id: PrizeId }) {
  switch (id) {
    case "bonus-cash":
      return (
        <g transform="translate(250, 96)" aria-hidden="true">
          <circle
            cx="0"
            cy="0"
            r="17"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.5"
          />
          <text
            x="0"
            y="6"
            textAnchor="middle"
            fill="#FEF08A"
            fontSize="20"
            fontWeight="800"
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            $
          </text>
        </g>
      );
    case "free-spins":
      return (
        <g transform="translate(250, 96)" aria-hidden="true">
          <circle
            cx="0"
            cy="0"
            r="17"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.5"
          />
          <path
            d="M2 -10 L-7 1 L-1 1 L-3 10 L7 -1 L1 -1 Z"
            fill="#FEF08A"
            stroke="#FEF08A"
            strokeWidth="0.6"
            strokeLinejoin="round"
          />
        </g>
      );
    case "deposit-match-bonus":
      return (
        <g transform="translate(250, 90)" aria-hidden="true">
          <circle
            cx="0"
            cy="0"
            r="16"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.5"
          />
          <text
            x="0"
            y="6"
            textAnchor="middle"
            fill="#FEF08A"
            fontSize="17"
            fontWeight="800"
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            %
          </text>
        </g>
      );
    case "mystery-reward":
      return (
        <g transform="translate(250, 96)" aria-hidden="true">
          <circle
            cx="0"
            cy="0"
            r="17"
            fill="rgba(255,255,255,0.16)"
            stroke="rgba(255,255,255,0.45)"
            strokeWidth="1.5"
          />
          <path
            d="M0 -10 L9 0 L0 10 L-9 0 Z"
            fill="#FEF08A"
          />
          <path
            d="M0 -5 L4 0 L0 5 L-4 0 Z"
            fill="#991B1B"
            opacity="0.45"
          />
        </g>
      );
  }
}

export function WheelCanvas({
  rotation,
  pointerKick,
  phase,
  winningPrizeId,
  canSpin,
  onWheelClick,
}: WheelCanvasProps) {
  const isSpinning = phase === "spinning" || phase === "requesting";
  const isSettled = phase === "won" || phase === "locked";

  const bulbs = React.useMemo(() => {
    return Array.from({ length: BULB_COUNT }, (_, idx) => {
      const angle = (idx * 360) / BULB_COUNT;
      return {
        idx,
        isEven: idx % 2 === 0,
        ...polarToCartesian(CX, CY, BULB_RADIUS, angle),
      };
    });
  }, []);

  const pegs = React.useMemo(() => {
    return Array.from({ length: RIM_PEG_COUNT }, (_, idx) => {
      const angle = (idx * 360) / RIM_PEG_COUNT;
      return {
        idx,
        ...polarToCartesian(CX, CY, PEG_RADIUS, angle),
      };
    });
  }, []);

  return (
    <div className="relative mx-auto w-full max-w-[430px] select-none">
      {/* Ambient radial gold aura behind the wheel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-4 rounded-full blur-3xl transition-opacity duration-700 ${
          isSpinning
            ? "bg-amber-400/30 opacity-100"
            : isSettled
              ? "bg-amber-300/25 opacity-95"
              : "bg-amber-500/18 opacity-80"
        }`}
      />

      <svg
        viewBox="0 0 500 500"
        role="img"
        aria-label="Promotional prize wheel with four segments: Bonus Cash, Free Spins, Deposit Match Bonus, and Mystery Reward"
        className={`relative z-10 block h-auto w-full drop-shadow-[0_24px_45px_rgba(0,0,0,0.65)] ${
          canSpin ? "cursor-pointer" : "cursor-default"
        }`}
        onClick={canSpin ? onWheelClick : undefined}
      >
        <defs>
          {/* Metallic Gold Outer Bezel Gradient */}
          <linearGradient id="stw-gold-bezel" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="28%" stopColor="#D99B26" />
            <stop offset="52%" stopColor="#FEF08A" />
            <stop offset="78%" stopColor="#B47811" />
            <stop offset="100%" stopColor="#F5C84C" />
          </linearGradient>

          <linearGradient id="stw-gold-dark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#784E0B" />
            <stop offset="50%" stopColor="#422905" />
            <stop offset="100%" stopColor="#85580D" />
          </linearGradient>

          <radialGradient id="stw-hub-bg" cx="40%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#263248" />
            <stop offset="65%" stopColor="#0F172A" />
            <stop offset="100%" stopColor="#050811" />
          </radialGradient>

          <radialGradient id="stw-inner-shadow" cx="50%" cy="50%" r="50%">
            <stop offset="78%" stopColor="rgba(0,0,0,0)" />
            <stop offset="94%" stopColor="rgba(0,0,0,0.18)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.42)" />
          </radialGradient>

          <radialGradient id="stw-bulb-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#FEF08A" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>

          <linearGradient id="stw-pointer-grad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FEF9C3" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#B45309" />
          </linearGradient>

          {/* Segment Gradients */}
          {WHEEL_PRIZES.map((prize) => (
            <radialGradient
              key={prize.id}
              id={`stw-seg-${prize.id}`}
              cx="50%"
              cy="50%"
              r="72%"
            >
              <stop offset="12%" stopColor={prize.colorStart} />
              <stop offset="100%" stopColor={prize.colorEnd} />
            </radialGradient>
          ))}

          {/* Crisp Text Shadow Filter */}
          <filter id="stw-text-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow
              dx="0"
              dy="2"
              stdDeviation="2"
              floodColor="#000000"
              floodOpacity="0.55"
            />
          </filter>

          <filter id="stw-pointer-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow
              dx="0"
              dy="4"
              stdDeviation="3.5"
              floodColor="#000000"
              floodOpacity="0.65"
            />
          </filter>
        </defs>

        {/* Outer Dark Metallic Chassis */}
        <circle
          cx={CX}
          cy={CY}
          r={OUTER_BEZEL_RADIUS + 4}
          fill="url(#stw-gold-dark)"
        />

        {/* Brushed Gold Bezel Ring */}
        <circle
          cx={CX}
          cy={CY}
          r={OUTER_BEZEL_RADIUS}
          fill="url(#stw-gold-bezel)"
          stroke="#FEF08A"
          strokeWidth="1.5"
          strokeOpacity="0.65"
        />

        {/* Recessed Track for Bulbs */}
        <circle
          cx={CX}
          cy={CY}
          r={OUTER_BEZEL_RADIUS - 5}
          fill="none"
          stroke="#451A03"
          strokeWidth="18"
          strokeOpacity="0.42"
        />

        {/* 16 Chase Marquee Bulbs */}
        <g aria-hidden="true">
          {bulbs.map((bulb) => (
            <g key={bulb.idx}>
              <circle
                cx={bulb.x}
                cy={bulb.y}
                r="6.5"
                fill="#291704"
                stroke="#F5C84C"
                strokeWidth="1"
              />
              <circle
                cx={bulb.x}
                cy={bulb.y}
                r="4.4"
                fill="url(#stw-bulb-glow)"
                className={
                  isSpinning
                    ? bulb.isEven
                      ? "stw-bulb-fast-a"
                      : "stw-bulb-fast-b"
                    : bulb.isEven
                      ? "stw-bulb-idle-a"
                      : "stw-bulb-idle-b"
                }
              />
            </g>
          ))}
        </g>

        {/* Rotating Prize Wheel Rotor */}
        <g transform={`rotate(${rotation} ${CX} ${CY})`}>
          {/* Base Backing Circle */}
          <circle cx={CX} cy={CY} r={WHEEL_RADIUS} fill="#0F172A" />

          {/* 4 Coloured Prize Segments */}
          {WHEEL_PRIZES.map((prize, idx) => {
            const startAngle = idx * SEGMENT_ANGLE;
            const endAngle = startAngle + SEGMENT_ANGLE;
            const centerAngle = startAngle + SEGMENT_ANGLE / 2;
            const pathData = describeSegmentPath(
              CX,
              CY,
              WHEEL_RADIUS,
              startAngle,
              endAngle
            );
            const isWinner = isSettled && winningPrizeId === prize.id;
            const isDimmed = isSettled && winningPrizeId && !isWinner;

            const isThreeLines = prize.svgLines.length >= 3;
            const fontSize = isThreeLines ? 21 : 23.5;
            const lineHeight = isThreeLines ? 23.5 : 27;
            const firstLineY = isThreeLines ? 131 : 140;

            return (
              <g
                key={prize.id}
                style={{
                  opacity: isDimmed ? 0.62 : 1,
                  transition: "opacity 500ms ease",
                }}
              >
                <path
                  d={pathData}
                  fill={`url(#stw-seg-${prize.id})`}
                  stroke="#F6D365"
                  strokeWidth="3"
                />

                {/* Highlight overlay when this segment wins */}
                {isWinner && (
                  <path
                    d={pathData}
                    fill="rgba(254, 240, 138, 0.14)"
                    stroke="#FEF08A"
                    strokeWidth="4.5"
                  />
                )}

                {/* Segment Icon + Prize Label aligned along bisector */}
                <g transform={`rotate(${centerAngle} ${CX} ${CY})`}>
                  <SegmentIcon id={prize.id} />

                  <text
                    x={CX}
                    y={firstLineY}
                    textAnchor="middle"
                    fill={prize.textColor}
                    fontSize={fontSize}
                    fontWeight="800"
                    letterSpacing="-0.01em"
                    fontFamily="var(--font-sans), system-ui, sans-serif"
                    filter="url(#stw-text-shadow)"
                  >
                    {prize.svgLines.map((line, lineIdx) => (
                      <tspan
                        key={line}
                        x={CX}
                        dy={lineIdx === 0 ? 0 : lineHeight}
                      >
                        {line}
                      </tspan>
                    ))}
                  </text>
                </g>
              </g>
            );
          })}

          {/* Inner Rim Depth Shadow */}
          <circle
            cx={CX}
            cy={CY}
            r={WHEEL_RADIUS}
            fill="url(#stw-inner-shadow)"
            pointerEvents="none"
          />

          {/* Metallic Inner Accent Ring */}
          <circle
            cx={CX}
            cy={CY}
            r={WHEEL_RADIUS - 1}
            fill="none"
            stroke="#FDE68A"
            strokeWidth="2.5"
            strokeOpacity="0.8"
          />

          {/* 24 Metallic Peg Pins Around Rotor Perimeter */}
          <g aria-hidden="true">
            {pegs.map((peg) => (
              <g key={peg.idx}>
                <circle
                  cx={peg.x}
                  cy={peg.y}
                  r="4.2"
                  fill="#451A03"
                  opacity="0.55"
                />
                <circle
                  cx={peg.x - 0.4}
                  cy={peg.y - 0.5}
                  r="3.2"
                  fill="#FEF08A"
                  stroke="#B47811"
                  strokeWidth="0.9"
                />
              </g>
            ))}
          </g>
        </g>

        {/* Center Metallic Hub Medallion */}
        <g aria-hidden="true">
          <circle
            cx={CX}
            cy={CY}
            r="45"
            fill="url(#stw-gold-bezel)"
            stroke="#451A03"
            strokeWidth="2.5"
          />
          <circle
            cx={CX}
            cy={CY}
            r="37"
            fill="url(#stw-hub-bg)"
            stroke="#FEF08A"
            strokeWidth="1.5"
            strokeOpacity="0.7"
          />
          <circle
            cx={CX}
            cy={CY}
            r="31"
            fill="none"
            stroke="#F5C84C"
            strokeWidth="0.8"
            strokeDasharray="3 3"
            strokeOpacity="0.5"
          />
          <text
            x={CX}
            y={CY + 5}
            textAnchor="middle"
            fill={canSpin ? "#FEF08A" : "#94A3B8"}
            fontSize="14.5"
            fontWeight="800"
            letterSpacing="0.14em"
            fontFamily="var(--font-sans), system-ui, sans-serif"
          >
            {isSpinning ? "•••" : isSettled ? "WON" : "SPIN"}
          </text>
        </g>

        {/* Fixed 12 O'Clock Mechanical Flapper Pointer */}
        <g
          transform={`rotate(${pointerKick} ${CX} 22)`}
          filter="url(#stw-pointer-shadow)"
          aria-hidden="true"
        >
          {/* Pointer Mount */}
          <circle
            cx={CX}
            cy={22}
            r="14"
            fill="url(#stw-gold-bezel)"
            stroke="#451A03"
            strokeWidth="2"
          />
          {/* Pointer Tip */}
          <path
            d="M 235 22 L 265 22 L 250 64 Z"
            fill="url(#stw-pointer-grad)"
            stroke="#78350F"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {/* Highlight Facet */}
          <path
            d="M 250 24 L 261 24 L 250 58 Z"
            fill="rgba(255,255,255,0.28)"
          />
          {/* Pivot Rivet */}
          <circle cx={CX} cy={22} r="5" fill="#1E293B" stroke="#FEF08A" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}
