import { useCallback, useState } from "react";
import { MusicNote } from "@solar-icons/react";
import { CoverImage, useCoverReady } from "@/features/covers";
import { cn } from "@/shared/lib";
import { usePlayerStore } from "../store/playerStore";
import { usePlayerState } from "../hooks/usePlayerState";
import { playerEngine } from "../engine/playerEngine";
import { formatPlaybackTime } from "./TimelineSlider";

const RADIUS = 47;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Portrait cover: a square, fully visible song icon (matching the main player
 * artwork) with a thin circular progress ring around it. Drag or tap the ring
 * to seek.
 */
export function CdDiskArtwork() {
  const track = usePlayerStore((s) => s.currentTrack);
  const coverUrl = track?.coverUrl || "";
  const isCoverLoaded = useCoverReady(coverUrl);
  const player = usePlayerState();
  const [scrubbing, setScrubbing] = useState(false);

  const durationMs = player.durationMs || track?.durationMs || 0;
  const progress =
    durationMs > 0
      ? Math.min(1, Math.max(0, player.positionMs / durationMs))
      : 0;
  const dashOffset = CIRCUMFERENCE * (1 - progress);

  const seekFromPointer = useCallback(
    (clientX: number, clientY: number, element: SVGSVGElement) => {
      if (durationMs <= 0) return;
      const rect = element.getBoundingClientRect();
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      // 0 at 12 o'clock, increasing clockwise (matches the -90deg rotated ring)
      let angle = Math.atan2(dy, dx) + Math.PI / 2;
      if (angle < 0) angle += Math.PI * 2;
      const ratio = Math.min(1, Math.max(0, angle / (Math.PI * 2)));
      playerEngine.seek(ratio * durationMs);
    },
    [durationMs],
  );

  return (
    <div
      data-ambient-hole
      className={cn(
        "relative aspect-square w-full max-w-[340px] shrink-0 select-none",
        coverUrl && !isCoverLoaded && "animate-pulse",
      )}
    >
      <div className="absolute inset-[7%] rounded-[24px] bg-black/60 shadow-[0_24px_70px_rgba(0,0,0,0.65)]" />

      {/* circular progress ring */}
      <svg
        viewBox="0 0 100 100"
        onPointerDown={(event) => {
          setScrubbing(true);
          event.currentTarget.setPointerCapture?.(event.pointerId);
          seekFromPointer(event.clientX, event.clientY, event.currentTarget);
        }}
        onPointerMove={(event) => {
          if (scrubbing) {
            seekFromPointer(event.clientX, event.clientY, event.currentTarget);
          }
        }}
        onPointerUp={(event) => {
          setScrubbing(false);
          event.currentTarget.releasePointerCapture?.(event.pointerId);
        }}
        onPointerCancel={() => setScrubbing(false)}
        className="absolute inset-0 h-full w-full -rotate-90 cursor-pointer overflow-visible"
        aria-label="Seek"
        role="slider"
        aria-valuemin={0}
        aria-valuemax={Math.round(durationMs / 1000)}
        aria-valuenow={Math.round(player.positionMs / 1000)}
        style={{ touchAction: "none" }}
      >
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="0.65"
        />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="rgba(255,255,255,0.95)"
          strokeWidth="1"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
          style={{ transition: scrubbing ? "none" : "stroke-dashoffset 140ms linear" }}
        />
      </svg>

      {/* square artwork — the complete song icon, never cropped */}
      <div className="pointer-events-none absolute inset-[12%] overflow-hidden rounded-[18px] bg-white/5 ring-1 ring-white/10">
        {coverUrl ? (
          <CoverImage
            key={coverUrl}
            src={coverUrl}
            alt={track?.title || ""}
            fill
            sizes="340px"
            priority
            unoptimized
            className="object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-white/10 to-transparent text-white/40">
            <MusicNote size={68} />
          </div>
        )}
      </div>

      {/* time under the artwork */}
      <div className="pointer-events-none absolute bottom-[-6px] left-1/2 flex -translate-x-1/2 items-baseline gap-[3px] font-montserrat text-caption font-[500] tabular-nums text-white/85">
        <span>{formatPlaybackTime(player.positionMs)}</span>
        <span className="text-white/45">/ {formatPlaybackTime(durationMs)}</span>
      </div>
    </div>
  );
}

export default CdDiskArtwork;
