import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { sidebarNavItems } from "@/features/navigation/data/navigation";
import { useTranslation } from "@/languages";
import { Tooltip } from "@/shared/ui";
import { cn } from "@/shared/lib";
import { useOfflineModeStore } from "@/features/connectivity";

export interface SidebarNavItemsProps {
  searchOpen: boolean;
  onSearchToggle: () => void;
}

export function SidebarNavItems({
  searchOpen: _searchOpen,
  onSearchToggle: _onSearchToggle,
}: SidebarNavItemsProps) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const [pendingHref, setPendingHref] = useState<string | null>(null);
  const offline = useOfflineModeStore((state) => state.offline);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const isRouteActive = (href: string) => {
    if (pendingHref) return href === pendingHref;
    if (href === "/") {
      return pathname === "/" || pathname === "/home";
    }
    // Downloads has its own top-level button, so the Library button should not
    // stay highlighted while the downloaded-songs page is open.
    if (href === "/library") {
      return (
        pathname !== "/library/saved" &&
        (pathname === href || pathname?.startsWith(`${href}/`))
      );
    }
    return pathname === href || pathname?.startsWith(`${href}/`);
  };

  const isItemActive = (_id: string, href?: string) => {
    return href ? isRouteActive(href) : false;
  };

  return (
    <>
      {sidebarNavItems
        .filter((item) => item.id !== "settings")
        .filter(
          (item) =>
            !offline ||
            item.id === "library" ||
            item.id === "downloads" ||
            item.id === "search",
        )
        .map((item) => {
          const active = isItemActive(item.id, item.href);
          const Icon = item.Icon;
          const tooltipLabel = t(`common.sidebar.${item.id}`) || item.label;



          return (
            <Tooltip
              key={item.id}
              content={tooltipLabel}
              side="right"
              sideOffset={12}
            >
              <Link
                key={item.id}
                to={item.href!}
                aria-current={active ? "page" : undefined}
                onPointerDown={(event) => {
                  if (event.button === 0) setPendingHref(item.href!);
                }}
                onPointerLeave={(event) => {
                  if (event.buttons & 1) setPendingHref(null);
                }}
                onPointerCancel={() => setPendingHref(null)}
                className="group relative inline-flex items-center justify-center cursor-pointer active:scale-[0.96] transition-transform duration-100"
              >
                <Icon
                  size={26}
                  className={cn(
                    "relative z-10 text-text-primary",
                    active
                      ? "opacity-100"
                      : "opacity-55 transition-opacity duration-150 ease-out group-hover:opacity-90",
                  )}
                />
              </Link>
            </Tooltip>
          );
        })}
    </>
  );
}
