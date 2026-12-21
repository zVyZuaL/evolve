"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { Menu, Search } from "lucide-react";
import { allNav } from "@/config/navigation";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { SidebarContent, Logo } from "./sidebar";
import { CommandPalette } from "./command-palette";
import { ShortcutsDialog } from "./shortcuts-dialog";
import { MobileTabBar } from "./mobile-tab-bar";

const COLLAPSE_KEY = "evolve:sidebar-collapsed";
const COLLAPSE_EVENT = "evolve:sidebar-collapsed-change";

// Préférence persistée localement (sera synchronisée avec user_preferences plus tard)
function subscribeCollapsed(cb: () => void) {
  window.addEventListener(COLLAPSE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(COLLAPSE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
const readCollapsed = () => localStorage.getItem(COLLAPSE_KEY) === "1";

function isTypingTarget(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const pendingG = useRef<number | null>(null);

  const toggleCollapsed = useCallback(() => {
    localStorage.setItem(COLLAPSE_KEY, readCollapsed() ? "0" : "1");
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector("[role=dialog]")) return;

      const key = e.key.toUpperCase();
      if (pendingG.current !== null) {
        window.clearTimeout(pendingG.current);
        pendingG.current = null;
        const target = allNav.find((n) => n.shortcut === key);
        if (target) {
          e.preventDefault();
          router.push(target.href);
        }
        return;
      }
      if (key === "G") {
        pendingG.current = window.setTimeout(() => (pendingG.current = null), 1200);
      } else if (e.key === "[") {
        toggleCollapsed();
      } else if (key === "N") {
        // Les pages déjà visitées restent montées (masquées) : on cible le champ visible
        const input = Array.from(document.querySelectorAll<HTMLInputElement>("[data-quick-add]")).find(
          (el) => el.offsetParent !== null,
        );
        if (input) {
          e.preventDefault();
          input.focus();
        }
      } else if (e.key === "?") {
        setShortcutsOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, toggleCollapsed]);

  const openCommand = () => setCommandOpen(true);

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex min-h-dvh bg-bg">
        {/* Barre latérale desktop / tablette */}
        <aside
          className={cn(
            "sticky top-0 hidden h-dvh shrink-0 border-r border-border bg-bg-subtle transition-[width] duration-200 ease-out md:block",
            collapsed ? "w-[60px]" : "w-60",
          )}
        >
          <SidebarContent collapsed={collapsed} onToggle={toggleCollapsed} onOpenCommand={openCommand} />
        </aside>

        {/* Menu mobile */}
        <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60 md:hidden" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-y-0 left-0 z-50 w-72 border-r border-border bg-bg-subtle data-[state=open]:animate-[slide-in_200ms_cubic-bezier(0.16,1,0.3,1)] md:hidden"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <SidebarContent
                collapsed={false}
                onOpenCommand={() => {
                  setMobileOpen(false);
                  openCommand();
                }}
                onNavigate={() => setMobileOpen(false)}
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        <div className="flex min-w-0 flex-1 flex-col">
          {/* En-tête mobile */}
          <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b border-border bg-bg/80 px-3 backdrop-blur md:hidden">
            <button onClick={() => setMobileOpen(true)} aria-label="Ouvrir le menu" className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover cursor-pointer">
              <Menu className="size-5" />
            </button>
            <Logo />
            <button onClick={openCommand} aria-label="Rechercher" className="flex size-8 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover cursor-pointer">
              <Search className="size-4" />
            </button>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:px-10 md:pb-10 md:pt-10">
            <div key={pathname} className="animate-[page-in_220ms_ease-out]">
              {children}
            </div>
          </main>
        </div>

        <MobileTabBar />
      </div>

      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} onShowShortcuts={() => setShortcutsOpen(true)} />
      <ShortcutsDialog open={shortcutsOpen} onOpenChange={setShortcutsOpen} />
    </TooltipProvider>
  );
}
