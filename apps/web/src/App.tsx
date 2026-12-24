import type { ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./auth";
import { AdminPage } from "./pages/AdminPage";
import { AdmissionPage } from "./pages/AdmissionPage";
import { CardInfoPage } from "./pages/CardInfoPage";
import { HistoryPage } from "./pages/HistoryPage";
import { HomePage } from "./pages/HomePage";
import { PhaseLaterPage } from "./pages/PhaseLaterPage";
import { RulesPage } from "./pages/RulesPage";
import { ShiftsPage } from "./pages/ShiftsPage";

function Guard({ children }: { children: ReactNode }) {
  const { employee, ready } = useAuth();
  if (!ready) {
    return <div className="grid min-h-dvh place-items-center bg-ink text-2xl text-white">Loading…</div>;
  }
  if (!employee) return <Navigate to="/" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/card/:marking" element={<CardInfoPage />} />
        <Route path="/history/:marking" element={<HistoryPage />} />
        <Route
          path="/rules"
          element={
            <Guard>
              <RulesPage />
            </Guard>
          }
        />
        <Route
          path="/admission/:sessionId"
          element={
            <Guard>
              <AdmissionPage />
            </Guard>
          }
        />
        <Route
          path="/later/:action"
          element={
            <Guard>
              <PhaseLaterPage />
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
