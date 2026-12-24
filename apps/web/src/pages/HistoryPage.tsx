import { useEffect, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { useAuth } from "../auth";

const PAGE_SIZES = [10, 25, 50, 100];

export function HistoryPage() {
  const { marking = "" } = useParams();
  const [search] = useSearchParams();
  const { device } = useAuth();
  const navigate = useNavigate();
  const returnTo = search.get("return") || "/";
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
    <div className="fm-screen flex min-h-dvh flex-col bg-white p-4 text-black">
      <div className="mb-3 flex items-center justify-between gap-3 bg-[#a40800] px-4 py-3 text-white">
        <h1 className="text-3xl font-light">Card {marking}</h1>
        <label className="text-lg font-light">
          Max History Records
          <select
            className="ml-2 min-h-12 bg-white px-3 text-black"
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
      {error ? <p className="text-[#a40800]">{error}</p> : null}
      <ul className="min-h-0 flex-1 overflow-auto">
        {rows.map((row, index) => (
          <li key={index} className={`border-b border-[#e2e2e2] px-4 py-3 text-lg font-light ${index % 2 === 0 ? "bg-white" : "bg-[#ececec]"}`}>
            <span>{String(row.description ?? "Activity")}</span>
            <span className="ml-3 text-[#444]">{String(row.date ?? "")}</span>
            <span className="float-right">{String(row.amount ?? "")}</span>
          </li>
        ))}
      </ul>
      <button className="mt-3 min-h-14 bg-[#9a9a9a] text-xl font-light text-white" onClick={() => navigate(returnTo)}>
        CLOSE
      </button>
    </div>
  );
}
