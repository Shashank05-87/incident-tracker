import { Router } from 'express';

import { ingestAlert } from '../controllers/alerts.controller.js';
import { validate } from '../middleware/validate.js';
import * as schemas from '../validators/alert.schemas.js';

const router = Router();

router.post('/', validate({ body: schemas.ingestAlert }), ingestAlert);

export default router;
