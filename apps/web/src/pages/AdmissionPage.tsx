import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";
import { sanitizeCardMarking, shouldAutoCommitCard } from "../lib/cardMarking";

const SESSION_KEY = "neb.rideSession";
const QTY_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const ADMISSION_IDLE_MS = 2 * 60 * 1000;

type Swipe = {
  id: string;
  card_marking: string;
  payment_type: string | null;
  credits_charged: string | number | null;
  result_status: string;
};

type Admission = {
  id: string;
  card_marking: string;
  quantity: number;
  status: string;
  swipes: Swipe[];
};

type SessionPayload = {
  session: {
    id: string;
    status: string;
    rideName: string | null;
    credits: string | null;
    swiperId: string | null;
    admissionTimeoutSec: number;
  };
  admissions: Admission[];
  admissionsReceived: number;
  charge?: { successes: number; failures: number; mocked: boolean; message: string | null };
};

export function AdmissionPage() {
  const { sessionId = "" } = useParams();
  const [search] = useSearchParams();
  const { device, logout } = useAuth();
  const navigate = useNavigate();
  const cardInput = useRef<HTMLInputElement>(null);
  const [payload, setPayload] = useState<SessionPayload | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(search.get("new") === "1");
  const [card, setCard] = useState("");
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const lastButtonAt = useRef(Date.now());
  const credits = Number(payload?.session.credits ?? 0);
  const selected = payload?.admissions.find((row) => row.id === selectedId) ?? null;
  const selectedReady = selected ? shouldAutoCommitCard(selected.card_marking) : false;
  const qtyNumber = Number(quantity || "1");
  const redeemTotal = credits * (qtyNumber || 1);

  const load = useCallback(async () => {
    const result = (await api.admissionSession(sessionId)) as SessionPayload;
    setPayload(result);
    setSelectedId((current) => current ?? result.admissions[0]?.id ?? null);
    return result;
  }, [sessionId]);

  const noteButtonPress = useCallback(() => {
    lastButtonAt.current = Date.now();
  }, []);

  const exitAdmission = useCallback(async () => {
    try {
      await api.exitAdmissionSession(sessionId);
    } catch {
      // Session may already be closed by the timeout.
    }
    sessionStorage.removeItem(SESSION_KEY);
    await logout();
    navigate("/");
  }, [logout, navigate, sessionId]);

  useEffect(() => {
    load().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load admission"));
  }, [load]);

  useEffect(() => {
    lastButtonAt.current = Date.now();
    const idle = window.setInterval(() => {
      if (Date.now() - lastButtonAt.current >= ADMISSION_IDLE_MS) {
        window.clearInterval(idle);
        void exitAdmission();
      }
    }, 1000);
    return () => window.clearInterval(idle);
  }, [exitAdmission]);

  useEffect(() => {
    if (!creating) return;
    cardInput.current?.focus();
  }, [creating]);

  async function scanCard() {
    noteButtonPress();
    if (device?.scan_type && device.scan_type !== "camera") {
      cardInput.current?.focus();
      return;
    }
    const Detector = (window as Window & { BarcodeDetector?: new (options?: { formats: string[] }) => { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector;
    if (Detector && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: device?.camera_location === "front" ? "user" : "environment" },
        });
        const video = document.createElement("video");
        video.srcObject = stream;
        await video.play();
        const detector = new Detector({ formats: ["code_128", "code_39", "ean_13", "ean_8"] });
        const started = Date.now();
        while (Date.now() - started < 8000) {
          const codes = await detector.detect(video);
          if (codes[0]?.rawValue) {
            setCard(sanitizeCardMarking(codes[0].rawValue));
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          await new Promise((resolve) => window.setTimeout(resolve, 200));
        }
        stream.getTracks().forEach((track) => track.stop());
      } catch {
        // Fall through to typed entry when the camera is unavailable.
      }
    }
    cardInput.current?.focus();
  }

  function pressQuantity(key: string) {
    noteButtonPress();
    if (key === "del") {
      setQuantity((value) => value.slice(0, -1));
      return;
    }
    const next = `${quantity}${key}`.replace(/^0+(?=\d)/, "");
    if (Number(next) > 10) {
      setError("Maximum 10 swipes at one time");
      return;
    }
    setError("");
    setQuantity(next.slice(0, 2));
  }

  async function redeem() {
    noteButtonPress();
    if (!shouldAutoCommitCard(card)) {
      setError("Invalid card length");
      return;
    }
    const qty = Number(quantity || "1");
    if (!Number.isInteger(qty) || qty < 1 || qty > 10) {
      setError("Maximum 10 swipes at one time");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = (await api.chargeAdmission({
        sessionId,
        cardMarking: card,
        quantity: qty,
      })) as SessionPayload;
      setPayload(result);
      setSelectedId(result.admissions[result.admissions.length - 1]?.id ?? null);
      setCreating(false);
      setCard("");
      setQuantity("");
      if (result.charge?.message) setNotice(result.charge.message);
      else setNotice("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Charge failed");
    } finally {
      setBusy(false);
    }
  }

  async function addSwipe() {
    if (!selected) return;
    noteButtonPress();
    setBusy(true);
    setError("");
    try {
      const result = (await api.addAdmissionSwipe(selected.id)) as SessionPayload;
      setPayload(result);
      if (result.charge?.message) setNotice(result.charge.message);
      else setNotice("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Add swipe failed");
    } finally {
      setBusy(false);
    }
  }

  const rideName = payload?.session.rideName ?? "Ride";
  const returnTo = `/admission/${sessionId}`;
  const admissions = payload?.admissions ?? [];
  const rows = useMemo(() => Math.max(9, admissions.length), [admissions.length]);

  return (
    <div
      className="fm-screen grid min-h-dvh grid-rows-[auto_auto_1fr_auto] bg-white text-black"
      onClickCapture={(event) => {
        if ((event.target as HTMLElement | null)?.closest("button")) noteButtonPress();
      }}
    >
      <header className="grid h-[72px] grid-cols-[56px_1fr_auto] items-center bg-[#a40800] text-white">
        <button className="grid h-full place-items-center text-white" aria-label="Back" onClick={() => void exitAdmission()}>
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M15 5 8 12l7 7" />
          </svg>
        </button>
        <h1 className="truncate text-[34px] font-light leading-none">{rideName}</h1>
        <div className="flex h-full items-center px-4">
          <button
            className="min-h-11 bg-[#558e28] px-4 text-[20px] font-light text-white"
            onClick={() => {
              noteButtonPress();
              setCreating(true);
              setCard("");
              setQuantity("");
              setError("");
            }}
          >
            New Card
          </button>
        </div>
      </header>

      <div className="flex min-h-[52px] items-center justify-end border-b border-[#d7d7d7] px-4 text-[18px] font-light">
        <span>{payload?.admissionsReceived ?? 0} Admissions Received</span>
      </div>

      <div className="grid min-h-0 grid-cols-[1.2fr_0.8fr]">
        <section className="flex min-h-0 flex-col border-r border-[#cfcfcf]">
          <div className="bg-[#4d4d4d] px-4 py-2 text-[20px] font-light text-white">Card ID - Tap card to get info</div>
          <div className="min-h-0 flex-1 overflow-auto">
            {Array.from({ length: rows }, (_, index) => {
              const admission = admissions[index];
              const stripe = index % 2 === 0 ? "bg-white" : "bg-[#ececec]";
              if (!admission) {
                return <div key={`empty-${index}`} className={`min-h-[52px] border-b border-[#e2e2e2] ${stripe}`} />;
              }
              const last = admission.swipes[admission.swipes.length - 1];
              return (
                <button
                  key={admission.id}
                  className={`flex min-h-[52px] w-full items-center justify-between border-b border-[#e2e2e2] px-4 text-left ${stripe} ${
                    selectedId === admission.id ? "outline outline-2 outline-[#a40800]" : ""
                  }`}
                  onClick={() => {
                    noteButtonPress();
                    setSelectedId(admission.id);
                  }}
                >
                  <span className="text-[22px] font-light tracking-wide">{admission.card_marking}</span>
                  <span className="text-[18px] font-light">
                    {admission.quantity} · {last?.result_status ?? admission.status}
                    {last?.payment_type ? ` · ${last.payment_type}` : ""}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="flex min-h-0 flex-col">
          <div className="bg-[#4d4d4d] px-4 py-2 text-[20px] font-light text-white">Admissions/Swipes</div>
          <div className="min-h-0 flex-1 overflow-auto">
            {(selected?.swipes ?? []).map((swipe, index) => (
              <div
                key={swipe.id}
                className={`flex min-h-[48px] items-center justify-between border-b border-[#e2e2e2] px-4 text-[18px] font-light ${
                  index % 2 === 0 ? "bg-white" : "bg-[#ececec]"
                }`}
              >
                <span>{swipe.result_status}</span>
                <span>{swipe.payment_type ?? "—"}</span>
                <span>{swipe.credits_charged ?? 0}</span>
              </div>
            ))}
          </div>
          {selectedReady ? (
            <div className="grid grid-cols-3 border-t border-[#d7d7d7]">
              <button
                className="min-h-14 bg-[#9a9a9a] text-[18px] font-light text-white"
                onClick={() => navigate(`/card/${selected?.card_marking}?return=${encodeURIComponent(returnTo)}`)}
              >
                Card Details
              </button>
              <button
                className="min-h-14 bg-[#9a9a9a] text-[18px] font-light text-white"
                onClick={() => navigate(`/history/${selected?.card_marking}?return=${encodeURIComponent(returnTo)}`)}
              >
                History
              </button>
              <button className="min-h-14 bg-[#558e28] text-[18px] font-light text-white disabled:opacity-50" disabled={busy} onClick={() => void addSwipe()}>
                Add Swipe
              </button>
            </div>
          ) : null}
        </section>
      </div>

      {error || notice ? (
        <div className="border-t border-[#d7d7d7] px-4 py-2 text-[18px] font-light text-[#a40800]">{error || notice}</div>
      ) : (
        <div className="h-2" />
      )}

      {creating ? (
        <div className="fixed inset-0 grid place-items-center bg-black/35 p-4">
          <section className="w-full max-w-[650px] bg-white shadow-[0_8px_24px_rgba(0,0,0,0.2)]">
            <div className="flex h-[58px] border-b border-[#d7d7d7]">
              <input
                ref={cardInput}
                className="min-w-0 flex-1 px-4 text-[26px] font-light tracking-wide outline-none"
                inputMode="numeric"
                value={card}
                placeholder="Scan or type card"
                onChange={(event) => {
                  noteButtonPress();
                  const next = sanitizeCardMarking(event.target.value);
                  setCard(next);
                  if (next.length === 10) cardInput.current?.blur();
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === "Tab") {
                    event.preventDefault();
                    if (shouldAutoCommitCard(card)) void redeem();
                  }
                }}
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
            <div className="flex h-[64px] items-center justify-center border-b border-[#d7d7d7] text-[36px] font-light">
              {quantity || "1"}
            </div>
            <div className="grid grid-cols-3">
              {QTY_KEYS.map((key) => (
                <button key={key} className="min-h-[64px] border-b border-r border-[#d0d0d0] text-[36px] font-light" onClick={() => pressQuantity(key)}>
                  {key}
                </button>
              ))}
              <button className="col-span-2 min-h-[64px] border-r border-[#d0d0d0] text-[36px] font-light" onClick={() => pressQuantity("0")}>
                0
              </button>
              <button className="min-h-[64px] text-[22px] font-light" onClick={() => pressQuantity("del")}>
                Delete
              </button>
            </div>
            {error ? <p className="px-4 py-2 text-[18px] text-[#a40800]">{error}</p> : null}
            <div className="grid grid-cols-2">
              <button
                className="min-h-14 bg-[#9a9a9a] text-[22px] font-light text-white"
                onClick={() => {
                  noteButtonPress();
                  setCreating(false);
                  setError("");
                }}
              >
                CANCEL
              </button>
              {shouldAutoCommitCard(card) ? (
                <button className="min-h-14 bg-[#558e28] text-[22px] font-light text-white disabled:opacity-50" disabled={busy} onClick={() => void redeem()}>
                  Redeem {redeemTotal}
                </button>
              ) : (
                <div className="min-h-14 bg-[#ececec]" />
              )}
            </div>
          </section>
        </div>
      ) : null}

    </div>
  );
}
