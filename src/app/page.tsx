import { SpinTheWheel } from "@/components/spin-wheel";

export default function HomePage() {
  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-hidden px-4 py-8 sm:px-6 sm:py-12">
      {/* Subtle luxury gaming lounge ambient background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(245,158,11,0.12),_transparent_55%),radial-gradient(ellipse_at_bottom_right,_rgba(16,185,129,0.10),_transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(124,58,237,0.10),_transparent_50%)]" />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "radial-gradient(#ffffff 1px, transparent 1px)",
            backgroundSize: "28px 28px",
          }}
        />
      </div>

      {/* Embeddable Promotional Component */}
      <SpinTheWheel />

      {/* Minimal Demo Footer */}
      <footer className="mt-6 text-center text-xs text-slate-500">
        Embeddable Promotional Widget • 18+ Promotional Demo Only
      </footer>
    </main>
  );
}
