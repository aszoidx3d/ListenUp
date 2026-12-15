import { useCallback } from "react";
import {
  LuRadio,
  LuStepForward,
  LuListPlus,
  LuHeart,
  LuPlus,
  LuTrash2,
  LuFolderPlus,
  LuEraser,
  LuDownload,
} from "react-icons/lu";
import { ShareForwardLine } from "@mingcute/react";
import type { DropdownMenuItem } from "@/shared/ui/DropdownMenu";
import { playerEngine } from "../engine/playerEngine";
import {
  usePlaylistsList,
  useToggleTrackLike,
  useIsTrackLiked,
  useModalStore,
} from "@/features/library";
import { useTranslation } from "@/languages";
import { showToast } from "@/shared/ui";
import { buildShareUrl } from "@/shared/utils/share";
import { isLocalTrackId } from "@/shared/media/local";
import { useIsTrackCached } from "@/features/library/cached/hooks/useIsTrackCached";
import { removeTrackFromCache } from "@/shared/utils/cacheManager";
import { saveTrackToDevice } from "@/features/library/saved/engine/savedTrackFetcher";
import { useSavedTracksStore } from "@/features/library/saved/store/savedTracksStore";
import type { Track } from "@/shared/types";

const CLOUD_ONLY_ITEMS = new Set([
  "start-radio",
  "like-track",
  "unlike-track",
  "add-to-playlist",
  "remove-from-playlist",
  "share",
]);

export interface SongMenuContext {
  id?: string;
  title: string;
  artists: string;
  coverUrl: string;
  duration?: string;
  durationMs?: number;
  searchType?: "track" | "album" | "artist" | "playlist";
  totalTracks?: number;
  playlistId?: string;
  playlistItemId?: string;
  playlistTitle?: string;
  /** play queue rows: adds "Remove from queue" (the queue animates the row out) */
  onRemoveFromQueue?: () => void;
  onRemoveFromDevice?: () => void;
}

