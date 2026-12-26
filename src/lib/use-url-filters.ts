"use client";

import { useEffect, useRef, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

/**
 * Filtres conservés dans l'URL. Deux changements rapprochés se cumulent, même si la page
 * n'a pas encore répondu au premier.
 */
export function useUrlFilters() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [, start] = useTransition();
  const pending = useRef<string | null>(null);

  useEffect(() => {
    pending.current = null;
  }, [params]);

  const set = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(pending.current ?? window.location.search);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    pending.current = next.toString();
    start(() => router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false }));
  };
  return { params, set };
}
