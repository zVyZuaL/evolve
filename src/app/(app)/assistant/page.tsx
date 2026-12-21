import { Sparkles } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "AI Assistant" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="AI Assistant"
      description="Ton assistant EVOLVE"
      icon={Sparkles}
      step={7}
      features={["Idée → projet structuré", "Texte libre → tâches", "Objectif → étapes", "Priorisation", "Analyse de charge", "Échéances à risque", "Plan de la semaine", "Bilan hebdomadaire"]}
    />
  );
}
