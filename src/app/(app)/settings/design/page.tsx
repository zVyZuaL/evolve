import { ArrowRight, Plus, Trash2, Calendar, Flame } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Progress } from "@/components/ui/progress";

export const metadata = { title: "Design system" };

const colors = [
  ["bg", "Fond"],
  ["bg-subtle", "Fond secondaire"],
  ["surface", "Surface"],
  ["surface-active", "Surface active"],
  ["border", "Bordure"],
  ["fg", "Texte"],
  ["fg-muted", "Texte secondaire"],
  ["fg-subtle", "Texte discret"],
  ["accent", "Accent"],
  ["success", "Succès"],
  ["warning", "Attention"],
  ["danger", "Danger"],
  ["info", "Info"],
] as const;

const priorities = [
  { label: "Urgente", tone: "danger" },
  { label: "Haute", tone: "warning" },
  { label: "Moyenne", tone: "info" },
  { label: "Basse", tone: "neutral" },
] as const;

const categories = ["Professionnel", "Entrepreneurial", "Associatif", "Académique", "Personnel"];

export default function DesignPage() {
  return (
    <>
      <PageHeader title="Design system" description="Les fondations visuelles d'EVOLVE, partagées par tous les modules." />

      <div className="grid gap-4">
        <Card>
          <CardHeader><CardTitle>Couleurs</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {colors.map(([token, label]) => (
              <div key={token} className="flex flex-col gap-1.5">
                <div className="h-12 rounded-lg border border-border" style={{ background: `var(--${token})` }} />
                <span className="text-xs text-fg">{label}</span>
                <span className="font-mono text-[10px] text-fg-subtle">--{token}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Typographie · Geist</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            <p className="text-3xl font-semibold tracking-tight">Ton centre de contrôle</p>
            <p className="text-xl font-semibold tracking-tight">Titre de page</p>
            <p className="text-[15px] font-medium">Titre de carte</p>
            <p className="text-sm text-fg-muted">Texte courant : lisible, sobre, avec des contrastes maîtrisés.</p>
            <p className="text-xs text-fg-subtle">Métadonnées · 21 déc. · 45 min</p>
            <p className="font-mono text-xs text-fg-subtle">Chiffres et code : 87 % · 12/20</p>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Boutons</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap items-center gap-2">
              <Button variant="primary"><Plus /> Nouvelle tâche</Button>
              <Button>Secondaire</Button>
              <Button variant="ghost">Discret <ArrowRight /></Button>
              <Button variant="danger"><Trash2 /> Supprimer</Button>
              <Button size="sm">Petit</Button>
              <Button disabled>Désactivé</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Champs</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2">
              <Input placeholder="Ajouter une tâche…" />
              <Textarea rows={2} placeholder="Note rapide…" />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Priorités et catégories</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-1.5">
                {priorities.map((p) => <Badge key={p.label} tone={p.tone}>{p.label}</Badge>)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((c) => <Badge key={c}>{c}</Badge>)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Raccourcis</CardTitle></CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-fg-muted">
              <div className="flex justify-between">Palette de commandes <span className="flex gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span></div>
              <div className="flex justify-between">Aller au Dashboard <span className="flex gap-1"><Kbd>G</Kbd><Kbd>D</Kbd></span></div>
              <div className="flex justify-between">Tous les raccourcis <Kbd>?</Kbd></div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>Exemple de carte projet</CardTitle></CardHeader>
          <CardContent>
            <div className="max-w-sm rounded-xl border border-border bg-bg-subtle p-4 transition-colors hover:border-border-strong">
              <div className="mb-3 flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium">HAKI Performance</p>
                  <p className="mt-0.5 text-xs text-fg-subtle">Entrepreneurial</p>
                </div>
                <Badge tone="warning">Haute</Badge>
              </div>
              <Progress value={62} />
              <div className="mt-3 flex items-center justify-between text-xs text-fg-subtle">
                <span className="flex items-center gap-1.5"><Calendar className="size-3.5" /> 15 févr.</span>
                <span className="flex items-center gap-1.5"><Flame className="size-3.5 text-warning" /> 62 %</span>
              </div>
            </div>
            <p className="mt-3 text-xs text-fg-subtle">Aperçu visuel uniquement : les vraies fiches projet arrivent à l&apos;étape 4.</p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
