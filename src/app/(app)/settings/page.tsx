import Link from "next/link";
import { Palette } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Settings" };

export default function Page() {
  return (
    <>
      <PageHeader title="Settings" description="Préférences et compte" />
      <Card>
        <CardHeader>
          <CardTitle>Design system</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fg-muted">Couleurs, typographie et composants de base d&apos;EVOLVE.</p>
          <Button asChild size="sm">
            <Link href="/settings/design">
              <Palette /> Ouvrir le guide visuel
            </Link>
          </Button>
        </CardContent>
      </Card>
      <p className="mt-4 text-sm text-fg-subtle">Le compte, les préférences, l&apos;export et les intégrations arrivent avec l&apos;authentification.</p>
    </>
  );
}
