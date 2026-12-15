import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePlayerStore } from "../store/playerStore";
import { useKawarpEnabled, useLyricsEnabled } from "../store/visualModeStore";
import { FullscreenTopNotch } from "./FullscreenTopNotch";
import { LyricsNotchStatus } from "./LyricsNotchStatus";
import { FullscreenFrameGlass } from "./FullscreenFrameGlass";
import { useLyricsStore, LyricsProviderIsland } from "@/features/lyrics";
import { AnimatePresence, motion } from "framer-motion";
import { PlayerUiElements } from "./PlayerUiElements";
import { preloadCoverArt, useCoverSrc } from "@/features/covers";
import KawarpWrapper from "./KawarpWrapper";
import AmbientLayer from "./AmbientLayer";
import { BetaVisualsWarning } from "./BetaVisualsWarning";
import { SyncedLyricsView } from "./SyncedLyricsView";
import { useSettledLyricsLayout } from "../hooks/useSettledLyricsLayout";
import { useIsPortrait } from "../hooks/useIsPortrait";
import { PortraitCdPlayer } from "./PortraitCdPlayer";

const KAWARP_FADE_IN_MS = 600;

export interface FullscreenPlayerProps {
  effectsReady?: boolean;
  onClose: () => void;
}

export function FullscreenPlayer({
  effectsReady = true,
  onClose,
}: FullscreenPlayerProps) {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const nextCoverUrl = usePlayerStore(
    (s) => s.queue[s.currentIndex + 1]?.coverUrl,
  );
  const coverUrl = currentTrack?.coverUrl;
  const kawarpSrc = useCoverSrc(coverUrl);

  useEffect(() => {
    if (!currentTrack) {
      onClose();
    }
  }, [currentTrack, onClose]);

  const {
    braccatoLyrics,
    lyricsLoading,
    lyricsError,
    plainLyrics,
    instrumental,
    availableProviders,
    currentLyricsTrackId,
  } = useLyricsStore();

  const onError = useCallback((err: Error) => {
    console.error("kawarp load error:", err);
  }, []);

  const kawarpEnabled = useKawarpEnabled();
  const lyricsEnabled = useLyricsEnabled();
  const [kawarpShown, setKawarpShown] = useState(false);
  const [kawarpWasEnabled, setKawarpWasEnabled] = useState(kawarpEnabled);
  if (kawarpWasEnabled !== kawarpEnabled) {
    setKawarpWasEnabled(kawarpEnabled);
    setKawarpShown(false);
  }
  const onKawarpLoad = useCallback(() => {
    setTimeout(() => setKawarpShown(true), KAWARP_FADE_IN_MS);
  }, []);

  useEffect(() => {
    void preloadCoverArt(coverUrl);
    void preloadCoverArt(nextCoverUrl);
  }, [coverUrl, nextCoverUrl]);

  const currentTrackId = currentTrack?.id;
  const isMatchingTrack = Boolean(
    currentTrackId && currentLyricsTrackId === currentTrackId,
  );
  const hasLyrics =
    lyricsEnabled && isMatchingTrack && braccatoLyrics.length > 0;
  const hasPlainLyrics =
    lyricsEnabled &&
    isMatchingTrack &&
    !hasLyrics &&
    Boolean(plainLyrics && plainLyrics.trim() && plainLyrics !== "[INSTRUMENTAL]");
  const showProviderIsland =
    lyricsEnabled && isMatchingTrack && availableProviders.length > 0;
  const isInstrumental =
    isMatchingTrack &&
    !lyricsLoading &&
    !hasLyrics &&
    !hasPlainLyrics &&
    !lyricsError &&
    (instrumental || plainLyrics === "[INSTRUMENTAL]");
  const isLyricsLoading = lyricsEnabled && !hasLyrics && !hasPlainLyrics && lyricsLoading;
  const isLyricsMissing =
    lyricsEnabled && isMatchingTrack && !hasLyrics && !hasPlainLyrics && !lyricsLoading;
  const isCompactLayout = useSettledLyricsLayout({
    isMatchingTrack,
    lyricsLoading,
    hasLyrics,
  });
  const isPortrait = useIsPortrait();

  return (
    <div
      data-theme="dark"
      className="dark relative h-full w-full overflow-hidden bg-black text-white"
    >
      <div className="absolute inset-0 overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ backgroundColor: "var(--color-bg-primary)" }}
        />
        {(kawarpSrc || coverUrl) && (!kawarpShown || !kawarpEnabled) && (
          <img
            src={kawarpSrc || coverUrl}
            alt=""
            aria-hidden="true"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover pointer-events-none"
            style={{
              filter: "blur(64px) saturate(1.3)",
              transform: "scale(1.3)",
            }}
          />
        )}
        {effectsReady && kawarpEnabled ? (
          <KawarpWrapper
            src={kawarpSrc}
            onLoad={onKawarpLoad}
            onError={onError}
          />
        ) : null}
        <AmbientLayer trackId={currentTrackId} />
      </div>

      <div className="absolute inset-0 z-[1] bg-black/40" />

      <FullscreenFrameGlass />

      <div className="absolute inset-1.5 z-10">
        {hasLyrics ? (
          <>
            <div className="absolute inset-0 overflow-hidden">
              <AnimatePresence initial={false}>
                <motion.div
                  key={`lyrics-${currentTrackId}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, pointerEvents: "none" }}
                  transition={{ duration: 0.22, ease: "easeInOut" }}
                  className="absolute inset-0 flex flex-col"
                >
                  <SyncedLyricsView lyrics={braccatoLyrics} />
                </motion.div>
              </AnimatePresence>
            </div>
            <PlayerUiElements variant="lyrics" onClose={onClose} />
          </>
        ) : hasPlainLyrics ? (
          <>
            <div className="absolute inset-0 overflow-hidden">
              <div className="h-full w-full overflow-y-auto px-[28px] py-[18%]">
                <div className="mx-auto max-w-[760px] whitespace-pre-wrap text-center font-montserrat text-[22px] font-[600] leading-[1.7] text-white/85">
                  {plainLyrics}
                </div>
              </div>
            </div>
            <PlayerUiElements variant="lyrics" onClose={onClose} />
          </>
        ) : isPortrait ? (
          <PortraitCdPlayer onClose={onClose} />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-5">
            <PlayerUiElements
              onClose={onClose}
              layout={isCompactLayout ? "horizontal" : "vertical"}
            />
          </div>
        )}
      </div>

      <div className="absolute top-1.5 left-1/2 z-30 flex -translate-x-1/2 justify-center pointer-events-none">
        <FullscreenTopNotch>
          <BetaVisualsWarning docked={false} />
          {showProviderIsland && <LyricsProviderIsland />}
          {isLyricsLoading && <LyricsNotchStatus kind="loading" />}
          {isLyricsMissing && (
            <LyricsNotchStatus
              kind={isInstrumental ? "instrumental" : "missing"}
            />
          )}
        </FullscreenTopNotch>
      </div>

    </div>
  );
}

export default function PlayerPage() {
  const navigate = useNavigate();
  return <FullscreenPlayer onClose={() => navigate(-1)} />;
}
