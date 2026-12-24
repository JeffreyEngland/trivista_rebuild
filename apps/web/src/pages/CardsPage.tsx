import { useState } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

const PAGE_SIZES = [10, 25, 50, 100];

export function CardsPage() {
  const { device } = useAuth();
  const [marking, setMarking] = useState("");
  const [pageRecords, setPageRecords] = useState(10);
  const [details, setDetails] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function lookup(nextMarking = marking, nextPageRecords = pageRecords) {
    const card = sanitizeCardMarking(nextMarking);
    if (!card) return;
    setBusy(true);
    setError("");
    try {
      const [cardDetails, cardHistory] = await Promise.all([
        api.card(card, device?.id ?? null),
        api.history(card, nextPageRecords, device?.id ?? null),
      ]);
      setDetails(cardDetails);
      setHistory(Array.isArray(cardHistory.history) ? (cardHistory.history as Array<Record<string, unknown>>) : []);
    } catch (err) {
      setDetails(null);
      setHistory([]);
      setError(err instanceof Error ? err.message : "Card lookup failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid h-full grid-cols-[0.85fr_1.15fr] gap-4">
      <section className="rounded-3xl bg-panel p-5">
        <h1 className="text-3xl font-bold">Card lookup</h1>
        <p className="mt-2 text-base text-white/80">
          Card numbers stay text, including leading zeros. Scan or type 8 or 10 digits.
        </p>
        <input
          className="mt-4 min-h-16 w-full rounded-2xl bg-white px-4 text-3xl font-semibold tracking-widest text-ink"
          inputMode="numeric"
          autoComplete="off"
          value={marking}
          onChange={(event) => {
            const next = sanitizeCardMarking(event.target.value);
            setMarking(next);
            if (shouldAutoCommitCard(next)) void lookup(next);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === "Tab") {
              event.preventDefault();
              void lookup();
            }
          }}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          {PAGE_SIZES.map((size) => (
            <button
              key={size}
              className={`min-h-14 min-w-16 rounded-2xl px-4 text-lg font-bold ${
                pageRecords === size ? "bg-gold text-ink" : "bg-white/10"
              }`}
              onClick={() => {
                setPageRecords(size);
                if (details) void lookup(marking, size);
              }}
            >
              {size}
            </button>
          ))}
        </div>
        <button
          className="mt-4 min-h-16 w-full rounded-2xl bg-gold text-2xl font-bold text-ink disabled:opacity-60"
          disabled={busy}
          onClick={() => void lookup()}
        >
          {busy ? "Looking up…" : "Look up card"}
        </button>
        {error ? <p className="mt-4 text-lg font-semibold text-coral">{error}</p> : null}
      </section>
      <section className="grid gap-4">
        <div className="rounded-3xl bg-panel p-5">
          <h2 className="text-2xl font-bold">Details</h2>
          {details ? (
            <dl className="mt-3 grid grid-cols-2 gap-3 text-lg">
              <div>
                <dt className="text-white/70">Card</dt>
                <dd className="text-2xl font-bold">{String(details.cardMarking ?? marking)}</dd>
              </div>
              <div>
                <dt className="text-white/70">Cash</dt>
                <dd className="text-2xl font-bold">{String(details.cash ?? "—")}</dd>
              </div>
              <div>
                <dt className="text-white/70">Bonus</dt>
                <dd className="text-2xl font-bold">{String(details.bonus ?? "—")}</dd>
              </div>
              <div>
                <dt className="text-white/70">Tickets</dt>
                <dd className="text-2xl font-bold">{String(details.tickets ?? "—")}</dd>
              </div>
            </dl>
          ) : (
            <p className="mt-3 text-lg text-white/75">Look up a card to see the live balance.</p>
          )}
          {details && Array.isArray(details.playPrivileges) && details.playPrivileges.length ? (
            <ul className="mt-4 space-y-2 text-lg">
              {(details.playPrivileges as Array<Record<string, unknown>>).map((privilege, index) => (
                <li key={index} className="rounded-2xl bg-ink/50 px-4 py-3">
                  {String(privilege.category ?? "Play")} · {String(privilege.remaining ?? "—")} remaining
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="overflow-auto rounded-3xl bg-panel p-5">
          <h2 className="text-2xl font-bold">History</h2>
          <ul className="mt-3 space-y-2">
            {history.map((row, index) => (
              <li key={index} className="rounded-2xl bg-ink/50 px-4 py-3 text-lg">
                <span className="font-semibold">{String(row.description ?? row.Description ?? "Activity")}</span>
                <span className="ml-3 text-white/75">{String(row.date ?? row.Date ?? "")}</span>
                <span className="float-right font-bold">{String(row.amount ?? row.Amount ?? "")}</span>
              </li>
            ))}
            {!history.length ? <li className="text-lg text-white/75">No history loaded.</li> : null}
          </ul>
        </div>
      </section>
    </div>
  );
}
