import { AppShell } from "@/components/layout/app-shell";
import { Toaster } from "@/components/ui/toaster";
import { EventEditorProvider } from "@/components/calendar/event-editor";
import { TaskEditorProvider } from "@/components/tasks/task-editor";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <EventEditorProvider>
        <TaskEditorProvider>
          <AppShell>{children}</AppShell>
        </TaskEditorProvider>
      </EventEditorProvider>
      <Toaster />
    </>
  );
}
