export const RECURRENCE_PRESETS = [
  { value: "", label: "Ne se répète pas" },
  { value: "FREQ=DAILY", label: "Chaque jour" },
  { value: "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR", label: "Jours de semaine (lun–ven)" },
  { value: "FREQ=WEEKLY", label: "Chaque semaine" },
  { value: "FREQ=WEEKLY;INTERVAL=2", label: "Toutes les 2 semaines" },
  { value: "FREQ=MONTHLY", label: "Chaque mois" },
  { value: "FREQ=YEARLY", label: "Chaque année" },
] as const;
