interface StateBlockProps {
  title: string;
  message: string;
  tone?: "loading" | "error" | "empty";
  actionLabel?: string;
  onAction?: () => void;
}

export function StateBlock({ title, message, tone = "empty", actionLabel, onAction }: StateBlockProps) {
  return (
    <section className={`state-block state-${tone}`}>
      <div>
        <p className="eyebrow">{tone === "error" ? "Atenção" : tone === "loading" ? "Atualizando" : "Sem itens"}</p>
        <h3>{title}</h3>
        <p>{message}</p>
      </div>

      {actionLabel && onAction ? (
        <button type="button" className="secondary-button" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </section>
  );
}

