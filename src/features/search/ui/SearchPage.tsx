import { useCallback, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Search3Line,
  CloseCircleFill,
  GridFill,
  Music2Fill,
  User2Fill,
  AlbumFill,
  PlaylistFill,
} from "@mingcute/react";
import { useTranslation } from "@/languages";
import { cn, usePageBackdrop } from "@/shared/lib";
import { mediaUrl, toClientTrack, toMaxQualityAvatarUrl } from "@/shared/api";
import { playerEngine } from "@/features/player";
import { collectionPath, collectionPreviewState } from "@/features/collection/lib/collectionPreview";
import {
  useSearchAll,
  useSearchTracks,
  useSearchArtists,
  useSearchAlbums,
  useSearchPlaylists,
  useSearchHistoryStore,
} from "@/features/search";
import SearchResultsList from "./SearchResultsList";
import { SearchHistoryList } from "./SearchHistoryList";
import { useOfflineModeStore } from "@/features/connectivity";
import { usePlaylistsList, useExternalItems, useYoutubeLibraryItems } from "@/features/library/hooks";
import { useLikesCover } from "@/features/library/hooks/useLikesCover";
import { useSavedTracks } from "@/features/library/saved/hooks/useSavedTracks";
import type { LibraryItemViewModel } from "@/features/library/types";

type SearchFilterKey = "all" | "tracks" | "artists" | "albums" | "playlists";

function sortByRecent(items: LibraryItemViewModel[]) {
  return [...items].sort((a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime());
}

function SavedPlaylistsSection() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const likesCover = useLikesCover();
  const { data: playlistsData } = usePlaylistsList();
  const { data: externalPlaylistItems = [] } = useExternalItems("playlist");
  const youtubeItems = useYoutubeLibraryItems();
  const { tracks: savedTracks, isLoading: savedTracksLoading } = useSavedTracks();
  const offline = useOfflineModeStore((s) => s.offline);

  const playlistItems: LibraryItemViewModel[] = useMemo(() => {
    if (!playlistsData) return [];
    return (playlistsData.playlists ?? []).map((playlist) => ({
      id: playlist.id,
      title: playlist.title,
      subtitle: t("common.tracks", { count: playlist.trackCount }),
      imageUrl: playlist.coverUrl || "",
      coverUrls: playlist.coverUrls,
      kind: "playlist" as const,
      isOwned: true,
      href: `/library/playlist?id=${encodeURIComponent(playlist.id)}`,
      addedAt: playlist.updatedAt || playlist.createdAt || new Date().toISOString(),
    }));
  }, [playlistsData, t]);

  const youtubePlaylistItems = useMemo(
    () => youtubeItems.filter((i) => i.kind === "playlist"),
    [youtubeItems],
  );

  const allPlaylists = useMemo(
    () =>
      sortByRecent([...playlistItems, ...externalPlaylistItems, ...youtubePlaylistItems]).slice(
        0,
        18,
      ),
    [playlistItems, externalPlaylistItems, youtubePlaylistItems],
  );

  return (
    <div className="px-[12px] pb-[24px]">
      <div className="mt-[18px] mb-[10px] flex items-center justify-between gap-3">
        <h2 className="m-0 text-[18px] font-[700] text-text-primary tracking-tight">
          {t("common.playlists")}
        </h2>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-[16px]">
        <button
          type="button"
          onClick={() => navigate("/library/saved")}
          className="group flex flex-col gap-[8px] cursor-pointer bg-transparent border-0 p-0 text-left"
        >
          <div className="relative aspect-square w-full overflow-hidden rounded-control">
            <img
              src={likesCover}
              alt=""
              draggable={false}
              className="h-full w-full object-cover select-none"
            />
          </div>
          <div className="flex flex-col gap-[2px] min-w-0">
            <span className="truncate text-label font-[500] text-text-primary">
              {t("library.saved.title")}
            </span>
            <span className="truncate text-body text-text-tertiary">
              {savedTracksLoading ? "..." : t("common.songs", { count: savedTracks.length })}
            </span>
          </div>
        </button>

        {allPlaylists.map((item) => (
          <button
            key={`${item.kind}-${item.id}`}
            type="button"
            onClick={() => item.href && navigate(item.href)}
            className="group flex flex-col gap-[8px] cursor-pointer bg-transparent border-0 p-0 text-left"
          >
            <div className="relative aspect-square w-full overflow-hidden rounded-control bg-fill-hover">
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt=""
                  draggable={false}
                  className="h-full w-full object-cover select-none"
                />
              ) : null}
            </div>
            <div className="flex flex-col gap-[2px] min-w-0">
              <span className="truncate text-label font-[500] text-text-primary">{item.title}</span>
              <span className="truncate text-body text-text-tertiary">{item.subtitle}</span>
            </div>
          </button>
        ))}
      </div>

      {!offline && allPlaylists.length === 0 && (
        <p className="mt-[10px] text-caption text-text-tertiary m-0">
          {t("library.empty_playlists_hint")}
        </p>
      )}
    </div>
  );
}

