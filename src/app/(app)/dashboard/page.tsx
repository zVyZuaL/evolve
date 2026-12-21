import { LayoutDashboard } from "lucide-react";
import { ModulePlaceholder } from "@/components/layout/module-placeholder";

export const metadata = { title: "Dashboard" };

export default function Page() {
  return (
    <ModulePlaceholder
      title="Dashboard"
      description="Vue d'ensemble de ta journée"
      icon={LayoutDashboard}
      step={3}
      features={["Section « Aujourd'hui »", "3 priorités du jour", "Prochains rendez-vous", "Avancement des projets", "Objectifs et habitudes", "Productivité hebdomadaire", "Échéances importantes", "Notes rapides"]}
    />
  );
}
