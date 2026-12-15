// Capacitor/Android shim for window.listenupElectron (replaces electron/preload.ts)
import type { ListenUpElectronApi } from "../../electron/preload";
import * as signer from "./android-signer";
import {
  androidMediaLibrary,
  installAndroidMediaLibrary,
} from "./android-media-library";

type Session = {
  accessToken: string;
  refreshToken: string;
  [k: string]: unknown;
};

const SESSION_KEY = "listenup.android.session";
const YT_SESSION_KEY = "listenup.android.yt-session";
const EDGE_HOSTS = [
  "api.listenup.fun",
  "beta.listenup.fun",
  "staging.listenup.fun",
];
const REFRESH_PATH = "/v1/auth/refresh";

// Cloudflare in front of the edge only lets the desktop client through: the
// raw WebView UA (which CapacitorHttp forwards by default) gets a 403
// "Attention Required" page. Requests are indistinguishable from the Electron
// build once this is stamped on, so keep the Electron token in the string.
const API_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 17; w64) AppleWebKit/537.36 (KHTML, like Gecko) " +
  `Listen Up/${__APP_VERSION__}-android Chrome/145.0.0.0 Electron/40.0.0 Safari/537.36`;

const isListenUpHost = (hostname: string) =>
  hostname === "listenup.fun" || hostname.endsWith(".listenup.fun");

let edgeKey: string | null = null;

const isSession = (v: unknown): v is Session => {
  const c = v as Record<string, unknown> | null;
  return (
    !!c &&
    typeof c.accessToken === "string" &&
    !!c.accessToken &&
    typeof c.refreshToken === "string" &&
    !!c.refreshToken
  );
};

function readSession(key: string): Session | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null");
    return isSession(v) ? v : null;
  } catch {
    return null;
  }
}
function writeSession(key: string, s: Session | null) {
  if (s) localStorage.setItem(key, JSON.stringify(s));
  else localStorage.removeItem(key);
}

const sessionListeners = new Set<(s: Session | null) => void>();
let refreshInFlight: Promise<{
  outcome: string;
  session: Session | null;
  reason?: string;
}> | null = null;

