// Android implementation of the local-library / saved-tracks bridge methods.
//
// Desktop stores these as files on disk and serves them through the
// privileged `listenup-local://` scheme. Android WebView cannot register custom
// schemes, so the same payloads live in IndexedDB and are exposed through
// object URLs. Object URLs only hold a handle on the blob (the bytes stay on
// disk), so pre-resolving one per track is cheap.
import { parseBlob } from "music-metadata";
import type {
  LocalImportResult,
  LocalLibraryUsage,
  LocalTrackRecord,
} from "@/shared/media/local";
import type {
  SavedLibraryUsage,
  SavedLyricsState,
  SavedTrackInput,
  SavedTrackRecord,
} from "@/shared/media/saved";
import type { SavedTracksPartUsage } from "../../electron/saved-tracks/types";
import { setMediaUrlResolver, type MediaUrlKind } from "./media-url-resolver";

const DB_NAME = "listenup.android.media";
const DB_VERSION = 1;

const LOCAL_TRACKS = "localTracks";
const LOCAL_AUDIO = "localAudio";
const LOCAL_COVERS = "localCovers";
const SAVED_TRACKS = "savedTracks";
const SAVED_AUDIO = "savedAudio";
const SAVED_COVERS = "savedCovers";
const SAVED_LYRICS = "savedLyrics";

const HASH_PREFIX_BYTES = 256 * 1024;
const MAX_COVER_BYTES = 10 * 1024 * 1024;

const MIME_BY_EXTENSION: Record<string, string> = {
  mp3: "audio/mpeg",
  flac: "audio/flac",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  webm: "audio/webm",
};

const AUDIO_EXTENSIONS: Record<string, string> = {
  "audio/webm": "webm",
  "video/webm": "webm",
  "audio/mp4": "m4a",
  "video/mp4": "m4a",
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/ogg": "ogg",
  "audio/opus": "opus",
  "audio/flac": "flac",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const PICK_ACCEPT = "audio/*,.mp3,.flac,.m4a,.aac,.ogg,.oga,.opus,.wav,.webm";

interface BlobEntry {
  id: string;
  blob: Blob;
  mimeType: string;
  size: number;
}

interface LyricsEntry {
  key: string;
  json: unknown;
}

type SavedTrackRow = SavedTrackRecord;

interface LocalTrackRow extends LocalTrackRecord {}

let database: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(LOCAL_TRACKS))
        db.createObjectStore(LOCAL_TRACKS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(LOCAL_AUDIO))
        db.createObjectStore(LOCAL_AUDIO, { keyPath: "id" });
      if (!db.objectStoreNames.contains(LOCAL_COVERS))
        db.createObjectStore(LOCAL_COVERS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(SAVED_TRACKS))
        db.createObjectStore(SAVED_TRACKS, { keyPath: "key" });
      if (!db.objectStoreNames.contains(SAVED_AUDIO))
        db.createObjectStore(SAVED_AUDIO, { keyPath: "key" });
      if (!db.objectStoreNames.contains(SAVED_COVERS))
        db.createObjectStore(SAVED_COVERS, { keyPath: "key" });
      if (!db.objectStoreNames.contains(SAVED_LYRICS))
        db.createObjectStore(SAVED_LYRICS, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("indexedDB failed"));
  });
  return database;
}

function run<T>(
  store: string,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDatabase().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(store, mode);
        const request = operation(transaction.objectStore(store));
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      }),
  );
}

const getAll = <T>(store: string) =>
  run<T[]>(store, "readonly", (target) => target.getAll() as IDBRequest<T[]>);
const put = (store: string, value: unknown) =>
  run(store, "readwrite", (target) => target.put(value));
const remove = (store: string, key: string) =>
  run(store, "readwrite", (target) => target.delete(key));
const clear = (store: string) =>
  run(store, "readwrite", (target) => target.clear());

// ---------------------------------------------------------------- object urls

const localAudioUrls = new Map<string, string>();
const localCoverUrls = new Map<string, string>();
const savedAudioUrls = new Map<string, string>();
const savedCoverUrls = new Map<string, string>();

