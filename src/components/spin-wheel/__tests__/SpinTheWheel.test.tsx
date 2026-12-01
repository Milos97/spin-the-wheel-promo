import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { SpinTheWheel } from "../SpinTheWheel";

vi.mock("@/lib/wheel/fingerprint", () => ({
  collectDeviceSignalHash: vi.fn().mockResolvedValue("a".repeat(64)),
}));

vi.mock("@/lib/wheel/sound", () => ({
  wheelSound: {
    setEnabled: vi.fn(),
    isEnabled: vi.fn().mockReturnValue(true),
    playTick: vi.fn(),
    playWinFanfare: vi.fn(),
  },
}));

describe("SpinTheWheel Component", () => {
  beforeEach(() => {
    // Enable reduced motion in tests so the wheel settles deterministically in ~320ms
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("renders all 4 prize labels, spins once, displays the winning prize, and locks further spins", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/status")) {
        return new Response(
          JSON.stringify({ eligible: true, claim: null, enforcementSource: "none" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/spin")) {
        return new Response(
          JSON.stringify({
            status: "awarded",
            claim: {
              prizeId: "mystery-reward",
              segmentIndex: 3,
              label: "Mystery Reward",
              spunAt: "2026-12-01T15:00:00.000Z",
              claimCode: "STW-9999-AAAA",
            },
            enforcementSource: "new",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(null, { status: 404 });
    });

    render(<SpinTheWheel />);

    // Verify all 4 required prizes appear in the accessible legend
    expect(screen.getByText("Bonus Cash")).toBeInTheDocument();
    expect(screen.getByText("Free Spins")).toBeInTheDocument();
    expect(screen.getByText("Deposit Match Bonus")).toBeInTheDocument();
    expect(screen.getByText("Mystery Reward")).toBeInTheDocument();

    // Wait for eligibility check to enable Spin button
    const spinBtn = await screen.findByRole("button", { name: /spin the wheel/i });
    expect(spinBtn).toBeEnabled();

    fireEvent.click(spinBtn);

    // Wait for winning prize reveal
    await waitFor(
      () => {
        expect(screen.getByText(/congratulations — you won!/i)).toBeInTheDocument();
      },
      { timeout: 2500 }
    );

    expect(screen.getByText("STW-9999-AAAA")).toBeInTheDocument();
    // Spin button should no longer be available after claiming
    expect(
      screen.queryByRole("button", { name: /spin the wheel/i })
    ).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("locks immediately for a returning user who has already spun", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        JSON.stringify({
          eligible: false,
          claim: {
            prizeId: "bonus-cash",
            segmentIndex: 0,
            label: "Bonus Cash",
            spunAt: "2026-12-01T14:00:00.000Z",
            claimCode: "STW-1111-2222",
          },
          enforcementSource: "cookie",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    render(<SpinTheWheel />);

    await waitFor(() => {
      expect(screen.getByText(/spin already claimed/i)).toBeInTheDocument();
    });

    expect(screen.getByText("STW-1111-2222")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /spin the wheel/i })
    ).not.toBeInTheDocument();
  });
});
