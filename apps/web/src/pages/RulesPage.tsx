import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

export function RulesPage() {
  const { employee, device, logout } = useAuth();
  const navigate = useNavigate();
  const [rules, setRules] = useState<string[]>([]);
  const [showShift, setShowShift] = useState(false);
  const [shift, setShift] = useState<Record<string, string | null> | null>(null);

  useEffect(() => {
    if (!device?.rides_id) return;
    api.rideByGame(device.rides_id).then(async (result) => {
      const rideId = String(result.ride.id ?? "");
      if (!rideId) return;
      const ruleResult = await api.rules(rideId);
      setRules(ruleResult.rules.map((rule) => rule.rule_text));
    });
    api.shifts({ mine: true }).then((result) => setShift((result.shifts[0] as Record<string, string | null>) ?? null));
  }, [device?.rides_id]);

  async function done() {
    await logout();
    navigate("/");
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-ink p-4 text-white">
      <section className="w-full max-w-2xl rounded-3xl bg-panel p-5">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">Hi, {employee?.name}</h1>
          <button className="min-h-12 rounded-2xl bg-white px-4 font-bold text-ink" onClick={() => setShowShift(true)}>
            Shift
          </button>
        </div>
        <ul className="mt-4 space-y-2 text-lg">
          {rules.map((rule) => (
            <li key={rule}>• {rule}</li>
          ))}
          {!rules.length ? <li>No ride rules synced yet.</li> : null}
        </ul>
        <p className="mt-4 text-lg text-white/80">Please make sure these items are completed during the ride experience.</p>
        <p className="mt-2 text-base text-white/70">Admission charging starts in Phase 2. This screen is read-only.</p>
        {showShift ? (
          <div className="mt-4 rounded-2xl bg-ink p-4">
            <p>Job: {shift?.job_assignment || "—"}</p>
            <p>Cleaning: {shift?.cleanup_duty || "—"}</p>
            <button className="mt-3 min-h-12 rounded-2xl bg-white px-4 font-bold text-ink" onClick={() => setShowShift(false)}>
              CLOSE
            </button>
          </div>
        ) : null}
        <button className="mt-5 min-h-14 w-full rounded-2xl bg-gold text-xl font-bold text-ink" onClick={() => void done()}>
          I Understand
        </button>
      </section>
    </div>
  );
}
