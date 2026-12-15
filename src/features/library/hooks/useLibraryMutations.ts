import { useCallback, useState } from "react";
import { api } from "@/shared/api";
import { notifyLibraryChanged } from "./usePlaylists";
import { setTrackLiked, toggleTrackLike } from "./useLikedTracks";
import {
  addLocalPlaylistTrack,
  createLocalPlaylist,
  deleteLocalPlaylist,
  getLocalPlaylists,
  moveLocalPlaylistItem,
  removeLocalPlaylistItem,
  renameLocalPlaylist,
  setLocalPlaylistDescription,
} from "../store/localPlaylistStore";
import type { Track } from "@/shared/types";
import { toClientTrack } from "@/shared/api";

type Options = {
  onSuccess?: (...args: any[]) => void;
  onError?: (error: unknown) => void;
  onSettled?: () => void;
};

function useMutation<T, R = unknown>(action: (input: T) => Promise<R>) {
  const [isPending, setIsPending] = useState(false);
  const mutateAsync = useCallback(
    async (input: T): Promise<R> => {
      setIsPending(true);
      try {
        const result = await action(input);
        notifyLibraryChanged();
        return result;
      } finally {
        setIsPending(false);
      }
    },
    [action],
  );
  const mutate = useCallback(
    (input: T, options?: Options) => {
      void mutateAsync(input)
        .then((value: unknown) => options?.onSuccess?.(value))
        .catch((error: unknown) => options?.onError?.(error))
        .finally(() => options?.onSettled?.());
    },
    [mutateAsync],
  );
  return { mutate, mutateAsync, isPending };
}

function localTrackFrom(input: unknown): Track {
  if (input && typeof input === "object") {
    const candidate = input as Partial<Track>;
    if (typeof candidate.id === "string" && typeof candidate.title === "string")
      return toClientTrack(candidate);
  }
  return toClientTrack(input);
}

export function useAddPlaylistTracks() {
  return useMutation(
    async ({
      playlistId,
      trackId,
      track,
    }: {
      playlistId: string;
      trackId: string;
      track?: Track;
    }) => {
      const stored = getLocalPlaylists().find((p) => p.id === playlistId);
      const existing = stored?.items.find((item) => item.track.id === trackId);
      if (existing) return existing;
      if (!track) throw new Error("Track details are required for local playlists");
      return addLocalPlaylistTrack(playlistId, track);
    },
  );
}

export function useRemovePlaylistTracks() {
  return useMutation(
    async ({ playlistId, itemId }: { playlistId: string; itemId: string }) => {
      removeLocalPlaylistItem(playlistId, itemId);
    },
  );
}

export function useReorderPlaylistTracks() {
  return useMutation(
    async ({
      playlistId,
      itemId,
      beforeItemId,
    }: {
      playlistId: string;
      itemId: string;
      beforeItemId: string | null;
      revision?: number;
    }) => {
      moveLocalPlaylistItem(playlistId, itemId, beforeItemId);
    },
  );
}

export function useCreatePlaylist() {
  return useMutation(
    async ({ title, description }: { title: string; description?: string }) =>
      createLocalPlaylist({ title, description }),
  );
}

export function useDeletePlaylist() {
  return useMutation(async ({ playlistId }: { playlistId: string }) => {
    deleteLocalPlaylist(playlistId);
  });
}

export function useRenamePlaylist() {
  return useMutation(
    async ({ playlistId, title }: { playlistId: string; title: string }) => {
      renameLocalPlaylist(playlistId, title);
    },
  );
}

export function useSetPlaylistDescription() {
  return useMutation(
    async ({
      playlistId,
      description,
    }: {
      playlistId: string;
      description: string;
    }) => {
      setLocalPlaylistDescription(playlistId, description);
    },
  );
}

export function useSaveExternalItem() {
  return useMutation(
    ({
      type,
      id,
      snapshot,
    }: {
      type: "album" | "artist" | "playlist";
      id: string;
      snapshot?: Record<string, unknown>;
    }) =>
      api.saveCollection(
        `${type}s` as "albums" | "artists" | "playlists",
        id,
        snapshot,
      ),
  );
}

export function useRemoveExternalItem() {
  return useMutation(
    async ({
      type,
      id,
      isOwned,
    }: {
      type: "album" | "artist" | "playlist";
      id: string;
      isOwned?: boolean;
    }) => {
      if (type === "playlist" && id.startsWith("local-")) {
        deleteLocalPlaylist(id);
        return;
      }
      if (type === "playlist") {
        if (isOwned === false) {
          return api.removeCollection("playlists", id);
        }
        try {
          const res = await api.deletePlaylist(id);
          await api.removeCollection("playlists", id).catch(() => {});
          return res;
        } catch (err: unknown) {
          if (isOwned === true) {
            throw err;
          }
          return api.removeCollection("playlists", id);
        }
      }
      return api.removeCollection(`${type}s` as "albums" | "artists", id);
    },
  );
}

type TrackMutationInput = string | { trackId: string; [key: string]: unknown };
const trackIdFrom = (input: TrackMutationInput) =>
  typeof input === "string" ? input : input.trackId;

function useTrackLikeMutation(liked: boolean | null) {
  const mutateAsync = useCallback(
    (input: TrackMutationInput) => {
      const id = trackIdFrom(input);
      const result =
        liked === null ? toggleTrackLike(id) : setTrackLiked(id, liked);
      return "settled" in result ? result.settled : result;
    },
    [liked],
  );
  const mutate = useCallback(
    (input: TrackMutationInput, options?: Options) => {
      void mutateAsync(input)
        .then((value: unknown) => options?.onSuccess?.(value))
        .catch((error: unknown) => options?.onError?.(error))
        .finally(() => options?.onSettled?.());
    },
    [mutateAsync],
  );
  return { mutate, mutateAsync, isPending: false };
}

export function useLikeTrack() {
  return useTrackLikeMutation(true);
}

export function useUnlikeTrack() {
  return useTrackLikeMutation(false);
}

export function useToggleTrackLike() {
  return useCallback(
    (
      trackId: string,
      options?: {
        onSuccess?: (liked: boolean) => void;
        onError?: (error: unknown) => void;
      },
    ): boolean => {
      const { liked, settled } = toggleTrackLike(trackId);
      settled.then(
        () => options?.onSuccess?.(liked),
        (error) => options?.onError?.(error),
      );
      return liked;
    },
    [],
  );
}

export { localTrackFrom };

