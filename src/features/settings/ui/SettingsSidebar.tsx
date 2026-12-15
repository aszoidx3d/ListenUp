import type { ComponentType } from "react";
import { ArrowRightLine, Download3Fill } from "@mingcute/react";
import { useTranslation } from "@/languages";
import { SettingsNavItem, type SettingsNavIconProps } from "./SettingsNavItem";

export type { SettingsNavIconProps };

interface SettingsSidebarProps<T extends string> {
  activeTab: T;
  onSelect: (id: T) => void;
  labels: Record<T, string>;
  descriptions?: Partial<Record<T, string>>;
  icons: Record<T, ComponentType<SettingsNavIconProps>>;
  onOpenDownloads?: () => void;
}

export function SettingsSidebar<T extends string>({
  activeTab,
  onSelect,
  labels,
  descriptions,
  icons,
  onOpenDownloads,
}: SettingsSidebarProps<T>) {
  const { t } = useTranslation();
  const tagline = t("settings.sidebar_tagline");
  const chevron = <ArrowRightLine size={17} className="text-text-tertiary" />;

  return (
    <aside className="flex min-h-0 w-[300px] shrink-0 flex-col border-b-0 bg-bg-primary font-sans [@media(max-width:639px)]:!w-full [@media(max-width:639px)]:border-b [@media(max-width:639px)]:border-border-alpha-14 [@media(max-height:520px)]:w-[232px]">
      <div className="px-[20px] pt-[22px] pb-[14px] [@media(max-width:639px)]:px-[16px] [@media(max-width:639px)]:pt-[14px] [@media(max-width:639px)]:pb-[8px] [@media(max-height:520px)]:px-[16px] [@media(max-height:520px)]:pt-[14px] [@media(max-height:520px)]:pb-[10px]">
        <h2 className="m-0 text-title font-[700] text-text-primary">
          {t("settings.title")}
        </h2>
        <p className="mt-[4px] mb-0 text-caption text-text-tertiary [@media(max-width:639px)]:hidden [@media(max-height:520px)]:hidden">
          {tagline === "settings.sidebar_tagline"
            ? "Make Listen Up yours"
            : tagline}
        </p>
      </div>
      <nav className="flex min-h-0 flex-1 flex-col gap-[2px] overflow-y-auto px-[10px] pb-[16px] [@media(max-width:639px)]:grid [@media(max-width:639px)]:grid-cols-2 [@media(max-width:639px)]:gap-[4px] [@media(max-width:639px)]:overflow-visible [@media(max-width:639px)]:px-[10px] [@media(max-width:639px)]:pb-[10px] [@media(max-height:520px)]:gap-0 [@media(max-height:520px)]:px-[8px] [@media(max-height:520px)]:pb-[8px]">
        {(Object.keys(labels) as T[]).map((id) => (
          <SettingsNavItem
            key={id}
            icon={icons[id]}
            label={labels[id]}
            description={descriptions?.[id]}
            active={id === activeTab}
            trailing={chevron}
            onClick={() => onSelect(id)}
          />
        ))}
        {onOpenDownloads ? (
          <div className="mt-[10px] shrink-0 border-t border-border-alpha-14 pt-[10px] [@media(max-width:639px)]:col-span-2 [@media(max-width:639px)]:mt-0 [@media(max-width:639px)]:border-0 [@media(max-width:639px)]:pt-0 [@media(max-height:520px)]:mt-[6px] [@media(max-height:520px)]:pt-[6px]">
            <SettingsNavItem
              icon={Download3Fill}
              label={t("library.saved.title") || "Downloaded songs"}
              description={t("settings.downloads.description")}
              trailing={chevron}
              onClick={onOpenDownloads}
            />
          </div>
        ) : null}
      </nav>
    </aside>
  );
}
