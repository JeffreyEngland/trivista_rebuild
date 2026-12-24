import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

type Shift = {
  id: string;
  employee_name: string;
  section: string | null;
  start_time: string | null;
  end_time: string | null;
  break_info: string | null;
  job_assignment: string | null;
  cleanup_duty: string | null;
  time_of_day: string | null;
};

export function ShiftsPage() {
  const { employee, device, logout } = useAuth();
  const navigate = useNavigate();
  const arcade = device?.mode === "Arcade";
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [allShifts, setAllShifts] = useState<Shift[]>([]);
  const [error, setError] = useState("");
  const [section, setSection] = useState("Attractions");
  const [period, setPeriod] = useState<"AM" | "PM">(() => (new Date().getHours() < 15 ? "AM" : "PM"));

  async function load() {
    try {
      if (arcade) {
        const [filtered, all] = await Promise.all([
          api.shifts({ section, period }),
          api.shifts({}),
        ]);
        setShifts(filtered.shifts as Shift[]);
        setAllShifts(all.shifts as Shift[]);
      } else {
        const result = await api.shifts({ mine: true });
        setShifts(result.shifts as Shift[]);
      }
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load shifts");
    }
  }

  useEffect(() => {
    void load();
    // Reload when arcade filters or the assigned iPad mode changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arcade, section, period]);

  const sections = useMemo(() => {
    const values = new Set(allShifts.map((shift) => shift.section).filter((value): value is string => Boolean(value)));
    values.add("Attractions");
    return [...values];
  }, [allShifts]);

  const mine = useMemo(() => {
    if (!shifts.length) return null;
    const hour = new Date().getHours();
    const wantNight = hour >= 15;
    return (
      shifts.find((shift) => {
        const time = (shift.time_of_day ?? "").toLowerCase();
        return wantNight ? time === "night" || time === "pm" : time === "day" || time === "am" || !time;
      }) ?? shifts[0]
    );
  }, [shifts]);

  async function done() {
    await logout();
    navigate("/");
  }

  if (arcade) {
    return (
      <div className="flex min-h-dvh flex-col bg-ink p-4 text-white">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">Today&apos;s schedule</h1>
          <div className="flex gap-2">
            <button
              className="min-h-12 rounded-2xl bg-white px-4 text-lg font-bold text-ink"
              onClick={() => void load()}
            >
              Refresh
            </button>
            <button className="min-h-12 rounded-2xl bg-gold px-4 text-lg font-bold text-ink" onClick={() => void done()}>
              Back
            </button>
          </div>
        </div>
        <div className="mb-3 flex gap-2">
          <select
            className="min-h-12 flex-1 rounded-2xl bg-white px-3 text-lg text-ink"
            value={section}
            onChange={(event) => setSection(event.target.value)}
          >
            {sections.map((value) => (
              <option key={value}>{value}</option>
            ))}
          </select>
          <button
            className="min-h-12 rounded-2xl bg-panel px-5 text-lg font-bold"
            onClick={() => setPeriod((value) => (value === "AM" ? "PM" : "AM"))}
          >
            {period}
          </button>
        </div>
        {error ? <p className="text-coral">{error}</p> : null}
        <ul className="min-h-0 flex-1 space-y-2 overflow-auto">
          {shifts.map((shift) => (
            <li key={shift.id} className="rounded-2xl bg-panel px-4 py-3 text-lg">
              <span className="font-bold">{shift.employee_name}</span>
              <span className="ml-3 text-gold">{shift.job_assignment || "—"}</span>
              <span className="float-right">
                {shift.start_time} – {shift.end_time || "CLOSE"}
              </span>
            </li>
          ))}
          {!shifts.length && !error ? <p className="text-white/70">No shifts for this section and period.</p> : null}
        </ul>
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-ink p-4 text-white">
      <section className="w-full max-w-xl rounded-3xl bg-panel p-5">
        <h1 className="text-3xl font-bold">{mine?.employee_name || employee?.name}</h1>
        {error ? <p className="mt-3 text-coral">{error}</p> : null}
        {mine ? (
          <dl className="mt-4 space-y-2 text-lg">
            <div>
              <dt className="text-white/70">Shift</dt>
              <dd>
                {mine.start_time} – {mine.end_time || "CLOSE"}
              </dd>
            </div>
            <div>
              <dt className="text-white/70">Break</dt>
              <dd>{mine.break_info || "—"}</dd>
            </div>
            <div>
              <dt className="text-white/70">Job assignment</dt>
              <dd>{mine.job_assignment || "—"}</dd>
            </div>
            <div>
              <dt className="text-white/70">Cleaning assignment</dt>
              <dd>{mine.cleanup_duty || "—"}</dd>
            </div>
          </dl>
        ) : (
          <p className="mt-4 text-lg">Shift not found</p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-2">
          <button className="min-h-14 rounded-2xl bg-white text-lg font-bold text-ink" onClick={() => void load()}>
            Refresh
          </button>
          <button className="min-h-14 rounded-2xl bg-gold text-lg font-bold text-ink" onClick={() => void done()}>
            DONE
          </button>
        </div>
      </section>
    </div>
  );
}
