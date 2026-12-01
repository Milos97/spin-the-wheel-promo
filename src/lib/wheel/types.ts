export type PrizeId =
  | "bonus-cash"
  | "free-spins"
  | "deposit-match-bonus"
  | "mystery-reward";

export interface PrizeSegment {
  id: PrizeId;
  /** Exact prize label displayed on the wheel and reveal banner */
  label: string;
  /** Short multi-line version for crisp SVG layout inside the segment */
  svgLines: string[];
  /** Secondary promo subtitle shown after winning */
  headline: string;
  description: string;
  /** Rich gradient stops for the segment */
  colorStart: string;
  colorEnd: string;
  /** Accent highlight color for badges and reveal card */
  accentColor: string;
  /** Text color ensuring WCAG AA+ contrast */
  textColor: string;
}

export interface SpinClaim {
  prizeId: PrizeId;
  segmentIndex: number;
  label: string;
  spunAt: string;
  claimCode: string;
}

export interface WheelStatusResponse {
  eligible: boolean;
  claim: SpinClaim | null;
  enforcementSource?: "cookie" | "fingerprint" | "none";
}

export interface SpinApiResponse {
  status: "awarded" | "already_spun";
  claim: SpinClaim;
  enforcementSource?: "cookie" | "fingerprint" | "new";
}

export type WheelPhase =
  | "initializing"
  | "ready"
  | "requesting"
  | "spinning"
  | "won"
  | "locked"
  | "error";
