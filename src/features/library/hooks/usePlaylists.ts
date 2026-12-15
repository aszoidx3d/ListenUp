import { useSyncExternalStore } from "react";
import {
  getLocalPlaylistDetail,
  getLocalPlaylistSummaries,
  subscribeLocalPlaylists,
} from "../store/localPlaylistStore";
import type { Track } from "@/shared/types";

export interface LibraryPlaylistSummary {
  id: string;
  title: string;
  description?: string;
  trackCount: number;
  coverUrl: string;
  coverUrls: string[];
  updatedAt: string;
  createdAt: string;
  revision: number;
}

export interface LibraryPlaylistDetail {
  id: string;
  title: string;
  description?: string;
  trackCount: number;
  coverUrl: string;
  coverUrls: string[];
  revision: number;
  tracks: Track[];
  durationMs?: number;
  partial?: boolean;
}

type PlaylistList = { playlists: LibraryPlaylistSummary[]; total: number };

type ListState = {
  data: PlaylistList;
  error: unknown;
  isLoading: boolean;
};

type DetailState = {
  data: LibraryPlaylistDetail | null;
  error: unknown;
  isLoading: boolean;
};

const EMPTY_LIST: ListState = {
  data: { playlists: [], total: 0 },
  error: undefined,
  isLoading: false,
};

const EMPTY_DETAIL: DetailState = {
  data: null,
  error: undefined,
  isLoading: false,
};

export function notifyLibraryChanged() {
  window.dispatchEvent(new Event("library:changed"));
}

export function evictPlaylistFromCache(id: string) {
  void id;
}

let cachedListState: ListState | null = null;
let cachedDetailId: string | null = null;
let cachedDetailData: LibraryPlaylistDetail | null = null;
let cachedDetailState: DetailState | null = null;

function listSnapshot(): ListState {
  const playlists = getLocalPlaylistSummaries();
  if (!cachedListState || cachedListState.data.playlists !== playlists) {
    cachedListState = {
      data: { playlists, total: playlists.length },
      error: undefined,
      isLoading: false,
    };
  }
  return cachedListState;
}

function detailSnapshot(id: string | null): DetailState {
  const data = id ? getLocalPlaylistDetail(id) : null;
  if (
    !cachedDetailState ||
    cachedDetailId !== id ||
    cachedDetailData !== data
  ) {
    cachedDetailId = id;
    cachedDetailData = data;
    cachedDetailState = { data, error: undefined, isLoading: false };
  }
  return cachedDetailState;
}

export function usePlaylistsList(): ListState {
  return useSyncExternalStore(
    subscribeLocalPlaylists,
    listSnapshot,
    () => EMPTY_LIST,
  );
}

export function usePlaylist(id: string | null): DetailState {
  return useSyncExternalStore(
    subscribeLocalPlaylists,
    () => detailSnapshot(id),
    () => EMPTY_DETAIL,
  );
}
