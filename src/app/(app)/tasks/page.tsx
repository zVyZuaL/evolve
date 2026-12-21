import { CheckSquare } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Tasks" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Tasks"
      description="Gère et planifie tes tâches"
      icon={CheckSquare}
      step={4}
      features={["Ajout rapide", "Priorités et échéances", "Tâches répétitives", "Filtres combinables", "Tâches en retard", "Vues jour et semaine", "Report en un clic", "Planification intelligente"]}
    />
  );
}
