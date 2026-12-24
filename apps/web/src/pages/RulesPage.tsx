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
      setRules(ruleResult.rules.map((rule) => rule.rule_text).filter((text) => text.trim().length > 0));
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
    <div className="fm-screen flex min-h-dvh items-center justify-center overflow-auto bg-[#d9d9d9] p-4 text-black">
      <section className="flex max-h-[calc(100dvh-2rem)] w-full max-w-[800px] flex-col bg-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <header className="flex min-h-[72px] shrink-0 items-center justify-between gap-4 bg-[#a40800] px-5 py-3 text-white">
          <h1 className="min-w-0 flex-1 text-[30px] font-light leading-tight break-words">Hi, {employee?.name}</h1>
          <button
            className="min-h-11 shrink-0 border border-white/70 px-4 text-[20px] font-light leading-tight"
            onClick={() => setShowShift(true)}
          >
            Shift
          </button>
        </header>
        <p className="shrink-0 px-6 py-4 text-[20px] font-light leading-snug break-words text-black">
          Please make sure these items are completed during the ride experience.
        </p>
        <ul className="min-h-0 flex-1 overflow-auto px-6 py-3 text-[22px] font-light leading-snug">
          {rules.map((rule) => (
            <li key={rule} className="border-b border-[#ececec] py-3 break-words whitespace-normal">
              {rule}
            </li>
          ))}
          {!rules.length ? <li className="py-3">No ride rules synced yet.</li> : null}
        </ul>
        {error ? <p className="shrink-0 px-6 pb-3 text-[18px] leading-snug text-[#a40800]">{error}</p> : null}
        {showShift ? (
          <div className="mx-6 mb-3 shrink-0 border border-[#d0d0d0] p-4 text-[20px] font-light leading-snug">
            <p className="break-words">Job: {shift?.job_assignment || "—"}</p>
            <p className="break-words">Cleaning: {shift?.cleanup_duty || "—"}</p>
            <button className="mt-3 min-h-12 bg-[#9a9a9a] px-4 text-white" onClick={() => setShowShift(false)}>
              CLOSE
            </button>
          </div>
        ) : null}
        <div className="grid shrink-0 grid-cols-2">
          <button className="min-h-[72px] bg-[#9a9a9a] px-3 text-[22px] font-light leading-tight text-white" onClick={() => void cancel()}>
            CANCEL
          </button>
          <button
            className="min-h-[72px] bg-[#558e28] px-3 text-[22px] font-light leading-tight text-white disabled:opacity-50"
            disabled={!sessionId}
            onClick={() => void startRide()}
          >
            <span className="block font-normal">I Understand</span>
            <span className="block">Start the ride experience</span>
          </button>
        </div>
      </section>
    </div>
  );
}
