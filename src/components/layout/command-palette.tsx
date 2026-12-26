"use client";

import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import * as Dialog from "@radix-ui/react-dialog";
import { CalendarPlus, CornerDownLeft, FolderPlus, Keyboard, SquarePlus, Target } from "lucide-react";
import { useTaskEditor } from "@/components/tasks/task-editor";
import { useEventEditor } from "@/components/calendar/event-editor";
import { allNav } from "@/config/navigation";
import { Kbd } from "@/components/ui/kbd";

export function CommandPalette({
  open,
  onOpenChange,
  onShowShortcuts,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShowShortcuts: () => void;
}) {
  const router = useRouter();
  const editor = useTaskEditor();
  const events = useEventEditor();

  const run = (fn: () => void) => {
    onOpenChange(false);
    fn();
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_150ms_ease-out]" />
        <Dialog.Content
          className="fixed left-1/2 top-[14vh] z-50 w-[92vw] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-surface shadow-pop data-[state=open]:animate-[pop-in_160ms_cubic-bezier(0.16,1,0.3,1)]"
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">Palette de commandes</Dialog.Title>
          <Command loop className="flex flex-col">
            <Command.Input
              autoFocus
              placeholder="Rechercher une page ou une commande…"
              className="h-12 w-full border-b border-border bg-transparent px-4 text-sm text-fg placeholder:text-fg-subtle outline-none focus-visible:outline-none"
            />
            <Command.List className="max-h-[50vh] overflow-y-auto p-2">
              <Command.Empty className="px-3 py-8 text-center text-sm text-fg-subtle">Aucun résultat.</Command.Empty>
              <Command.Group heading="Créer" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-subtle">
                <Command.Item value="Nouvelle tâche créer ajouter" onSelect={() => run(() => editor.newTask())} className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg">
                  <SquarePlus className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" />
                  <span className="flex-1">Nouvelle tâche</span>
                </Command.Item>
                <Command.Item value="Nouveau projet créer" onSelect={() => run(() => router.push("/projects?new=1"))} className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg">
                  <FolderPlus className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" />
                  <span className="flex-1">Nouveau projet</span>
                </Command.Item>
                <Command.Item value="Nouveau rendez-vous événement créer" onSelect={() => run(() => events.newEvent())} className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg">
                  <CalendarPlus className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" />
                  <span className="flex-1">Nouveau rendez-vous</span>
                </Command.Item>
                <Command.Item value="Nouvel objectif créer" onSelect={() => run(() => router.push("/goals?new=1"))} className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg">
                  <Target className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" />
                  <span className="flex-1">Nouvel objectif</span>
                </Command.Item>
              </Command.Group>
              <Command.Group heading="Navigation" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-subtle">
                {allNav.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Command.Item
                      key={item.href}
                      value={`${item.label} ${item.description}`}
                      onSelect={() => run(() => router.push(item.href))}
                      className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg"
                    >
                      <Icon className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" strokeWidth={1.9} />
                      <span className="flex-1">
                        {item.label}
                        <span className="ml-2 text-xs text-fg-subtle">{item.description}</span>
                      </span>
                      <span className="flex gap-0.5">
                        <Kbd>G</Kbd>
                        <Kbd>{item.shortcut}</Kbd>
                      </span>
                    </Command.Item>
                  );
                })}
              </Command.Group>
              <Command.Group heading="Aide" className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-subtle">
                <Command.Item
                  value="Raccourcis clavier"
                  onSelect={() => run(onShowShortcuts)}
                  className="group flex h-10 cursor-pointer items-center gap-3 rounded-lg px-2 text-sm text-fg-muted data-[selected=true]:bg-surface-active data-[selected=true]:text-fg"
                >
                  <Keyboard className="size-4 text-fg-subtle group-data-[selected=true]:text-accent" />
                  <span className="flex-1">Afficher les raccourcis clavier</span>
                  <Kbd>?</Kbd>
                </Command.Item>
              </Command.Group>
            </Command.List>
            <div className="flex items-center justify-between border-t border-border px-4 py-2 text-[11px] text-fg-subtle">
              <span>La recherche dans tes données arrive avec les modules.</span>
              <span className="flex items-center gap-1">
                <CornerDownLeft className="size-3" /> ouvrir
              </span>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