export function useSongMenuItems(ctx: SongMenuContext): DropdownMenuItem[] {
  const { t } = useTranslation();
  const {
    id,
    title,
    artists,
    coverUrl,
    duration,
    durationMs,
    searchType,
    totalTracks,
    playlistId,
    playlistItemId,
    playlistTitle,
    onRemoveFromQueue,
    onRemoveFromDevice,
  } = ctx;

  const { data: playlistsData } = usePlaylistsList();

  const toggleLike = useToggleTrackLike();

  const liked = useIsTrackLiked(id);

  const isTrack = searchType === "track" || !searchType;
  const cached = useIsTrackCached(isTrack ? id : undefined);

  const trackForDownload = useCallback(
    (): Track => ({
      id: id ?? "",
      title,
      artists,
      coverUrl,
      durationMs: durationMs ?? 0,
      playCount: 0,
    }),
    [id, title, artists, coverUrl, durationMs],
  );

  const handleDownload = useCallback(async () => {
    if (!id || isLocalTrackId(id)) return;
    showToast(t("common.downloading") || "Downloading…", "loader", {
      id: `download-${id}`,
    });
    try {
      const result = await saveTrackToDevice(
        trackForDownload(),
        AbortSignal.timeout(5 * 60_000),
      );
      if (result?.record) {
        useSavedTracksStore.getState().addDownloaded(result.record);
        window.dispatchEvent(new Event("library:changed"));
        showToast(t("common.downloaded") || "Saved offline", "checkmark", {
          id: `download-${id}`,
          description: artists ? `${title} — ${artists}` : title,
        });
      } else {
        showToast(t("common.download_failed") || "Download failed", "error", {
          id: `download-${id}`,
        });
      }
    } catch {
      showToast(t("common.download_failed") || "Download failed", "error", {
        id: `download-${id}`,
      });
    }
  }, [id, artists, title, t, trackForDownload]);

  const handleRemoveFromCache = useCallback(() => {
    if (!id) return;
    void removeTrackFromCache(id).then(() => {
      showToast(t("common.removed_from_cache"), "checkmark", {
        description: artists ? `${title} — ${artists}` : title,
      });
    });
  }, [id, title, artists, t]);

  const handleLike = useCallback(() => {
    if (!id) return;
    toggleLike(id);
  }, [id, toggleLike]);

  const handleShare = useCallback(() => {
    if (!id) return;
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      const type =
        (searchType as "track" | "album" | "artist" | "playlist") || "track";
      void navigator.clipboard.writeText(buildShareUrl(type, id));
      showToast(t("common.link_copied"), "checkmark", {
        description: artists ? `${title} — ${artists}` : title,
      });
    }
  }, [id, searchType, title, artists, t]);

  const buildMenu = useCallback((): DropdownMenuItem[] => {
    const isTrack = searchType === "track" || !searchType;

    if (isTrack) {
      if (playlistId) {
        return [
          {
            id: "start-radio",
            label: t("common.start_radio"),
            icon: <LuRadio size={15} />,
            onClick: () => {
              if (!id) return;
              void playerEngine.startRadioStation({
                id,
                title,
                artists,
                coverUrl,
                durationMs: durationMs ?? 0,
                playCount: 0,
              });
            },
          },
          {
            id: "play-next",
            label: t("common.play_next"),
            icon: <LuStepForward size={15} />,
            onClick: () => {
              if (!id) return;
              playerEngine.playNext({
                id,
                title,
                artists,
                coverUrl,
                durationMs: durationMs ?? 0,
                playCount: 0,
              });
            },
          },
          {
            id: "add-to-queue",
            label: t("common.add_to_queue"),
            icon: <LuListPlus size={15} />,
            onClick: () => {
              if (!id) return;
              playerEngine.addToQueue({
                id,
                title,
                artists,
                coverUrl,
                durationMs: durationMs ?? 0,
                playCount: 0,
              });
              showToast(t("common.added_to_queue"), "checkmark", {
                description: artists ? `${title} — ${artists}` : title,
              });
            },
          },
          {
            id: liked ? "unlike-track" : "like-track",
            label: liked ? t("common.unlike") : t("common.like"),
            icon: (
              <LuHeart
                size={15}
                className={
                  liked ? "fill-red-500 text-red-500" : "text-text-secondary"
                }
              />
            ),
            onClick: handleLike,
          },
          {
            id: "download",
            label: t("common.download") || "Download",
            icon: <LuDownload size={15} />,
            onClick: () => void handleDownload(),
          },
          {
            id: "share",
            label: t("common.share"),
            icon: <ShareForwardLine size={15} />,
            onClick: handleShare,
          },
          {
            id: "remove-from-playlist",
            label: t("common.remove_from_playlist"),
            icon: <LuTrash2 size={15} />,
            danger: true,
            onClick: () => {
              if (!id) return;
              useModalStore.getState().openRemoveFromPlaylist({
                trackId: id,
                playlistItemId,
                trackTitle: title,
                trackArtists: artists,
                trackCoverUrl: coverUrl,
                playlistId,
                playlistTitle,
              });
            },
          },
        ];
      }

      return [
        {
          id: "start-radio",
          label: t("common.start_radio"),
          icon: <LuRadio size={15} />,
          onClick: () => {
            if (!id) return;
            void playerEngine.startRadioStation({
              id,
              title,
              artists,
              coverUrl,
              durationMs: durationMs ?? 0,
              playCount: 0,
            });
          },
        },
        {
          id: "play-next",
          label: t("common.play_next"),
          icon: <LuStepForward size={15} />,
          onClick: () => {
            if (!id) return;
            playerEngine.playNext({
              id,
              title,
              artists,
              coverUrl,
              durationMs: durationMs ?? 0,
              playCount: 0,
            });
          },
        },
        {
          id: "add-to-queue",
          label: t("common.add_to_queue"),
          icon: <LuListPlus size={15} />,
          onClick: () => {
            if (!id) return;
            playerEngine.addToQueue({
              id,
              title,
              artists,
              coverUrl,
              durationMs: durationMs ?? 0,
              playCount: 0,
            });
            showToast(t("common.added_to_queue"), "checkmark", {
              description: artists ? `${title} — ${artists}` : title,
            });
          },
        },
        {
          id: liked ? "unlike-track" : "like-track",
          label: liked ? t("common.unlike") : t("common.like"),
          icon: (
            <LuHeart
              size={15}
              className={
                liked ? "fill-red-500 text-red-500" : "text-text-secondary"
              }
            />
          ),
          onClick: handleLike,
        },
        {
          id: "add-to-playlist",
          label: t("common.add_to_playlist"),
          icon: <LuPlus size={15} />,
          onClick: () => {
            if (!id) return;
            useModalStore.getState().openAddToPlaylist({
              id,
              title,
              artists,
              coverUrl,
              duration,
              playlists: playlistsData?.playlists ?? [],
            });
          },
        },
        {
          id: "download",
          label: t("common.download") || "Download",
          icon: <LuDownload size={15} />,
          onClick: () => void handleDownload(),
        },
        {
          id: "share",
          label: t("common.share"),
          icon: <ShareForwardLine size={15} />,
          onClick: handleShare,
        },
        ...(onRemoveFromQueue
          ? [
              {
                id: "remove-from-queue",
                label: t("common.remove_from_queue"),
                icon: <LuTrash2 size={15} />,
                danger: true,
                onClick: onRemoveFromQueue,
              },
            ]
          : []),
      ];
    }

    return [
      {
        id: "add-to-library",
        label: t("common.add_to_library"),
        icon: <LuFolderPlus size={15} />,
        onClick: () => {
          if (!id) return;
          useModalStore.getState().openAddToLibrary({
            id,
            title,
            coverUrl,
            type: (searchType as "album" | "artist" | "playlist") || "album",
            subtitle: artists,
            totalTracks,
          });
        },
      },
      {
        id: "share",
        label: t("common.share"),
        icon: <ShareForwardLine size={15} />,
        onClick: handleShare,
      },
    ];
  }, [
    id,
    title,
    artists,
    coverUrl,
    duration,
    durationMs,
    searchType,
    totalTracks,
    playlistId,
    playlistItemId,
    playlistTitle,
    onRemoveFromQueue,
    liked,
    handleLike,
    handleShare,
    handleDownload,
    playlistsData,
    t,
  ]);

  const items = buildMenu();
  if (!isLocalTrackId(id)) {
    if (!cached) return items;
    const removeFromCacheItem: DropdownMenuItem = {
      id: "remove-from-cache",
      label: t("common.remove_from_cache"),
      icon: <LuEraser size={15} />,
      onClick: handleRemoveFromCache,
    };
    const firstDanger = items.findIndex((item) => item.danger);
    if (firstDanger === -1) return [...items, removeFromCacheItem];
    return [
      ...items.slice(0, firstDanger),
      removeFromCacheItem,
      ...items.slice(firstDanger),
    ];
  }
  const deviceItems = items.filter((item) => !CLOUD_ONLY_ITEMS.has(item.id));
  if (!onRemoveFromDevice) return deviceItems;
  return [
    ...deviceItems,
    {
      id: "remove-from-device",
      label: t("library.local.remove"),
      icon: <LuTrash2 size={15} />,
      danger: true,
      onClick: onRemoveFromDevice,
    },
  ];
}
