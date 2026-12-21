"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/** Case à cocher ronde, style « tâche ». */
export function TaskCheckbox({
  checked,
  onChange,
  disabled,
  label,
  tone = "accent",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
  tone?: "accent" | "danger" | "warning";
}) {
  const ring = { accent: "border-fg-subtle hover:border-accent", danger: "border-danger/70 hover:border-danger", warning: "border-warning/70 hover:border-warning" }[tone];
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "flex size-[18px] shrink-0 items-center justify-center rounded-full border-[1.5px] transition-all duration-150 cursor-pointer disabled:cursor-wait",
        checked ? "border-accent bg-accent text-white" : ring,
      )}
    >
      <Check className={cn("size-3 transition-transform duration-150", checked ? "scale-100" : "scale-0")} strokeWidth={3} />
    </button>
  );
}
