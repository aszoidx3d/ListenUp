// YouTube Music lyrics, following the same API flow as gytmdl/ytmusicapi:
//   1. POST /next for the video and read the lyrics tab's browseId (MPLYt...)
//   2. POST /browse that id
//      - the web client returns plain lyrics in a musicDescriptionShelfRenderer
//      - the Android Music client returns timed lines in timedLyricsModel
//
// Timed lines are converted to LRC so Listen Up's existing parser can render them
// with line-level sync. Everything here is anonymous: no account is required.
import {
  postInnertube,
  WEB_REMIX_PROFILE,
  type InnertubeProfile,
} from "./innertubeClient";
import { asArray, asRecord, type JsonRecord } from "@/shared/utils/json";
import { getPageType, getText } from "./innertubeJson";
import { InnertubeError } from "./innertubeClient";
import type {
  LyricsCandidate,
  LyricsFormat,
  LyricsSyncLevel,
} from "@/shared/contracts/lyrics";

export interface YtMusicLyricsResult {
  /** LRC (timed) or plain text, ready for Listen Up's lyrics parser. */
  lyrics: string;
  /** e.g. "Source: LyricFind". */
  source: string;
  syncType: "synced" | "plain";
}

interface TimedLyricLine {
  text: string;
  startMs: number | null;
  endMs: number | null;
}

// ytmusicapi's `as_mobile()` only swaps these two context fields while keeping
// the web headers, which is what makes YouTube return the timed lyrics model.
const TIMED_LYRICS_PROFILE: InnertubeProfile = {
  ...WEB_REMIX_PROFILE,
  extraContext: {
    clientName: "ANDROID_MUSIC",
    clientVersion: "7.21.50",
  },
};

function jsonPointer(obj: unknown, path: string): unknown {
  const parts = path.split("/").filter(Boolean);
  let current: unknown = obj;
  for (const part of parts) {
    if (current === null || current === undefined) return undefined;
    if (Array.isArray(current)) {
      const index = Number.parseInt(part, 10);
      if (Number.isNaN(index)) return undefined;
      current = current[index];
    } else {
      current = asRecord(current)?.[part];
    }
  }
  return current;
}

function numberValue(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/** Browse id of the "Lyrics" tab inside a /next watch response. */
function extractLyricsBrowseId(response: unknown): string | null {
  const tabs = asArray(
    jsonPointer(
      response,
      "contents/singleColumnMusicWatchNextResultsRenderer/tabbedRenderer/watchNextTabbedResultsRenderer/tabs",
    ),
  );

  for (const tab of tabs) {
    const tabRenderer = asRecord(asRecord(tab)?.tabRenderer);
    if (!tabRenderer || "unselectable" in tabRenderer) continue;

    const endpoint = asRecord(asRecord(tabRenderer.endpoint)?.browseEndpoint);
    if (!endpoint) continue;

    const isLyricsTab =
      getPageType(endpoint) === "MUSIC_PAGE_TYPE_TRACK_LYRICS" ||
      getText(tabRenderer.title)?.toLowerCase() === "lyrics";
    if (!isLyricsTab) continue;

    const browseId = endpoint.browseId;
    if (typeof browseId === "string" && browseId) return browseId;
  }

  return null;
}

/** Plain lyrics from a web-client /browse response. */
function parsePlainLyrics(
  response: unknown,
): { lyrics: string; source: string } | null {
  const sections = asArray(
    jsonPointer(response, "contents/sectionListRenderer/contents"),
  );

  for (const section of sections) {
    const shelf = asRecord(asRecord(section)?.musicDescriptionShelfRenderer);
    if (!shelf) continue;

    const lyrics = getText(shelf.description)?.trim();
    if (!lyrics) continue;

    const footer = asRecord(shelf.footer);
    const source = getText(footer) ?? "YouTube Music";
    return { lyrics, source };
  }

  return null;
}

/** Finds the `lyricsData` object no matter which renderer wrapped it. */
function findTimedLyricsData(value: unknown, depth = 0): JsonRecord | null {
  if (depth > 16) return null;

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findTimedLyricsData(item, depth + 1);
      if (found) return found;
    }
    return null;
  }

  const record = asRecord(value);
  if (!record) return null;
  if (Array.isArray(record.timedLyricsData)) return record;

  for (const key of Object.keys(record)) {
    const found = findTimedLyricsData(record[key], depth + 1);
    if (found) return found;
  }
  return null;
}

function parseTimedLyrics(
  response: unknown,
): { lines: TimedLyricLine[]; source: string } | null {
  const data = findTimedLyricsData(response);
  if (!data) return null;

  const lines: TimedLyricLine[] = [];
  for (const raw of asArray(data.timedLyricsData)) {
    const item = asRecord(raw);
    if (!item) continue;

    const text =
      typeof item.lyricLine === "string" ? item.lyricLine.trim() : "";
    if (!text) continue;

    const cue = asRecord(item.cueRange);
    lines.push({
      text,
      startMs: numberValue(cue?.startTimeMilliseconds),
      endMs: numberValue(cue?.endTimeMilliseconds),
    });
  }

  if (lines.length === 0) return null;
  const source =
    typeof data.sourceMessage === "string" && data.sourceMessage.trim()
      ? data.sourceMessage.trim()
      : "YouTube Music";
  return { lines, source };
}