function createUrl(entry: BlobEntry | undefined): string | null {
  if (!entry?.blob || entry.size === 0) return null;
  try {
    const blob =
      entry.blob.type || !entry.mimeType
        ? entry.blob
        : entry.blob.slice(0, entry.blob.size, entry.mimeType);
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

function replaceUrl(map: Map<string, string>, key: string, entry?: BlobEntry) {
  const previous = map.get(key);
  const next = createUrl(entry);
  if (previous) URL.revokeObjectURL(previous);
  if (next) map.set(key, next);
  else map.delete(key);
}

function revokeAll(map: Map<string, string>) {
  for (const url of map.values()) URL.revokeObjectURL(url);
  map.clear();
}

function mediaUrl(kind: MediaUrlKind, id: string): string | null {
  switch (kind) {
    case "local-audio":
      return localAudioUrls.get(id) ?? null;
    case "local-cover":
      return localCoverUrls.get(id) ?? null;
    case "saved-audio":
      return savedAudioUrls.get(id) ?? null;
    case "saved-cover":
      return savedCoverUrls.get(id) ?? null;
  }
}

// -------------------------------------------------------------------- hashing

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
  return out;
}

async function digest(algorithm: "SHA-1" | "SHA-256", data: ArrayBuffer) {
  return new Uint8Array(await crypto.subtle.digest(algorithm, data));
}

/** Content id from the first chunk + exact size (keeps big files cheap). */
async function contentId(blob: Blob): Promise<string> {
  const head = await blob
    .slice(0, Math.min(blob.size, HASH_PREFIX_BYTES))
    .arrayBuffer();
  const combined = new Uint8Array(head.byteLength + 8);
  combined.set(new Uint8Array(head), 0);
  new DataView(combined.buffer).setFloat64(head.byteLength, blob.size, true);
  return bytesToHex(await digest("SHA-256", combined.buffer)).slice(0, 20);
}

async function savedTrackKey(trackId: string): Promise<string> {
  const data = new TextEncoder().encode(trackId);
  return bytesToHex(await digest("SHA-1", data.buffer)).slice(0, 20);
}

// ------------------------------------------------------------------ metadata

interface TrackTags {
  title: string;
  artist: string;
  album?: string;
  durationMs: number;
  cover?: { data: Uint8Array; mimeType: string };
}

function namesFromFileName(fileName: string): {
  title: string;
  artist: string;
} {
  const base = fileName.replace(/\.[^./\\]+$/, "").trim();
  const cleaned = base.replace(/^\d{1,3}[\s.\-_]+/, "").trim() || base;
  const separator = cleaned.indexOf(" - ");
  if (separator > 0)
    return {
      artist: cleaned.slice(0, separator).trim(),
      title: cleaned.slice(separator + 3).trim(),
    };
  return { title: cleaned, artist: "" };
}

function extensionOf(fileName: string): string {
  const match = /\.([^./\\]+)$/.exec(fileName);
  return match ? match[1].toLowerCase() : "";
}

function mimeForFile(file: File): string {
  const extension = extensionOf(file.name);
  return (
    MIME_BY_EXTENSION[extension] ||
    (file.type && file.type !== "application/octet-stream"
      ? file.type
      : "application/octet-stream")
  );
}

async function readTags(file: File): Promise<TrackTags> {
  const fallback = namesFromFileName(file.name);
  try {
    const { common, format } = await parseBlob(file, { duration: true });
    const picture = common.picture?.[0];
    const coverMime = picture?.format
      ?.toLowerCase()
      .replace("image/jpg", "image/jpeg");
    return {
      title: common.title?.trim() || fallback.title,
      artist:
        common.artists?.join(", ").trim() ||
        common.artist?.trim() ||
        fallback.artist,
      ...(common.album?.trim() ? { album: common.album.trim() } : {}),
      durationMs: Math.round((format.duration ?? 0) * 1000),
      ...(picture && coverMime && IMAGE_EXTENSIONS[coverMime]
        ? { cover: { data: picture.data, mimeType: coverMime } }
        : {}),
    };
  } catch {
    return { ...fallback, durationMs: 0 };
  }
}

// --------------------------------------------------------------- local tracks

async function importFiles(files: File[]): Promise<LocalImportResult> {
  const result: LocalImportResult = { added: [], duplicates: 0, failed: [] };
  if (files.length === 0) return result;

  const existing = new Set(
    (await getAll<LocalTrackRow>(LOCAL_TRACKS)).map((record) => record.id),
  );
  let offset = 0;
  for (const file of files) {
    try {
      const id = await contentId(file);
      if (existing.has(id)) {
        result.duplicates += 1;
        continue;
      }
      const tags = await readTags(file);
      const extension = extensionOf(file.name) || "bin";
      const mimeType = mimeForFile(file);
      const addedAt = Date.now() + offset++;

      const audioEntry: BlobEntry = {
        id,
        blob: file,
        mimeType,
        size: file.size,
      };
      await put(LOCAL_AUDIO, audioEntry);
      replaceUrl(localAudioUrls, id, audioEntry);

      let coverFile: string | undefined;
      if (tags.cover && tags.cover.data.byteLength <= MAX_COVER_BYTES) {
        const coverExtension = IMAGE_EXTENSIONS[tags.cover.mimeType] ?? "jpg";
        coverFile = `${id}.${coverExtension}`;
        const coverEntry: BlobEntry = {
          id,
          blob: new Blob([tags.cover.data as unknown as BlobPart], {
            type: tags.cover.mimeType,
          }),
          mimeType: tags.cover.mimeType,
          size: tags.cover.data.byteLength,
        };
        await put(LOCAL_COVERS, coverEntry);
        replaceUrl(localCoverUrls, id, coverEntry);
      }

      const record: LocalTrackRecord = {
        id,
        title: tags.title,
        artist: tags.artist,
        ...(tags.album ? { album: tags.album } : {}),
        durationMs: tags.durationMs,
        fileName: file.name,
        audioFile: `${id}.${extension}`,
        mimeType,
        ...(coverFile ? { coverFile } : {}),
        byteSize: file.size,
        addedAt,
      };
      await put(LOCAL_TRACKS, record);
      existing.add(id);
      result.added.push(record);
    } catch {
      result.failed.push(file.name);
    }
  }
  return result;
}

function pickFiles(): Promise<File[] | null> {
  return new Promise((resolve) => {
    let settled = false;
    const input = document.createElement("input");
    input.type = "file";
    input.accept = PICK_ACCEPT;
    input.multiple = true;
    input.style.position = "fixed";
    input.style.left = "-9999px";
    document.body.appendChild(input);

    let cancelTimer: number | null = null;
    const cleanup = () => {
      if (cancelTimer !== null) window.clearTimeout(cancelTimer);
      window.removeEventListener("focus", onFocus);
      input.remove();
    };
    const finish = (files: File[] | null) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(files);
    };
    // Android WebView does not fire an event on cancel: the picker just closes
    // and the window regains focus.
    const onFocus = () => {
      if (cancelTimer !== null) window.clearTimeout(cancelTimer);
      cancelTimer = window.setTimeout(() => finish(null), 1200);
    };

    input.addEventListener("change", () => {
      const files = Array.from(input.files ?? []);
      finish(files.length > 0 ? files : null);
    });
    window.addEventListener("focus", onFocus);
    input.click();
  });
}

