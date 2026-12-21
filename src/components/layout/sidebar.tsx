"use client";

import Link from "next/link";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Search, Plus } from "lucide-react";
import { mainNav, secondaryNav, type NavItem } from "@/config/navigation";
import { Tooltip } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import { cn } from "@/lib/utils";
import { UserMenu } from "./user-menu";

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex size-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent to-[#4c3bd6] text-[13px] font-bold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]">
        E
      </div>
      {!collapsed && <span className="text-[15px] font-semibold tracking-tight">EVOLVE</span>}
    </div>
  );
}

/** Le chemin courant n'est connu qu'à la requête : la navigation s'affiche d'abord sans état actif. */
function NavLinks({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  const fallback = items.map((item) => <NavLink key={item.href} item={item} collapsed={collapsed} onNavigate={onNavigate} pathname="" />);
  return (
    <Suspense fallback={fallback}>
      <ActiveNavLinks items={items} collapsed={collapsed} onNavigate={onNavigate} />
    </Suspense>
  );
}

function ActiveNavLinks({ items, collapsed, onNavigate }: { items: NavItem[]; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return items.map((item) => <NavLink key={item.href} item={item} collapsed={collapsed} onNavigate={onNavigate} pathname={pathname} />);
}

function NavLink({ item, collapsed, onNavigate, pathname }: { item: NavItem; collapsed: boolean; onNavigate?: () => void; pathname: string }) {
  const active = pathname === item.href || pathname.startsWith(item.href + "/");
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] font-medium transition-colors duration-150",
        active ? "bg-surface-active text-fg" : "text-fg-muted hover:bg-surface-hover hover:text-fg",
        collapsed && "justify-center px-0",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active ? "text-accent" : "text-fg-subtle group-hover:text-fg-muted")} strokeWidth={1.9} />
      {!collapsed && <span className="truncate">{item.label}</span>}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip
      content={
        <>
          {item.label}
          <span className="flex gap-0.5">
            <Kbd>G</Kbd>
            <Kbd>{item.shortcut}</Kbd>
          </span>
        </>
      }
    >
      {link}
    </Tooltip>
  );
}

export function SidebarContent({
  collapsed,
  onToggle,
  onOpenCommand,
  onNavigate,
}: {
  collapsed: boolean;
  onToggle?: () => void;
  onOpenCommand: () => void;
  onNavigate?: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-4 px-3 py-4">
      <div className={cn("flex items-center justify-between px-1", collapsed && "flex-col gap-3 px-0")}>
        <Logo collapsed={collapsed} />
        {onToggle && (
          <button
            onClick={onToggle}
            aria-label={collapsed ? "Déplier la barre latérale" : "Replier la barre latérale"}
            className="flex size-7 items-center justify-center rounded-md text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg cursor-pointer"
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </button>
        )}
      </div>

      <button
        onClick={onOpenCommand}
        className={cn(
          "flex h-8 items-center gap-2 rounded-lg border border-border bg-bg-subtle px-2.5 text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted cursor-pointer",
          collapsed && "justify-center px-0",
        )}
        aria-label="Rechercher"
      >
        <Search className="size-3.5" />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">Rechercher…</span>
            <Kbd>⌘K</Kbd>
          </>
        )}
      </button>

      <nav className="flex flex-1 flex-col gap-0.5" aria-label="Navigation principale">
        <NavLinks items={mainNav} collapsed={collapsed} onNavigate={onNavigate} />
      </nav>

      <div className="flex flex-col gap-0.5 border-t border-border pt-3">
        <NavLinks items={secondaryNav} collapsed={collapsed} onNavigate={onNavigate} />
        <UserMenu collapsed={collapsed} />
      </div>
    </div>
  );
}

export function QuickAddButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Ajout rapide"
      className="flex size-8 items-center justify-center rounded-lg bg-accent text-accent-fg transition-colors hover:bg-accent-hover cursor-pointer"
    >
      <Plus className="size-4" />
    </button>
  );
}
