// Inline error text under one input. `id` lets the input point at it with aria-describedby.
export function FieldError({ id, message }) {
  if (!message) return null;
  return (
    <div id={id} className="field-error" role="alert">
      {message}
    </div>
  );
}

// Error line for a whole form (409s, network failures, details that belong to no input).
export function FormError({ message }) {
  if (!message) return null;
  return (
    <div className="form-error" role="alert">
      {message}
    </div>
  );
}