// --------------------------------------------------------------- saved tracks

async function saveSavedTrack(
  input: SavedTrackInput,
): Promise<SavedTrackRecord | null> {
  const baseMime = input.mimeType.split(";")[0].trim().toLowerCase();
  const extension = AUDIO_EXTENSIONS[baseMime];
  if (!extension || !input.audio || input.audio.byteLength === 0) return null;

  const key = await savedTrackKey(input.meta.trackId);
  const previous = (await getAll<SavedTrackRow>(SAVED_TRACKS)).find(
    (record) => record.key === key,
  );

  const audioEntry: BlobEntry = {
    id: key,
    blob: new Blob([input.audio as unknown as BlobPart], { type: baseMime }),
    mimeType: baseMime,
    size: input.audio.byteLength,
  };
  // saved* stores are keyed by `key`
  await run(SAVED_AUDIO, "readwrite", (store) =>
    store.put({ ...audioEntry, key }),
  );
  replaceUrl(savedAudioUrls, key, audioEntry);

  let coverFile: string | undefined;
  const coverMime = input.cover?.mimeType.split(";")[0].trim().toLowerCase();
  const coverExtension = coverMime ? IMAGE_EXTENSIONS[coverMime] : undefined;
  if (
    input.cover &&
    coverMime &&
    coverExtension &&
    input.cover.data.byteLength > 0 &&
    input.cover.data.byteLength <= MAX_COVER_BYTES
  ) {
    coverFile = `${key}.${coverExtension}`;
    const coverEntry: BlobEntry = {
      id: key,
      blob: new Blob([input.cover.data as unknown as BlobPart], {
        type: coverMime,
      }),
      mimeType: coverMime,
      size: input.cover.data.byteLength,
    };
    await run(SAVED_COVERS, "readwrite", (store) =>
      store.put({ ...coverEntry, key }),
    );
    replaceUrl(savedCoverUrls, key, coverEntry);
  } else if (previous?.coverFile) {
    coverFile = previous.coverFile;
  }

  let lyrics = previous?.lyrics;
  if (input.lyricsState === "found" && input.lyrics !== undefined) {
    await put(SAVED_LYRICS, { key, json: input.lyrics } satisfies LyricsEntry);
    lyrics = "found";
  } else if (input.lyricsState === "missing") {
    await remove(SAVED_LYRICS, key);
    lyrics = "missing";
  }

  const record: SavedTrackRecord = {
    ...input.meta,
    key,
    audioFile: `${key}.${extension}`,
    mimeType: baseMime.replace(/^video\//, "audio/"),
    ...(coverFile ? { coverFile } : {}),
    byteSize: input.audio.byteLength,
    savedAt: previous?.savedAt ?? Date.now(),
    ...(lyrics ? { lyrics } : {}),
  };
  await put(SAVED_TRACKS, record);
  return record;
}

async function removeSavedTracks(trackIds: string[]): Promise<number> {
  const removing = new Set(trackIds);
  const records = await getAll<SavedTrackRow>(SAVED_TRACKS);
  const gone = records.filter((record) => removing.has(record.trackId));
  for (const record of gone) {
    await remove(SAVED_TRACKS, record.key);
    await remove(SAVED_AUDIO, record.key);
    await remove(SAVED_COVERS, record.key);
    await remove(SAVED_LYRICS, record.key);
    replaceUrl(savedAudioUrls, record.key);
    replaceUrl(savedCoverUrls, record.key);
  }
  return gone.length;
}

async function savedUsage(): Promise<SavedLibraryUsage> {
  const [records, audio, covers, lyrics] = await Promise.all([
    getAll<SavedTrackRow>(SAVED_TRACKS),
    getAll<BlobEntry>(SAVED_AUDIO),
    getAll<BlobEntry>(SAVED_COVERS),
    getAll<LyricsEntry>(SAVED_LYRICS),
  ]);
  const bytes =
    [...audio, ...covers].reduce(
      (total, entry) => total + (entry.size || 0),
      0,
    ) +
    lyrics.reduce(
      (total, entry) => total + new Blob([JSON.stringify(entry.json)]).size,
      0,
    );
  let freeBytes: number | null = null;
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.quota != null && estimate?.usage != null)
      freeBytes = Math.max(0, estimate.quota - estimate.usage);
  } catch {
    freeBytes = null;
  }
  return { count: records.length, bytes, freeBytes };
}

