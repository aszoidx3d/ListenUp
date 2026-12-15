import { CoverImage } from "@/features/covers";
import { useTranslation } from "@/languages";
import { getLocalPlaylists } from "@/features/library/store/localPlaylistStore";
import { playerEngine } from "../engine/playerEngine";
import { usePlayerStore } from "../store/playerStore";
import { formatPlaybackTime } from "./TimelineSlider";

/** Compact "Next Songs" strip shown under the controls in portrait mode. */
export function NextSongsPreview() {
  const { t } = useTranslation();
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const playbackContext = usePlayerStore((s) => s.playbackContext);
  const upcoming = queue.slice(currentIndex + 1, currentIndex + 3);

  if (upcoming.length === 0) return null;

  // When playing from a playlist the queue IS the playlist order, so the
  // upcoming entries here are exactly the next songs in that playlist.
  let contextLabel = playbackContext;
  if (playbackContext?.startsWith("playlist:")) {
    const id = playbackContext.slice("playlist:".length);
    contextLabel =
      getLocalPlaylists().find((p) => p.id === id)?.title ?? "Playlist";
  }

  return (
    <div className="flex w-full flex-col gap-[8px]">
      <span className="font-montserrat text-caption font-[600] text-white/85">
        {t("player.next_songs")}
        {contextLabel ? (
          <span className="ml-[6px] font-[400] text-white/50">
            · {contextLabel}
          </span>
        ) : null}
      </span>
      <div className="flex flex-col gap-[6px]">
        {upcoming.map((track, offset) => {
          const queueIndex = currentIndex + 1 + offset;
          return (
            <button
              key={track.id}
              type="button"
              data-no-window-drag
              onClick={() =>
                void playerEngine.playTrack(
                  track,
                  queue,
                  playbackContext,
                  undefined,
                  queueIndex,
                  true,
                )
              }
              className="flex w-full cursor-pointer items-center gap-[10px] rounded-[12px] border border-white/[0.06] bg-white/[0.06] p-[7px] text-left transition-colors hover:border-white/15 hover:bg-white/[0.11] active:scale-[0.99]"
            >
              <div className="relative h-[36px] w-[36px] shrink-0 overflow-hidden rounded-[8px] bg-white/5">
                {track.coverUrl ? (
                  <CoverImage
                    src={track.coverUrl}
                    alt={track.title}
                    fill
                    sizes="36px"
                    unoptimized
                    className="object-cover"
                  />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-[1px]">
                <span className="truncate font-montserrat text-caption font-[600] text-white">
                  {track.title}
                </span>
                <span className="truncate text-[10px] leading-[13px] text-white/55">
                  {track.artists}
                </span>
              </div>
              <span className="shrink-0 font-montserrat text-[10px] tabular-nums text-white/55">
                {formatPlaybackTime(track.durationMs)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default NextSongsPreview;
