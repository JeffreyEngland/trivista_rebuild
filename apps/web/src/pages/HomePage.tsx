import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { api, isManager } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const APP_VERSION = "1.54";
const PORTAL_ROWS = 4;

type Category = "admission" | "arcade_refund" | "merge" | "breaks" | "admin" | "previous";

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-8 w-8 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
      {children}
    </svg>
  );
}

function BarcodeIcon() {
  return (
    <Icon>
      <path d="M4 6v12M7 6v12M9 6v12M12 6v12M14 6v12M17 6v12M20 6v12" />
    </Icon>
  );
}

function MergeIcon() {
  return (
    <Icon>
      <rect x="3" y="6" width="8" height="12" rx="1.2" />
      <rect x="13" y="6" width="8" height="12" rx="1.2" />
      <path d="M11 12h2" />
    </Icon>
  );
}

function CupIcon() {
  return (
    <Icon>
      <path d="M6 8h10v7a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V8Z" />
      <path d="M16 10h2.2A2.3 2.3 0 0 1 20.5 12.3 2.3 2.3 0 0 1 18.2 14.6H16" />
      <path d="M8 4.5c.4.8.4 1.5 0 2.2M11.5 4.5c.4.8.4 1.5 0 2.2" />
    </Icon>
  );
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
      <path d="M10.2 2.4h3.6l.4 2.2a7.6 7.6 0 0 1 1.8.8l2-1.1 2.5 2.5-1.1 2a7.6 7.6 0 0 1 .8 1.8l2.2.4v3.6l-2.2.4a7.6 7.6 0 0 1-.8 1.8l1.1 2-2.5 2.5-2-1.1a7.6 7.6 0 0 1-1.8.8l-.4 2.2h-3.6l-.4-2.2a7.6 7.6 0 0 1-1.8-.8l-2 1.1L3.5 17.8l1.1-2a7.6 7.6 0 0 1-.8-1.8L1.6 13.6V10l2.2-.4a7.6 7.6 0 0 1 .8-1.8l-1.1-2L6 3.3l2 1.1a7.6 7.6 0 0 1 1.8-.8l.4-2.2ZM12 15.2A3.2 3.2 0 1 0 12 8.8a3.2 3.2 0 0 0 0 6.4Z" />
    </svg>
  );
}

