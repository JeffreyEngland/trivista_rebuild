import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../auth";

export function PhaseLaterPage() {
  const { action } = useParams();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const label =
    action === "merge" ? "Merge Cards" : action === "arcade_refund" ? "Arcade Refund" : "Previous ride";

  return (
    <div className="grid min-h-dvh place-items-center bg-ink p-4 text-white">
      <section className="w-full max-w-xl rounded-3xl bg-panel p-6 text-center">
        <h1 className="text-3xl font-bold">{label}</h1>
        <p className="mt-3 text-lg text-white/80">
          This action is on the FileMaker home screen. Phase 2 charges ride admissions with mocked Embed only. Refunds and merges stay off.
        </p>
        <button
          className="mt-5 min-h-14 w-full rounded-2xl bg-gold text-xl font-bold text-ink"
          onClick={async () => {
            await logout();
            navigate("/");
          }}
        >
          Back
        </button>
      </section>
    </div>
  );
}
