import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/toaster";
import { TaskEditorProvider } from "@/components/tasks/task-editor";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <TaskEditorProvider>
        <AppShell>{children}</AppShell>
      </TaskEditorProvider>
      <Toaster />
    </>
  );
}
