import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Chiffre clé d'un outil de pilotage. */
export function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: "danger" | "warning" | "success" }) {
  return (
    <Card className="px-4 py-3">
      <p className="text-[11px] text-fg-subtle">{label}</p>
      <p className={cn("mt-1 truncate text-lg font-semibold tabular-nums", tone === "danger" && "text-danger", tone === "warning" && "text-warning", tone === "success" && "text-success")}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-fg-subtle">{hint}</p>}
    </Card>
  );
}
