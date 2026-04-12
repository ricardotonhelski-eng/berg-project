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

  async function loadOffers() {
    setLoading(true);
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
    void loadOffers();
  }, [token]);

  async function handleAccept(offerId: string) {
    const appointment = await apiRequest<{ id: string }>(`/me/offers/${offerId}/accept`, {
      method: "POST",
      token: token ?? undefined
    });

    await loadOffers();
    navigate(`/appointments/${appointment.id}`);
  }

  async function handleReject(offerId: string) {
    await apiRequest(`/me/offers/${offerId}/reject`, {
      method: "POST",
      token: token ?? undefined
    });

    await loadOffers();
  }

  return (
    <main className="shell page-stack">
      <section className="card header-row">
        <div>
          <p className="eyebrow">Chamados</p>
          <h2>Novos pedidos</h2>
        </div>

        <button type="button" className="secondary-button" onClick={() => void loadOffers()}>
          Atualizar
        </button>
      </section>

      {loading ? <section className="card">Carregando chamados...</section> : null}
      {error ? <section className="card error-card">{error}</section> : null}

      {!loading && !error ? (
        <section className="stack">
          {offers.filter((offer) => offer.status === "PENDING").length === 0 ? (
            <article className="card">Nenhum chamado pendente.</article>
          ) : null}

          {offers
            .filter((offer) => offer.status === "PENDING")
            .map((offer) => (
              <article key={offer.id} className="card offer-card">
                <div>
                  <h3>{offer.bookingRequest.customer.displayName}</h3>
                  <p>{offer.bookingRequest.requestedService.name}</p>
                  <p>{formatDateTime(offer.bookingRequest.requestedStartAt)}</p>
                  <strong>{formatCurrency(offer.bookingRequest.requestedService.fixedPriceCents)}</strong>
                </div>

                <div className="button-row">
                  <button type="button" className="secondary-button" onClick={() => void handleReject(offer.id)}>
                    Recusar
                  </button>
                  <button type="button" className="primary-button" onClick={() => void handleAccept(offer.id)}>
                    Aceitar
                  </button>
                </div>
              </article>
            ))}
        </section>
      ) : null}
    </main>
  );
}