// ------------------------------------------------------------------ hydration

let hydration: Promise<void> | null = null;

function hydrate(): Promise<void> {
  hydration ??= (async () => {
    const [
      localRecords,
      localAudio,
      localCovers,
      savedRecords,
      savedAudio,
      savedCovers,
    ] = await Promise.all([
      getAll<LocalTrackRow>(LOCAL_TRACKS),
      getAll<BlobEntry>(LOCAL_AUDIO),
      getAll<BlobEntry>(LOCAL_COVERS),
      getAll<SavedTrackRow>(SAVED_TRACKS),
      getAll<BlobEntry>(SAVED_AUDIO),
      getAll<BlobEntry>(SAVED_COVERS),
    ]);

    const audioById = new Map(localAudio.map((entry) => [entry.id, entry]));
    const coverById = new Map(localCovers.map((entry) => [entry.id, entry]));
    for (const record of localRecords) {
      replaceUrl(localAudioUrls, record.id, audioById.get(record.id));
      if (record.coverFile)
        replaceUrl(localCoverUrls, record.id, coverById.get(record.id));
    }

    const savedAudioByKey = new Map(
      savedAudio.map((entry) => [entry.id, entry]),
    );
    const savedCoverByKey = new Map(
      savedCovers.map((entry) => [entry.id, entry]),
    );
    for (const record of savedRecords) {
      replaceUrl(savedAudioUrls, record.key, savedAudioByKey.get(record.key));
      if (record.coverFile)
        replaceUrl(savedCoverUrls, record.key, savedCoverByKey.get(record.key));
    }
  })().catch(() => {
    // a broken database should not take the app down
  });
  return hydration;
}

// ------------------------------------------------------------- bridge surface

