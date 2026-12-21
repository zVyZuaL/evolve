import {
  LayoutDashboard,
  FolderKanban,
  CheckSquare,
  Target,
  CalendarDays,
  NotebookPen,
  Sparkles,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Seconde touche du raccourci « G puis X » */
  shortcut: string;
  description: string;
};

export const mainNav: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard, shortcut: "D", description: "Vue d'ensemble de ta journée" },
  { label: "Projects", href: "/projects", icon: FolderKanban, shortcut: "P", description: "Piloter tous tes projets" },
  { label: "Tasks", href: "/tasks", icon: CheckSquare, shortcut: "T", description: "Gérer et planifier tes tâches" },
  { label: "Goals", href: "/goals", icon: Target, shortcut: "G", description: "Objectifs et habitudes" },
  { label: "Calendar", href: "/calendar", icon: CalendarDays, shortcut: "C", description: "Organiser ton temps" },
  { label: "Notes", href: "/notes", icon: NotebookPen, shortcut: "N", description: "Idées, ressources et connaissances" },
  { label: "AI Assistant", href: "/assistant", icon: Sparkles, shortcut: "A", description: "Ton assistant EVOLVE" },
];

export const secondaryNav: NavItem[] = [
  { label: "Settings", href: "/settings", icon: Settings, shortcut: "S", description: "Préférences et compte" },
];

export const allNav = [...mainNav, ...secondaryNav];
