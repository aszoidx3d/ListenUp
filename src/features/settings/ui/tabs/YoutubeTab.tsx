import { useTranslation } from "@/languages";

// YouTube Music lyrics and playback work without an account in this build.
// The tab is kept as a minimal placeholder for any code that still imports it.
export function YoutubeTab() {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-[16px]">
      <p className="m-0 text-body text-text-secondary">
        {t("settings.youtube.description") ||
          "Lyrics are fetched directly from YouTube Music."}
      </p>
    </div>
  );
}
