import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, isManager, setDeviceAssignedByAdmin, type Device } from "../api";
import { useAuth } from "../auth";

const IP_PRESETS = [
  { location: "Front Counter", ip: "192.168.1.99" },
  { location: "Bar", ip: "192.168.1.89" },
  { location: "Mini Golf", ip: "192.168.1.88" },
] as const;

export function AdminPage() {
  const { employee, device, devices, refreshDevices, selectDevice, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState<Device | null>(device);
  const [rides, setRides] = useState<Array<Record<string, unknown>>>([]);
  const [status, setStatus] = useState("");
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [mocks, setMocks] = useState({ filemakerMock: false, embedMock: false });

  useEffect(() => {
    setForm(device);
  }, [device]);

  useEffect(() => {
    if (!isManager(employee)) return;
    api.rides().then((result) => setRides(result.rides)).catch(() => setRides([]));
    api
      .syncStatus()
      .then((result) => {
        setJobs(result.jobs);
        setMocks({ filemakerMock: result.filemakerMock, embedMock: result.embedMock });
      })
      .catch((err: unknown) => setStatus(err instanceof Error ? err.message : "Could not load sync status"));
  }, [employee]);

  const attractions = useMemo(
    () => rides.filter((ride) => String(ride.type ?? "").toLowerCase() !== "arcade"),
    [rides],
  );

  useEffect(() => {
    if (employee && !isManager(employee)) {
      void logout().then(() => navigate("/"));
    }
  }, [employee, logout, navigate]);

  if (!isManager(employee)) {
    return null;
  }

  async function save() {
    if (!form) return;
    setStatus("Saving…");
    try {
      const result = await api.updateDevice(form.id, form);
      setDeviceAssignedByAdmin(true);
      await refreshDevices();
      selectDevice(result.device, true);
      setStatus("Device settings saved.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function assignAttraction(ride: Record<string, unknown>) {
    if (!form) return;
    if (!ride.swiper_id) {
      setStatus("That attraction has no swiper id, so this iPad was not assigned.");
      return;
    }
    setForm({ ...form, rides_id: String(ride.fm_game_id) });
  }

  async function runDailyStats() {
    setStatus("Sending yesterday's ride stats…");
    try {
      const result = await api.runDailyStats();
      setStatus(`Daily ride stats saved for ${String(result.date ?? "yesterday")} (mocked FileMaker push).`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Daily stats failed");
    }
  }

  async function runSync(job: "employees" | "shifts" | "rides" | "ride-rules" | "all") {
    setStatus(`Syncing ${job}…`);
    try {
      await api.sync(job);
      const result = await api.syncStatus();
      setJobs(result.jobs);
      setStatus(`${job} sync finished.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Sync failed");
    }
  }

  async function back() {
    await logout();
    navigate("/");
  }

  return (
    <div className="grid min-h-dvh grid-cols-2 gap-3 bg-ink p-3 text-white">
      <section className="flex min-h-0 flex-col rounded-3xl bg-panel p-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold">Device settings</h1>
          <button className="min-h-12 rounded-2xl bg-white px-4 font-bold text-ink" onClick={() => void back()}>
            Back
          </button>
        </div>
        <div className="mt-3 min-h-0 flex-1 overflow-auto">
          <label className="block text-base">
            This iPad
            <select
              className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
              value={form?.id ?? ""}
              onChange={(event) => {
                const next = devices.find((item) => item.id === event.target.value) ?? null;
                if (next) {
                  selectDevice(next, true);
                  setForm(next);
                }
              }}
            >
              {devices.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.location}
                </option>
              ))}
            </select>
          </label>
          {form ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <label className="col-span-2 text-base">
                Embed IP
                <input
                  className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  value={form.embed_ip}
                  onChange={(event) => setForm({ ...form, embed_ip: event.target.value })}
                />
              </label>
              <div className="col-span-2 grid grid-cols-3 gap-2">
                {IP_PRESETS.map((preset) => (
                  <button
                    key={preset.ip}
                    className={`min-h-12 rounded-2xl text-sm font-bold ${
                      form.embed_ip === preset.ip ? "bg-gold text-ink" : "bg-white text-ink"
                    }`}
                    onClick={() => setForm({ ...form, embed_ip: preset.ip, location: preset.location })}
                  >
                    {preset.location}
                  </button>
                ))}
              </div>
              <label className="text-base">
                Mode
                <select
                  className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  value={form.mode}
                  onChange={(event) => setForm({ ...form, mode: event.target.value as Device["mode"] })}
                >
                  <option>Rides</option>
                  <option>Arcade</option>
                </select>
              </label>
              <label className="text-base">
                Scan type
                <select
                  className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  value={form.scan_type === "linea" || form.scan_type === "pro" ? "linea pro" : form.scan_type}
                  onChange={(event) => setForm({ ...form, scan_type: event.target.value as Device["scan_type"] })}
                >
                  <option value="camera">camera</option>
                  <option value="linea pro">linea pro</option>
                </select>
              </label>
              <label className="text-base">
                Camera
                <select
                  className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  value={form.camera_location}
                  onChange={(event) =>
                    setForm({ ...form, camera_location: event.target.value as Device["camera_location"] })
                  }
                >
                  <option value="front">Front</option>
                  <option value="back">Back</option>
                </select>
              </label>
              <label className="text-base">
                Admission timeout (sec)
                <input
                  className="mt-1 min-h-12 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  inputMode="numeric"
                  value={form.admission_timeout_sec}
                  onChange={(event) =>
                    setForm({ ...form, admission_timeout_sec: Number(event.target.value) || form.admission_timeout_sec })
                  }
                />
              </label>
              <div className="col-span-2">
                <p className="text-base">Attraction this iPad runs</p>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {attractions.map((ride) => (
                    <button
                      key={String(ride.id)}
                      className={`min-h-12 rounded-2xl px-3 text-left text-base font-bold ${
                        form.rides_id === String(ride.fm_game_id) ? "bg-gold text-ink" : "bg-white text-ink"
                      }`}
                      onClick={() => void assignAttraction(ride)}
                    >
                      {String(ride.name)} · {String(ride.credits)} credits
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <button className="mt-3 min-h-12 rounded-2xl bg-gold text-xl font-bold text-ink" onClick={() => void save()}>
          Save device
        </button>
      </section>
      <section className="flex min-h-0 flex-col overflow-auto rounded-3xl bg-panel p-4">
        <h2 className="text-2xl font-bold">FileMaker sync</h2>
        <p className="mt-2 text-base text-white/80">
          {mocks.filemakerMock ? "FileMaker mock is on." : "Live FileMaker LAN calls are enabled."}{" "}
          {mocks.embedMock ? "Embed mock is on." : "Live Embed LAN calls are enabled."}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(
            [
              ["employees", "Update Employee Info"],
              ["rides", "Update Rides/Games Info"],
              ["shifts", "Update Breaks"],
              ["ride-rules", "Ride rules"],
              ["all", "Sync all"],
            ] as const
          ).map(([job, label]) => (
            <button
              key={job}
              className="min-h-12 rounded-2xl bg-white text-base font-bold text-ink"
              onClick={() => void runSync(job)}
            >
              {label}
            </button>
          ))}
          <button className="min-h-12 rounded-2xl bg-white text-base font-bold text-ink" onClick={() => void runDailyStats()}>
            Daily ride stats
          </button>
        </div>
        <ul className="mt-3 space-y-2 text-base">
          {jobs.map((job) => (
            <li key={String(job.job)} className="rounded-xl bg-ink/40 px-3 py-2">
              {String(job.job)} · {String(job.row_count ?? 0)} rows
              {job.last_error ? ` · ${String(job.last_error)}` : ""}
            </li>
          ))}
        </ul>
        {status ? <p className="mt-3 text-lg font-semibold text-gold">{status}</p> : null}
      </section>
    </div>
  );
}
