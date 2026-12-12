export default function EmptyState({ title, message, actionLabel, onAction }) {
  return (
    <div className="state state--empty">
      <div className="state__title">{title}</div>
      {message ? <div className="state__message">{message}</div> : null}
      {actionLabel && onAction ? (
        <button type="button" className="btn" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}
