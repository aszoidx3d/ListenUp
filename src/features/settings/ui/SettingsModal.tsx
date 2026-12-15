import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Palette, Database, Play } from "@solar-icons/react";
import { CloseLine, AwardLine as MingAwardLine } from "@mingcute/react";
import Dialog from "@/shared/ui/Dialog";
import { DialogHeader } from "@/shared/ui";
import { useScrollFade } from "@/shared/hooks";
import { useTranslation } from "@/languages";
import { useModalStore } from "@/features/library";
import { PlaybackTab, AppearanceTab, StorageTab, CreditsTab } from "./tabs";
import { SettingsSidebar, type SettingsNavIconProps } from "./SettingsSidebar";

type TabId = "Playback" | "Appearance" | "Storage" | "Credits";

const TAB_ICONS: Record<TabId, React.ComponentType<SettingsNavIconProps>> = {
  Playback: Play,
  Appearance: Palette,
  Storage: Database,
  Credits: MingAwardLine,
};

export default function SettingsModal() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = useModalStore((state) => state.settingsOpen);
  const close = useModalStore((state) => state.closeSettings);

  const [activeTab, setActiveTab] = useState<TabId>("Playback");

  const handleClose = () => {
    close();
  };

  const handleOpenDownloads = () => {
    handleClose();
    navigate("/library/saved");
  };

  const tabLabels: Record<TabId, string> = {
    Playback: t("settings.tabs.playback") || "Playback",
    Appearance: t("settings.tabs.appearance") || "Appearance",
    Storage: t("settings.tabs.storage") || "Downloads & storage",
    Credits: t("settings.tabs.credits") || "Credits",
  };

  const tabDescriptions: Partial<Record<TabId, string>> = {
    Playback: t("settings.playback.description"),
    Appearance: t("settings.theme.description"),
    Storage: t("settings.storage.description"),
    Credits: t("settings.credits.description"),
  };

  const {
    attach: attachContentFade,
    onScroll: onContentScroll,
    style: contentFadeStyle,
  } = useScrollFade<HTMLDivElement>();

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => (!next ? handleClose() : undefined)}
      maxWidth={940}
      className="p-0 !h-[calc(100vh-24px)] !max-h-[calc(100vh-24px)] !flex-col overflow-hidden [@media(min-width:640px)]:!flex-row [@media(max-height:520px)]:!mx-[8px]"
    >
      <SettingsSidebar
        activeTab={activeTab}
        onSelect={setActiveTab}
        labels={tabLabels}
        descriptions={tabDescriptions}
        icons={TAB_ICONS}
        onOpenDownloads={handleOpenDownloads}
      />

      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <DialogHeader
          className="shrink-0 px-[20px] pt-[20px] pb-[16px] [@media(max-height:520px)]:px-[16px] [@media(max-height:520px)]:pt-[14px] [@media(max-height:520px)]:pb-[10px]"
          title={tabLabels[activeTab]}
          description={tabDescriptions[activeTab]}
          trailing={
            <button
              type="button"
              aria-label={t("common.close") || "Close"}
              onClick={handleClose}
              className="-mt-[2px] -mr-[6px] inline-flex h-[36px] w-[36px] cursor-pointer items-center justify-center rounded-control border-0 bg-transparent p-0 text-text-tertiary transition-colors hover:bg-fill hover:text-text-primary"
            >
              <CloseLine size={17} />
            </button>
          }
        />

        <div
          ref={attachContentFade}
          onScroll={onContentScroll}
          style={contentFadeStyle}
          className="min-h-0 flex-1 overflow-y-auto"
        >
          <div className="flex min-h-full w-full flex-col px-[20px] pt-[2px] pb-[20px] font-sans [@media(max-height:520px)]:px-[16px] [@media(max-height:520px)]:pb-[14px]">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="flex-1 flex flex-col"
            >
              {activeTab === "Playback" && <PlaybackTab />}
              {activeTab === "Appearance" && <AppearanceTab />}
              {activeTab === "Storage" && <StorageTab />}
              {activeTab === "Credits" && <CreditsTab />}
            </motion.div>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
