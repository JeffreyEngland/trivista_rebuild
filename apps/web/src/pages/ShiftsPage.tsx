import { useEffect, useState } from "react";
import { api } from "../api";

type Shift = {
  id: string;
  employee_name: string;
  section: string | null;
  start_time: string | null;
  end_time: string | null;
  break_info: string | null;
  job_assignment: string | null;
};

export function ShiftsPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .shifts(date)
      .then((result) => setShifts(result.shifts as Shift[]))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load shifts"));
  }, [date]);

  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Today&apos;s shifts</h1>
        <input
          type="date"
          className="min-h-14 rounded-2xl bg-white px-4 text-xl text-ink"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
      </div>
      {error ? <p className="text-lg text-coral">{error}</p> : null}
      <div className="grid grid-cols-2 gap-3 overflow-auto">
        {shifts.map((shift) => (
          <article key={shift.id} className="rounded-2xl bg-panel p-4">
            <h2 className="text-2xl font-bold">{shift.employee_name}</h2>
            <p className="text-lg text-gold">{shift.section || "Unassigned"}</p>
            <p className="mt-2 text-lg">
              {shift.start_time} – {shift.end_time}
            </p>
            <p className="text-base text-white/80">{shift.job_assignment}</p>
            <p className="text-base text-white/80">{shift.break_info}</p>
          </article>
        ))}
        {!shifts.length && !error ? <p className="text-xl text-white/80">No shifts for this date.</p> : null}
      </div>
    </div>
  );
}
