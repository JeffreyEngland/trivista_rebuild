import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

const CATEGORIES = ["Redemption", "Video", "Merchandiser", "Crane", "Kiddie Ride", "Attraction"] as const;
const ADMISSION_IDLE_MS = 2 * 60 * 1000;

export function ArcadeRefundPage() {
  const { device, logout } = useAuth();
  const navigate = useNavigate();
  const cardInput = useRef<HTMLInputElement>(null);
  const [card, setCard] = useState("");
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("Redemption");
  const [games, setGames] = useState<Array<Record<string, unknown>>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lastButtonAt = useRef(Date.now());

  const selected = games.find((game) => String(game.id) === selectedId) ?? null;
  const cardReady = shouldAutoCommitCard(card);

  useEffect(() => {
    api
      .rides({ category })
      .then((result) => {
        setGames(result.rides);
        setSelectedId(null);
      })
      .catch(() => setGames([]));
  }, [category]);

  useEffect(() => {
    cardInput.current?.focus();
    const idle = window.setInterval(() => {
      if (Date.now() - lastButtonAt.current >= ADMISSION_IDLE_MS) {
        window.clearInterval(idle);
        void exit();
      }
    }, 1000);
    return () => window.clearInterval(idle);
    // Idle timer starts once for this refund screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function exit() {
    await logout();
    navigate("/");
  }

  async function scanCard() {
    lastButtonAt.current = Date.now();
    if (device?.scan_type && device.scan_type !== "camera") {
      cardInput.current?.focus();
      return;
    }
    const typed = window.prompt("Scan or type the card number");
    if (typed) setCard(sanitizeCardMarking(typed));
    else cardInput.current?.focus();
  }

  async function refund() {
    lastButtonAt.current = Date.now();
    if (!cardReady) {
      setError("Invalid card length");
      return;
    }
    if (reason.trim().length < 5) {
      setError("Before processing a refund a reason must be entered below");
      return;
    }
    if (!selected) {
      setError("Select a game before refunding");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await api.refundArcade({
        cardMarking: card,
        rideGameId: String(selected.id),
        reason: reason.trim(),
      });
      const balance = result.balance as { cash?: number } | undefined;
      setNotice(`Refunded ${String(result.creditsRefunded)} credits. Card balance ${String(balance?.cash ?? "")}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Arcade refund failed");
    } finally {
      setBusy(false);
    }
  }

  const rows = useMemo(() => Math.max(12, games.length), [games.length]);

  return (
    <div
      className="fm-screen grid h-dvh grid-rows-[auto_auto_minmax(0,1fr)_auto] overflow-hidden bg-white text-black"
      onClickCapture={(event) => {
        if ((event.target as HTMLElement | null)?.closest("button")) lastButtonAt.current = Date.now();
      }}
    >
      <header className="grid h-[72px] grid-cols-[56px_1fr_auto] items-center bg-[#a40800] text-white">
        <button className="grid h-full place-items-center text-white" aria-label="Back" onClick={() => void exit()}>
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M15 5 8 12l7 7" />
          </svg>
        </button>
        <h1 className="truncate text-[34px] font-light leading-none">ARCADE</h1>
        <div className="px-4 text-[20px] font-light">Refund</div>
      </header>

      <div className="bg-[#4d4d4d] px-4 py-2 text-[20px] font-light text-white">Arcade Refund</div>

      <div className="grid min-h-0 grid-cols-[1.05fr_0.95fr]">
        <section className="flex min-h-0 flex-col overflow-auto border-r border-[#cfcfcf] p-4">
          <div className="flex h-[56px] border border-[#d7d7d7]">
            <input
              ref={cardInput}
              className="min-w-0 flex-1 px-4 text-[26px] font-light tracking-wide outline-none"
              inputMode="numeric"
              value={card}
              placeholder="Scan or type card"
              onChange={(event) => setCard(sanitizeCardMarking(event.target.value))}
            />
            {!card ? (
              <button className="w-[92px] bg-[#558e28] text-[20px] font-light text-white" onClick={() => void scanCard()}>
                SCAN
              </button>
            ) : (
              <button className="w-[84px] bg-[#ff2712] text-[16px] font-light text-white" onClick={() => setCard("")}>
                Clear
              </button>
            )}
          </div>
          {cardReady ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                className="min-h-12 bg-[#9a9a9a] text-[18px] font-light text-white"
                onClick={() => navigate(`/card/${card}?return=${encodeURIComponent("/arcade-refund")}`)}
              >
                Card Details
              </button>
              <button
                className="min-h-12 bg-[#9a9a9a] text-[18px] font-light text-white"
                onClick={() => navigate(`/history/${card}?return=${encodeURIComponent("/arcade-refund")}`)}
              >
                History
              </button>
            </div>
          ) : null}
          <p className="mt-4 text-[18px] font-light">Before processing a refund a reason must be entered below</p>
          <textarea
            className="mt-2 min-h-[72px] flex-1 border border-[#d7d7d7] px-3 py-2 text-[20px] font-light outline-none"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
          />
          <div className="mt-3 grid grid-cols-3 gap-2">
            {CATEGORIES.map((item) => (
              <button
                key={item}
                className={`min-h-11 text-[16px] font-light text-white ${
                  category === item ? "bg-[#676767]" : "bg-[#b3b3b3]"
                }`}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <div className="bg-[#4d4d4d] px-4 py-2 text-[20px] font-light text-white">Select a game</div>
          <div className="min-h-0 flex-1 overflow-auto">
            {Array.from({ length: rows }, (_, index) => {
              const game = games[index];
              const stripe = index % 2 === 0 ? "bg-white" : "bg-[#ececec]";
              if (!game) return <div key={`empty-${index}`} className={`min-h-[48px] border-b border-[#e2e2e2] ${stripe}`} />;
              return (
                <button
                  key={String(game.id)}
                  className={`flex min-h-[48px] w-full items-center justify-between border-b border-[#e2e2e2] px-4 text-left ${stripe} ${
                    selectedId === String(game.id) ? "outline outline-2 outline-[#a40800]" : ""
                  }`}
                  onClick={() => setSelectedId(String(game.id))}
                >
                  <span className="text-[20px] font-light">{String(game.name)}</span>
                  <span className="text-[18px] font-light">{String(game.credits)} credits</span>
                </button>
              );
            })}
          </div>
          <button
            className="min-h-14 bg-[#558e28] text-[22px] font-light text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void refund()}
          >
            REFUND
          </button>
        </section>
      </div>

      {error || notice ? (
        <div className={`border-t border-[#d7d7d7] px-4 py-2 text-[18px] font-light ${error ? "text-[#a40800]" : "text-[#245c12]"}`}>
          {error || notice}
        </div>
      ) : (
        <div className="h-2" />
      )}
    </div>
  );
}
