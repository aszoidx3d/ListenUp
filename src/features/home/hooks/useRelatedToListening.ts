import { api, toClientTrack } from "@/shared/api";
import type { PopularItem } from "./usePopularTracks";
import { freshFor, useCachedResource } from "@/shared/cache/useCachedResource";

const EMPTY_ITEMS: PopularItem[] = [];
const POLICY = { isFresh: freshFor(10 * 60_000), revalidateOnFocus: false };

function seedFromRecent(items: PopularItem[] | undefined): string | null {
  if (!items?.length) return null;
  const firstTrack = items.find((item) => item.type === "track") ?? items[0];
  if (!firstTrack) return null;
  if (firstTrack.type === "track") {
    const artist = (firstTrack.item as any).artists?.[0] || "";
    const title = (firstTrack.item as any).title || "";
    const seed = `${artist} ${title}`.trim();
    return seed || null;
  }
  const title = (firstTrack.item as any).title || "";
  const artist = (firstTrack.item as any).artist || "";
  return `${artist} ${title}`.trim() || null;
}

export function useRelatedToListening(
  recentlyPlayed: PopularItem[] | undefined,
  limit = 12,
) {
  const seed = seedFromRecent(recentlyPlayed);
  const { data, isLoading } = useCachedResource(
    `home:related:${seed ?? "none"}:${limit}`,
    async () => {
      if (!seed) return [];
      const res = await api.search(seed, "track");
      const seen = new Set<string>();
      const out: PopularItem[] = [];
      for (const item of (res.items || []) as any[]) {
        if (item.type !== "track") continue;
        const track = item.data ?? item.track ?? item;
        const id = track?.id;
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({ type: "track", item: toClientTrack(track), playCount: 0 });
        if (out.length >= limit) break;
      }
      return out;
    },
    POLICY,
  );

  return { data: seed ? (data ?? EMPTY_ITEMS) : EMPTY_ITEMS, isLoading: seed ? isLoading : false };
}
