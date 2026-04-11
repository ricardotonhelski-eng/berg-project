import { startTransition, useDeferredValue, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../auth/AuthProvider";
import { StateBlock } from "../components/StateBlock";
import { useAsyncData } from "../hooks/useAsyncData";
import { describeAvailability, getSuggestedDateTime } from "../lib/availability";
import { formatCurrency, formatDateTime, formatShortDate, getOrderStatusLabel } from "../lib/format";
import type { AvailabilitySlot, Order, ProviderSummary, Service } from "../types/api";

export function MarketplacePage() {
  const navigate = useNavigate();
  const { request, user, logout, apiBaseUrl } = useAuth();
  const [providerSearch, setProviderSearch] = useState("");
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [scheduledStart, setScheduledStart] = useState("");
  const [notes, setNotes] = useState("");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState<string | null>(null);
  const deferredProviderSearch = useDeferredValue(providerSearch);

  const providersQuery = useAsyncData(() => request<ProviderSummary[]>("/users/providers"), []);
  const ordersQuery = useAsyncData(() => request<Order[]>("/orders/me"), []);
  const servicesQuery = useAsyncData(
    () => (selectedProviderId ? request<Service[]>(`/services?providerId=${selectedProviderId}`) : Promise.resolve([])),
    [selectedProviderId],
  );
  const availabilityQuery = useAsyncData(
    () =>
      selectedProviderId
        ? request<AvailabilitySlot[]>(`/agenda/providers/${selectedProviderId}/availability`)
        : Promise.resolve([]),
    [selectedProviderId],
  );

  const filteredProviders =
    providersQuery.data?.filter((provider) => {
      const normalizedSearch = deferredProviderSearch.trim().toLowerCase();

      if (!normalizedSearch) {
        return true;
      }

      const haystack = [
        provider.fullName,
        provider.providerProfile?.headline,
        provider.providerProfile?.city,
        provider.providerProfile?.state,
        ...provider.services.map((service) => `${service.title} ${service.category}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(normalizedSearch);
    }) ?? [];

  const selectedProvider = filteredProviders.find((provider) => provider.id === selectedProviderId) ?? filteredProviders[0] ?? null;
  const selectedService = servicesQuery.data?.find((service) => service.id === selectedServiceId) ?? servicesQuery.data?.[0] ?? null;

  useEffect(() => {
    if (!selectedProviderId && filteredProviders[0]) {
      setSelectedProviderId(filteredProviders[0].id);
    }
  }, [filteredProviders, selectedProviderId]);

  useEffect(() => {
    if (!selectedServiceId && servicesQuery.data?.[0]) {
      setSelectedServiceId(servicesQuery.data[0].id);
    }
  }, [selectedServiceId, servicesQuery.data]);

  useEffect(() => {
    if (!scheduledStart && availabilityQuery.data?.length) {
      setScheduledStart(getSuggestedDateTime(availabilityQuery.data));
    }
  }, [availabilityQuery.data, scheduledStart]);

  function handleProviderSelect(providerId: string) {
    startTransition(() => {
      setSelectedProviderId(providerId);
      setSelectedServiceId(null);
      setScheduledStart("");
      setOrderError(null);
    });
  }

  async function handleCreateOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedServiceId || !scheduledStart) {
      setOrderError("Escolha um serviço e um horário antes de reservar.");
      return;
    }

    setSubmittingOrder(true);
    setOrderError(null);

    try {
      const createdOrder = await request<Order>("/orders", {
        method: "POST",
        expectedStatus: [201],
        body: {
          serviceId: selectedServiceId,
          scheduledStart: new Date(scheduledStart).toISOString(),
          notes: notes || undefined,
        },
      });

      ordersQuery.reload();
      navigate(`/orders/${createdOrder.id}`);
    } catch (error) {
      setOrderError(error instanceof Error ? error.message : "Não foi possível criar o pedido.");
    } finally {
      setSubmittingOrder(false);
    }
  }

  return (
    <main className="page-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">MVP Cliente conectado</p>
          <h1>{user?.fullName?.split(" ")[0]}, vamos reservar seu próximo serviço.</h1>
        </div>

        <div className="topbar-actions">
          <div className="base-url-chip">
            <span>API</span>
            <strong>{apiBaseUrl}</strong>
          </div>
          <button type="button" className="secondary-button" onClick={() => void logout()}>
            Sair
          </button>
        </div>
      </header>

      {user?.role !== "CUSTOMER" ? (
        <section className="banner-card">
          <strong>Modo cliente em foco</strong>
          <span>Este frontend foi otimizado para o fluxo do cliente. Use a conta `cliente@berg.local` para testar a jornada completa.</span>
        </section>
      ) : null}

      <section className="dashboard-grid">
        <aside className="panel provider-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Prestadores</p>
              <h2>Quem está disponível</h2>
            </div>
            <button type="button" className="ghost-button" onClick={providersQuery.reload}>
              Atualizar
            </button>
          </div>

          <label className="field search-field">
            <span>Buscar por cidade, headline ou serviço</span>
            <input
              value={providerSearch}
              onChange={(event) => setProviderSearch(event.target.value)}
              placeholder="Ex.: elétrica em São Paulo"
            />
          </label>

          {providersQuery.loading && !providersQuery.data ? (
            <StateBlock title="Carregando prestadores" message="Buscando a vitrine real da API." tone="loading" />
          ) : null}

          {providersQuery.error ? (
            <StateBlock
              title="Falha ao listar prestadores"
              message={providersQuery.error}
              tone="error"
              actionLabel="Tentar novamente"
              onAction={providersQuery.reload}
            />
          ) : null}

          {!providersQuery.loading && !providersQuery.error && filteredProviders.length === 0 ? (
            <StateBlock
              title="Nenhum prestador encontrado"
              message="Ajuste a busca ou cadastre mais prestadores na API."
              tone="empty"
            />
          ) : null}

          <div className="provider-list">
            {filteredProviders.map((provider) => (
              <button
                key={provider.id}
                type="button"
                className={`provider-card ${provider.id === selectedProvider?.id ? "selected" : ""}`}
                onClick={() => handleProviderSelect(provider.id)}
              >
                <div className="provider-head">
                  <strong>{provider.fullName}</strong>
                  <span>{provider.providerProfile?.averageRating ? `${provider.providerProfile.averageRating.toFixed(1)} / 5` : "Novo perfil"}</span>
                </div>
                <p>{provider.providerProfile?.headline ?? "Prestador ativo na plataforma"}</p>
                <small>
                  {[provider.providerProfile?.city, provider.providerProfile?.state].filter(Boolean).join(" • ") || "Local não informado"}
                </small>
              </button>
            ))}
          </div>
        </aside>

        <section className="panel catalog-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Catálogo real</p>
              <h2>{selectedProvider?.fullName ?? "Selecione um prestador"}</h2>
            </div>
            <div className="micro-stats">
              <span>{selectedProvider?.providerProfile?.completedOrders ?? 0} atendimentos concluídos</span>
              <span>{selectedProvider?.services.length ?? 0} serviços publicados</span>
            </div>
          </div>

          {selectedProvider ? (
            <>
              <section className="provider-highlight">
                <div>
                  <h3>{selectedProvider.providerProfile?.headline ?? "Prestador pronto para receber pedidos"}</h3>
                  <p>{selectedProvider.bio ?? "Perfil ativo e integrado à API."}</p>
                </div>
                <div className="provider-meta">
                  <span>{selectedProvider.providerProfile?.city ?? "Cidade não informada"}</span>
                  <span>{selectedProvider.providerProfile?.state ?? "Estado não informado"}</span>
                  <span>{selectedProvider.providerProfile?.averageRating ? `${selectedProvider.providerProfile.averageRating.toFixed(1)} / 5` : "Sem notas ainda"}</span>
                </div>
              </section>

              <section className="dual-grid">
                <article className="subpanel">
                  <div className="subpanel-header">
                    <div>
                      <p className="eyebrow">Serviços</p>
                      <h3>Escolha o que reservar</h3>
                    </div>
                    <button type="button" className="ghost-button" onClick={servicesQuery.reload}>
                      Recarregar
                    </button>
                  </div>

                  {servicesQuery.loading && !servicesQuery.data ? (
                    <StateBlock title="Carregando serviços" message="Lendo os serviços publicados desse prestador." tone="loading" />
                  ) : null}

                  {servicesQuery.error ? (
                    <StateBlock
                      title="Falha ao listar serviços"
                      message={servicesQuery.error}
                      tone="error"
                      actionLabel="Tentar novamente"
                      onAction={servicesQuery.reload}
                    />
                  ) : null}

                  {!servicesQuery.loading && !servicesQuery.error && (servicesQuery.data?.length ?? 0) === 0 ? (
                    <StateBlock title="Sem serviços públicos" message="Este prestador ainda não publicou serviços." tone="empty" />
                  ) : null}

                  <div className="service-list">
                    {servicesQuery.data?.map((service) => (
                      <button
                        key={service.id}
                        type="button"
                        className={`service-card ${service.id === selectedService?.id ? "selected" : ""}`}
                        onClick={() => setSelectedServiceId(service.id)}
                      >
                        <div className="service-head">
                          <strong>{service.title}</strong>
                          <span>{formatCurrency(service.priceCents)}</span>
                        </div>
                        <p>{service.description}</p>
                        <small>
                          {service.category} • {service.durationMinutes} min
                        </small>
                      </button>
                    ))}
                  </div>
                </article>

                <article className="subpanel">
                  <div className="subpanel-header">
                    <div>
                      <p className="eyebrow">Disponibilidade</p>
                      <h3>Agenda recorrente</h3>
                    </div>
                    <button type="button" className="ghost-button" onClick={availabilityQuery.reload}>
                      Recarregar
                    </button>
                  </div>

                  {availabilityQuery.loading && !availabilityQuery.data ? (
                    <StateBlock title="Buscando agenda" message="Consultando a disponibilidade do prestador." tone="loading" />
                  ) : null}

                  {availabilityQuery.error ? (
                    <StateBlock
                      title="Falha ao carregar agenda"
                      message={availabilityQuery.error}
                      tone="error"
                      actionLabel="Tentar novamente"
                      onAction={availabilityQuery.reload}
                    />
                  ) : null}

                  {!availabilityQuery.loading && !availabilityQuery.error && (availabilityQuery.data?.length ?? 0) === 0 ? (
                    <StateBlock title="Agenda ainda vazia" message="O prestador não cadastrou faixas recorrentes." tone="empty" />
                  ) : null}

                  <div className="availability-list">
                    {availabilityQuery.data?.map((slot) => (
                      <article key={slot.id} className="availability-card">
                        <strong>{describeAvailability(slot)}</strong>
                        <span>{slot.timezone}</span>
                      </article>
                    ))}
                  </div>
                </article>
              </section>

              <section className="subpanel booking-panel">
                <div className="subpanel-header">
                  <div>
                    <p className="eyebrow">Criar pedido</p>
                    <h3>Reserva conectada à API</h3>
                  </div>
                  {selectedService ? <span className="tag">{selectedService.title}</span> : null}
                </div>

                <form className="booking-form" onSubmit={handleCreateOrder}>
                  <div className="booking-grid">
                    <label className="field">
                      <span>Serviço escolhido</span>
                      <input value={selectedService?.title ?? ""} readOnly placeholder="Escolha um serviço acima" />
                    </label>

                    <label className="field">
                      <span>Data e hora</span>
                      <input
                        type="datetime-local"
                        value={scheduledStart}
                        onChange={(event) => setScheduledStart(event.target.value)}
                        required
                      />
                    </label>
                  </div>

                  <label className="field">
                    <span>Observações para o pedido</span>
                    <textarea
                      rows={4}
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Ex.: levar escada, tocar interfone do prédio, entrada pela portaria B."
                    />
                  </label>

                  {selectedService ? (
                    <div className="price-breakdown">
                      <span>Total do serviço: {formatCurrency(selectedService.priceCents)}</span>
                      <span>Comissão da plataforma: {formatCurrency(Math.round(selectedService.priceCents * 0.1))}</span>
                      <span>Previsão de atendimento: {selectedService.durationMinutes} minutos</span>
                    </div>
                  ) : null}

                  {orderError ? <p className="form-error">{orderError}</p> : null}

                  <button type="submit" className="primary-button" disabled={submittingOrder || !selectedService}>
                    {submittingOrder ? "Criando pedido..." : "Reservar agora"}
                  </button>
                </form>
              </section>
            </>
          ) : (
            <StateBlock
              title="Escolha um prestador"
              message="Selecione um nome na coluna ao lado para abrir serviços e disponibilidade."
              tone="empty"
            />
          )}
        </section>

        <aside className="panel orders-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Pedidos do cliente</p>
              <h2>Seus pedidos reais</h2>
            </div>
            <button type="button" className="ghost-button" onClick={ordersQuery.reload}>
              Atualizar
            </button>
          </div>

          {ordersQuery.loading && !ordersQuery.data ? (
            <StateBlock title="Carregando pedidos" message="Buscando seus pedidos reais na API." tone="loading" />
          ) : null}

          {ordersQuery.error ? (
            <StateBlock
              title="Falha ao listar pedidos"
              message={ordersQuery.error}
              tone="error"
              actionLabel="Tentar novamente"
              onAction={ordersQuery.reload}
            />
          ) : null}

          {!ordersQuery.loading && !ordersQuery.error && (ordersQuery.data?.length ?? 0) === 0 ? (
            <StateBlock
              title="Nenhum pedido ainda"
              message="Assim que você reservar um serviço, ele aparece aqui em tempo real."
              tone="empty"
            />
          ) : null}

          <div className="order-list">
            {ordersQuery.data?.map((order) => (
              <Link key={order.id} className="order-card" to={`/orders/${order.id}`}>
                <div className="service-head">
                  <strong>{order.service.title}</strong>
                  <span className={`status-pill status-${order.status.toLowerCase()}`}>{getOrderStatusLabel(order.status)}</span>
                </div>
                <p>{order.provider.fullName}</p>
                <small>
                  {formatShortDate(order.scheduledStart)} • {formatCurrency(order.servicePriceCents)}
                </small>
                <span className="order-card-footer">Agendado para {formatDateTime(order.scheduledStart)}</span>
              </Link>
            ))}
          </div>
        </aside>
      </section>
    </main>
  );
}
