import { create } from "zustand";
import { audioCache, listenupDb } from "@/shared/storage";
import type { Track } from "@/shared/types";
import { getMaxCachedSongs } from "@/shared/utils/cacheManager";

export const CACHED_VISIBLE_ONLINE_KEY = "listenup_cached_songs_online";

function readVisibleOnline(): boolean {
  try {
    return localStorage.getItem(CACHED_VISIBLE_ONLINE_KEY) !== "0";
  } catch {
    return true;
  }
}

export interface CachedTrack {
  track: Track;
  bytes: number;
  lastPlayedAt: number;
}

interface CachedTracksState {
  items: CachedTrack[];
  loaded: boolean;
  loading: boolean;
  visibleOnline: boolean;
  setVisibleOnline: (visible: boolean) => void;
  load: () => Promise<void>;
  remove: (trackId: string) => Promise<void>;
}

function hasArtistIds(track: Track): boolean {
  return Boolean(
    track.artistId || track.artistList?.some((artist) => artist.id),
  );
}

async function readCachedTracks(): Promise<CachedTrack[]> {
  const entries = await listenupDb.listAudioEntries();
  const items = await Promise.all(
    entries.map(async (entry): Promise<CachedTrack | null> => {
      const record = await listenupDb.getTrack(entry.trackId);
      if (!record) return null;
      return {
        track: {
          id: record.id,
          title: record.title,
          artists: record.artists,
          artistId: record.artistId,
          artistList: record.artistList,
          coverUrl: record.coverUrl ?? "",
          durationMs: record.durationMs,
          playCount: 0,
          album:
            record.albumId && record.albumTitle
              ? { id: record.albumId, title: record.albumTitle }
              : undefined,
        },
        bytes: entry.byteSize,
        lastPlayedAt: entry.lastPlayedAt ?? entry.savedAt,
      };
    }),
  );
  const kept = items.filter((item): item is CachedTrack => item !== null);
  const stale = kept.filter((item) => !hasArtistIds(item.track));
  await Promise.all(
    stale.map((item) => audioCache.deleteAudio(item.track.id).catch(() => {})),
  );
  const sorted = kept
    .filter((item) => hasArtistIds(item.track))
    .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt);

  const maxSongs = getMaxCachedSongs();
  if (maxSongs > 0 && sorted.length > maxSongs) {
    const overflow = sorted.splice(maxSongs);
    await Promise.all(
      overflow.map((item) => audioCache.deleteAudio(item.track.id).catch(() => {})),
    );
  }
  return sorted;
}

export const useCachedTracksStore = create<CachedTracksState>((set, get) => ({
  items: [],
  loaded: false,
  loading: false,
  visibleOnline: readVisibleOnline(),
  setVisibleOnline: (visible) => {
    try {
      localStorage.setItem(CACHED_VISIBLE_ONLINE_KEY, visible ? "1" : "0");
    } catch {}
    set({ visibleOnline: visible });
  },
  load: async () => {
    if (get().loading) return;
    set({ loading: true });
    try {
      set({ items: await readCachedTracks(), loaded: true });
    } finally {
      set({ loading: false });
    }
  },
  remove: async (trackId) => {
    set({ items: get().items.filter((item) => item.track.id !== trackId) });
    await audioCache.deleteAudio(trackId);
  },
}));
