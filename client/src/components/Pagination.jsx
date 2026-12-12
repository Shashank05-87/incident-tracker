export default function Pagination({ page, pages, total, onPageChange, disabled = false }) {
  const lastPage = Math.max(pages, 1);
  return (
    <nav className="pagination" aria-label="Pagination">
      <span className="pagination__info">
        Page {page} of {lastPage} · {total} {total === 1 ? 'incident' : 'incidents'}
      </span>
      <div className="pagination__buttons">
        <button
          type="button"
          className="btn"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          ← Prev
        </button>
        <button
          type="button"
          className="btn"
          disabled={disabled || page >= lastPage}
          onClick={() => onPageChange(page + 1)}
        >
          Next →
        </button>
      </div>
    </nav>
  );
}
