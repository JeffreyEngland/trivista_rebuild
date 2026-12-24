import { useRef, useState } from "react";
import { Navigate } from "react-router-dom";
import { useAuth } from "../auth";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "clear", "0", "del"];

export function LoginPage() {
  const { employee, ready, devices, device, selectDevice, login } = useAuth();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);

  if (ready && employee) return <Navigate to="/" replace />;

  async function submit(nextPin: string) {
    if (nextPin.length !== 4 || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      await login(nextPin);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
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

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(280px,0.9fr)_minmax(360px,1.1fr)] bg-ink">
      <section className="flex flex-col justify-center gap-4 border-r border-white/15 p-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-gold">Attractions</p>
        <h1 className="text-4xl font-bold leading-tight">NEB&apos;s Fun World</h1>
        <p className="text-lg text-white/80">Choose this iPad, then enter your 4-digit PIN.</p>
        <div className="grid gap-3">
          {devices.map((item) => (
            <button
              key={item.id}
              className={`min-h-16 rounded-2xl px-4 text-left text-xl font-semibold ${
                device?.id === item.id ? "bg-gold text-ink" : "bg-panel text-white"
              }`}
              onClick={() => selectDevice(item)}
            >
              {item.location}
              <span className="mt-1 block text-base font-medium opacity-80">
                {item.name} · {item.mode} · {item.embed_ip}
              </span>
            </button>
          ))}
        </div>
      </section>
      <section className="flex flex-col items-center justify-center gap-5 p-6">
        <div className="flex gap-3" aria-label="PIN digits">
          {[0, 1, 2, 3].map((index) => (
            <span
              key={index}
              className="grid h-16 w-16 place-items-center rounded-2xl bg-panel text-3xl font-bold"
            >
              {pin[index] ? "•" : ""}
            </span>
          ))}
        </div>
        {error ? <p className="text-xl font-semibold text-coral">{error}</p> : <p className="h-7" />}
        <div className="grid w-full max-w-md grid-cols-3 gap-3">
          {KEYS.map((key) => (
            <button
              key={key}
              className="min-h-16 rounded-2xl bg-white text-3xl font-bold text-ink active:bg-gold disabled:opacity-60"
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
