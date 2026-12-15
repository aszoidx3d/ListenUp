import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Lyric } from "@braccato/parsers";
import { cn } from "@/shared/lib";
import { playerEngine } from "../engine/playerEngine";
import { usePlayerStore } from "../store/playerStore";

const FRAME_MS = 32;
const ACTIVE_LEAD_MS = 90;

function audioMs(): number | null {
  const audio = document.getElementById("listenup-audio") as HTMLAudioElement | null;
  if (!audio || Number.isNaN(audio.currentTime)) return null;
  return audio.currentTime * 1000;
}

/**
 * Touch-friendly synced lyrics. Time comes straight from the playing audio
 * element, so highlighting always follows the actual playback position (the
 * zustand position only updates a few times a second). Tapping a line seeks.
 */
export function SyncedLyricsView({ lyrics }: { lyrics: Lyric[] }) {
  const [nowMs, setNowMs] = useState(
    () => audioMs() ?? usePlayerStore.getState().positionMs,
  );
  const listRef = useRef<HTMLDivElement | null>(null);
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeRef = useRef(-1);

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = (time: number) => {
      if (time - last >= FRAME_MS) {
        last = time;
        const next = audioMs() ?? usePlayerStore.getState().positionMs;
        setNowMs((current) =>
          Math.abs(current - next) > 18 ? next : current,
        );
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const activeIndex = useMemo(() => {
    let index = -1;
    for (let i = 0; i < lyrics.length; i += 1) {
      if ((lyrics[i].startTimeMs ?? 0) <= nowMs + ACTIVE_LEAD_MS) index = i;
      else break;
    }
    return index;
  }, [lyrics, nowMs]);

  useEffect(() => {
    if (activeIndex < 0 || activeIndex === activeRef.current) return;
    activeRef.current = activeIndex;
    const line = lineRefs.current[activeIndex];
    const list = listRef.current;
    if (!line || !list) return;
    const top = line.offsetTop - list.clientHeight / 2 + line.clientHeight / 2;
    list.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }, [activeIndex]);

  const seekTo = useCallback((line: Lyric) => {
    const start = Math.max(0, line.startTimeMs ?? 0);
    playerEngine.seek(start, true);
    setNowMs(start);
  }, []);

  return (
    <div className="relative flex h-full w-full min-h-0 flex-col">
      <div
        ref={listRef}
        className="relative h-full w-full overflow-y-auto overscroll-contain px-[28px] py-[38%]"
        style={{
          scrollbarWidth: "none",
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 16%, black 84%, transparent 100%)",
        }}
      >
        {lyrics.map((line, index) => {
          const active = index === activeIndex;
          const done = index < activeIndex;
          const parts = line.parts?.length ? line.parts : null;
          return (
            <button
              key={`${index}-${line.startTimeMs ?? 0}`}
              ref={(node) => {
                lineRefs.current[index] = node;
              }}
              type="button"
              data-no-window-drag
              onClick={() => seekTo(line)}
              className={cn(
                "group block w-full cursor-pointer rounded-[14px] border-0 bg-transparent px-[10px] py-[9px] text-center font-montserrat leading-[1.35] transition-[opacity,transform,filter] duration-300 select-none",
                active
                  ? "scale-[1.02] text-[26px] font-[700] opacity-100 drop-shadow-[0_2px_16px_rgba(255,255,255,0.28)]"
                  : done
                    ? "text-[22px] font-[600] text-white/35 hover:text-white/60"
                    : "text-[22px] font-[600] text-white/55 hover:text-white/85",
              )}
            >
              {line.isInstrumental ? (
                <span className="text-white/50">♪</span>
              ) : parts ? (
                <span>
                  {parts.map((part: any, partIndex: number) => {
                    const text = part.words ?? part.text ?? "";
                    const start = part.startTimeMs ?? line.startTimeMs ?? 0;
                    const end = part.endTimeMs ?? (line as any).endTimeMs ?? (start + 400);
                    const passed = active && nowMs + ACTIVE_LEAD_MS >= end;
                    const current = active && nowMs + ACTIVE_LEAD_MS >= start && !passed;
                    return (
                      <span
                        key={partIndex}
                        className={cn(
                          "transition-[color,opacity,text-shadow] duration-100",
                          passed ? "text-white" : current ? "text-white opacity-100 drop-shadow-[0_0_14px_rgba(255,255,255,0.35)]" : active ? "text-white/45" : "inherit",
                        )}
                      >
                        {text}
                      </span>
                    );
                  })}
                </span>
              ) : (
                line.words
              )}
            </button>
          );
        })}
      </div>

      <div className="pointer-events-none absolute bottom-[6px] left-0 right-0 flex justify-center">
        <span className="font-montserrat text-[11px] font-[500] tracking-[0.02em] text-white/35">
          Tap a line to jump
        </span>
      </div>
    </div>
  );
}

export default SyncedLyricsView;
