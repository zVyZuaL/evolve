import type { LucideIcon } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";

/** Page d'attente d'un module qui sera développé à une étape ultérieure. */
export function ModulePlaceholder({
  title,
  description,
  icon,
  step,
  features,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  step: number;
  features: string[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} actions={<Badge tone="accent">Étape {step}</Badge>} />
      <EmptyState
        icon={icon}
        title={`Le module ${title} arrive à l'étape ${step}`}
        description="Cet espace est prêt dans la navigation. Voici ce qu'il contiendra :"
        action={
          <ul className="grid gap-x-8 gap-y-1.5 text-left text-sm text-fg-muted sm:grid-cols-2">
            {features.map((f) => (
              <li key={f} className="flex items-center gap-2">
                <span className="size-1 rounded-full bg-accent" />
                {f}
              </li>
            ))}
          </ul>
        }
      />
    </>
  );
}
