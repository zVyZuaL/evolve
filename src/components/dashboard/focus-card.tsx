"use client";

import { useTransition } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { toast } from "sonner";
import { Plus, Star } from "lucide-react";
import type { TaskWithProject } from "@/server/services/tasks";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PRIORITY } from "@/config/labels";
import { relativeDay } from "@/lib/dates";
import { setFocusAction } from "@/app/actions/tasks";
import { TaskRow } from "@/components/tasks/task-row";

export function FocusCard({ focus, suggestions, today }: { focus: TaskWithProject[]; suggestions: TaskWithProject[]; today: string }) {
  const [pending, start] = useTransition();
  const empty = 3 - focus.length;

  const pick = (id: string) =>
    start(async () => {
      const r = await setFocusAction(id, true);
      if (!r.ok) toast.error(r.error);
    });

  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 size-40 rounded-full bg-accent/10 blur-3xl" />
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Star className="size-3.5 fill-warning text-warning" /> Mes 3 priorités
        </CardTitle>
        <span className="text-[11px] text-fg-subtle">{focus.length}/3</span>
      </CardHeader>
      <CardContent className="flex flex-col gap-0.5">
        {focus.map((t, i) => (
          <TaskRow key={t.id} task={t} today={today} focused rank={i + 1} />
        ))}
        {Array.from({ length: empty }, (_, i) => (
          <DropdownMenu.Root key={`empty-${i}`}>
            <DropdownMenu.Trigger asChild disabled={pending}>
              <button className="flex items-center gap-3 rounded-lg border border-dashed border-border px-2 py-2 text-left text-[13px] text-fg-subtle transition-colors hover:border-border-strong hover:text-fg-muted cursor-pointer data-[state=open]:border-accent/50">
                <span className="w-3 text-center font-mono text-xs">{focus.length + i + 1}</span>
                <Plus className="size-3.5" />
                Choisir une priorité
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="start"
                sideOffset={6}
                className="z-50 w-[min(92vw,22rem)] rounded-xl border border-border bg-surface p-1.5 shadow-pop"
              >
                <DropdownMenu.Label className="px-2 py-1.5 text-[11px] font-medium text-fg-subtle">
                  Suggestions (priorité et échéance)
                </DropdownMenu.Label>
                {suggestions.length === 0 && (
                  <p className="px-2 py-3 text-xs text-fg-subtle">Aucune tâche ouverte. Ajoute une tâche puis épingle-la avec l&apos;étoile.</p>
                )}
                {suggestions.map((t) => (
                  <DropdownMenu.Item
                    key={t.id}
                    onSelect={() => pick(t.id)}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-[13px] text-fg-muted outline-none data-[highlighted]:bg-surface-active data-[highlighted]:text-fg"
                  >
                    <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    {t.dueDate && <span className="text-[11px] text-fg-subtle">{relativeDay(t.dueDate, today)}</span>}
                    <Badge tone={PRIORITY[t.priority].tone}>{PRIORITY[t.priority].label}</Badge>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ))}
      </CardContent>
    </Card>
  );
}
