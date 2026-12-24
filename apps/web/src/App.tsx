import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { Shell } from "./components/Shell";
import { AdminPage } from "./pages/AdminPage";
import { CardsPage } from "./pages/CardsPage";
import { HubPage } from "./pages/HubPage";
import { LoginPage } from "./pages/LoginPage";
import { ShiftsPage } from "./pages/ShiftsPage";

function Guard({ children }: { children: ReactNode }) {
  const { employee, ready } = useAuth();
  if (!ready) {
    return <div className="grid min-h-dvh place-items-center text-2xl">Loading…</div>;
  }
  if (!employee) return <Navigate to="/login" replace />;
  return <Shell>{children}</Shell>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/"
          element={
            <Guard>
              <HubPage />
            </Guard>
          }
        />
        <Route
          path="/cards"
          element={
            <Guard>
              <CardsPage />
            </Guard>
          }
        />
        <Route
          path="/shifts"
          element={
            <Guard>
              <ShiftsPage />
            </Guard>
          }
        />
        <Route
          path="/admin"
          element={
            <Guard>
              <AdminPage />
            </Guard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
