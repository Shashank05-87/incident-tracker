import { Router } from 'express';

import {
  createIncident,
  listIncidents,
  getIncident,
  updateIncident,
  deleteIncident,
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

export default router;
