import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { isManager } from "../api";
import { useAuth } from "../auth";
import { useClock } from "../hooks/useClock";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `inline-flex min-h-14 items-center justify-center rounded-2xl px-4 text-lg font-semibold ${
    isActive ? "bg-gold text-ink" : "bg-white/10 text-white"
  }`;

export function Shell({ children }: { children: ReactNode }) {
  const { employee, device, logout } = useAuth();
  const clock = useClock();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-dvh flex-col bg-ink">
      <header className="flex items-center justify-between gap-3 border-b border-white/15 px-4 py-3">
        <div>
          <p className="text-xl font-bold tracking-wide">NEB&apos;s Fun World</p>
          <p className="text-sm text-white/80">
            {device?.location ?? "No device"} · {device?.mode ?? "Rides"} · {employee?.name}
          </p>
        </div>
        <p className="text-2xl font-semibold tabular-nums">{clock}</p>
        <nav className="flex flex-wrap justify-end gap-2">
          <NavLink to="/" className={linkClass} end>
            Hub
          </NavLink>
          <NavLink to="/cards" className={linkClass}>
            Cards
          </NavLink>
          <NavLink to="/shifts" className={linkClass}>
            Shifts
          </NavLink>
          {isManager(employee) ? (
            <NavLink to="/admin" className={linkClass}>
              Admin
            </NavLink>
          ) : null}
          <button
            className="min-h-14 rounded-2xl bg-coral px-4 text-lg font-semibold text-white"
            onClick={async () => {
              await logout();
              navigate("/login");
            }}
          >
            Log out
          </button>
        </nav>
      </header>
      <main className="flex-1 overflow-auto p-4">{children}</main>
    </div>
  );
}
