import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

type Ride = {
  id: string;
  name: string;
  type: string;
  credits: string | number;
};

export function HubPage() {
  const { device, selectDevice, devices } = useAuth();
  const [rides, setRides] = useState<Ride[]>([]);
  const [selected, setSelected] = useState<Ride | null>(null);
  const [rules, setRules] = useState<string[]>([]);
  const [error, setError] = useState("");
  const mode = device?.mode ?? "Rides";

  useEffect(() => {
    api
      .rides(mode === "Arcade" ? "Arcade" : "Ride")
      .then((result) => setRides(result.rides as Ride[]))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load rides"));
  }, [mode]);

  async function openRide(ride: Ride) {
    setSelected(ride);
    const result = await api.rules(ride.id);
    setRules(result.rules.map((rule) => rule.rule_text));
  }

  return (
    <div className="grid h-full grid-cols-[1.1fr_0.9fr] gap-4">
      <section className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          {(["Rides", "Arcade"] as const).map((nextMode) => (
            <button
              key={nextMode}
              className={`min-h-20 rounded-3xl text-3xl font-bold ${
                mode === nextMode ? "bg-gold text-ink" : "bg-panel text-white"
              }`}
              onClick={() => {
                if (!device) return;
                setSelected(null);
                setRules([]);
                selectDevice({ ...device, mode: nextMode });
              }}
            >
              {nextMode}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Link to="/cards" className="grid min-h-16 place-items-center rounded-2xl bg-mint text-xl font-bold text-ink">
            Card lookup
          </Link>
          <Link to="/shifts" className="grid min-h-16 place-items-center rounded-2xl bg-white text-xl font-bold text-ink">
            Today&apos;s shifts
          </Link>
        </div>
        {error ? <p className="text-lg text-coral">{error}</p> : null}
        <div className="grid grid-cols-2 gap-3 overflow-auto">
          {rides.map((ride) => (
            <button
              key={ride.id}
              className="min-h-20 rounded-2xl bg-panel px-4 text-left"
              onClick={() => void openRide(ride)}
            >
              <span className="block text-2xl font-bold">{ride.name}</span>
              <span className="text-base text-white/80">{ride.credits} credits</span>
            </button>
          ))}
        </div>
      </section>
      <aside className="rounded-3xl bg-panel p-5">
        <p className="text-sm uppercase tracking-[0.18em] text-gold">This iPad</p>
        <h2 className="mt-2 text-3xl font-bold">{device?.location}</h2>
        <p className="mt-1 text-lg text-white/80">
          {devices.length} saved devices · Embed {device?.embed_ip}
        </p>
        <div className="mt-6">
          {selected ? (
            <>
              <h3 className="text-2xl font-bold">{selected.name}</h3>
              <ul className="mt-3 space-y-2 text-lg">
                {rules.length ? rules.map((rule) => <li key={rule}>• {rule}</li>) : <li>No ride rules synced yet.</li>}
              </ul>
              <p className="mt-6 text-base text-white/75">
                Phase 1 is read-only. Charging a ride or arcade game starts in Phase 2.
              </p>
            </>
          ) : (
            <p className="text-xl text-white/80">Tap a ride or game to see its rules.</p>
          )}
        </div>
      </aside>
    </div>
  );
}
