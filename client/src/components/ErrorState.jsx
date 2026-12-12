export default function ErrorState({ error, title = 'Something went wrong', onRetry }) {
  const message = error?.message || 'Unknown error';
  return (
    <div className="state state--error" role="alert">
      <div className="state__title">{title}</div>
      <div className="state__message">{message}</div>
      {onRetry ? (
        <button type="button" className="btn" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}
