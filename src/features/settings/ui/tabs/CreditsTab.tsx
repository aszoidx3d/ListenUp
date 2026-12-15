import { useMemo } from "react";
import { getTranslationsForAllLocales, useTranslation } from "@/languages";

/** Credits section — recognizes the contributor behind this build. */
export function CreditsTab({ searchQuery }: { searchQuery?: string }) {
  const { t } = useTranslation();

  const isMatch = useMemo(() => {
    if (!searchQuery?.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const keys = [
      "settings.tabs.credits",
      "settings.credits.description",
      "settings.credits.developed_by",
    ];
    return keys.some((k) =>
      getTranslationsForAllLocales(k).some((txt) =>
        txt.toLowerCase().includes(q),
      ),
    );
  }, [searchQuery]);

  if (!isMatch) return null;

  return (
    <div className="relative flex min-h-[260px] w-full flex-col overflow-hidden rounded-panel bg-fill-subtle p-[28px]">
      <div className="relative flex flex-col gap-[6px]">
        <span className="font-montserrat text-[22px] font-[700] leading-none text-text-primary">
          {t("settings.tabs.credits") || "Credits"}
        </span>
        <span className="text-body text-text-secondary">
          {t("settings.credits.description") ||
            "The people behind this build."}
        </span>
      </div>

      <div className="relative mt-[24px] flex flex-col gap-[10px]">
        <span className="text-caption font-[600] uppercase tracking-[0.08em] text-text-tertiary">
          {t("settings.credits.developed_by") || "Developed by"}
        </span>
        <div className="flex items-center gap-[14px] rounded-item border border-white/10 bg-fill-hover p-[16px]">
          <div className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 to-teal-500 font-montserrat text-[18px] font-[700] text-black">
            A
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
            <span className="font-montserrat text-[17px] font-[600] text-text-primary">
              Abinas Panigrahy
            </span>
            <span className="text-caption text-text-tertiary">
              {t("settings.credits.role") || "Developer"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CreditsTab;
