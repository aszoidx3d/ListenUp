import type { ComponentType, ReactNode } from "react";
import { cn } from "@/shared/lib/utils";

export interface SettingsNavIconProps {
  size?: number;
  weight?: "Bold";
  className?: string;
}

export interface SettingsNavItemProps {
  icon: ComponentType<SettingsNavIconProps>;
  label: string;
  description?: string;
  active?: boolean;
  trailing?: ReactNode;
  onClick: () => void;
}

export function SettingsNavItem({
  icon: Icon,
  label,
  description,
  active = false,
  trailing,
  onClick,
}: SettingsNavItemProps) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-[14px] rounded-item border-0 px-[14px] py-[12px] text-left transition-colors cursor-pointer [@media(max-width:639px)]:!gap-[8px] [@media(max-width:639px)]:!px-[8px] [@media(max-width:639px)]:!py-[8px] [@media(max-height:520px)]:gap-[10px] [@media(max-height:520px)]:px-[10px] [@media(max-height:520px)]:py-[6px]",
        active ? "bg-fill-hover" : "bg-transparent hover:bg-fill",
      )}
    >
      <span
        className={cn(
          "flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[11px] [@media(max-width:639px)]:h-[34px] [@media(max-width:639px)]:w-[34px] [@media(max-height:520px)]:h-[30px] [@media(max-height:520px)]:w-[30px] [@media(max-height:520px)]:rounded-[9px]",
          active
            ? "bg-accent text-white"
            : "bg-bg-elevated text-text-secondary",
        )}
      >
        <Icon size={20} className="[@media(max-height:520px)]:size-[18px]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <span
          className={cn(
            "truncate text-body font-[600] [@media(max-width:639px)]:text-[13px]",
            active ? "text-text-primary" : "text-text-secondary",
          )}
        >
          {label}
        </span>
        {description ? (
          <span className="truncate text-caption text-text-tertiary [@media(max-width:639px)]:hidden [@media(max-height:520px)]:hidden">
            {description}
          </span>
        ) : null}
      </span>
      {trailing ? (
        <span className="shrink-0 [@media(max-width:639px)]:hidden">
          {trailing}
        </span>
      ) : null}
    </button>
  );
}
