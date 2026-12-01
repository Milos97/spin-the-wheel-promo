# Spin-the-Wheel Promotional Component

A responsive, accessible, embeddable **"Spin the Wheel"** promotional prize component designed for gaming and casino web applications, built with **Next.js (App Router)**, **React 19**, **TypeScript**, and **Tailwind CSS**.

## Features

- **Four Distinct Prize Segments**:
  - **Bonus Cash** (Emerald)
  - **Free Spins** (Sapphire)
  - **Deposit Match Bonus** (Amethyst)
  - **Mystery Reward** (Ruby)
- **Tactile Casino-Grade SVG Wheel**:
  - Scales cleanly across desktop and mobile viewports with zero horizontal scrolling.
  - Smooth quintic ease-out physics animation (`requestAnimationFrame`) with rim peg crossings that physically deflect the 12 o'clock pointer.
  - Optional synthesized Web Audio API peg-tick and celebratory win chime (muteable via UI toggle; zero external audio assets).
  - Lightweight canvas confetti burst on win, respecting `prefers-reduced-motion`.
- **Tamper-Resistant Single-Spin Enforcement**:
  - Does **not** rely on client-side cookies or `localStorage`.
  - Uses server-side prize selection (`crypto.randomInt`) paired with a multi-layered server enforcement strategy (HMAC-SHA256 signed `HttpOnly` cookie + salted server-side IP & device signal registry + cross-tab `BroadcastChannel` sync).
- **Accessibility & Cross-Browser Polish**:
  - Semantic landmarks, `aria-live="polite"` status announcements, keyboard navigation with high-contrast focus rings, WCAG AA+ segment contrast, touch-friendly controls (`touch-action: manipulation`), and full `prefers-reduced-motion` support.

---

## Live Demo

