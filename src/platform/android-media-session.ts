// Android MediaSession bridge: mirrors the web player into a native media
// notification + lock-screen controls, and forwards control taps back to the
// player store. No-op on desktop.
import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  usePlayerStore,
  type PlayerState,
} from "@/features/player/store/playerStore";

type MediaAction = "play" | "pause" | "next" | "previous" | "seek" | "stop";

interface MediaMetadataOptions {
  title?: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  durationMs?: number;
  positionMs?: number;
  playing?: boolean;
  canNext?: boolean;
  canPrevious?: boolean;
}

interface PlaybackStateOptions {
  playing?: boolean;
  positionMs?: number;
  durationMs?: number;
}

interface MediaActionEvent {
  action: MediaAction;
  positionMs?: number;
}

interface ListenUpMediaPlugin {
  start(options: MediaMetadataOptions): Promise<void>;
  update(options: MediaMetadataOptions): Promise<void>;
  setState(options: PlaybackStateOptions): Promise<void>;
  stop(): Promise<void>;
  addListener(
    eventName: "action",
    listener: (event: MediaActionEvent) => void,
  ): Promise<{ remove: () => void }>;
}

const ListenUpMedia = registerPlugin<ListenUpMediaPlugin>("ListenUpMedia");

const POSITION_TICK_MS = 2_000;

let started = false;
let ticker: number | null = null;
let lastTrackId: string | null = null;
let lastPlaying = false;
let lastArtwork = "";

function metadataFor(state: PlayerState): MediaMetadataOptions {
  const track = state.currentTrack;
  const artwork = track?.coverUrl ?? "";
  return {
    title: track?.title ?? "",
    artist: track?.artists ?? "",
    album: track?.album?.title ?? "",
    // only remote images are reachable from the native service
    artworkUrl: /^https?:\/\//.test(artwork) ? artwork : "",
    durationMs: Math.max(
      0,
      Math.round(state.durationMs || track?.durationMs || 0),
    ),
    positionMs: Math.max(0, Math.round(state.positionMs)),
    playing: state.status === "playing",
    canNext: state.queue.length > 1,
    canPrevious: state.queue.length > 1,
  };
}

function pushMetadata(state: PlayerState, start = false) {
  const options = metadataFor(state);
  const request = start
    ? ListenUpMedia.start(options)
    : ListenUpMedia.update(options);
  void request.catch(() => {});
  lastArtwork = options.artworkUrl ?? "";
}

function pushState(state: PlayerState) {
  void ListenUpMedia.setState({
    playing: state.status === "playing",
    positionMs: Math.max(0, Math.round(state.positionMs)),
    durationMs: Math.max(0, Math.round(state.durationMs || 0)),
  }).catch(() => {});
}

function ensureTicker() {
  if (ticker !== null) return;
  ticker = window.setInterval(() => {
    const state = usePlayerStore.getState();
    if (state.status !== "playing") return;
    // The native service can be stopped (dismissed notification, app restart,
    // system kill). Always re-establish the foreground notification while
    // audio is playing.
    if (!started && state.currentTrack) {
      syncTrack(state);
      return;
    }
    pushState(state);
  }, POSITION_TICK_MS);
}

function syncTrack(state: PlayerState) {
  const trackId = state.currentTrack?.id ?? null;
  if (!trackId) {
    if (started) {
      started = false;
      lastTrackId = null;
      void ListenUpMedia.stop().catch(() => {});
    }
    return;
  }
  if (trackId !== lastTrackId) {
    const first = !started;
    lastTrackId = trackId;
    started = true;
    lastPlaying = state.status === "playing";
    pushMetadata(state, first);
    pushState(state);
    return;
  }
  if (state.status === "playing" && !lastPlaying) pushState(state);
  lastPlaying = state.status === "playing";
}

function handleAction(event: MediaActionEvent) {
  const dispatch = usePlayerStore.getState().dispatch;
  switch (event.action) {
    case "play":
      dispatch({ type: "RESUME_REQUESTED" });
      break;
    case "pause":
      dispatch({ type: "PAUSE_REQUESTED" });
      break;
    case "next":
      dispatch({ type: "SKIP_NEXT" });
      break;
    case "previous":
      dispatch({ type: "SKIP_PREVIOUS" });
      break;
    case "seek":
      if (typeof event.positionMs === "number") {
        dispatch({ type: "SEEK_COMMITTED", positionMs: event.positionMs });
        pushState(usePlayerStore.getState());
      }
      break;
    case "stop":
      started = false;
      lastTrackId = null;
      dispatch({ type: "PAUSE_REQUESTED" });
      break;
  }
}

export function initAndroidMediaSession(): void {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android")
    return;

  void ListenUpMedia.addListener("action", handleAction).catch(() => {});
  usePlayerStore.subscribe((state, previous) => {
    if (
      state.currentTrack?.id !== previous.currentTrack?.id ||
      state.durationMs !== previous.durationMs
    ) {
      syncTrack(state);
      return;
    }
    if (state.status !== previous.status) {
      lastPlaying = state.status === "playing";
      if (state.status === "playing" && !started) syncTrack(state);
      else pushState(state);
    }
  });

  ensureTicker();
  const initial = usePlayerStore.getState();
  if (initial.currentTrack) syncTrack(initial);

  // keep artwork fresh if the track object is replaced with a new cover
  window.setInterval(() => {
    const state = usePlayerStore.getState();
    const artwork = state.currentTrack?.coverUrl ?? "";
    const normalized = /^https?:\/\//.test(artwork) ? artwork : "";
    if (started && normalized !== lastArtwork) pushMetadata(state);
  }, 15_000);
}
