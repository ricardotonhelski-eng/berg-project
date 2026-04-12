import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { apiRequest } from "../api";
import { useAuth } from "../auth";
import type { Offer } from "../types";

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

export function OffersPage() {
  const navigate = useNavigate();
  const { token } = useAuth();
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyOfferId, setBusyOfferId] = useState<string | null>(null);

  async function loadOffers() {
    setError(null);

    try {
      const nextOffers = await apiRequest<Offer[]>("/me/offers", {
        token: token ?? undefined
      });

      setOffers(nextOffers);
    } catch (nextError) {
      setError(nextError instanceof Error ? nextError.message : "Falha ao carregar chamados");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setLoading(true);
    void loadOffers();

    const interval = window.setInterval(() => {
      void loadOffers();
    }, 15000);

    return () => {
      window.clearInterval(interval);
    };
  }, [token]);

  async function handleAccept(offerId: string) {
    setBusyOfferId(offerId);

    try {
      const appointment = await apiRequest<{ id: string }>(`/me/offers/${offerId}/accept`, {
        method: "POST",
        token: token ?? undefined
      });

      await loadOffers();
      navigate(`/appointments/${appointment.id}`);
    } finally {
      setBusyOfferId(null);
    }
  }

  async function handleReject(offerId: string) {
    setBusyOfferId(offerId);

    try {
      await apiRequest(`/me/offers/${offerId}/reject`, {
        method: "POST",
        token: token ?? undefined
      });

      await loadOffers();
    } finally {
      setBusyOfferId(null);
    }
  }

  const pendingOffers = offers.filter((offer) => offer.status === "PENDING");

  return (
    <main className="shell page-stack">
      <section className="card header-row">
        <div>
          <p className="eyebrow">Chamados</p>
          <h2>Novos pedidos</h2>
          <p className="muted-text">A primeira profissional disponivel que aceitar fica com o atendimento.</p>
        </div>

        <button type="button" className="secondary-button" onClick={() => void loadOffers()}>
          Atualizar
        </button>
      </section>

      {loading ? <section className="card">Carregando chamados...</section> : null}
      {error ? <section className="card error-card">{error}</section> : null}

      {!loading && !error ? (
        <section className="stack">
          {pendingOffers.length === 0 ? <article className="card">Nenhum chamado pendente.</article> : null}

          {pendingOffers.map((offer) => (
            <article key={offer.id} className="card offer-card">
              <div className="stack compact-stack">
                <div>
                  <h3>{offer.bookingRequest.customer.displayName}</h3>
                  <p>{offer.bookingRequest.requestedService.name}</p>
                </div>

                <div className="detail-grid">
                  <span>Horario</span>
                  <strong>{formatDateTime(offer.bookingRequest.requestedStartAt)}</strong>
                  <span>Expira em</span>
                  <strong>{formatDateTime(offer.expiresAt)}</strong>
                  <span>Modo</span>
                  <strong>{offer.bookingRequest.requestMode === "FIRST_AVAILABLE" ? "Primeira disponivel" : "Escolhida"}</strong>
                  <span>Valor</span>
                  <strong>{formatCurrency(offer.bookingRequest.requestedService.fixedPriceCents)}</strong>
                </div>
              </div>

              <div className="button-row">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => void handleReject(offer.id)}
                  disabled={busyOfferId === offer.id}
                >
                  Recusar
                </button>
                <button
                  type="button"
                  className="primary-button"
                  onClick={() => void handleAccept(offer.id)}
                  disabled={busyOfferId === offer.id}
                >
                  {busyOfferId === offer.id ? "Processando..." : "Aceitar"}
                </button>
              </div>
            </article>
          ))}
        </section>
      ) : null}
    </main>
  );
}