async function runRefresh(apiBaseUrl: string, current: Session) {
  const base = apiBaseUrl.replace(/\/+$/, "");
  const body = JSON.stringify({ refreshToken: current.refreshToken });
  let res: Response;
  try {
    const h = await signer.signRequest({
      method: "POST",
      path: REFRESH_PATH,
      body,
    });
    res = await fetch(`${base}${REFRESH_PATH}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-listenup-signature": h.signature,
        "x-listenup-timestamp": String(h.timestamp),
        "x-listenup-nonce": h.nonce,
      },
      body,
    });
  } catch (e) {
    return {
      outcome: "transient",
      session: readSession(SESSION_KEY),
      reason: String(e),
    };
  }
  const date = res.headers.get("date");
  if (date) signer.syncServerTime(date);
  if (res.ok) {
    const next = (await res.json().catch(() => ({}))) as Partial<Session>;
    const merged = { ...current, ...next, user: next.user ?? current.user };
    if (!isSession(merged))
      return { outcome: "transient", session: current, reason: "malformed" };
    writeSession(SESSION_KEY, merged);
    sessionListeners.forEach((l) => l(merged));
    return { outcome: "refreshed", session: merged };
  }
  const code =
    ((await res.json().catch(() => null)) as { code?: string } | null)?.code ??
    "";
  if (code === "INVALID_REFRESH_TOKEN" || code === "REFRESH_SESSION_EXPIRED") {
    writeSession(SESSION_KEY, null);
    sessionListeners.forEach((l) => l(null));
    return {
      outcome: "signed_out",
      session: null,
      reason: `${res.status} ${code}`,
    };
  }
  return {
    outcome: "transient",
    session: current,
    reason: `${res.status} ${code}`,
  };
}

const noop = () => {};
const noopAsync = async () => undefined;
const unsub = () => noop;

const explicit = {
  platform: "android",
  isHyprland: false,
  isMaximized: async () => false,
  isFullScreen: async () => false,
  getRememberWindowBounds: async () => false,
  setRememberWindowBounds: async () => false,
  onWindowStateChange: unsub,
  onWindowRestored: unsub,
  onWindowMinimized: unsub,
  notePresence: noop,
  dragStart: noop,
  dragMove: noop,
  dragEnd: noop,

  signRequest: (i: signer.SignInput) => signer.signRequest(i),
  signMonitorRequest: (i: signer.SignInput) => signer.signMonitorRequest(i),
  syncServerTime: async (v: string | number) => signer.syncServerTime(v),
  getServerTimeOffset: async () => signer.getServerTimeOffset(),
  signCoverUrl: (p: string) => signer.signCoverUrl(p),
  signRawPayload: (p: number[] | Uint8Array) => signer.signRawPayload(p),
  setEdgeKey: (k: string | null) => {
    edgeKey =
      typeof k === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(k) ? k : null;
  },

  authSession: {
    get: () => readSession(SESSION_KEY),
    set: async (next: unknown) => {
      const s = isSession(next) ? next : null;
      writeSession(SESSION_KEY, s);
      return s;
    },
    refresh: async (input: { apiBaseUrl: string; refreshToken?: string }) => {
      const current = readSession(SESSION_KEY);
      if (!current) return { outcome: "no_session", session: null };
      if (
        input.refreshToken &&
        input.refreshToken !== current.refreshToken &&
        !refreshInFlight
      )
        return { outcome: "rotated", session: current };
      refreshInFlight ??= runRefresh(input.apiBaseUrl, current).finally(() => {
        refreshInFlight = null;
      });
      return refreshInFlight;
    },
    onChange: (cb: (s: Session | null) => void) => {
      sessionListeners.add(cb);
      return () => sessionListeners.delete(cb);
    },
  },
  youtubeAuthSession: {
    get: () => readSession(YT_SESSION_KEY),
    set: async (next: unknown) => {
      const s = isSession(next) ? next : null;
      writeSession(YT_SESSION_KEY, s);
      return s;
    },
  },

  getAppVersion: async () => String(__APP_VERSION__),
  checkForUpdates: async () => ({ available: false }),
  downloadUpdate: async () => ({ success: false }),
  bundleCheck: async () => ({ available: false }),
  bundleDownloadAndInstall: async () => ({ success: false }),
  bundleGetStatus: async () => ({
    appVersion: String(__APP_VERSION__),
    bundleVersion: String(__APP_VERSION__),
    isOta: false,
    sha256: null,
    effectivePath: "",
  }),
  getCacheStats: async () => ({
    cacheSize: 0,
    httpCacheSize: 0,
    codeCacheSize: 0,
    serviceWorkerSize: 0,
    indexedDbSize: 0,
    localStorageSize: 0,
    blobStorageSize: 0,
    cachePath: "",
  }),
  getDiscordStatus: async () => ({ connected: false }),
  localTracksList: () => androidMediaLibrary.listLocalTracks(),
  localTracksPick: () => androidMediaLibrary.pickLocalTracks(),
  localTracksImport: (paths: string[]) =>
    androidMediaLibrary.importLocalTracks(paths),
  localTracksRemove: (ids: string[]) =>
    androidMediaLibrary.removeLocalTracks(ids),
  localTracksRemoveAll: () => androidMediaLibrary.removeAllLocalTracks(),
  localTracksUsage: () => androidMediaLibrary.localUsage(),
  savedTracksList: () => androidMediaLibrary.listSavedTracks(),
  savedTracksSave: (
    input: Parameters<typeof androidMediaLibrary.saveSavedTrack>[0],
  ) => androidMediaLibrary.saveSavedTrack(input),
  savedTracksRemove: (ids: string[]) =>
    androidMediaLibrary.removeSavedTracks(ids),
  savedTracksRemoveAll: () => androidMediaLibrary.removeAllSavedTracks(),
  savedTracksUsage: () => androidMediaLibrary.savedUsage(),
  savedTracksUsageOf: (ids: string[]) => androidMediaLibrary.savedUsageOf(ids),
  savedTracksOpenFolder: async () => false,
  savedTracksGetLyrics: (trackId: string) =>
    androidMediaLibrary.readSavedLyrics(trackId),
  savedTracksSetLyrics: (trackId: string, state: string, lyrics?: unknown) =>
    androidMediaLibrary.setSavedLyrics(
      trackId,
      state as Parameters<typeof androidMediaLibrary.setSavedLyrics>[1],
      lyrics,
    ),
  isOverlayOpen: async () => false,
  toggleOverlay: async () => false,
  pathForFile: () => "",
  probeNetwork: async () => ({
    internet: typeof navigator === "undefined" ? true : navigator.onLine,
    youtube: null,
    youtubeFailure: null,
    country: null,
  }),
  diagnoseNetwork: async () => ({}),
} as Record<string, unknown>;

// anything not listed: on* => returns unsubscribe, everything else => async no-op
const api = new Proxy(explicit, {
  get(target, prop: string) {
    if (prop in target) return target[prop];
    if (typeof prop !== "string" || prop === "then") return undefined;
    return prop.startsWith("on") ? unsub : noopAsync;
  },
}) as unknown as ListenUpElectronApi;

// attach x-listenup-edge + the desktop UA to Listen Up-hosted requests (electron does
// the same in its main-process header hook)
function patchFetch() {
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = new URL(
        typeof input === "string"
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      );
      if (url.protocol === "https:" && isListenUpHost(url.hostname)) {
        const headers = new Headers(
          init?.headers ??
            (input instanceof Request ? input.headers : undefined),
        );
        if (!headers.has("User-Agent"))
          headers.set("User-Agent", API_USER_AGENT);
        if (
          edgeKey &&
          EDGE_HOSTS.includes(url.hostname) &&
          !headers.has("x-listenup-edge")
        )
          headers.set("x-listenup-edge", edgeKey);
        init = { ...init, headers };
      }
    } catch {
      /* ignore */
    }
    return orig(input, init);
  };
}

export function installAndroidBridge() {
  patchFetch();
  installAndroidMediaLibrary();
  (window as unknown as { listenupElectron: ListenUpElectronApi }).listenupElectron =
    api;
  document.documentElement.classList.remove("bg-transparent");
  document.documentElement.classList.add("platform-android", "bg-bg-canvas");
}
