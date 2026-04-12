import { useState } from "react";
import { Navigate } from "react-router-dom";

import { useAuth } from "../auth";

export function LoginPage() {
  const { login, status } = useAuth();
  const [email, setEmail] = useState("ana@berg.local");
  const [password, setPassword] = useState("123456");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
      setError(nextError instanceof Error ? nextError.message : "Falha ao entrar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="shell login-shell">
      <section className="card auth-card">
        <p className="eyebrow">Berg</p>
        <h1>Area da profissional</h1>
        <p>Use uma conta de manicure para ver agenda, chamados e atendimentos.</p>

        <form onSubmit={handleSubmit} className="form-stack">
          <label>
            <span>E-mail</span>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>

          <label>
            <span>Senha</span>
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>

          {error ? <p className="error-text">{error}</p> : null}

          <button className="primary-button" type="submit" disabled={busy}>
            {busy ? "Entrando..." : "Entrar"}
          </button>
        </form>
      </section>
    </main>
  );
}
