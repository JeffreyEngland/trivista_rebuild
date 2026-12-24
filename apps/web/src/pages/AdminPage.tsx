import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { api, isManager, setDeviceAssignedByAdmin, type Device } from "../api";
import { useAuth } from "../auth";

export function AdminPage() {
  const { employee, device, devices, refreshDevices, selectDevice } = useAuth();
  const [form, setForm] = useState<Device | null>(device);
  const [status, setStatus] = useState("");
  const [jobs, setJobs] = useState<Array<Record<string, unknown>>>([]);
  const [mocks, setMocks] = useState({ filemakerMock: false, embedMock: false });

  useEffect(() => {
    setForm(device);
  }, [device]);

  useEffect(() => {
    if (!isManager(employee)) return;
    api
      .syncStatus()
      .then((result) => {
        setJobs(result.jobs);
        setMocks({ filemakerMock: result.filemakerMock, embedMock: result.embedMock });
      })
      .catch((err: unknown) => setStatus(err instanceof Error ? err.message : "Could not load sync status"));
  }, [employee]);

  if (!isManager(employee)) return <Navigate to="/" replace />;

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

  return (
    <div className="grid h-[calc(100dvh-7.5rem)] grid-cols-2 gap-3">
      <section className="flex min-h-0 flex-col rounded-3xl bg-panel p-4">
        <h1 className="text-2xl font-bold">Device settings</h1>
        <div className="mt-3 min-h-0 flex-1 overflow-auto">
          <label className="block text-base">
            Device
            <select
              className="mt-1 min-h-14 w-full rounded-2xl bg-white px-3 text-lg text-ink"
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
              {(
                [
                  ["name", "Name"],
                  ["location", "Location"],
                  ["embed_ip", "Embed IP"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className={`text-base ${key === "name" ? "col-span-2" : ""}`}>
                  {label}
                  <input
                    className="mt-1 min-h-14 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                    value={form[key]}
                    onChange={(event) => setForm({ ...form, [key]: event.target.value })}
                  />
                </label>
              ))}
              <label className="text-base">
                Mode
                <select
                  className="mt-1 min-h-14 w-full rounded-2xl bg-white px-3 text-lg text-ink"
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
                  className="mt-1 min-h-14 w-full rounded-2xl bg-white px-3 text-lg text-ink"
                  value={form.scan_type}
                  onChange={(event) => setForm({ ...form, scan_type: event.target.value as Device["scan_type"] })}
                >
                  <option value="camera">camera</option>
                  <option value="linea">linea</option>
                  <option value="pro">pro</option>
                </select>
              </label>
            </div>
          ) : null}
        </div>
        <button className="mt-3 min-h-14 rounded-2xl bg-gold text-xl font-bold text-ink" onClick={() => void save()}>
          Save device
        </button>
      </section>
      <section className="flex min-h-0 flex-col overflow-auto rounded-3xl bg-panel p-4">
        <h2 className="text-2xl font-bold">FileMaker sync</h2>
        <p className="mt-2 text-base text-white/80">
          Login and imports come from FileMaker XML. {mocks.filemakerMock ? "FileMaker mock is on." : "Live FileMaker LAN calls are enabled."}{" "}
          {mocks.embedMock ? "Embed mock is on." : "Live Embed LAN calls are enabled."}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          {(
            [
              ["employees", "Employees"],
              ["shifts", "Shifts"],
              ["rides", "Rides"],
              ["ride-rules", "Ride rules"],
              ["all", "Sync all"],
            ] as const
          ).map(([job, label]) => (
            <button
              key={job}
              className="min-h-14 rounded-2xl bg-white text-lg font-bold text-ink"
              onClick={() => void runSync(job)}
            >
              {label}
            </button>
          ))}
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
