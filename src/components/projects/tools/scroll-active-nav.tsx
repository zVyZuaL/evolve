"use client";

import { useScrollActive } from "@/lib/use-scroll-active";

export function ScrollActiveNav({ active, ...props }: { active: string } & React.HTMLAttributes<HTMLElement>) {
  const ref = useScrollActive<HTMLElement>(active);
  return <nav ref={ref} {...props} />;
}
