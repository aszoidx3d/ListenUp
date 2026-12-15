import { TextLine, Refresh1Line, PaletteLine } from "@mingcute/react";
import { cn } from "@/shared/lib";
import { useTranslation } from "@/languages";
import { useLyricsStore } from "@/features/lyrics";
import {
  useLyricsEnabled,
  useVisualModeStore,
  useKawarpEnabled,
} from "../store/visualModeStore";
import { usePlayerStore } from "../store/playerStore";
import { playerEngine } from "../engine/playerEngine";

/**
 * Compact portrait-friendly control for lyrics/background and provider choice.
 */
export function LyricsChoiceControl() {
  const { t } = useTranslation();
  const lyricsEnabled = useLyricsEnabled();
  const setLyricsEnabled = useVisualModeStore((s) => s.setLyricsEnabled);
  const kawarpEnabled = useKawarpEnabled();
  const setMode = useVisualModeStore((s) => s.setMode);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const braccatoLyrics = useLyricsStore((s) => s.braccatoLyrics);
  const lyricsLoading = useLyricsStore((s) => s.lyricsLoading);
  const currentLyricsTrackId = useLyricsStore((s) => s.currentLyricsTrackId);
  const availableProviders = useLyricsStore((s) => s.availableProviders);
  const activeProvider = useLyricsStore((s) => s.activeProvider);
  const selectProvider = useLyricsStore((s) => s.selectProvider);

  const isMatchingTrack = Boolean(
    currentTrack && currentLyricsTrackId === currentTrack.id,
  );
  const hasLyrics = isMatchingTrack && braccatoLyrics.length > 0;
  const showRetry =
    lyricsEnabled && isMatchingTrack && !hasLyrics && !lyricsLoading;

  const handleToggle = () => {
    const next = !lyricsEnabled;
    setLyricsEnabled(next);
    if (next && !hasLyrics) {
      playerEngine.refreshLyrics();
    }
  };

  return (
    <div className="flex w-full max-w-[420px] flex-col items-center gap-[10px]">
      <div className="flex flex-wrap items-center justify-center gap-[8px]">
        <button
          type="button"
          onClick={handleToggle}
          aria-pressed={lyricsEnabled}
          aria-label={t("player.lyrics")}
          title={t("player.lyrics")}
          className={cn(
            "inline-flex h-[34px] items-center gap-[6px] rounded-full px-[12px] text-caption font-[500] transition-all border border-white/15 cursor-pointer select-none",
            lyricsEnabled
              ? "bg-white/15 text-white"
              : "bg-white/[0.04] text-white/60 hover:bg-white/[0.08] hover:text-white/85",
          )}
        >
          <TextLine size={14} />
          <span>{t("player.lyrics")}</span>
        </button>

        <button
          type="button"
          onClick={() => setMode(kawarpEnabled ? "lite" : "full")}
          aria-pressed={kawarpEnabled}
          aria-label="Background effects"
          title="Background effects"
          className={cn(
            "inline-flex h-[34px] items-center gap-[6px] rounded-full px-[12px] text-caption font-[500] transition-all border border-white/15 cursor-pointer select-none",
            kawarpEnabled
              ? "bg-white/15 text-white"
              : "bg-white/[0.04] text-white/60 hover:bg-white/[0.08] hover:text-white/85",
          )}
        >
          <PaletteLine size={14} />
          <span>Background</span>
        </button>

        {showRetry && (
          <button
            type="button"
            onClick={() => playerEngine.refreshLyrics()}
            aria-label={t("common.retry")}
            title={t("common.retry")}
            className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/75 transition-all hover:bg-white/[0.12] hover:text-white active:scale-95 cursor-pointer"
          >
            <Refresh1Line size={14} />
          </button>
        )}
      </div>

      {lyricsEnabled && availableProviders.length > 1 && (
        <label className="flex w-full items-center gap-[10px] rounded-[14px] border border-white/10 bg-black/20 px-[12px] py-[8px] text-white/80 backdrop-blur-sm">
          <span className="shrink-0 text-[11px] font-[500] uppercase tracking-[0.04em] text-white/55">
            Lyrics source
          </span>
          <select
            value={activeProvider ?? availableProviders[0]?.provider ?? ""}
            onChange={(e) => selectProvider(e.target.value)}
            className="min-w-0 flex-1 bg-transparent text-[13px] font-[500] text-white outline-none"
            aria-label="Lyrics provider"
          >
            {availableProviders.map((p) => (
              <option key={p.provider} value={p.provider} className="bg-[#111] text-white">
                {p.provider}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

export default LyricsChoiceControl;