export const androidMediaLibrary = {
  async listLocalTracks(): Promise<LocalTrackRecord[]> {
    await hydrate();
    const records = await getAll<LocalTrackRow>(LOCAL_TRACKS);
    return [...records].sort((a, b) => b.addedAt - a.addedAt);
  },

  async pickLocalTracks(): Promise<LocalImportResult | null> {
    await hydrate();
    const files = await pickFiles();
    if (!files) return null;
    return importFiles(files);
  },

  async importLocalTracks(paths: string[]): Promise<LocalImportResult> {
    // Android has no filesystem paths to hand over; drag & drop is desktop-only.
    await hydrate();
    return { added: [], duplicates: 0, failed: [...paths] };
  },

  async removeLocalTracks(ids: string[]): Promise<void> {
    await hydrate();
    for (const id of ids) {
      await remove(LOCAL_TRACKS, id);
      await remove(LOCAL_AUDIO, id);
      await remove(LOCAL_COVERS, id);
      replaceUrl(localAudioUrls, id);
      replaceUrl(localCoverUrls, id);
    }
  },

  async removeAllLocalTracks(): Promise<number> {
    await hydrate();
    const count = (await getAll<LocalTrackRow>(LOCAL_TRACKS)).length;
    await Promise.all([
      clear(LOCAL_TRACKS),
      clear(LOCAL_AUDIO),
      clear(LOCAL_COVERS),
    ]);
    revokeAll(localAudioUrls);
    revokeAll(localCoverUrls);
    return count;
  },

  async localUsage(): Promise<LocalLibraryUsage> {
    await hydrate();
    const [records, audio, covers] = await Promise.all([
      getAll<LocalTrackRow>(LOCAL_TRACKS),
      getAll<BlobEntry>(LOCAL_AUDIO),
      getAll<BlobEntry>(LOCAL_COVERS),
    ]);
    const bytes = [...audio, ...covers].reduce(
      (total, entry) => total + (entry.size || 0),
      0,
    );
    return { count: records.length, bytes };
  },

  async listSavedTracks(): Promise<SavedTrackRecord[]> {
    await hydrate();
    return getAll<SavedTrackRow>(SAVED_TRACKS);
  },

  saveSavedTrack,

  removeSavedTracks,

  async removeAllSavedTracks(): Promise<number> {
    await hydrate();
    const count = (await getAll<SavedTrackRow>(SAVED_TRACKS)).length;
    await Promise.all([
      clear(SAVED_TRACKS),
      clear(SAVED_AUDIO),
      clear(SAVED_COVERS),
      clear(SAVED_LYRICS),
    ]);
    revokeAll(savedAudioUrls);
    revokeAll(savedCoverUrls);
    return count;
  },

  savedUsage,

  async savedUsageOf(trackIds: string[]): Promise<SavedTracksPartUsage> {
    await hydrate();
    const wanted = new Set(trackIds);
    const [records, audio, covers, lyrics] = await Promise.all([
      getAll<SavedTrackRow>(SAVED_TRACKS),
      getAll<BlobEntry>(SAVED_AUDIO),
      getAll<BlobEntry>(SAVED_COVERS),
      getAll<LyricsEntry>(SAVED_LYRICS),
    ]);
    const keys = new Set(
      records
        .filter((record) => wanted.has(record.trackId))
        .map((record) => record.key),
    );
    let bytes = 0;
    for (const entry of audio) if (keys.has(entry.id)) bytes += entry.size || 0;
    for (const entry of covers)
      if (keys.has(entry.id)) bytes += entry.size || 0;
    for (const entry of lyrics)
      if (keys.has(entry.key))
        bytes += new Blob([JSON.stringify(entry.json)]).size;
    return { count: keys.size, bytes };
  },

  async readSavedLyrics(trackId: string): Promise<unknown | null> {
    await hydrate();
    const key = await savedTrackKey(trackId);
    const entry = await run<LyricsEntry | undefined>(
      SAVED_LYRICS,
      "readonly",
      (store) => store.get(key) as IDBRequest<LyricsEntry | undefined>,
    );
    return entry?.json ?? null;
  },

  async setSavedLyrics(
    trackId: string,
    state: SavedLyricsState,
    lyrics?: unknown,
  ): Promise<boolean> {
    await hydrate();
    const key = await savedTrackKey(trackId);
    const record = await run<SavedTrackRow | undefined>(
      SAVED_TRACKS,
      "readonly",
      (store) => store.get(key) as IDBRequest<SavedTrackRow | undefined>,
    );
    if (!record) return false;
    if (state === "found") {
      if (lyrics === undefined || lyrics === null) return false;
      await put(SAVED_LYRICS, { key, json: lyrics } satisfies LyricsEntry);
    } else {
      await remove(SAVED_LYRICS, key);
    }
    await put(SAVED_TRACKS, { ...record, lyrics: state });
    return true;
  },
};

export function installAndroidMediaLibrary(): void {
  setMediaUrlResolver(mediaUrl);
  void hydrate();
  // ask the browser to keep the library instead of evicting it under pressure
  void navigator.storage?.persist?.().catch(() => {});
}
