"use client";

import { useRouter } from "next/navigation";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { LogOut, Settings } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/utils";

export function UserMenu({ collapsed }: { collapsed: boolean }) {
  const router = useRouter();
  const { data } = authClient.useSession();
  const name = data?.user.name ?? "";
  const initial = name.charAt(0).toUpperCase() || "·";

  const signOut = async () => {
    await authClient.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          className={cn(
            "mt-2 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-surface-hover cursor-pointer",
            collapsed && "justify-center px-0",
          )}
          aria-label="Menu du compte"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-surface-active to-border-strong text-[11px] font-semibold text-fg">
            {initial}
          </span>
          {!collapsed && (
            <span className="min-w-0">
              <span className="block truncate text-[13px] text-fg-muted">{name || "Chargement…"}</span>
              {data?.user.email && <span className="block truncate text-[10px] text-fg-subtle">{data.user.email}</span>}
            </span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content side="top" align="start" sideOffset={6} className="z-50 min-w-48 rounded-xl border border-border bg-surface p-1 shadow-pop">
          <DropdownMenu.Item
            onSelect={() => router.push("/settings")}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-fg-muted outline-none data-[highlighted]:bg-surface-active data-[highlighted]:text-fg"
          >
            <Settings className="size-3.5" /> Paramètres
          </DropdownMenu.Item>
          <DropdownMenu.Item
            onSelect={signOut}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-fg-muted outline-none data-[highlighted]:bg-danger/10 data-[highlighted]:text-danger"
          >
            <LogOut className="size-3.5" /> Se déconnecter
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
