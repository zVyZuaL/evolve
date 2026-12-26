"use client";

import { useEffect, useRef } from "react";

/** Garde l'onglet actif visible dans une barre défilante (petits écrans). */
export function useScrollActive<T extends HTMLElement>(active: string) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const bar = ref.current;
    const item = bar?.querySelector<HTMLElement>('[aria-current="page"], [aria-selected="true"]');
    if (!bar || !item) return;
    const offset = item.getBoundingClientRect().left - bar.getBoundingClientRect().left;
    bar.scrollLeft += offset - (bar.clientWidth - item.clientWidth) / 2;
  }, [active]);
  return ref;
}
