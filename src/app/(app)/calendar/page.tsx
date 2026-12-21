import { CalendarDays } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Calendar" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Calendar"
      description="Organise ton temps"
      icon={CalendarDays}
      step={5}
      features={["Vues jour, semaine, mois", "Tâches et rendez-vous", "Blocs de travail", "Événements liés aux projets", "Échéances", "Synchro Google Calendar (prévue)"]}
    />
  );
}
