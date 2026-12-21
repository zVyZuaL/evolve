import { FolderKanban } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Projects" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Projects"
      description="Centralise et pilote tous tes projets"
      icon={FolderKanban}
      step={4}
      features={["Fiche projet complète", "5 catégories", "Vue Kanban", "Vue liste", "Vue calendrier", "Vue chronologique", "Progression automatique", "Historique des modifications"]}
    />
  );
}
