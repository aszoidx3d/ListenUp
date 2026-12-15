import { Link, useLocation } from "react-router-dom";
import { sidebarNavItems } from "@/features/navigation/data/navigation";
import { useTranslation } from "@/languages";
import { cn } from "@/shared/lib";
import { useOfflineModeStore } from "@/features/connectivity";
import { useModalStore } from "@/features/library";

interface MobileNavProps {
  searchOpen: boolean;
  onSearchToggle: () => void;
}

export default function MobileNav({
  searchOpen: _searchOpen,
  onSearchToggle: _onSearchToggle,
}: MobileNavProps) {
  const { pathname } = useLocation();
  const { t } = useTranslation();
  const offline = useOfflineModeStore((s) => s.offline);
  const openSettings = useModalStore((s) => s.openSettings);

  const isActive = (id: string, href?: string) => {
    if (!href) return false;
    if (href === "/") return pathname === "/" || pathname === "/home";
    if (id === "library") {
      return pathname === "/library" || pathname.startsWith("/library/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <nav className="relative z-[60] shrink-0 flex items-stretch justify-around border-t border-white/10 bg-bg-panel/75 backdrop-blur-2xl pt-1.5 pb-[max(env(safe-area-inset-bottom),10px)]">
      {sidebarNavItems
        .filter((i) => !offline || i.id === "library" || i.id === "settings" || i.id === "search")
        .map((item) => {
          const active = isActive(item.id, item.href);
          const Icon = item.Icon;
          const label = t(`common.sidebar.${item.id}`) || item.label;
          const inner = (
            <>
              <Icon
                size={24}
                className={cn(
                  "text-text-primary transition-opacity",
                  active ? "opacity-100" : "opacity-55",
                )}
              />
              <span
                className={cn(
                  "text-[11px] leading-none text-text-primary",
                  active ? "opacity-100 font-medium" : "opacity-55",
                )}
              >
                {label}
              </span>
            </>
          );
          const cls =
            "flex flex-1 flex-col items-center justify-center gap-1 py-1.5 bg-transparent border-0 cursor-pointer active:scale-95 transition-transform";
          if (item.href) {
            return (
              <Link key={item.id} to={item.href} className={cls}>
                {inner}
              </Link>
            );
          }
          return (
            <button
              key={item.id}
              type="button"
              className={cls}
              onClick={openSettings}
            >
              {inner}
            </button>
          );
        })}
    </nav>
  );
}
