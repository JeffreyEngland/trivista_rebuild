import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

const PAGE_SIZES = [10, 25, 50, 100];

export function HistoryPage() {
  const { marking = "" } = useParams();
  const { device } = useAuth();
  const navigate = useNavigate();
  const [pageRecords, setPageRecords] = useState(50);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .history(marking, pageRecords, device?.id ?? null)
      .then((result) => setRows(Array.isArray(result.history) ? (result.history as Array<Record<string, unknown>>) : []))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "History lookup failed"));
  }, [marking, pageRecords, device?.id]);

  return (
    <div className="flex min-h-dvh flex-col bg-ink p-4 text-white">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h1 className="text-3xl font-bold">Card {marking}</h1>
        <label className="text-lg">
          Max History Records
          <select
            className="ml-2 min-h-12 rounded-2xl bg-white px-3 text-ink"
            value={pageRecords}
            onChange={(event) => setPageRecords(Number(event.target.value))}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? <p className="text-coral">{error}</p> : null}
      <ul className="min-h-0 flex-1 space-y-2 overflow-auto">
        {rows.map((row, index) => (
          <li key={index} className="rounded-2xl bg-panel px-4 py-3 text-lg">
            <span className="font-semibold">{String(row.description ?? "Activity")}</span>
            <span className="ml-3 text-white/75">{String(row.date ?? "")}</span>
            <span className="float-right font-bold">{String(row.amount ?? "")}</span>
          </li>
        ))}
      </ul>
      <button className="mt-3 min-h-14 rounded-2xl bg-gold text-xl font-bold text-ink" onClick={() => navigate("/")}>
        CLOSE
      </button>
    </div>
  );
}
