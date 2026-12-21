"use client";

import { Toaster as Sonner } from "sonner";

export function Toaster() {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      offset={{ bottom: 80, right: 16 }}
      mobileOffset={{ bottom: 80 }}
      toastOptions={{
        classNames: {
          toast: "!bg-surface !border !border-border !text-fg !shadow-pop !rounded-xl !text-[13px]",
          description: "!text-fg-subtle",
          actionButton: "!bg-accent !text-white",
        },
      }}
    />
  );
}
