export const SEGMENT_COUNT = 4;
export const SEGMENT_ANGLE = 360 / SEGMENT_COUNT; // 90 deg
export const RIM_PEG_COUNT = 24;
export const PEG_STEP_ANGLE = 360 / RIM_PEG_COUNT; // 15 deg

/**
 * Normalizes any degree angle into the [0, 360) range.
 */
export function normalizeAngle(angle: number): number {
  return ((angle % 360) + 360) % 360;
}

/**
 * Returns the center angle (clockwise from 12 o'clock) of a given segment index.
 */
export function getSegmentCenterAngle(
  segmentIndex: number,
  segmentCount = SEGMENT_COUNT
): number {
  const slice = 360 / segmentCount;
  const safeIndex = ((segmentIndex % segmentCount) + segmentCount) % segmentCount;
  return safeIndex * slice + slice / 2;
}

/**
 * Given a final wheel clockwise rotation angle (in degrees), determines which
 * segment index currently sits underneath the fixed 12 o'clock pointer.
 */
export function getSegmentAtPointer(
  wheelRotationDeg: number,
  segmentCount = SEGMENT_COUNT
): number {
  const slice = 360 / segmentCount;
  const pointerAngleOnWheel = normalizeAngle(-wheelRotationDeg);
  return Math.floor(pointerAngleOnWheel / slice) % segmentCount;
}

/**
 * Computes the target clockwise rotation (in degrees) from `currentRotation`
 * so the wheel performs `fullSpins` full clockwise turns and lands cleanly
 * inside `targetSegmentIndex` beneath the 12 o'clock pointer.
 *
 * `jitterRatio` should be in [-1, 1]; it offsets the landing slightly off
 * dead-center within a safe margin away from segment borders for natural feel.
 */
export function calculateTargetRotation(params: {
  currentRotation: number;
  targetSegmentIndex: number;
  fullSpins?: number;
  jitterRatio?: number;
  segmentCount?: number;
}): number {
  const {
    currentRotation,
    targetSegmentIndex,
    fullSpins = 7,
    jitterRatio = 0,
    segmentCount = SEGMENT_COUNT,
  } = params;

  const slice = 360 / segmentCount;
  const safeMarginDeg = slice * 0.28; // <= 25.2 deg off center for 90 deg slices (leaves ~20 deg margin from borders)
  const clampedJitter = Math.max(-1, Math.min(1, jitterRatio));
  const jitterOffset = clampedJitter * safeMarginDeg;

  // To bring `segmentCenter + jitterOffset` to 0 deg (12 o'clock),
  // desired rotation mod 360 is: 360 - (segmentCenter + jitterOffset)
  const segmentCenter = getSegmentCenterAngle(targetSegmentIndex, segmentCount);
  const desiredModAngle = normalizeAngle(360 - (segmentCenter + jitterOffset));

  const currentModAngle = normalizeAngle(currentRotation);
  let deltaToDesired = desiredModAngle - currentModAngle;
  if (deltaToDesired < 0) {
    deltaToDesired += 360;
  }

  return currentRotation + fullSpins * 360 + deltaToDesired;
}

/**
 * Smooth quintic ease-out curve mimicking physical wheel friction deceleration.
 */
export function easeOutQuint(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 5);
}

/**
 * Computes polar-to-cartesian coordinates where 0 deg is 12 o'clock (top)
 * and angles increase clockwise.
 */
export function polarToCartesian(
  cx: number,
  cy: number,
  radius: number,
  angleInDegrees: number
): { x: number; y: number } {
  const angleInRadians = ((angleInDegrees - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleInRadians),
    y: cy + radius * Math.sin(angleInRadians),
  };
}

/**
 * Creates an SVG path string for a pie slice centered at (cx, cy).
 */
export function describeSegmentPath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";

  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(3)} ${start.y.toFixed(3)}`,
    `A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`,
    "Z",
  ].join(" ");
}
