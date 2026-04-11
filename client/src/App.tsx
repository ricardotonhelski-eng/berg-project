import { Navigate, Outlet, Route, Routes } from "react-router-dom";

import { useAuth } from "./auth/AuthProvider";
import { StateBlock } from "./components/StateBlock";
import { LoginPage } from "./pages/LoginPage";
import { MarketplacePage } from "./pages/MarketplacePage";
import { OrderDetailPage } from "./pages/OrderDetailPage";

function ProtectedArea() {
  const { status } = useAuth();

  if (status === "booting") {
    return (
      <main className="page-shell loading-shell">
        <StateBlock title="Conectando sessão" message="Validando refresh token e restaurando o estado do cliente." tone="loading" />
      </main>
    );
  }

  if (status === "anonymous") {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedArea />}>
        <Route path="/" element={<MarketplacePage />} />
        <Route path="/orders/:orderId" element={<OrderDetailPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