function BackspaceIcon() {
  return (
    <svg viewBox="0 0 48 32" className="h-8 w-12" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
      <path d="M16 4h26v24H16L4 16 16 4Z" />
      <path d="M24 11.5 33.5 20.5M33.5 11.5 24 20.5" />
    </svg>
  );
}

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
  const [rideCredits, setRideCredits] = useState<string>("");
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
      setRideCredits("");
      return;
    }
    api
      .rideByGame(device.rides_id)
      .then((result) => {
        setRideName(String(result.ride.name ?? device.location));
        setRideCredits(String(result.ride.credits ?? ""));
      })
      .catch(() => {
        setRideName(device.location);
        setRideCredits("");
      });
  }, [device, arcade]);

  useEffect(() => {
    api.previousSessions().then((result) => setSessions(result.sessions)).catch(() => setSessions([]));
    api.merges(4).then((result) => setMerges(result.merges)).catch(() => setMerges([]));
  }, []);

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
      if (category === "merge") {
        navigate("/merge");
        return;
      }
      if (category === "arcade_refund") {
        navigate("/arcade-refund");
        return;
      }
      if (category === "previous") {
        if (!previousSessionId) {
          await logout();
          setPin("");
          return;
        }
        navigate(`/admission/${previousSessionId}?previous=1`);
        return;
      }
      await logout();
      navigate("/");
    } catch {
      setPin("");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  function press(key: string) {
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
    return <div className="grid min-h-dvh place-items-center bg-white text-2xl text-black">Loading…</div>;
  }

  const admissionLabel = arcade
    ? "Arcade Refund"
    : rideCredits
      ? `Admission (${Number(rideCredits)} credits)`
      : "Admission";
  const portalItems = panel === "refund" ? sessions : merges;

  return (
    <div className="fm-home grid min-h-dvh grid-rows-[auto_1fr] bg-white text-black">
      <header className="grid h-[72px] grid-cols-[56px_1fr_auto] items-center bg-[#a40800] text-white">
        <button className="grid h-full place-items-center text-white" aria-label="Back" type="button">
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M15 5 8 12l7 7" />
          </svg>
        </button>
        <h1 className="truncate text-[34px] font-light leading-none">{rideName}</h1>
        <button
          className={`flex h-full min-w-[168px] items-center justify-end gap-3 px-4 text-right ${
            category === "admin" ? "bg-[#7d0600]" : ""
          }`}
          onClick={() => setCategory("admin")}
        >
          <GearIcon />
          <span>
            <span className="block text-[22px] font-light leading-none">Admin</span>
            <span className="mt-1 block text-[13px] font-light leading-none">Version {APP_VERSION}</span>
          </span>
        </button>
      </header>

      <div className="grid min-h-0 grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
        <section className="flex min-h-0 flex-col border-r border-[#cfcfcf]">
          <button
            className={`flex min-h-[72px] items-center gap-4 border-b border-[#d7d7d7] px-5 text-left ${
              category === defaultCategory ? "bg-[#f3f3f3]" : "bg-white"
            }`}
            onClick={() => setCategory(defaultCategory)}
          >
            <BarcodeIcon />
            <span className="text-[26px] font-light leading-tight">{admissionLabel}</span>
          </button>
          <button
            className={`flex min-h-[64px] items-center gap-4 border-b border-[#d7d7d7] px-5 text-left ${
              category === "merge" ? "bg-[#f3f3f3]" : "bg-white"
            }`}
            onClick={() => setCategory("merge")}
          >
            <MergeIcon />
            <span className="text-[26px] font-light">Merge Cards</span>
          </button>
          <button
            className={`flex min-h-[64px] items-center gap-4 border-b border-[#d7d7d7] px-5 text-left ${
              category === "breaks" ? "bg-[#f3f3f3]" : "bg-white"
            }`}
            onClick={() => setCategory("breaks")}
          >
            <CupIcon />
            <span className="text-[26px] font-light">Breaks/Shift</span>
          </button>

          <div className="bg-[#4d4d4d] px-5 py-2 text-[22px] font-light text-white">Quickly Check Card Info</div>
          <div className="flex h-[58px] border-b border-[#d7d7d7]">
            <input
              ref={cardInput}
              className="min-w-0 flex-1 bg-white px-4 text-[26px] font-light tracking-wide text-black outline-none"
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
              <button className="w-[92px] bg-[#558e28] text-[20px] font-light text-white" onClick={() => void scanCard()}>
                SCAN
              </button>
            ) : (
              <>
                <button
                  className="w-[84px] bg-[#9a9a9a] text-[16px] font-light text-white disabled:opacity-50"
                  disabled={!shouldAutoCommitCard(card)}
                  onClick={() => openCard("card")}
                >
                  Card Info
                </button>
                <button
                  className="w-[78px] bg-[#9a9a9a] text-[16px] font-light text-white disabled:opacity-50"
                  disabled={!shouldAutoCommitCard(card)}
                  onClick={() => openCard("history")}
                >
                  History
                </button>
                <button className="w-[72px] bg-[#ff2712] text-[16px] font-light text-white" onClick={() => setCard("")}>
                  Clear
                </button>
              </>
            )}
          </div>

          <div className="grid h-[52px] grid-cols-2">
            <button
              className={`text-[22px] font-light text-white ${panel === "refund" ? "bg-[#676767]" : "bg-[#b3b3b3]"}`}
              onClick={() => setPanel("refund")}
            >
              Previous Refunds
            </button>
            <button
              className={`text-[22px] font-light text-white ${
                panel === "transfer_history" ? "bg-[#676767]" : "bg-[#b3b3b3]"
              }`}
              onClick={() => setPanel("transfer_history")}
            >
              Merge History
            </button>
          </div>

          <div className="flex min-h-0 flex-1 flex-col overflow-auto">
            {Array.from({ length: Math.max(PORTAL_ROWS, portalItems.length) }, (_, index) => {
              const item = portalItems[index];
              const stripe = index % 2 === 0 ? "bg-white" : "bg-[#ececec]";
              if (!item) {
                return <div key={`empty-${index}`} className={`min-h-[52px] flex-1 border-b border-[#e2e2e2] ${stripe}`} />;
              }
              if (panel === "refund") {
                return (
                  <button
                    key={String(item.id)}
                    className={`flex min-h-[52px] w-full flex-1 flex-col justify-center border-b border-[#e2e2e2] px-4 text-left ${stripe} ${
                      previousSessionId === String(item.id) ? "outline outline-2 outline-[#a40800]" : ""
                    }`}
                    onClick={() => {
                      if (arcade) return;
                      setPreviousSessionId(String(item.id));
                      setCategory("previous");
                    }}
                  >
                    <span className="text-[18px] font-light">
                      Ride at: {new Date(String(item.started_at)).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                    </span>
                    <span className="text-[14px] text-[#444]">
                      {String(item.ride_name ?? "Ride")} · {String(item.credits ?? "")} credits
                      {arcade ? "" : " · Tap to select, then login"}
                    </span>
                  </button>
                );
              }
              return (
                <article
                  key={String(item.id)}
                  className={`flex min-h-[52px] flex-1 flex-col justify-center border-b border-[#e2e2e2] px-4 ${stripe}`}
                >
                  <p className="text-[16px] font-light">
                    From: {String(item.source_card)} To: {String(item.destination_card)} {String(item.employee_name ?? "")}
                  </p>
                  <p className="text-[14px] text-[#444]">
                    Credits {String(item.transferred_cash ?? 0)} Tickets {String(item.transferred_tickets ?? 0)} Count:{" "}
                    {String(item.destination_transfer_count ?? 1)}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section className="flex min-h-0 flex-col bg-white">
          <div className="flex h-[72px] items-center justify-center border-b border-[#d7d7d7] px-4">
            <div className="flex gap-3" aria-label="PIN digits">
              {[0, 1, 2, 3].map((index) => (
                <span key={index} className="grid h-10 w-10 place-items-center text-[34px] font-light">
                  {pin[index] ? "•" : ""}
                </span>
              ))}
            </div>
            {pin ? (
              <button className="ml-3 text-[15px] font-light text-[#666]" onClick={() => setPin("")}>
                Clear
              </button>
            ) : null}
          </div>
          <div className="grid min-h-0 flex-1 grid-cols-3 grid-rows-4">
            {KEYS.map((key) => (
              <button
                key={key}
                className="border-b border-r border-[#d0d0d0] bg-white text-[52px] font-light text-black disabled:opacity-60"
                disabled={busy}
                onClick={() => press(key)}
              >
                {key}
              </button>
            ))}
            <button
              className="col-span-2 border-r border-[#d0d0d0] bg-white text-[52px] font-light text-black disabled:opacity-60"
              disabled={busy}
              onClick={() => press("0")}
            >
              0
            </button>
            <button
              className="grid place-items-center bg-white text-black disabled:opacity-60"
              disabled={busy}
              onClick={() => press("del")}
              aria-label="Delete"
            >
              <BackspaceIcon />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
