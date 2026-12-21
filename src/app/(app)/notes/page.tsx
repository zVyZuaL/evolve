import { NotebookPen } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Notes" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Notes"
      description="Idées, ressources et connaissances"
      icon={NotebookPen}
      step={6}
      features={["Idées et réflexions", "Ressources et liens", "Comptes rendus", "Catégories et tags", "Liens vers les projets", "Recherche plein texte"]}
    />
  );
}
