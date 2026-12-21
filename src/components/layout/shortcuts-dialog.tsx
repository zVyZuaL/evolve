"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { allNav } from "@/config/navigation";
import { Kbd } from "@/components/ui/kbd";

const general = [
  { keys: ["⌘", "K"], label: "Palette de commandes / recherche" },
  { keys: ["N"], label: "Nouvelle tâche (Dashboard)" },
  { keys: ["["], label: "Replier / déplier la barre latérale" },
  { keys: ["?"], label: "Afficher les raccourcis" },
];

export function ShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-xl border border-border bg-surface p-5 shadow-pop data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.16,1,0.3,1)]"
        >
          <div className="mb-4 flex items-center justify-between">
            <Dialog.Title className="text-sm font-semibold">Raccourcis clavier</Dialog.Title>
            <Dialog.Close className="rounded-md p-1 text-fg-subtle hover:bg-surface-hover hover:text-fg cursor-pointer" aria-label="Fermer">
              <X className="size-4" />
            </Dialog.Close>
          </div>
          <Section title="Général" rows={general} />
          <Section
            title="Navigation"
            rows={allNav.map((n) => ({ keys: ["G", n.shortcut], label: n.label }))}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function Section({ title, rows }: { title: string; rows: { keys: string[]; label: string }[] }) {
  return (
    <div className="mb-4 last:mb-0">
      <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-fg-subtle">{title}</p>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between text-sm text-fg-muted">
            {r.label}
            <span className="flex gap-1">
              {r.keys.map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
