import { useState } from 'react';
import { useNavigate } from 'react-router';

import { deleteIncident } from '../../api/incidents.js';
import { useIsMounted } from '../../hooks/useIsMounted.js';
import { FormError } from '../FieldError.jsx';

// Two steps: "Delete" arms it, "Confirm delete" sends DELETE and goes back to the dashboard.
export default function DeleteControl({ incident }) {
  const navigate = useNavigate();
  const isMounted = useIsMounted();
  const [confirming, setConfirming] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);

  async function handleConfirm() {
    setPending(true);
    setError(null);
    try {
      await deleteIncident(incident.id);
      // Leaving the page; nothing here needs resetting.
      navigate('/');
    } catch (err) {
      if (!isMounted()) return;
      setPending(false);
      setError(err?.message || 'Could not delete the incident');
    }
  }

  return (
    <div className="control control--end">
      <div className="control__buttons">
        {confirming ? (
          <>
            <button type="button" className="btn btn--danger" onClick={handleConfirm} disabled={pending}>
              {pending ? 'Deleting…' : 'Confirm delete'}
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
              disabled={pending}
            >
              Cancel
            </button>
          </>
        ) : (
          <button type="button" className="btn" onClick={() => setConfirming(true)}>
            Delete
          </button>
        )}
      </div>
      <FormError message={error} />
    </div>
  );
}
