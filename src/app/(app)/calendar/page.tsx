import { Suspense } from "react";
import { CalendarToolbar, NewEventButton, type CalendarView } from "@/components/calendar/calendar-toolbar";
import { MonthGrid } from "@/components/calendar/month-grid";
import { TimeGrid } from "@/components/calendar/time-grid";
import { CalendarLegend } from "@/components/calendar/chips";
import { PageHeader } from "@/components/ui/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { toEventView } from "@/lib/calendar";
import { addDays, dayIn, formatDayLong, formatDayShort, formatMonth, startOfWeek } from "@/lib/dates";
import { getCalendar } from "@/server/services/calendar";
import { getCtx } from "@/server/session";

export const metadata = { title: "Calendar" };
type SP = Promise<Record<string, string | string[] | undefined>>;

export default function CalendarPage({ searchParams }: { searchParams: SP }) {
  return (
    <>
      <PageHeader title="Calendar" description="Tes rendez-vous, tes tâches et tes échéances au même endroit" actions={<NewEventButton />} />
      <Suspense fallback={<Skeleton className="h-[70dvh]" />}>
        <CalendarContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const validDay = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && addDays(v, 0) === v;

async function CalendarContent({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const ctx = await getCtx();
  const today = dayIn(ctx.tz);
  const date = validDay(sp.date) ? sp.date : today;
  const view: CalendarView = sp.view === "day" || sp.view === "month" ? sp.view : "week";
  const month = date.slice(0, 7);
  const first = view === "day" ? date : startOfWeek(view === "month" ? `${month}-01` : date, ctx.weekStartsOn);
  const days = Array.from({ length: view === "day" ? 1 : view === "week" ? 7 : 42 }, (_, i) => addDays(first, i));
  const last = days[days.length - 1];
  const title = view === "day" ? formatDayLong(date) : view === "month" ? formatMonth(date) : `${formatDayShort(first)} au ${formatDayShort(last)} ${last.slice(0, 4)}`;

  const data = await getCalendar(ctx, first, last);
  const events = data.events.map((e) => toEventView(e, ctx.tz));

  return (
    <>
      <CalendarToolbar view={view} date={date} title={title} />
      {view === "month" ? (
        <MonthGrid days={days} month={month} today={today} events={events} items={data.items} />
      ) : (
        <TimeGrid days={days} today={today} tz={ctx.tz} events={events} items={data.items} toPlace={data.toPlace} />
      )}
      <CalendarLegend />
    </>
  );
}