function lrcTimestamp(ms: number): string {
  const totalSeconds = Math.max(0, ms) / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  return `[${String(minutes).padStart(2, "0")}:${seconds
    .toFixed(2)
    .padStart(5, "0")}]`;
}

/** Timed lines -> LRC. Lines without a cue fall back to plain text. */
function timedLyricsToLrc(lines: TimedLyricLine[]): {
  lyrics: string;
  synced: boolean;
} {
  const timed = lines.filter((line) => line.startMs !== null);
  if (timed.length === 0) {
    return { lyrics: lines.map((line) => line.text).join("\n"), synced: false };
  }
  return {
    lyrics: timed
      .map((line) => `${lrcTimestamp(line.startMs ?? 0)}${line.text}`)
      .join("\n"),
    synced: true,
  };
}

export async function fetchYtMusicLyrics(
  videoId: string,
  signal?: AbortSignal,
): Promise<YtMusicLyricsResult | null> {
  try {
    const nextResponse = await postInnertube(
      "next",
      { videoId, isAudioOnly: true },
      { profile: WEB_REMIX_PROFILE, signal },
    );

    const lyricsBrowseId = extractLyricsBrowseId(nextResponse);
    if (!lyricsBrowseId) return null;

    const browse = await postInnertube(
      "browse",
      { browseId: lyricsBrowseId },
      { profile: WEB_REMIX_PROFILE, signal },
    );

    const timedFromWeb = parseTimedLyrics(browse);
    if (timedFromWeb) {
      const lrc = timedLyricsToLrc(timedFromWeb.lines);
      return {
        lyrics: lrc.lyrics,
        source: timedFromWeb.source,
        syncType: lrc.synced ? "synced" : "plain",
      };
    }

    const plainFromWeb = parsePlainLyrics(browse);

    // The web client sometimes only serves plain text. Asking again with the
    // Android Music client context usually yields word/line timings.
    let timedFromMobile: ReturnType<typeof parseTimedLyrics> = null;
    let plainFromMobile: ReturnType<typeof parsePlainLyrics> = null;
    try {
      const mobileBrowse = await postInnertube(
        "browse",
        { browseId: lyricsBrowseId },
        { profile: TIMED_LYRICS_PROFILE, signal },
      );
      timedFromMobile = parseTimedLyrics(mobileBrowse);
      if (!timedFromMobile) plainFromMobile = parsePlainLyrics(mobileBrowse);
    } catch (error) {
      if (signal?.aborted) throw error;
      // Timed lyrics are a bonus; keep whatever the web client returned.
    }

    if (timedFromMobile) {
      const lrc = timedLyricsToLrc(timedFromMobile.lines);
      return {
        lyrics: lrc.lyrics,
        source: timedFromMobile.source,
        syncType: lrc.synced ? "synced" : "plain",
      };
    }

    const plain = plainFromWeb ?? plainFromMobile;
    if (!plain) return null;
    return {
      lyrics: plain.lyrics,
      source: plain.source,
      syncType: "plain",
    };
  } catch (error) {
    if (error instanceof InnertubeError && error.status === 404) {
      return null;
    }
    if (signal?.aborted) throw error;
    // Lyrics are optional; never break playback because of them.
    console.warn("[innertubeLyrics] Failed to fetch lyrics:", error);
    return null;
  }
}

/** Wraps a YouTube Music result in the candidate shape Listen Up caches/renders. */
export function createLyricsCandidateFromYtMusic(
  trackTitle: string,
  trackArtists: string,
  trackDurationMs: number,
  ytMusicResult: YtMusicLyricsResult,
): LyricsCandidate {
  const synced = ytMusicResult.syncType === "synced";
  const format: LyricsFormat = synced ? "lrc" : "plain";
  const syncLevel: LyricsSyncLevel = synced ? "line_level" : "plain";
  const contentKind = synced ? "line_synced" : "plain";

  return {
    provider: "YouTube Music",
    contentKind,
    syncLevel,
    topPriority: synced,
    quality: {
      total: synced ? 86 : 58,
      match: 90,
      content: synced ? 85 : 70,
      sync: synced ? 85 : 0,
      source: 80,
      reasons: ["YouTube Music", synced ? "synced" : "plain"],
    },
    lyrics: {
      format,
      content: ytMusicResult.lyrics,
    },
    matchedTrack: {
      title: trackTitle,
      artists: trackArtists
        .split(",")
        .map((artist) => artist.trim())
        .filter(Boolean),
      durationMs: trackDurationMs,
    },
  };
}
