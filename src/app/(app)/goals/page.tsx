import { Target } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Goals" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Goals"
      description="Objectifs et habitudes"
      icon={Target}
      step={5}
      features={["Objectifs court, moyen, long terme", "Étapes concrètes", "Suivi de progression", "Habitudes quotidiennes", "Séries et régularité", "Statistiques et graphiques"]}
    />
  );
}
