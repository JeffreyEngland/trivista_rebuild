import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, isManager } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "del"];

type Category = "admission" | "arcade_refund" | "merge" | "breaks" | "admin" | "previous";

export function HomePage() {
  const { ready, device, login, logout } = useAuth();
  const navigate = useNavigate();
  const arcade = device?.mode === "Arcade";
  const defaultCategory: Category = arcade ? "arcade_refund" : "admission";
  const [category, setCategory] = useState<Category>(defaultCategory);
  const [previousSessionId, setPreviousSessionId] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [rideName, setRideName] = useState(arcade ? "ARCADE" : "Ride");
  const [card, setCard] = useState("");
  const [panel, setPanel] = useState<"refund" | "transfer_history">("transfer_history");
  const [sessions, setSessions] = useState<Array<Record<string, unknown>>>([]);
  const [merges, setMerges] = useState<Array<Record<string, unknown>>>([]);
  const cardInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCategory(arcade ? "arcade_refund" : "admission");
  }, [arcade]);

  useEffect(() => {
    if (!device?.rides_id || arcade) {
      setRideName(arcade ? "ARCADE" : (device?.location ?? "Ride"));
      return;
    }
    api
      .rideByGame(device.rides_id)
      .then((result) => setRideName(String(result.ride.name ?? device.location)))
      .catch(() => setRideName(device.location));
  }, [device, arcade]);

  useEffect(() => {
    api.previousSessions().then((result) => setSessions(result.sessions)).catch(() => setSessions([]));
    api.merges(4).then((result) => setMerges(result.merges)).catch(() => setMerges([]));
  }, []);

  const selectedLabel = useMemo(() => {
    if (category === "arcade_refund") return "Arcade Refund";
    if (category === "merge") return "Merge Cards";
    if (category === "breaks") return "Breaks/Shift";
    if (category === "admin") return "Admin";
    if (category === "previous") return "Previous ride";
    return "Admission";
  }, [category]);

  async function submit(nextPin: string) {
    if (nextPin.length !== 4 || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await login(nextPin);
      const me = await api.me();
      if (category === "admin") {
        if (!isManager(me.employee)) {
          await logout();
          setPin("");
          return;
        }
        navigate("/admin");
        return;
      }
      if (category === "breaks") {
        navigate("/shifts");
        return;
      }
      if (category === "admission") {
        navigate("/rules");
        return;
      }
      navigate(`/later/${category}${previousSessionId ? `?session=${previousSessionId}` : ""}`);
    } catch {
      setPin("");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function press(key: string) {
    if (key === "clear") {
      setPin("");
      return;
    }
    if (key === "del") {
      setPin((value) => value.slice(0, -1));
      return;
    }
    const next = (pin + key).slice(0, 4);
    setPin(next);
    if (next.length === 4) void submit(next);
  }

  function openCard(path: "card" | "history") {
    if (!shouldAutoCommitCard(card)) return;
    navigate(`/${path}/${card}`);
  }

  async function scanCard() {
    if (device?.scan_type && device.scan_type !== "camera") {
      cardInput.current?.focus();
      return;
    }
    const typed = window.prompt("Scan or type the card number");
    if (typed) setCard(sanitizeCardMarking(typed));
    else cardInput.current?.focus();
  }

  if (!ready) {
    return <div className="grid min-h-dvh place-items-center text-2xl">Loading…</div>;
  }

  return (
    <div className="grid min-h-dvh grid-cols-[1.15fr_0.85fr] bg-ink">
      <section className="flex min-h-0 flex-col gap-2 overflow-hidden border-r border-white/15 p-3">
        <header className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold">{rideName}</h1>
          <p className="text-sm text-white/70">
            {device?.location ?? "Front Counter"} · {device?.embed_ip ?? "192.168.1.99"}
          </p>
        </header>
        <div className="grid grid-cols-2 gap-2">
          <button
            className={`min-h-14 rounded-2xl text-lg font-bold ${category === defaultCategory ? "bg-gold text-ink" : "bg-panel"}`}
            onClick={() => setCategory(defaultCategory)}
          >
            {arcade ? "Arcade Refund" : "Admission"}
          </button>
          <button
            className={`min-h-14 rounded-2xl text-lg font-bold ${category === "merge" ? "bg-gold text-ink" : "bg-panel"}`}
            onClick={() => setCategory("merge")}
          >
            Merge Cards
          </button>
          <button
            className={`min-h-14 rounded-2xl text-lg font-bold ${category === "breaks" ? "bg-gold text-ink" : "bg-panel"}`}
            onClick={() => setCategory("breaks")}
          >
            Breaks/Shift
          </button>
          <button
            className={`min-h-14 rounded-2xl text-lg font-bold ${category === "admin" ? "bg-gold text-ink" : "bg-panel"}`}
            onClick={() => setCategory("admin")}
          >
            Admin
          </button>
        </div>
        <div className="rounded-2xl bg-panel p-3">
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold">Quickly Check Card Info</p>
          <div className="mt-2 flex gap-2">
            <input
              ref={cardInput}
              className="min-h-14 flex-1 rounded-2xl bg-white px-3 text-2xl font-semibold tracking-widest text-ink"
              inputMode="numeric"
              value={card}
              onChange={(event) => setCard(sanitizeCardMarking(event.target.value))}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === "Tab") {
                  event.preventDefault();
                  openCard("card");
                }
              }}
            />
            {!card ? (
              <button className="min-h-14 rounded-2xl bg-mint px-4 text-lg font-bold text-ink" onClick={() => void scanCard()}>
                SCAN
              </button>
            ) : (
              <>
                <button
                  className="min-h-14 rounded-2xl bg-white px-3 text-base font-bold text-ink disabled:opacity-50"
                  disabled={!shouldAutoCommitCard(card)}
                  onClick={() => openCard("card")}
                >
                  Card Info
                </button>
                <button
                  className="min-h-14 rounded-2xl bg-white px-3 text-base font-bold text-ink disabled:opacity-50"
                  disabled={!shouldAutoCommitCard(card)}
                  onClick={() => openCard("history")}
                >
                  History
                </button>
                <button className="min-h-14 rounded-2xl bg-coral px-3 text-base font-bold" onClick={() => setCard("")}>
                  Clear
                </button>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            className={`min-h-12 rounded-2xl text-base font-bold ${panel === "refund" ? "bg-gold text-ink" : "bg-white/10"}`}
            onClick={() => setPanel("refund")}
          >
            Previous Refunds
          </button>
          <button
            className={`min-h-12 rounded-2xl text-base font-bold ${panel === "transfer_history" ? "bg-gold text-ink" : "bg-white/10"}`}
            onClick={() => setPanel("transfer_history")}
          >
            Merge History
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto rounded-2xl bg-panel p-2">
          {panel === "refund"
            ? sessions.map((session) => (
                <button
                  key={String(session.id)}
                  className="mb-2 w-full rounded-xl bg-ink/50 px-3 py-2 text-left"
                  onClick={() => {
                    if (arcade) return;
                    setPreviousSessionId(String(session.id));
                    setCategory("previous");
                  }}
                >
                  <span className="block font-semibold">{String(session.ride_name ?? "Ride")}</span>
                  <span className="text-sm text-white/75">
                    {String(session.credits ?? "")} credits ·{" "}
                    {new Date(String(session.started_at)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    {arcade ? "" : " · Tap to select, then login"}
                  </span>
                </button>
              ))
            : merges.map((merge) => (
                <article key={String(merge.id)} className="mb-2 rounded-xl bg-ink/50 px-3 py-2">
                  <p className="font-semibold">
                    {String(merge.source_card)} → {String(merge.destination_card)}
                  </p>
                  <p className="text-sm text-white/75">
                    {String(merge.employee_name ?? "Employee")} · {String(merge.transferred_cash ?? 0)} cash ·{" "}
                    {String(merge.transferred_tickets ?? 0)} tickets
                    {Number(merge.destination_transfer_count) > 1 ? ` · ${String(merge.destination_transfer_count)} transfers` : ""}
                  </p>
                </article>
              ))}
          {panel === "refund" && !sessions.length ? <p className="p-2 text-white/70">No previous rides.</p> : null}
          {panel === "transfer_history" && !merges.length ? <p className="p-2 text-white/70">No merge history.</p> : null}
        </div>
      </section>
      <section className="flex flex-col items-center justify-center gap-4 p-4">
        <p className="text-lg font-semibold text-gold">{selectedLabel}</p>
        <div className="flex gap-3" aria-label="PIN digits">
          {[0, 1, 2, 3].map((index) => (
            <span key={index} className="grid h-14 w-14 place-items-center rounded-2xl bg-panel text-3xl font-bold">
              {pin[index] ? "•" : ""}
            </span>
          ))}
        </div>
        <div className="grid w-full max-w-sm grid-cols-3 gap-2">
          {KEYS.map((key) => (
            <button
              key={key}
              className="min-h-14 rounded-2xl bg-white text-3xl font-bold text-ink active:bg-gold disabled:opacity-60"
              disabled={busy}
              onClick={() => press(key)}
            >
              {key === "clear" ? "Clear" : key === "del" ? "⌫" : key}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
