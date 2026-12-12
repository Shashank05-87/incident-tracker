import { useId, useState } from 'react';

import { addNote } from '../../api/incidents.js';
import { useIsMounted } from '../../hooks/useIsMounted.js';
import { toFieldErrors } from '../../utils/fieldErrors.js';
import { FieldError, FormError } from '../FieldError.jsx';

const NO_ERRORS = { fields: {}, message: null };

export default function NoteForm({ incident, onUpdated }) {
  const id = useId();
  const isMounted = useIsMounted();
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState(NO_ERRORS);

  async function handleSubmit(event) {
    event.preventDefault();
    const text = message.trim();
    if (!text) {
      setErrors({ fields: { message: 'Write a note first' }, message: null });
      return;
    }
    setPending(true);
    setErrors(NO_ERRORS);
    try {
      const updated = await addNote(incident.id, { message: text });
      if (!isMounted()) return;
      setPending(false);
      setMessage('');
      onUpdated(updated);
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setErrors(toFieldErrors(err, ['message']));
    }
  }

  return (
    <form className="form" onSubmit={handleSubmit} aria-label="Add note">
      <label className="field field--wide">
        <span className="field__label">Note</span>
        <textarea
          className="input"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          maxLength={1000}
          placeholder="What did you find or try?"
          aria-invalid={errors.fields.message ? true : undefined}
          aria-describedby={errors.fields.message ? `${id}-message` : undefined}
        />
        <FieldError id={`${id}-message`} message={errors.fields.message} />
      </label>
      <div className="form__actions">
        <button type="submit" className="btn btn--primary" disabled={pending}>
          {pending ? 'Adding…' : 'Add note'}
        </button>
      </div>
      <FormError message={errors.message} />
    </form>
  );
}
