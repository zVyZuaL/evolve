"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}

export function AuthForm({ mode, googleEnabled }: { mode: "login" | "signup"; googleEnabled: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/dashboard";
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(e.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    const res =
      mode === "login"
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: String(form.get("name") || email.split("@")[0]) });
    setPending(false);
    if (res.error) {
      setError(translate(res.error.status === 429 ? "TOO_MANY_REQUESTS" : res.error.code, res.error.message));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="rounded-xl border border-border bg-surface/70 p-6 shadow-pop backdrop-blur">
      <h1 className="text-lg font-semibold tracking-tight">{mode === "login" ? "Bon retour" : "Créer ton compte"}</h1>
      <p className="mt-1 text-sm text-fg-subtle">
        {mode === "login" ? "Connecte-toi à ton centre de contrôle." : "Ton espace EVOLVE sera prêt en quelques secondes."}
      </p>

      {googleEnabled && (
        <>
          <Button
            type="button"
            className="mt-5 w-full"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: next })}
          >
            <GoogleIcon /> Continuer avec Google
          </Button>
          <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-wide text-fg-subtle">
            <span className="h-px flex-1 bg-border" /> ou <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={onSubmit} className={googleEnabled ? "flex flex-col gap-3" : "mt-5 flex flex-col gap-3"}>
        {mode === "signup" && (
          <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
            Prénom
            <Input name="name" autoComplete="given-name" required />
          </label>
        )}
        <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
          Email
          <Input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="flex flex-col gap-1.5 text-xs text-fg-muted">
          Mot de passe
          <Input
            name="password"
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            minLength={mode === "signup" ? 10 : undefined}
            required
          />
          {mode === "signup" && <span className="text-[11px] text-fg-subtle">10 caractères minimum.</span>}
        </label>
        {error && (
          <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
            {error}
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="mt-1 w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          {mode === "login" ? "Se connecter" : "Créer mon compte"}
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-fg-subtle">
        {mode === "login" ? (
          <>Pas encore de compte ? <Link href="/signup" className="text-fg-muted underline-offset-2 hover:text-fg hover:underline">Créer un compte</Link></>
        ) : (
          <>Déjà un compte ? <Link href="/login" className="text-fg-muted underline-offset-2 hover:text-fg hover:underline">Se connecter</Link></>
        )}
      </p>
    </div>
  );
}

function translate(code: string | undefined, fallback: string | undefined) {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "Email ou mot de passe incorrect.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "Un compte existe déjà avec cet email.";
    case "PASSWORD_TOO_SHORT":
      return "Le mot de passe doit contenir au moins 10 caractères.";
    case "INVALID_EMAIL":
      return "Adresse email invalide.";
    case "TOO_MANY_REQUESTS":
      return "Trop de tentatives. Réessaie dans quelques secondes.";
    default:
      return fallback ?? "Une erreur est survenue. Réessaie.";
  }
}
