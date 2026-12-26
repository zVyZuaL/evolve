"use client";

import { cn } from "@/lib/utils";
import { useScrollActive } from "@/lib/use-scroll-active";
import type { LucideIcon } from "lucide-react";

/** Sélecteur d'onglets compact (vues, filtres rapides). */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string; icon?: LucideIcon; count?: number }[];
  className?: string;
  label: string;
}) {
  const ref = useScrollActive<HTMLDivElement>(value);
  return (
    <div ref={ref} role="tablist" aria-label={label} className={cn("flex max-w-full gap-0.5 overflow-x-auto rounded-lg border border-border bg-bg-subtle p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex h-7 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer",
              active ? "bg-surface-active text-fg shadow-[inset_0_0_0_1px_var(--border)]" : "text-fg-subtle hover:text-fg-muted",
            )}
          >
            {Icon && <Icon className="size-3.5" />}
            {o.label}
            {o.count !== undefined && o.count > 0 && (
              <span className={cn("rounded px-1 text-[10px] tabular-nums", active ? "bg-accent-soft text-accent" : "bg-surface-hover text-fg-subtle")}>{o.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
