import { useState } from "react";
import { Navigate } from "react-router-dom";

import { useAuth } from "../auth/AuthProvider";

export function LoginPage() {
  const { login, status } = useAuth();
  const [email, setEmail] = useState("cliente@berg.local");
  const [password, setPassword] = useState("Cliente123!");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (status === "authenticated") {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);

    try {
      await login(email, password);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Falha ao entrar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-shell">
      <section className="login-panel">
        <div className="login-copy">
          <p className="eyebrow">Berg Marketplace</p>
          <h1>Seu MVP agora fala com a API real.</h1>
          <p>
            Entre como cliente para navegar por prestadores, reservar serviços, acompanhar pedidos, conversar no chat e
            avaliar a entrega após a conclusão.
          </p>
        </div>

        <form className="auth-card" onSubmit={handleSubmit}>
          <label className="field">
            <span>E-mail</span>
            <input value={email} onChange={(event) => setEmail(event.target.value)} type="email" required />
          </label>

          <label className="field">
            <span>Senha</span>
            <input value={password} onChange={(event) => setPassword(event.target.value)} type="password" required />
          </label>

          {error ? <p className="form-error">{error}</p> : null}

          <button type="submit" className="primary-button" disabled={busy}>
            {busy ? "Entrando..." : "Entrar na central do cliente"}
          </button>

          <div className="credential-grid">
            <article>
              <strong>Cliente</strong>
              <span>cliente@berg.local</span>
              <span>Cliente123!</span>
            </article>
            <article>
              <strong>Prestador</strong>
              <span>prestador@berg.local</span>
              <span>Prestador123!</span>
            </article>
            <article>
              <strong>Admin</strong>
              <span>admin@berg.local</span>
              <span>Admin123!</span>
            </article>
          </div>
        </form>
      </section>
    </main>
  );
}
