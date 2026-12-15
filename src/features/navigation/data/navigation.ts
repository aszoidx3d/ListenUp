import type { ComponentType } from "react";
import {
  Search3Fill,
  BookmarksFill,
  Download3Fill,
  Settings4Fill,
} from "@mingcute/react";

export interface NavItem {
  id: string;
  label: string;
  href?: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
}

export const sidebarNavItems: NavItem[] = [
  { id: "search", label: "Search", href: "/", Icon: Search3Fill },
  { id: "library", label: "Library", href: "/library", Icon: BookmarksFill },
  {
    id: "downloads",
    label: "Downloads",
    href: "/library/saved",
    Icon: Download3Fill,
  },
  { id: "settings", label: "Settings", Icon: Settings4Fill },
];
