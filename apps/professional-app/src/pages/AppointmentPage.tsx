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

function statusLabel(status: AppointmentDetail["status"]) {
  if (status === "CONFIRMED") {
    return "Confirmado";
  }

  if (status === "COMPLETED") {
    return "Concluido";
  }

  return "Cancelado";
}

export function AppointmentPage() {
  const { appointmentId } = useParams();
  const { token } = useAuth();
  const [appointment, setAppointment] = useState<AppointmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [sendingMessage, setSendingMessage] = useState(false);

  async function loadAppointment() {
    if (!appointmentId) {
      return;
    }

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
    setLoading(true);
    void loadAppointment();

    const interval = window.setInterval(() => {
      void loadAppointment();
    }, 10000);

    return () => {
      window.clearInterval(interval);
    };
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

    setSendingMessage(true);

    try {
      await apiRequest(`/me/appointments/${appointmentId}/messages`, {
        method: "POST",
        token: token ?? undefined,
        body: JSON.stringify({ body: message })
      });

      setMessage("");
      await loadAppointment();
    } finally {
      setSendingMessage(false);
    }
  }

  return (
    <main className="shell page-stack">
      <section className="card header-row">
        <div>
          <p className="eyebrow">Atendimento</p>
          <h2>{appointment?.customer.displayName ?? "Detalhe do atendimento"}</h2>
        </div>

        <button type="button" className="secondary-button" onClick={() => void loadAppointment()}>
          Atualizar
        </button>
      </section>

      {loading ? <section className="card">Carregando atendimento...</section> : null}
      {error ? <section className="card error-card">{error}</section> : null}

      {!loading && !error && appointment ? (
        <>
          <section className="card">
            <div className="header-row">
              <div>
                <h3>{appointment.service.name}</h3>
                <p className="muted-text">Codigo: {appointment.id}</p>
              </div>

              <span className={`status-pill status-${appointment.status.toLowerCase()}`}>{statusLabel(appointment.status)}</span>
            </div>

            <div className="detail-grid detail-grid-wide">
              <span>Horario</span>
              <strong>{formatDateTime(appointment.startAt)}</strong>
              <span>Local</span>
              <strong>{appointment.locationAddress}</strong>
              <span>Valor</span>
              <strong>{formatCurrency(appointment.fixedPriceCents)}</strong>
              <span>WhatsApp</span>
              <strong>{appointment.customer.whatsappNumber}</strong>
            </div>

            {appointment.completedAt ? <p className="muted-text">Concluido em {formatDateTime(appointment.completedAt)}</p> : null}
            {appointment.cancelledAt ? <p className="muted-text">Cancelado em {formatDateTime(appointment.cancelledAt)}</p> : null}
            {appointment.cancellationNote ? <p className="muted-text">{appointment.cancellationNote}</p> : null}

            {appointment.status === "CONFIRMED" ? (
              <button type="button" className="primary-button" onClick={() => void handleComplete()}>
                Marcar como concluido
              </button>
            ) : null}
          </section>

          <section className="card">
            <div className="header-row">
              <h3>Chat</h3>
              <span className="muted-text">{appointment.conversation?.messages.length ?? 0} mensagens</span>
            </div>

            <div className="stack">
              {appointment.conversation?.messages.length ? (
                appointment.conversation.messages.map((item) => (
                  <div key={item.id} className="list-item">
                    <div className="stack compact-stack">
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
              <button type="submit" className="secondary-button" disabled={sendingMessage}>
                {sendingMessage ? "Enviando..." : "Enviar"}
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
