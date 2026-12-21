"use client";

import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTaskEditor } from "./task-editor";

export function NewTaskButton({ defaults, label = "Nouvelle tâche" }: { defaults?: Parameters<ReturnType<typeof useTaskEditor>["newTask"]>[0]; label?: string }) {
  const editor = useTaskEditor();
  return (
    <Button variant="primary" onClick={() => editor.newTask(defaults)}>
      <Plus /> {label}
    </Button>
  );
}
