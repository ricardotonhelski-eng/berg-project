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

export function AgendaPage() {
  const { token, profile } = useAuth();
  const [data, setData] = useState<{
    availability: AvailabilityRule[];
    appointments: AgendaAppointment[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setError(null);

      try {
        const nextData = await apiRequest<{ availability: AvailabilityRule[]; appointments: AgendaAppointment[] }>("/me/agenda", {
          token: token ?? undefined
        });

        if (active) {
          setData(nextData);
        }
      } catch (nextError) {
        if (active) {
          setError(nextError instanceof Error ? nextError.message : "Falha ao carregar agenda");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <main className="shell page-stack">
      <section className="card intro-card">
        <div>
          <p className="eyebrow">Agenda</p>
          <h2>{profile?.fullName}</h2>
          <p>{profile?.locationAddress}</p>
        </div>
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
                    <div>
                      <strong>{appointment.customer.displayName}</strong>
                      <p>{appointment.service.name}</p>
                    </div>
                    <div className="align-right">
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
