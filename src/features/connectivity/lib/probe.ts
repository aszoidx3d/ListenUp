import { DIAG_ENDPOINTS } from "./diagnostics";
import type { ConnectionProbe } from "./classify";

const API_PROBE_TIMEOUT_MS = 6000;

async function probeApi(): Promise<ConnectionProbe["api"]> {
  try {
    const res = await fetch(`${DIAG_ENDPOINTS.api}/health`, {
      cache: "no-store",
      signal: AbortSignal.timeout(API_PROBE_TIMEOUT_MS),
    });
    return { ok: res.ok, status: res.status };
  } catch {
    return { ok: false };
  }
}

export async function probeConnection(): Promise<ConnectionProbe> {
  const deviceOnline =
    typeof navigator === "undefined" ? true : navigator.onLine;
  const isAndroid =
    typeof window !== "undefined" &&
    (window as unknown as { listenupElectron?: { platform?: string } })
      .listenupElectron?.platform === "android";
  const bridge =
    typeof window !== "undefined" ? window.listenupElectron?.probeNetwork : null;
  const [api, net] = await Promise.all([
    // The Liner API health endpoint is not a reliable connectivity signal for
    // the Android/Listen Up app; trust the device network state there.
    isAndroid ? Promise.resolve({ ok: deviceOnline }) : probeApi(),
    bridge ? bridge().catch(() => null) : Promise.resolve(null),
  ]);
  const internet =
    net && typeof net.internet === "boolean"
      ? net.internet
      : isAndroid
        ? deviceOnline
        : null;
  return {
    deviceOnline,
    api,
    internet,
    youtube: net && typeof net.youtube === "boolean" ? net.youtube : null,
    youtubeFailure: net?.youtubeFailure ?? null,
    country: net?.country ?? null,
  };
}