**[https://spin-the-wheel-promo.vercel.app](https://spin-the-wheel-promo.vercel.app)**

---

## Build & Run Instructions

### Prerequisites
- Node.js `>= 20`
- npm `>= 10`

### Local Development
```bash
npm install
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### Production Build & Start
```bash
npm run build
npm run start
```

### Tests & Linting
```bash
npm test      # Runs Vitest unit & React Testing Library component tests
npm run lint  # Runs ESLint
```

### Optional Environment Variables (Production Hardening)
The application runs with zero configuration out of the box. For multi-region/production deployments, you may optionally configure:

| Variable | Purpose |
| --- | --- |
| `SPIN_SIGNING_SECRET` | Secret key used for HMAC-SHA256 signing of `HttpOnly` claim cookies and salted fingerprint hashes. |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` *(or `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`)* | Automatically upgrades the server-side `SpinStore` from the zero-config hybrid memory/`/tmp` store to globally persistent Redis/Vercel KV. |

---

## Architecture & Design Decisions

### Project Structure
```text
src/
├── app/
│   ├── api/wheel/
│   │   ├── status/route.ts       # GET eligibility check & cookie self-healing
│   │   └── spin/route.ts         # POST atomic single-spin execution & CSPRNG draw
│   ├── globals.css               # Marquee animations, reduced-motion & touch styles
│   ├── layout.tsx                # Font setup (Outfit + JetBrains Mono) & viewport config
│   └── page.tsx                  # Promotional host page showcasing <SpinTheWheel />
├── components/spin-wheel/
│   ├── SpinTheWheel.tsx          # Embeddable stateful component & animation controller
│   ├── WheelCanvas.tsx           # Scalable 500x500 SVG wheel, LED bezel, pegs & pointer
│   ├── PrizeReveal.tsx           # Celebratory winning prize & locked-state card
│   ├── ConfettiBurst.tsx         # Reduced-motion-aware celebratory canvas confetti
│   ├── SecurityInfoDrawer.tsx    # Collapsible Fair Play & technical explanation
│   └── index.ts                  # Clean barrel export for embedding
└── lib/
    ├── wheel/
    │   ├── prizes.ts             # Single source of truth for the 4 segments
    │   ├── wheelMath.ts          # Pure angle, landing-alignment & easing math
    │   ├── fingerprint.ts        # Non-PII browser/device entropy SHA-256 signal collector
    │   ├── sound.ts              # Synthesized Web Audio API tick/chime engine
    │   └── types.ts              # Shared TypeScript interfaces
    └── server/
        ├── signing.ts            # HMAC-SHA256 signing, timing-safe verify & key hashing
        ├── spinStore.ts          # Pluggable SpinStore (Redis/KV REST + local fallback + mutex)
        └── spinService.ts        # Server-side eligibility & atomic single-spin orchestration
```

### Embedding the Component
`<SpinTheWheel />` is decoupled from the host layout and exposes a clean prop interface:

```tsx
import { SpinTheWheel } from "@/components/spin-wheel";

export function PromoModal() {
  return (
    <SpinTheWheel
      apiBaseUrl="/api/wheel"
      title="Spin & Win Your Welcome Bonus"
      onSpinComplete={(claim) => {
        console.log("Awarded prize:", claim.label, claim.claimCode);
      }}
    />
  );
}
```

### Exact Pointer-to-Segment Alignment
Rather than animating randomly on the client and reading where the wheel stops, the server selects the winning `segmentIndex` using `crypto.randomInt(0, 4)`. The client then computes the exact target rotation via `calculateTargetRotation()` in [`src/lib/wheel/wheelMath.ts`](src/lib/wheel/wheelMath.ts), adding 7 full clockwise rotations plus a bounded visual jitter (`±25.2°` inside each `90°` slice, preserving a `~20°` safety margin from every border). Unit tests verify that `getSegmentAtPointer(targetRotation)` matches `targetSegmentIndex` across all segments, starting angles, and jitter bounds.

---

## Single-Spin Restriction Approach & Limitations

### Chosen Approach (Defense-in-Depth Without Client-Side Storage Trust)
Because client-side storage (`localStorage`, `sessionStorage`, or JS-accessible cookies) can be trivially cleared or modified in DevTools, eligibility and prize generation are **enforced server-side** via Next.js Route Handlers (`/api/wheel/status` and `/api/wheel/spin`):

1. **Server-Side Authority & CSPRNG (`POST /api/wheel/spin`)**:
   - The prize is drawn exclusively on the server using Node's `crypto.randomInt(0, 4)`. The client never chooses the prize and cannot replay or forge an eligibility state.
   - An in-flight mutex prevents concurrent double-POST race conditions (e.g., rapid double-taps or parallel scripted requests).

2. **HMAC-SHA256 Signed `HttpOnly` Cookie (`stw_spin_claim`)**:
   - Upon spinning, the server sets a signed `HttpOnly; SameSite=Lax; Secure` cookie containing the encoded claim payload and an HMAC-SHA256 signature verified with `crypto.timingSafeEqual`.
   - Because it is `HttpOnly`, client-side JavaScript (`document.cookie`) cannot read, edit, or forge it. Any tampering invalidates the signature.
   - Because the claim is self-contained and cryptographically verified, this layer persists cleanly across page reloads and serverless cold starts.

3. **Salted Server-Side IP + Device Signal Fingerprint Registry (`SpinStore`)**:
   - To defeat cookie deletion and Incognito/Private browsing retries, the client computes a privacy-preserving SHA-256 hash of stable non-PII device/browser characteristics (canvas rendering signature, WebGL renderer/vendor, screen geometry, timezone, hardware concurrency, languages) and sends it with requests.
   - The server derives a salted HMAC key from `clientIP + deviceHash` (never storing raw IPs in plaintext) and records the claim in `SpinStore`.
   - If a user clears their cookies or opens a private window on the same device and network, the server matches `clientIP + deviceHash`, returns HTTP `409 Conflict` with their original prize, and **self-heals** by re-issuing the signed `HttpOnly` cookie.
   - Pairing IP with the device signal hash also avoids false-positive lockouts for different people/devices sharing the same home or office Wi-Fi NAT IP.
   - `SpinStore` automatically uses Upstash Redis / Vercel KV when configured via env vars, and falls back to a zero-config hybrid memory + `/tmp` store for local development and single-instance demos.

4. **Cross-Tab Synchronization (`BroadcastChannel`)**:
   - When a user spins in Tab A, `BroadcastChannel` immediately transitions any other open tabs of the widget to the locked state as a UX safeguard alongside server-side enforcement.

### Documented Limitations
No unauthenticated browser-only mechanism is 100% unbypassable without player accounts; the honest limitations of this approach are:

1. **Serverless Ephemerality Without External Redis/KV**: In a zero-config serverless deployment (without `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL`), the in-memory/`/tmp` fallback store persists only for the lifetime of a warm serverless container. The signed `HttpOnly` cookie still enforces the restriction across cold starts and regions, while cookie-clearing + cold-start eviction requires plugging in Redis/KV (already supported via `UpstashRestSpinStore`).
2. **VPN + Different Browser / Spoofed Fingerprint**: Without an authenticated player account, a determined user who simultaneously switches their IP address (e.g., via VPN or mobile tethering) **and** uses a different browser/device (or spoofs browser signals while clearing cookies) will appear as a distinct visitor.
3. **Browser Anti-Fingerprinting / Privacy Shields**: Browsers that randomize canvas/WebGL readouts per session (e.g., Brave strict shields or Tor Browser) reduce fingerprint stability across Incognito sessions, falling back primarily to the `HttpOnly` signed cookie and IP+UA signals.
4. **Identical Managed Devices Behind Corporate NAT**: Two users behind the exact same corporate NAT IP using identical hardware, OS, browser build, screen resolution, and timezone could theoretically produce the same `ip + deviceHash`.
5. **Production Recommendation**: In a live casino environment, this server architecture is designed to bind directly to the authenticated **player account ID** (plus KYC/payment-instrument uniqueness checks) backed by Redis/PostgreSQL, eliminating all unauthenticated fingerprinting trade-offs.

---

## Assumptions Made During Development

- **Equal Prize Probability**: All 4 promotional segments have an equal 25% uniform chance of being selected (`crypto.randomInt(0, 4)`). Weighted odds can easily be added in `src/lib/server/spinService.ts` without changing the UI.
- **No Prize Claiming / Account Integration**: Per the brief's *Out of Scope* section, prizes are displayed with a generated promotional reference code (`STW-XXXX-XXXX`) rather than credited to a wallet or persisted to a player account database.
- **Zero-Config Demo Portability**: Next.js Route Handlers were chosen so both the embeddable React component and its tamper-resistant server enforcement run locally via `npm run dev` and deploy cleanly to Vercel without requiring reviewers to provision external databases.
