// Lets a platform provide real URLs for media that desktop serves through the
// privileged `listenup-local://` scheme (Android cannot register custom schemes).
export type MediaUrlKind =
  "local-audio" | "local-cover" | "saved-audio" | "saved-cover";

type MediaUrlResolver = (kind: MediaUrlKind, id: string) => string | null;

let resolver: MediaUrlResolver | null = null;

export function setMediaUrlResolver(next: MediaUrlResolver | null): void {
  resolver = next;
}

export function resolveMediaUrl(
  kind: MediaUrlKind,
  id: string,
  fallback: string,
): string {
  try {
    return resolver?.(kind, id) ?? fallback;
  } catch {
    return fallback;
  }
}
