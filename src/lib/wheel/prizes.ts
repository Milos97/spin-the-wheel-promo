import type { PrizeId, PrizeSegment } from "./types";

/**
 * The four required promotional wheel segments.
 * Ordered clockwise starting from 12 o'clock (0 deg):
 *  - Index 0:   0 deg ->  90 deg (center  45 deg)
 *  - Index 1:  90 deg -> 180 deg (center 135 deg)
 *  - Index 2: 180 deg -> 270 deg (center 225 deg)
 *  - Index 3: 270 deg -> 360 deg (center 315 deg)
 */
export const WHEEL_PRIZES: readonly PrizeSegment[] = [
  {
    id: "bonus-cash",
    label: "Bonus Cash",
    svgLines: ["Bonus", "Cash"],
    headline: "Instant Promotional Credit",
    description:
      "You've unlocked a Bonus Cash promotional reward ready for your next session.",
    colorStart: "#10B981",
    colorEnd: "#047857",
    accentColor: "#34D399",
    textColor: "#FFFFFF",
  },
  {
    id: "free-spins",
    label: "Free Spins",
    svgLines: ["Free", "Spins"],
    headline: "Complimentary Slot Spins",
    description:
      "You've unlocked a bundle of Free Spins on featured promotional titles.",
    colorStart: "#3B82F6",
    colorEnd: "#1D4ED8",
    accentColor: "#60A5FA",
    textColor: "#FFFFFF",
  },
  {
    id: "deposit-match-bonus",
    label: "Deposit Match Bonus",
    svgLines: ["Deposit", "Match", "Bonus"],
    headline: "Boosted Deposit Multiplier",
    description:
      "You've unlocked a Deposit Match Bonus to amplify your next qualifying deposit.",
    colorStart: "#8B5CF6",
    colorEnd: "#5B21B6",
    accentColor: "#A78BFA",
    textColor: "#FFFFFF",
  },
  {
    id: "mystery-reward",
    label: "Mystery Reward",
    svgLines: ["Mystery", "Reward"],
    headline: "Exclusive Vault Surprise",
    description:
      "You've unlocked a Mystery Reward reserved for VIP promotional winners.",
    colorStart: "#EF4444",
    colorEnd: "#991B1B",
    accentColor: "#F87171",
    textColor: "#FFFFFF",
  },
] as const;

export function getPrizeById(id: PrizeId): PrizeSegment {
  const found = WHEEL_PRIZES.find((prize) => prize.id === id);
  if (!found) {
    throw new Error(`Unknown prize ID: ${id}`);
  }
  return found;
}

export function getPrizeByIndex(index: number): PrizeSegment {
  const normalized =
    ((index % WHEEL_PRIZES.length) + WHEEL_PRIZES.length) % WHEEL_PRIZES.length;
  return WHEEL_PRIZES[normalized];
}
