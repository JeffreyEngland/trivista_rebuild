import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

export function CardInfoPage() {
  const { marking = "" } = useParams();
  const { device } = useAuth();
  const navigate = useNavigate();
  const [details, setDetails] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");
  const [openPrivilege, setOpenPrivilege] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    api
      .card(marking, device?.id ?? null)
      .then(setDetails)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Card lookup failed"));
  }, [marking, device?.id]);

  const privileges = Array.isArray(details?.playPrivileges)
    ? (details?.playPrivileges as Array<Record<string, unknown>>)
    : [];
  const hasPrivileges = privileges.length > 0;

  return (
    <div className="grid min-h-dvh place-items-center bg-ink p-4 text-white">
      <section className="w-full max-w-xl rounded-3xl bg-panel p-5">
        <h1 className="text-3xl font-bold">{hasPrivileges ? "Play privileges" : "Card balance"}</h1>
        <p className="mt-1 text-lg text-white/80">Card {String(details?.cardMarking ?? marking)}</p>
        {error ? <p className="mt-3 text-coral">{error}</p> : null}
        {details ? (
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-ink/50 p-3">
              <dt className="text-white/70">Credits</dt>
              <dd className="text-2xl font-bold">{String(details.cash ?? "—")}</dd>
            </div>
            <div className="rounded-2xl bg-ink/50 p-3">
              <dt className="text-white/70">Bonus</dt>
              <dd className="text-2xl font-bold">{String(details.bonus ?? "—")}</dd>
            </div>
            <div className="rounded-2xl bg-ink/50 p-3">
              <dt className="text-white/70">Tickets</dt>
              <dd className="text-2xl font-bold">{String(details.tickets ?? "—")}</dd>
            </div>
          </dl>
        ) : null}
        {hasPrivileges ? (
          <ul className="mt-4 space-y-2">
            {privileges.map((privilege, index) => (
              <li key={index}>
                <button
                  className="min-h-14 w-full rounded-2xl bg-ink/50 px-4 text-left text-lg"
                  onClick={() => setOpenPrivilege(privilege)}
                >
                  {String(privilege.category ?? "Play")} · {String(privilege.remaining ?? "—")} remaining
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {openPrivilege ? (
          <div className="mt-4 rounded-2xl bg-ink p-4">
            <p className="font-bold">{String(openPrivilege.category ?? "Play")}</p>
            <p>Start {String(openPrivilege.starts ?? "—")}</p>
            <p>End {String(openPrivilege.expires ?? "—")}</p>
            <button className="mt-3 min-h-12 rounded-2xl bg-white px-4 font-bold text-ink" onClick={() => setOpenPrivilege(null)}>
              CLOSE
            </button>
          </div>
        ) : null}
        <button className="mt-5 min-h-14 w-full rounded-2xl bg-gold text-xl font-bold text-ink" onClick={() => navigate("/")}>
          {hasPrivileges ? "DONE" : "CLOSE"}
        </button>
      </section>
    </div>
  );
}
