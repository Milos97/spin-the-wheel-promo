"use client";

import React, { useState } from "react";
import { ChevronDown, ShieldCheck } from "lucide-react";

export function SecurityInfoDrawer() {
  const [open, setOpen] = useState(false);

  return (
    <div className="mt-4 border-t border-slate-800/80 pt-4">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-controls="stw-security-details"
        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>Fair Play &amp; One-Spin Protection Details</span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id="stw-security-details"
          className="mt-2.5 space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 text-xs leading-relaxed text-slate-300"
        >
          <p>
            <strong className="text-slate-100">Server-Side Authority:</strong>{" "}
            Prize outcomes are generated on the server using cryptographically
            secure random selection (<code>crypto.randomInt</code>) rather than
            in the browser.
          </p>
          <p>
            <strong className="text-slate-100">
              Tamper-Resistant Single Spin:
            </strong>{" "}
            Eligibility is enforced without trusting client-side storage via two
            server layers: an{" "}
            <strong className="text-amber-200">
              HMAC-SHA256 signed HttpOnly cookie
            </strong>{" "}
            (inaccessible to JavaScript) paired with a{" "}
            <strong className="text-amber-200">
              salted IP + device signal fingerprint registry
            </strong>{" "}
            that blocks cookie clearing and private/incognito retries, plus
            cross-tab synchronization via <code>BroadcastChannel</code>.
          </p>
        </div>
      )}
    </div>
  );
}
