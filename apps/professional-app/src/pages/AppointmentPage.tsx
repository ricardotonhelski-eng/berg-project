import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { apiRequest } from "../api";
import { useAuth } from "../auth";
import type { AppointmentDetail } from "../types";

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(value));
}

function formatCurrency(cents: number) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
  }).format(cents / 100);
}

export function AppointmentPage() {
  const { appointmentId } = useParams();
  const { token } = useAuth();
  const [appointment, setAppointment] = useState<AppointmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  async function loadAppointment() {
    if (!appointmentId) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const nextAppointment = await apiRequest<AppointmentDetail>(`/me/appointments/${appointmentId}`, {
        token: token ?? undefined
      });

      setAppointment(nextAppointment);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Falha ao carregar atendimento");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAppointment();
  }, [appointmentId, token]);

  async function handleComplete() {
    await apiRequest(`/me/appointments/${appointmentId}/complete`, {
      method: "POST",
      token: token ?? undefined
    });

    await loadAppointment();
  }

  async function handleSendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!message.trim()) {
      return;
    }

    await apiRequest(`/me/appointments/${appointmentId}/messages`, {
      method: "POST",
      token: token ?? undefined,
      body: JSON.stringify({ body: message })
    });

    setMessage("");
    await loadAppointment();
  }

  return (
    <main className="shell page-stack">
      {loading ? <section className="card">Carregando atendimento...</section> : null}
      {error ? <section className="card error-card">{error}</section> : null}

      {!loading && !error && appointment ? (
        <>
          <section className="card">
            <p className="eyebrow">Atendimento</p>
            <h2>{appointment.customer.displayName}</h2>
            <div className="stack">
              <p>{appointment.service.name}</p>
              <p>{formatDateTime(appointment.startAt)}</p>
              <p>{appointment.locationAddress}</p>
              <strong>{formatCurrency(appointment.fixedPriceCents)}</strong>
              <span>Status: {appointment.status}</span>
            </div>

            {appointment.status === "CONFIRMED" ? (
              <button type="button" className="primary-button" onClick={() => void handleComplete()}>
                Marcar como concluido
              </button>
            ) : null}
          </section>

          <section className="card">
            <h3>Chat</h3>
            <div className="stack">
              {appointment.conversation?.messages.length ? (
                appointment.conversation.messages.map((item) => (
                  <div key={item.id} className="list-item">
                    <div>
                      <strong>{item.senderName}</strong>
                      <p>{item.body}</p>
                    </div>
                    <span>{formatDateTime(item.createdAt)}</span>
                  </div>
                ))
              ) : (
                <p>Sem mensagens.</p>
              )}
            </div>

            <form onSubmit={handleSendMessage} className="form-stack">
              <label>
                <span>Nova mensagem</span>
                <textarea rows={3} value={message} onChange={(event) => setMessage(event.target.value)} />
              </label>
              <button type="submit" className="secondary-button">
                Enviar
              </button>
            </form>
          </section>

          {appointment.review ? (
            <section className="card">
              <h3>Avaliacao</h3>
              <p>Nota: {appointment.review.rating}/5</p>
              <p>{appointment.review.comment ?? "Sem comentario."}</p>
            </section>
          ) : null}
        </>
      ) : null}
    </main>
  );
}
