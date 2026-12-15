import type { LyricsCandidate, LyricsSyncLevel } from "@/shared/contracts/lyrics";

type LrclibResponse = {
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
  instrumental?: boolean;
};

export interface LrclibLyricsResult {
  lyrics: string;
  format: "lrc" | "plain";
  syncLevel: LyricsSyncLevel;
  contentKind: LyricsCandidate["contentKind"];
  provider: string;
}

export async function fetchLrclibLyrics(
  artist: string,
  song: string,
  durationMs: number | undefined,
  signal?: AbortSignal,
): Promise<LrclibLyricsResult | null> {
  const artistName = artist.trim();
  const trackName = song.trim();
  if (!artistName || !trackName) return null;

  const url = new URL("https://lrclib.net/api/get");
  url.searchParams.set("artist_name", artistName);
  url.searchParams.set("track_name", trackName);
  if (durationMs && Number.isFinite(durationMs) && durationMs > 0) {
    url.searchParams.set("duration", String(Math.round(durationMs / 1000)));
  }

  const res = await fetch(url.toString(), {
    method: "GET",
    headers: { accept: "application/json" },
    signal,
  });
  if (!res.ok) return null;
  const json = (await res.json()) as LrclibResponse;
  if (json.instrumental) return null;

  const synced = (json.syncedLyrics || "").trim();
  if (synced) {
    return {
      lyrics: synced,
      format: "lrc",
      syncLevel: "line_level",
      contentKind: "line_synced",
      provider: "LRCLIB",
    };
  }

  const plain = (json.plainLyrics || "").trim();
  if (plain) {
    return {
      lyrics: plain,
      format: "plain",
      syncLevel: "plain",
      contentKind: "plain",
      provider: "LRCLIB",
    };
  }

  return null;
}
