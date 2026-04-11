import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import { useAuth } from "../auth/AuthProvider";
import { StateBlock } from "../components/StateBlock";
import { useAsyncData } from "../hooks/useAsyncData";
import { formatCurrency, formatDateTime, getOrderStatusLabel } from "../lib/format";
import type { ChatMessage, Order } from "../types/api";

export function OrderDetailPage() {
  const { orderId } = useParams();
  const { request, user } = useAuth();
  const [messageDraft, setMessageDraft] = useState("");
  const [messageError, setMessageError] = useState<string | null>(null);
  const [messageBusy, setMessageBusy] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const orderQuery = useAsyncData(
    () => (orderId ? request<Order>(`/orders/${orderId}`) : Promise.reject(new Error("Pedido não informado."))),
    [orderId],
  );
  const chatQuery = useAsyncData(
    () => (orderId ? request<ChatMessage[]>(`/chat/orders/${orderId}/messages`) : Promise.reject(new Error("Pedido não informado."))),
    [orderId],
  );

  const existingReview = orderQuery.data?.reviews.find((review) => review.reviewerId === user?.id);
  const canReview = user?.role === "CUSTOMER" && orderQuery.data?.status === "COMPLETED" && !existingReview;

  async function handleSendMessage(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!orderId || !messageDraft.trim()) {
      return;
    }

    setMessageBusy(true);
    setMessageError(null);

    try {
      await request(`/chat/orders/${orderId}/messages`, {
        method: "POST",
        expectedStatus: [201],
        body: {
          content: messageDraft.trim(),
        },
      });

      setMessageDraft("");
      chatQuery.reload();
    } catch (error) {
      setMessageError(error instanceof Error ? error.message : "Falha ao enviar a mensagem.");
    } finally {
      setMessageBusy(false);
    }
  }

  async function handleSubmitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!orderId) {
      return;
    }

    setReviewBusy(true);
    setReviewError(null);

    try {
      await request("/reviews", {
        method: "POST",
        expectedStatus: [201],
        body: {
          orderId,
          rating,
          comment: reviewComment || undefined,
        },
      });

      orderQuery.reload();
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Falha ao enviar a avaliação.");
    } finally {
      setReviewBusy(false);
    }
  }

  if (orderQuery.loading && !orderQuery.data) {
    return (
      <main className="page-shell detail-shell">
        <StateBlock title="Carregando pedido" message="Buscando o detalhe completo do pedido na API." tone="loading" />
      </main>
    );
  }

  if (orderQuery.error || !orderQuery.data) {
    return (
      <main className="page-shell detail-shell">
        <StateBlock
          title="Falha ao abrir o pedido"
          message={orderQuery.error ?? "Não encontramos esse pedido."}
          tone="error"
          actionLabel="Voltar ao catálogo"
          onAction={() => window.history.back()}
        />
      </main>
    );
  }

  const order = orderQuery.data;

  return (
    <main className="page-shell detail-shell">
      <div className="detail-header">
        <div>
          <p className="eyebrow">Pedido real</p>
          <h1>{order.service.title}</h1>
          <p>
            {order.provider.fullName} • {getOrderStatusLabel(order.status)}
          </p>
        </div>
        <Link className="secondary-button link-button" to="/">
          Voltar ao catálogo
        </Link>
      </div>

      <section className="detail-grid">
        <article className="panel detail-summary">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Resumo</p>
              <h2>Detalhes da reserva</h2>
            </div>
            <span className={`status-pill status-${order.status.toLowerCase()}`}>{getOrderStatusLabel(order.status)}</span>
          </div>

          <div className="summary-grid">
            <div>
              <span>Prestador</span>
              <strong>{order.provider.fullName}</strong>
            </div>
            <div>
              <span>Quando</span>
              <strong>{formatDateTime(order.scheduledStart)}</strong>
            </div>
            <div>
              <span>Valor total</span>
              <strong>{formatCurrency(order.servicePriceCents)}</strong>
            </div>
            <div>
              <span>Comissão da plataforma</span>
              <strong>{formatCurrency(order.commissionCents)}</strong>
            </div>
            <div>
              <span>Líquido do prestador</span>
              <strong>{formatCurrency(order.providerNetCents)}</strong>
            </div>
            <div>
              <span>Payout</span>
              <strong>{order.payout?.status ?? "Ainda não gerado"}</strong>
            </div>
          </div>

          {order.notes ? <p className="detail-note">{order.notes}</p> : <p className="detail-note muted">Sem observações extras.</p>}

          {order.dispute ? (
            <div className="banner-card danger">
              <strong>Disputa registrada</strong>
              <span>
                {order.dispute.reason} • {order.dispute.status}
              </span>
            </div>
          ) : null}
        </article>

        <article className="panel detail-chat">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Chat do pedido</p>
              <h2>Mensagens por REST</h2>
            </div>
            <button type="button" className="ghost-button" onClick={chatQuery.reload}>
              Atualizar
            </button>
          </div>

          {chatQuery.loading && !chatQuery.data ? (
            <StateBlock title="Carregando conversa" message="Buscando mensagens reais desse pedido." tone="loading" />
          ) : null}

          {chatQuery.error ? (
            <StateBlock
              title="Falha ao carregar o chat"
              message={chatQuery.error}
              tone="error"
              actionLabel="Tentar novamente"
              onAction={chatQuery.reload}
            />
          ) : null}

          {!chatQuery.loading && !chatQuery.error && (chatQuery.data?.length ?? 0) === 0 ? (
            <StateBlock title="Conversa vazia" message="Envie a primeira mensagem para o prestador." tone="empty" />
          ) : null}

          <div className="message-list">
            {chatQuery.data?.map((message) => (
              <article
                key={message.id}
                className={`message-card ${message.kind === "SYSTEM" ? "system" : message.senderId === user?.id ? "own" : ""}`}
              >
                <header>
                  <strong>{message.kind === "SYSTEM" ? "Sistema" : message.sender.fullName}</strong>
                  <span>{formatDateTime(message.createdAt)}</span>
                </header>
                <p>{message.content}</p>
              </article>
            ))}
          </div>

          <form className="chat-form" onSubmit={handleSendMessage}>
            <label className="field">
              <span>Nova mensagem</span>
              <textarea
                rows={4}
                value={messageDraft}
                onChange={(event) => setMessageDraft(event.target.value)}
                placeholder="Combine acesso, materiais ou qualquer detalhe do atendimento."
              />
            </label>

            {messageError ? <p className="form-error">{messageError}</p> : null}

            <button type="submit" className="primary-button" disabled={messageBusy || !messageDraft.trim()}>
              {messageBusy ? "Enviando..." : "Enviar mensagem"}
            </button>
          </form>
        </article>
      </section>

      <section className="detail-grid detail-grid-bottom">
        <article className="panel review-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Avaliação</p>
              <h2>Pós-conclusão</h2>
            </div>
          </div>

          {existingReview ? (
            <div className="review-card">
              <strong>{existingReview.rating}/5</strong>
              <p>{existingReview.comment ?? "Sem comentário adicional."}</p>
            </div>
          ) : null}

          {canReview ? (
            <form className="review-form" onSubmit={handleSubmitReview}>
              <label className="field">
                <span>Nota</span>
                <select value={rating} onChange={(event) => setRating(Number(event.target.value))}>
                  <option value={5}>5 - Excelente</option>
                  <option value={4}>4 - Muito bom</option>
                  <option value={3}>3 - Bom</option>
                  <option value={2}>2 - Ruim</option>
                  <option value={1}>1 - Péssimo</option>
                </select>
              </label>

              <label className="field">
                <span>Comentário</span>
                <textarea
                  rows={4}
                  value={reviewComment}
                  onChange={(event) => setReviewComment(event.target.value)}
                  placeholder="Conte como foi a experiência com esse atendimento."
                />
              </label>

              {reviewError ? <p className="form-error">{reviewError}</p> : null}

              <button type="submit" className="primary-button" disabled={reviewBusy}>
                {reviewBusy ? "Enviando avaliação..." : "Publicar avaliação"}
              </button>
            </form>
          ) : (
            <p className="detail-note muted">
              {order.status !== "COMPLETED"
                ? "A avaliação é liberada assim que o pedido for concluído."
                : existingReview
                  ? "Sua avaliação já foi enviada."
                  : "Este usuário não pode avaliar esse pedido."}
            </p>
          )}
        </article>

        <article className="panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Histórico de reviews</p>
              <h2>O que já foi registrado</h2>
            </div>
          </div>

          {order.reviews.length === 0 ? (
            <StateBlock title="Nenhuma review ainda" message="Assim que alguém avaliar este pedido, o histórico aparece aqui." tone="empty" />
          ) : (
            <div className="review-list">
              {order.reviews.map((review) => (
                <article key={review.id} className="review-card">
                  <strong>{review.rating}/5</strong>
                  <p>{review.comment ?? "Sem comentário adicional."}</p>
                  <small>{formatDateTime(review.createdAt)}</small>
                </article>
              ))}
            </div>
          )}
        </article>
      </section>
    </main>
  );
}

