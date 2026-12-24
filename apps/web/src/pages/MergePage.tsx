import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

type Balance = { cash: string; bonus: string; tickets: string };

export function MergePage() {
  const { employee, device, logout } = useAuth();
  const navigate = useNavigate();
  const sourceInput = useRef<HTMLInputElement>(null);
  const destInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState("");
  const [destination, setDestination] = useState("");
  const [sourceBalance, setSourceBalance] = useState<Balance | null>(null);
  const [destBalance, setDestBalance] = useState<Balance | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Record<string, unknown> | null>(null);

  useEffect(() => {
    sourceInput.current?.focus();
  }, []);

  async function lookup(card: string, which: "source" | "destination") {
    if (!shouldAutoCommitCard(card)) return;
    try {
      const details = await api.card(card, device?.id ?? null);
      const balance = {
        cash: String(details.cash ?? "0"),
        bonus: String(details.bonus ?? "0"),
        tickets: String(details.tickets ?? "0"),
      };
      if (which === "source") setSourceBalance(balance);
      else setDestBalance(balance);
      setError("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Card lookup failed");
    }
  }

  async function close() {
    await logout();
    navigate("/");
  }

  async function transfer() {
    setBusy(true);
    setError("");
    try {
      const result = await api.mergeCards({ sourceCard: source, destinationCard: destination });
      setDone(result);
      setConfirm(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Merge failed");
      setConfirm(false);
    } finally {
      setBusy(false);
    }
  }

  const ready =
    shouldAutoCommitCard(source) &&
    shouldAutoCommitCard(destination) &&
    source !== destination &&
    Boolean(sourceBalance);

  return (
    <div className="fm-screen grid min-h-dvh place-items-center bg-[#d9d9d9] p-4 text-black">
      <section className="w-full max-w-[819px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
        <header className="flex h-[64px] items-center justify-between bg-[#a40800] px-5 text-white">
          <h1 className="text-[28px] font-light">Merge Cards</h1>
          <span className="text-[20px] font-light">{employee?.name}</span>
        </header>
        <p className="px-5 py-3 text-[20px] font-light text-[#a40800]">Guest use only.</p>

        <div className="px-5 pb-4">
          <p className="text-[20px] font-light">Original Fun Card</p>
          <div className="mt-2 flex h-[56px] border border-[#d7d7d7]">
            <input
              ref={sourceInput}
              className="min-w-0 flex-1 px-4 text-[26px] font-light tracking-wide outline-none"
              inputMode="numeric"
              value={source}
              onChange={(event) => {
                const next = sanitizeCardMarking(event.target.value);
                setSource(next);
                setSourceBalance(null);
                if (shouldAutoCommitCard(next)) void lookup(next, "source");
              }}
            />
            {!source ? (
              <button
                className="w-[92px] bg-[#558e28] text-[20px] font-light text-white"
                onClick={() => sourceInput.current?.focus()}
              >
                SCAN
              </button>
            ) : (
              <button
                className="w-[84px] bg-[#ff2712] text-[16px] font-light text-white"
                onClick={() => {
                  setSource("");
                  setSourceBalance(null);
                  setDestination("");
                  setDestBalance(null);
                }}
              >
                Clear
              </button>
            )}
          </div>
          {sourceBalance ? (
            <p className="mt-2 text-[18px] font-light">
              Credits {sourceBalance.cash} · Bonus {sourceBalance.bonus} · Tickets {sourceBalance.tickets}
            </p>
          ) : null}
        </div>

        {shouldAutoCommitCard(source) ? (
          <div className="px-5 pb-4">
            <p className="text-[20px] font-light">Destination Fun Card</p>
            <div className="mt-2 flex h-[56px] border border-[#d7d7d7]">
              <input
                ref={destInput}
                className="min-w-0 flex-1 px-4 text-[26px] font-light tracking-wide outline-none"
                inputMode="numeric"
                value={destination}
                onChange={(event) => {
                  const next = sanitizeCardMarking(event.target.value);
                  setDestination(next);
                  setDestBalance(null);
                  if (shouldAutoCommitCard(next)) void lookup(next, "destination");
                }}
              />
              {!destination ? (
                <button
                  className="w-[92px] bg-[#558e28] text-[20px] font-light text-white"
                  onClick={() => destInput.current?.focus()}
                >
                  SCAN
                </button>
              ) : (
                <button
                  className="w-[84px] bg-[#ff2712] text-[16px] font-light text-white"
                  onClick={() => {
                    setDestination("");
                    setDestBalance(null);
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {destBalance ? (
              <p className="mt-2 text-[18px] font-light">
                Credits {destBalance.cash} · Bonus {destBalance.bonus} · Tickets {destBalance.tickets}
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? <p className="px-5 pb-3 text-[18px] text-[#a40800]">{error}</p> : null}
        {done ? (
          <p className="px-5 pb-3 text-[18px] font-light">
            Transferred {String(done.transferredCash)} credits and {String(done.transferredTickets)} tickets from{" "}
            {String(done.sourceCard)} to {String(done.destinationCard)}.
          </p>
        ) : null}

        <div className="grid grid-cols-2">
          <button className="min-h-[64px] bg-[#9a9a9a] text-[22px] font-light text-white" onClick={() => void close()}>
            CLOSE
          </button>
          {ready && !done ? (
            <button
              className="min-h-[64px] bg-[#558e28] text-[22px] font-light text-white disabled:opacity-50"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              Transfer
            </button>
          ) : (
            <div className="min-h-[64px] bg-[#ececec]" />
          )}
        </div>
      </section>

      {confirm ? (
        <div className="fixed inset-0 grid place-items-center bg-black/35 p-4">
          <section className="w-full max-w-[700px] bg-white p-5 shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
            <p className="text-[24px] font-light">Are you sure you want to transfer these credits and tickets?</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <button className="min-h-14 bg-[#9a9a9a] text-[22px] font-light text-white" onClick={() => setConfirm(false)}>
                No
              </button>
              <button className="min-h-14 bg-[#558e28] text-[22px] font-light text-white" onClick={() => void transfer()}>
                Yes
              </button>
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