export default function SearchPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const offline = useOfflineModeStore((s) => s.offline);
  const likesCover = useLikesCover();
  usePageBackdrop(likesCover, { blur: 56, dim: 0.22 });

  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<SearchFilterKey>("all");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchScrollRef = useRef<HTMLDivElement>(null);
  const [searchScrollMask, setSearchScrollMask] = useState(
    "linear-gradient(to bottom, black 0%, black 100%)",
  );

  const filterKeys: SearchFilterKey[] = ["all", "tracks", "artists", "albums", "playlists"];
  const filterLabels: Record<SearchFilterKey, string> = {
    all: t("common.all"),
    tracks: t("common.songs"),
    artists: t("common.artists"),
    albums: t("common.albums"),
    playlists: t("common.playlists"),
  };

  const isAll = activeFilter === "all";
  const isTrack = activeFilter === "tracks";
  const isArtist = activeFilter === "artists";
  const isAlbum = activeFilter === "albums";
  const isPlaylist = activeFilter === "playlists";
  const hasSearchQuery = searchQuery.trim().length > 0;

  const addHistoryItem = useSearchHistoryStore((s) => s.addItem);
  const historyItems = useSearchHistoryStore((s) => s.items);

  const { items: allResults, loading: allLoading, hasLoaded: allHasLoaded, runNow: runAllNow, partialWarning } =
    useSearchAll(searchQuery, { enabled: !offline && isAll, limit: 20, debounceMs: 320 });
  const { tracks: trackResults, loading: trackLoading, hasLoaded: trackHasLoaded, runNow: runTrackNow } =
    useSearchTracks(searchQuery, { enabled: !offline && isTrack, limit: 20, debounceMs: 320 });
  const { artists: artistResults, loading: artistLoading, hasLoaded: artistHasLoaded, runNow: runArtistNow } =
    useSearchArtists(searchQuery, { enabled: !offline && isArtist, limit: 20, debounceMs: 320 });
  const { albums: albumResults, loading: albumLoading, hasLoaded: albumHasLoaded, runNow: runAlbumNow } =
    useSearchAlbums(searchQuery, { enabled: !offline && isAlbum, limit: 20, debounceMs: 320 });
  const { playlists: playlistResults, loading: playlistLoading, hasLoaded: playlistHasLoaded, runNow: runPlaylistNow } =
    useSearchPlaylists(searchQuery, { enabled: !offline && isPlaylist, limit: 20, debounceMs: 320 });

  const updateSearchMask = useCallback(() => {
    const el = searchScrollRef.current;
    if (!el) return;
    const { scrollTop, clientHeight, scrollHeight } = el;
    const showTop = scrollTop > 1;
    const showBottom = scrollTop + clientHeight < scrollHeight - 1;
    let stops = showTop ? "transparent 0%, black 7%, " : "black 0%, black 7%, ";
    stops += showBottom ? "black 93%, transparent 100%" : "black 93%, black 100%";
    setSearchScrollMask(`linear-gradient(to bottom, ${stops})`);
  }, []);

  const searchResults = useMemo(() => {
    if (isAll) {
      return allResults.map((item: any) => {
        const coverUrl = item.cover ? mediaUrl(item.cover.url) : (item.coverUrl ?? "");
        if (item.type === "track") {
          const clientTrack = toClientTrack(item);
          return {
            ...clientTrack,
            ...item,
            _type: "track",
            coverUrl: clientTrack.coverUrl || coverUrl,
            artists: clientTrack.artists,
            artistId: clientTrack.artistId,
            artistList: clientTrack.artistList,
          };
        }
        if (item.type === "artist") {
          return { ...item, _type: "artist", title: item.name, coverUrl: toMaxQualityAvatarUrl(coverUrl), artists: "" };
        }
        if (item.type === "album") {
          return {
            ...item,
            _type: "album",
            coverUrl,
            artists: Array.isArray(item.artists) ? item.artists.map((a: any) => a.name).join(", ") : (item.artists ?? ""),
            artistId: item.artists?.[0]?.id,
            artistList: Array.isArray(item.artists) ? item.artists.map((a: any) => ({ id: a.id, name: a.name })) : undefined,
          };
        }
        return {
          ...item,
          _type: item.type,
          coverUrl,
          artists: item.author ?? item.artists ?? "",
          artistId: item.artists?.[0]?.id,
          artistList: Array.isArray(item.artists) ? item.artists.map((a: any) => ({ id: a.id, name: a.name })) : undefined,
        };
      });
    }
    if (isTrack)
      return trackResults.map((t: any) => {
        const ct = toClientTrack(t);
        return { ...ct, ...t, _type: "track", coverUrl: ct.coverUrl || (t.cover ? mediaUrl(t.cover.url) : (t.coverUrl ?? "")), artists: ct.artists, artistId: ct.artistId, artistList: ct.artistList };
      });
    if (isArtist)
      return artistResults.map((a: any) => ({ ...a, _type: "artist", title: a.name, coverUrl: toMaxQualityAvatarUrl(a.cover ? mediaUrl(a.cover.url) : (a.coverUrl ?? "")) }));
    if (isAlbum)
      return albumResults.map((a: any) => ({
        ...a,
        _type: "album",
        coverUrl: a.cover ? mediaUrl(a.cover.url) : (a.coverUrl ?? ""),
        artists: Array.isArray(a.artists) ? a.artists.map((ar: any) => ar.name).join(", ") : (a.artists ?? ""),
        artistId: a.artists?.[0]?.id,
        artistList: Array.isArray(a.artists) ? a.artists.map((ar: any) => ({ id: ar.id, name: ar.name })) : undefined,
      }));
    if (isPlaylist)
      return playlistResults.map((p: any) => ({ ...p, _type: "playlist", coverUrl: p.cover ? mediaUrl(p.cover.url) : (p.coverUrl ?? "") }));
    return [];
  }, [isAll, isTrack, isArtist, isAlbum, isPlaylist, allResults, trackResults, artistResults, albumResults, playlistResults]);

  const searchLoading = isAll ? allLoading : isTrack ? trackLoading : isArtist ? artistLoading : isAlbum ? albumLoading : playlistLoading;
  const searchHasLoaded = isAll ? allHasLoaded : isTrack ? trackHasLoaded : isArtist ? artistHasLoaded : isAlbum ? albumHasLoaded : playlistHasLoaded;
  const isSearchEmpty = searchQuery.trim().length >= 2 && !searchLoading && searchHasLoaded && searchResults.length === 0;

  const runSearchNow = () => {
    if (isAll) return runAllNow();
    if (isTrack) return runTrackNow();
    if (isArtist) return runArtistNow();
    if (isAlbum) return runAlbumNow();
    if (isPlaylist) return runPlaylistNow();
  };

  const handlePlayFromSearch = useCallback(
    (track: any) => {
      playerEngine.primeUserGesture();
      if (!track) return;
      const durationMs = track.durationMs ?? track.duration_ms;
      const durationStr = durationMs
        ? `${Math.floor(durationMs / 60000)}:${Math.floor((durationMs % 60000) / 1000).toString().padStart(2, "0")}`
        : "";
      addHistoryItem({
        id: track.id,
        type: "track",
        title: track.title,
        subtitle: track.artists,
        coverUrl: track.coverUrl,
        explicit: track.explicit,
        duration: durationStr,
        durationMs,
        itemData: track,
      });
      void playerEngine.playTrack(track, [track], `${track.title} Radio`, track.coverUrl);
    },
    [addHistoryItem],
  );

  const handleNavigateItem = useCallback(
    (it: any) => {
      if (it._type === "artist" || it.followers !== undefined || activeFilter === "artists") {
        addHistoryItem({ id: it.id, type: "artist", title: it.name || it.title, subtitle: t("common.artists"), coverUrl: it.coverUrl, itemData: it });
        navigate(`/artist?id=${encodeURIComponent(it.id)}`);
      } else if (it._type === "playlist" || it.owner !== undefined || activeFilter === "playlists") {
        addHistoryItem({ id: it.id, type: "playlist", title: it.name || it.title, subtitle: it.author || it.owner || t("common.playlists"), coverUrl: it.coverUrl, itemData: it });
        navigate(collectionPath("playlist", it.id), { state: collectionPreviewState({ coverUrl: it.coverUrl, title: it.name || it.title, subtitle: it.author || it.owner }) });
      } else if (it._type === "album" || it.totalTracks !== undefined || it.total_tracks !== undefined || activeFilter === "albums") {
        addHistoryItem({ id: it.id, type: "album", title: it.name || it.title, subtitle: it.artists || it.artist || t("common.albums"), coverUrl: it.coverUrl, itemData: it });
        navigate(collectionPath("album", it.id), { state: collectionPreviewState({ coverUrl: it.coverUrl, title: it.name || it.title, subtitle: it.artists || it.artist }) });
      }
    },
    [activeFilter, navigate, addHistoryItem, t],
  );

  return (
    <div className="relative h-full w-full overflow-y-auto bg-transparent pb-(--page-inset-bottom)">
      <div className="px-[12px] pt-[11px] pb-[8px]">
        <h1 className="text-[26px] font-bold text-text-primary tracking-tight m-0 leading-tight">
          {t("common.search")}
        </h1>
      </div>

      <div className="px-[12px] pb-[10px]">
        <div className="w-full max-w-[760px] h-[48px] rounded-control flex items-center px-[14px] gap-[12px] bg-bg-panel border border-border-primary/50">
          <span className="shrink-0 flex items-center justify-center text-text-tertiary">
            {searchLoading ? (
              <span className="inline-block h-[17px] w-[17px] rounded-full border-[1.5px] border-text-secondary border-t-transparent animate-spin" aria-hidden="true" />
            ) : (
              <Search3Line size={19} />
            )}
          </span>
          <input
            ref={searchInputRef}
            type="text"
            placeholder={t("common.search")}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                runSearchNow();
              }
            }}
            className="w-full flex-1 bg-transparent border-none outline-none text-text-primary text-[16px] placeholder:text-text-tertiary font-[400] tracking-tight"
          />
          {searchQuery.length > 0 && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              className="shrink-0 text-text-tertiary hover:text-text-primary transition-colors border-none bg-transparent p-0 flex items-center justify-center cursor-pointer"
            >
              <CloseCircleFill size={18} />
            </button>
          )}
        </div>
      </div>

      {hasSearchQuery && (
        <div className="px-[12px] pb-[8px]">
          <div className="flex gap-[6px] overflow-x-auto">
            {filterKeys.map((key) => {
              const label = filterLabels[key];
              const isActive = activeFilter === key;
              let Icon = GridFill;
              if (key === "tracks") Icon = Music2Fill;
              else if (key === "artists") Icon = User2Fill;
              else if (key === "albums") Icon = AlbumFill;
              else if (key === "playlists") Icon = PlaylistFill;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveFilter(key)}
                  className={cn(
                    "relative flex items-center gap-[7px] px-[13px] py-[7px] rounded-item text-[13.5px] transition-colors border-none bg-transparent cursor-pointer select-none shrink-0",
                    isActive ? "text-text-primary font-medium" : "text-text-secondary hover:text-text-primary hover:bg-border-alpha-14",
                  )}
                >
                  {isActive && (
                    <motion.div
                      layoutId="searchPageFilter"
                      className="absolute inset-0 rounded-item bg-border-alpha-14 pointer-events-none z-0"
                      transition={{ type: "spring", stiffness: 450, damping: 35 }}
                    />
                  )}
                  <span className="relative z-[1] flex items-center gap-[7px]">
                    <Icon size={15} />
                    <span>{label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {hasSearchQuery ? (
        <div className="px-[12px] pb-[20px]">
          {isSearchEmpty ? (
            <div className="flex flex-col items-center justify-center gap-[6px] py-[48px] text-center">
              <p className="m-0 text-label text-text-primary font-medium">{t("common.no_results")}</p>
              <p className="m-0 text-caption text-text-tertiary">{t("common.try_another_search")}</p>
            </div>
          ) : searchResults.length > 0 ? (
            <div className="h-[min(62vh,720px)] min-h-[320px]">
              <SearchResultsList
                items={searchResults}
                isArtistSearchFilter={isArtist}
                isPlaylistSearchFilter={isPlaylist}
                onPlayFromSearch={handlePlayFromSearch}
                onNavigateItem={handleNavigateItem}
                onScroll={updateSearchMask}
                scrollRef={searchScrollRef}
                maskStyle={{ WebkitMaskImage: searchScrollMask, maskImage: searchScrollMask }}
                partialWarning={partialWarning}
              />
            </div>
          ) : null}
          <SavedPlaylistsSection />
        </div>
      ) : (
        <>
          {historyItems.length > 0 && (
            <div className="px-[12px] pb-[8px] max-w-[860px]">
              <div className="rounded-control border border-border-primary/40 bg-bg-panel/50 overflow-hidden">
                <SearchHistoryList
                  onSelectQuery={(q) => {
                    setSearchQuery(q);
                    searchInputRef.current?.focus();
                  }}
                  onPlayTrack={handlePlayFromSearch}
                  onNavigateItem={handleNavigateItem}
                />
              </div>
            </div>
          )}
          <SavedPlaylistsSection />
        </>
      )}
    </div>
  );
}
