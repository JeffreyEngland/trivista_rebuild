import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

export function CardInfoPage() {
  const { marking = "" } = useParams();
  const [search] = useSearchParams();
  const { device } = useAuth();
  const navigate = useNavigate();
  const returnTo = search.get("return") || "/";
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
    <div className="fm-screen grid min-h-dvh place-items-center bg-[#d9d9d9] p-4 text-black">
      <section className="w-full max-w-xl bg-white p-5 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <h1 className="bg-[#a40800] px-4 py-3 text-[28px] font-light text-white">
          {hasPrivileges ? "Play privileges" : "Card balance"}
        </h1>
        <p className="mt-3 text-[20px] font-light">Card {String(details?.cardMarking ?? marking)}</p>
        {error ? <p className="mt-3 text-[#a40800]">{error}</p> : null}
        {details ? (
          <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="border border-[#d7d7d7] p-3">
              <dt className="text-[#444]">Credits</dt>
              <dd className="text-2xl font-light">{String(details.cash ?? "—")}</dd>
            </div>
            <div className="border border-[#d7d7d7] p-3">
              <dt className="text-[#444]">Bonus</dt>
              <dd className="text-2xl font-light">{String(details.bonus ?? "—")}</dd>
            </div>
            <div className="border border-[#d7d7d7] p-3">
              <dt className="text-[#444]">Tickets</dt>
              <dd className="text-2xl font-light">{String(details.tickets ?? "—")}</dd>
            </div>
          </dl>
        ) : null}
        {hasPrivileges ? (
          <ul className="mt-4 space-y-2">
            {privileges.map((privilege, index) => (
              <li key={index}>
                <button
                  className="min-h-14 w-full border border-[#d7d7d7] px-4 text-left text-lg"
                  onClick={() => setOpenPrivilege(privilege)}
                >
                  {String(privilege.category ?? "Play")} · {String(privilege.remaining ?? "—")} remaining
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {openPrivilege ? (
          <div className="mt-4 border border-[#d7d7d7] p-4">
            <p className="font-light">{String(openPrivilege.category ?? "Play")}</p>
            <p>Start {String(openPrivilege.starts ?? "—")}</p>
            <p>End {String(openPrivilege.expires ?? "—")}</p>
            <button className="mt-3 min-h-12 bg-[#9a9a9a] px-4 font-light text-white" onClick={() => setOpenPrivilege(null)}>
              CLOSE
            </button>
          </div>
        ) : null}
        <button className="mt-5 min-h-14 w-full bg-[#9a9a9a] text-xl font-light text-white" onClick={() => navigate(returnTo)}>
          {hasPrivileges ? "DONE" : "CLOSE"}
        </button>
      </section>
    </div>
  );
}
