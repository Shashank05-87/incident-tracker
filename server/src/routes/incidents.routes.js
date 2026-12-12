import { Router } from 'express';

import {
  createIncident,
  listIncidents,
  getIncident,
  updateIncident,
  deleteIncident,
  acknowledgeIncident,
  resolveIncident,
  reopenIncident,
  addNote,
} from '../controllers/incidents.controller.js';
import { validate } from '../middleware/validate.js';
import * as schemas from '../validators/incident.schemas.js';

const router = Router();

router.post('/', validate({ body: schemas.createIncident }), createIncident);
router.get('/', validate({ query: schemas.listQuery }), listIncidents);
router.get('/:id', validate({ params: schemas.idParams }), getIncident);
router.patch(
  '/:id',
  validate({ params: schemas.idParams, body: schemas.updateIncident }),
  updateIncident,
);
router.delete('/:id', validate({ params: schemas.idParams }), deleteIncident);

router.post(
  '/:id/acknowledge',
  validate({ params: schemas.idParams, body: schemas.acknowledgeIncident }),
  acknowledgeIncident,
);
router.post(
  '/:id/resolve',
  validate({ params: schemas.idParams, body: schemas.resolveIncident }),
  resolveIncident,
);
router.post(
  '/:id/reopen',
  validate({ params: schemas.idParams, body: schemas.reopenIncident }),
  reopenIncident,
);
router.post('/:id/notes', validate({ params: schemas.idParams, body: schemas.addNote }), addNote);

export default router;
