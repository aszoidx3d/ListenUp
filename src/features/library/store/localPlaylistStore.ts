import type { Track } from "@/shared/types";
import {
  mediaUrl,
  type ApiUserPlaylist,
  type ApiUserPlaylistItem,
} from "@/shared/api";
import type {
  LibraryPlaylistDetail,
  LibraryPlaylistSummary,
} from "../hooks/usePlaylists";

const STORAGE_KEY = "listenup:local-playlists-v1";

export interface LocalPlaylistItem {
  id: string;
  track: Track;
  addedAt: string;
}

export interface LocalPlaylist {
  id: string;
  title: string;
  description?: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
  items: LocalPlaylistItem[];
}

type StoredPlaylist = Omit<LocalPlaylist, "items"> & {
  items: LocalPlaylistItem[];
};

function read(): LocalPlaylist[] {
  if (typeof localStorage === "undefined") return [];
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is LocalPlaylist => {
      const value = item as Partial<LocalPlaylist>;
      return (
        typeof value?.id === "string" &&
        typeof value.title === "string" &&
        Array.isArray(value.items)
      );
    });
  } catch {
    return [];
  }
}

let playlists = read();
const listeners = new Set<() => void>();

let summariesCache: LibraryPlaylistSummary[] | null = null;
const detailCache = new Map<string, LibraryPlaylistDetail | null>();

function write(next: LocalPlaylist[]) {
  playlists = next;
  summariesCache = null;
  detailCache.clear();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {}
  listeners.forEach((listener) => listener());
}

export function subscribeLocalPlaylists(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getLocalPlaylists(): LocalPlaylist[] {
  return playlists;
}

function newId(prefix: string) {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto)
    return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function summaryOf(playlist: LocalPlaylist): LibraryPlaylistSummary {
  const coverUrls = Array.from(
    new Set(
      playlist.items
        .map((item) => item.track.coverUrl)
        .filter((url) => Boolean(url)),
    ),
  ).slice(0, 4);
  return {
    id: playlist.id,
    title: playlist.title,
    description: playlist.description,
    trackCount: playlist.items.length,
    coverUrl: coverUrls[0] ?? "",
    coverUrls,
    updatedAt: playlist.updatedAt,
    createdAt: playlist.createdAt,
    revision: playlist.revision,
  };
}

function touch(playlist: LocalPlaylist): LocalPlaylist {
  return {
    ...playlist,
    revision: playlist.revision + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function createLocalPlaylist(input: {
  title: string;
  description?: string;
}): LibraryPlaylistSummary {
  const now = new Date().toISOString();
  const playlist: LocalPlaylist = {
    id: newId("local"),
    title: input.title,
    description: input.description || undefined,
    revision: 1,
    createdAt: now,
    updatedAt: now,
    items: [],
  };
  write([playlist, ...playlists]);
  return summaryOf(playlist);
}

export function deleteLocalPlaylist(id: string) {
  write(playlists.filter((playlist) => playlist.id !== id));
}

export function renameLocalPlaylist(id: string, title: string) {
  write(
    playlists.map((playlist) =>
      playlist.id === id ? touch({ ...playlist, title }) : playlist,
    ),
  );
}

export function setLocalPlaylistDescription(id: string, description: string) {
  write(
    playlists.map((playlist) =>
      playlist.id === id ? touch({ ...playlist, description }) : playlist,
    ),
  );
}

export function addLocalPlaylistTrack(
  playlistId: string,
  track: Track,
): LocalPlaylistItem {
  const existing = playlists.find((playlist) => playlist.id === playlistId);
  if (!existing) throw new Error("Playlist not found");
  if (existing.items.some((item) => item.track.id === track.id)) {
    const error = new Error("Track already in playlist") as Error & {
      status?: number;
    };
    error.status = 409;
    throw error;
  }
  const item: LocalPlaylistItem = {
    id: newId("local-item"),
    track,
    addedAt: new Date().toISOString(),
  };
  write(
    playlists.map((playlist) =>
      playlist.id === playlistId
        ? touch({ ...playlist, items: [...playlist.items, item] })
        : playlist,
    ),
  );
  return item;
}

export function removeLocalPlaylistItem(playlistId: string, itemId: string) {
  write(
    playlists.map((playlist) =>
      playlist.id === playlistId
        ? touch({
            ...playlist,
            items: playlist.items.filter((item) => item.id !== itemId),
          })
        : playlist,
    ),
  );
}

export function moveLocalPlaylistItem(
  playlistId: string,
  itemId: string,
  beforeItemId: string | null,
) {
  write(
    playlists.map((playlist) => {
      if (playlist.id !== playlistId) return playlist;
      const items = [...playlist.items];
      const from = items.findIndex((item) => item.id === itemId);
      if (from < 0) return playlist;
      const [item] = items.splice(from, 1);
      let to = items.length;
      if (beforeItemId) {
        const index = items.findIndex((entry) => entry.id === beforeItemId);
        if (index >= 0) to = index;
      }
      items.splice(to, 0, item);
      return touch({ ...playlist, items });
    }),
  );
}

export function getLocalPlaylistSummaries(): LibraryPlaylistSummary[] {
  if (!summariesCache) summariesCache = playlists.map(summaryOf);
  return summariesCache;
}

export function getLocalPlaylistDetail(
  id: string,
): LibraryPlaylistDetail | null {
  if (detailCache.has(id)) return detailCache.get(id) ?? null;
  const playlist = playlists.find((entry) => entry.id === id);
  if (!playlist) {
    detailCache.set(id, null);
    return null;
  }
  const summary = summaryOf(playlist);
  const detail: LibraryPlaylistDetail = {
    id: playlist.id,
    title: playlist.title,
    description: playlist.description,
    trackCount: playlist.items.length,
    coverUrl: summary.coverUrl,
    coverUrls: summary.coverUrls,
    revision: playlist.revision,
    tracks: playlist.items.map((item) => ({
      ...item.track,
      playlistItemId: item.id,
      addedAt: item.addedAt,
    })),
    durationMs: playlist.items.reduce(
      (total, item) => total + (item.track.durationMs ?? 0),
      0,
    ),
  };
  detailCache.set(id, detail);
  return detail;
}

export function toApiUserPlaylist(
  playlist: LocalPlaylist,
): ApiUserPlaylist {
  return {
    id: playlist.id,
    title: playlist.title,
    description: playlist.description,
    revision: playlist.revision,
    createdAt: playlist.createdAt,
    updatedAt: playlist.updatedAt,
  } as ApiUserPlaylist;
}

export function toApiUserPlaylistItems(
  playlist: LocalPlaylist,
): ApiUserPlaylistItem[] {
  return playlist.items.map((item) => ({
    id: item.id,
    track: item.track,
    addedAt: item.addedAt,
  })) as unknown as ApiUserPlaylistItem[];
}

export function coverUrlOf(track: Track): string {
  return track.coverUrl ? mediaUrl(track.coverUrl) : "";
}

export type { StoredPlaylist };
