/**
 * Computes a stable, privacy-preserving SHA-256 device signal hash from
 * browser/hardware characteristics that persist across cookie clears and
 * incognito sessions on the same browser/device.
 *
 * This hash is NEVER used as a client-side gate; it is sent to the server,
 * combined with the client's IP and a server-only HMAC secret, and checked
 * against the server-side SpinStore.
 */

function fnv1aFallbackHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return (
    (h1 >>> 0).toString(16).padStart(8, "0") +
    (h2 >>> 0).toString(16).padStart(8, "0")
  );
}

async function sha256Hex(message: string): Promise<string> {
  if (
    typeof window !== "undefined" &&
    window.crypto &&
    window.crypto.subtle &&
    typeof TextEncoder !== "undefined"
  ) {
    try {
      const encoded = new TextEncoder().encode(message);
      const digest = await window.crypto.subtle.digest("SHA-256", encoded);
      return Array.from(new Uint8Array(digest))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    } catch {
      return fnv1aFallbackHex(message);
    }
  }
  return fnv1aFallbackHex(message);
}

function getCanvasSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "no-2d";

    ctx.textBaseline = "top";
    ctx.font = "600 14px system-ui, -apple-system, sans-serif";
    ctx.fillStyle = "#0F172A";
    ctx.fillRect(0, 0, 240, 48);

    const grad = ctx.createLinearGradient(0, 0, 240, 0);
    grad.addColorStop(0, "#10B981");
    grad.addColorStop(0.5, "#8B5CF6");
    grad.addColorStop(1, "#EF4444");
    ctx.fillStyle = grad;
    ctx.fillText("STW-Promo-Signal-v1", 8, 12);

    ctx.beginPath();
    ctx.arc(210, 24, 12, 0, Math.PI * 1.65);
    ctx.strokeStyle = "#F5C84C";
    ctx.lineWidth = 2;
    ctx.stroke();

    return canvas.toDataURL("image/png").slice(-96);
  } catch {
    return "canvas-blocked";
  }
}

function getWebGLSignature(): string {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl") as WebGLRenderingContext | null) ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return "no-webgl";

    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) {
      return `${gl.getParameter(gl.VENDOR)}|${gl.getParameter(gl.RENDERER)}`;
    }
    const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
    const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    return `${String(vendor)}|${String(renderer)}`;
  } catch {
    return "webgl-blocked";
  }
}

export async function collectDeviceSignalHash(): Promise<string> {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return "ssr-unknown";
  }

  const nav = navigator as Navigator & { deviceMemory?: number };
  const tz = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "unknown";
    } catch {
      return "unknown";
    }
  })();

  const signals = [
    navigator.language || "",
    (navigator.languages || []).join(","),
    tz,
    String(new Date().getTimezoneOffset()),
    `${window.screen?.width ?? 0}x${window.screen?.height ?? 0}x${window.screen?.colorDepth ?? 0}`,
    String(Math.round((window.devicePixelRatio || 1) * 100)),
    String(navigator.hardwareConcurrency ?? 0),
    String(nav.deviceMemory ?? 0),
    String(navigator.maxTouchPoints ?? 0),
    navigator.platform || "",
    getCanvasSignature(),
    getWebGLSignature(),
  ];

  return sha256Hex(signals.join("||"));
}
