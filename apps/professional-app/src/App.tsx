import { Navigate, NavLink, Outlet, Route, Routes } from "react-router-dom";

import { useAuth } from "./auth";
import { AgendaPage } from "./pages/AgendaPage";
import { AppointmentPage } from "./pages/AppointmentPage";
import { LoginPage } from "./pages/LoginPage";
import { OffersPage } from "./pages/OffersPage";

function ProtectedArea() {
  const { status } = useAuth();

  if (status === "booting") {
    return <main className="shell center-shell">Carregando sessao...</main>;
  }

  if (status === "anonymous") {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

function AppLayout() {
  const { profile, logout } = useAuth();
  const navClassName = ({ isActive }: { isActive: boolean }) => (isActive ? "active" : "");

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Professional app</p>
          <h1>{profile?.salonName ?? "Berg"}</h1>
        </div>

        <nav className="topnav">
          <NavLink to="/" end className={navClassName}>
            Agenda
          </NavLink>
          <NavLink to="/offers" className={navClassName}>
            Chamados
          </NavLink>
        </nav>

        <button type="button" className="secondary-button" onClick={logout}>
          Sair
        </button>
      </header>

      <Outlet />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedArea />}>
        <Route element={<AppLayout />}>
          <Route path="/" element={<AgendaPage />} />
          <Route path="/offers" element={<OffersPage />} />
          <Route path="/appointments/:appointmentId" element={<AppointmentPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
