import { useEffect } from "react";
import { useEffectiveCoverGlow } from "../store/customizationStore";

export const ACCENT_PRESETS = [
  { id: "default", label: "Default", value: "" },
  { id: "spotify", label: "Spotify", value: "#1DB954" },
  { id: "violet", label: "Violet", value: "#8B5CF6" },
  { id: "blue", label: "Blue", value: "#3B82F6" },
  { id: "pink", label: "Pink", value: "#EC4899" },
  { id: "orange", label: "Orange", value: "#F97316" },
] as const;

const ACCENT_KEY = "listenup_accent_color";

export function getStoredAccent(): string {
  try {
    return localStorage.getItem(ACCENT_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredAccent(value: string) {
  try {
    if (value) localStorage.setItem(ACCENT_KEY, value);
    else localStorage.removeItem(ACCENT_KEY);
  } catch {}
  applyAccent(value);
}

export function applyAccent(value: string) {
  const root = document.documentElement;
  if (!value) {
    root.style.removeProperty("--color-accent");
    root.style.removeProperty("--accent");
    return;
  }
  root.style.setProperty("--color-accent", value);
  root.style.setProperty("--accent", value);
}

export function useThemeCustomizationSync() {
  const coverGlow = useEffectiveCoverGlow();

  useEffect(() => {
    document.documentElement.dataset.coverGlow = coverGlow ? "on" : "off";
  }, [coverGlow]);

  useEffect(() => {
    applyAccent(getStoredAccent());
  }, []);
}
