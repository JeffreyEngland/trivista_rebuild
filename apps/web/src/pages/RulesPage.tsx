import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

const SESSION_KEY = "neb.rideSession";

export function RulesPage() {
  const { employee, device, logout } = useAuth();
  const navigate = useNavigate();
  const [rules, setRules] = useState<string[]>([]);
  const [showShift, setShowShift] = useState(false);
  const [shift, setShift] = useState<Record<string, string | null> | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(sessionStorage.getItem(SESSION_KEY));
  const [error, setError] = useState("");
  const starting = useRef(false);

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

  useEffect(() => {
    if (sessionId || starting.current) return;
    starting.current = true;
    api
      .startAdmissionSession()
      .then((result) => {
        sessionStorage.setItem(SESSION_KEY, result.session.id);
        setSessionId(result.session.id);
      })
      .catch((err: unknown) => {
        starting.current = false;
        setError(err instanceof Error ? err.message : "Could not start the ride session");
      });
  }, [sessionId]);

  async function startRide() {
    if (!sessionId) return;
    navigate(`/admission/${sessionId}?new=1`);
  }

  async function cancel() {
    if (sessionId) {
      try {
        await api.exitAdmissionSession(sessionId);
      } catch {
        // Empty sessions are deleted on exit; ignore a missing session.
      }
    }
    sessionStorage.removeItem(SESSION_KEY);
    await logout();
    navigate("/");
  }

  return (
    <div className="fm-screen grid min-h-dvh place-items-center bg-[#d9d9d9] p-4 text-black">
      <section className="w-full max-w-[800px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <header className="flex h-[64px] items-center justify-between bg-[#a40800] px-5 text-white">
          <h1 className="text-[32px] font-light">Hi, {employee?.name}</h1>
          <button className="min-h-11 border border-white/70 px-4 text-[20px] font-light" onClick={() => setShowShift(true)}>
            Shift
          </button>
        </header>
        <ul className="min-h-[220px] px-6 py-4 text-[24px] font-light">
          {rules.map((rule) => (
            <li key={rule} className="border-b border-[#ececec] py-2">
              {rule}
            </li>
          ))}
          {!rules.length ? <li className="py-2">No ride rules synced yet.</li> : null}
        </ul>
        <p className="px-6 text-[20px] font-light">Please make sure these items are completed during the ride experience.</p>
        {error ? <p className="px-6 pt-3 text-[18px] text-[#a40800]">{error}</p> : null}
        {showShift ? (
          <div className="mx-6 mt-4 border border-[#d0d0d0] p-4 text-[20px] font-light">
            <p>Job: {shift?.job_assignment || "—"}</p>
            <p>Cleaning: {shift?.cleanup_duty || "—"}</p>
            <button className="mt-3 min-h-12 bg-[#9a9a9a] px-4 text-white" onClick={() => setShowShift(false)}>
              CLOSE
            </button>
          </div>
        ) : null}
        <div className="mt-5 grid grid-cols-2">
          <button className="min-h-16 bg-[#9a9a9a] text-[22px] font-light text-white" onClick={() => void cancel()}>
            CANCEL
          </button>
          <button
            className="min-h-16 bg-[#558e28] text-[22px] font-light text-white disabled:opacity-50"
            disabled={!sessionId}
            onClick={() => void startRide()}
          >
            I Understand / Start the ride experience
          </button>
        </div>
      </section>
    </div>
  );
}
