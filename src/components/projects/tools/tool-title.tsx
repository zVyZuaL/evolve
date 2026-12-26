import type { LucideIcon } from "lucide-react";
import { CardTitle } from "@/components/ui/card";

/** Nom exact d'un outil de gestion de projet, avec une phrase qui dit à quoi il sert. */
export function ToolTitle({ icon: Icon, name, children }: { icon: LucideIcon; name: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <CardTitle className="flex items-center gap-2 text-fg"><Icon className="size-3.5 shrink-0 text-fg-muted" /> {name}</CardTitle>
      <p className="mt-0.5 text-xs text-fg-subtle">{children}</p>
    </div>
  );
}
