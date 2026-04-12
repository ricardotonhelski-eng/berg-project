import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import { apiRequest } from "../api";
import { useAuth } from "../auth";
import type { AgendaAppointment, AvailabilityRule } from "../types";

const weekdayLabels = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sab"];

function formatTime(minutes: number) {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mins = String(minutes % 60).padStart(2, "0");
  return `${hours}:${mins}`;
}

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

function statusLabel(status: AgendaAppointment["status"]) {
  if (status === "CONFIRMED") {
    return "Confirmado";
  }

  if (status === "COMPLETED") {
    return "Concluido";
  }

  return "Cancelado";
}

export function AgendaPage() {
  const { token, profile } = useAuth();
  const [data, setData] = useState<{
    availability: AvailabilityRule[];
    appointments: AgendaAppointment[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);

    try {
      const nextData = await apiRequest<{ availability: AvailabilityRule[]; appointments: AgendaAppointment[] }>("/me/agenda", {
        token: token ?? undefined
      });

      setData(nextData);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Falha ao carregar agenda");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;

    setLoading(true);

    void load();

    const interval = window.setInterval(() => {
      if (active) {
        void load();
      }
    }, 30000);

    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [token]);

  const confirmedAppointments = data?.appointments.filter((appointment) => appointment.status === "CONFIRMED") ?? [];
  const completedAppointments = data?.appointments.filter((appointment) => appointment.status === "COMPLETED") ?? [];

  return (
    <main className="shell page-stack">
      <section className="card intro-card header-row">
        <div>
          <p className="eyebrow">Agenda</p>
          <h2>{profile?.fullName}</h2>
          <p>{profile?.locationAddress}</p>
        </div>

        <button type="button" className="secondary-button" onClick={() => void load()}>
          Atualizar
        </button>
      </section>

      <section className="stats-row">
        <article className="card compact-card">
          <p className="eyebrow">Hoje e proximos dias</p>
          <h3>{confirmedAppointments.length}</h3>
          <p>Atendimentos confirmados</p>
        </article>

        <article className="card compact-card">
          <p className="eyebrow">Historico recente</p>
          <h3>{completedAppointments.length}</h3>
          <p>Atendimentos concluidos</p>
        </article>
      </section>

      {loading ? <section className="card">Carregando agenda...</section> : null}
      {error ? <section className="card error-card">{error}</section> : null}

      {!loading && !error ? (
        <section className="content-grid">
          <article className="card">
            <h3>Horarios configurados</h3>
            <div className="stack">
              {data?.availability.length ? (
                data.availability.map((slot) => (
                  <div key={slot.id} className="list-item">
                    <strong>{weekdayLabels[slot.weekday]}</strong>
                    <span>
                      {formatTime(slot.startMinutes)} - {formatTime(slot.endMinutes)}
                    </span>
                  </div>
                ))
              ) : (
                <p>Sem horarios configurados.</p>
              )}
            </div>
          </article>

          <article className="card">
            <h3>Proximos atendimentos</h3>
            <div className="stack">
              {data?.appointments.length ? (
                data.appointments.map((appointment) => (
                  <Link key={appointment.id} className="list-item link-item" to={`/appointments/${appointment.id}`}>
                    <div className="stack compact-stack">
                      <strong>{appointment.customer.displayName}</strong>
                      <p>{appointment.service.name}</p>
                      <span className={`status-pill status-${appointment.status.toLowerCase()}`}>
                        {statusLabel(appointment.status)}
                      </span>
                      {appointment.cancellationNote ? <span className="muted-text">{appointment.cancellationNote}</span> : null}
                    </div>
                    <div className="align-right stack compact-stack">
                      <span>{formatDateTime(appointment.startAt)}</span>
                      <strong>{formatCurrency(appointment.fixedPriceCents)}</strong>
                    </div>
                  </Link>
                ))
              ) : (
                <p>Nenhum atendimento agendado.</p>
              )}
            </div>
          </article>
        </section>
      ) : null}
    </main>
  );
}
