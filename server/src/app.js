import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
import healthRoutes from './routes/health.routes.js';
import incidentRoutes from './routes/incidents.routes.js';
import alertRoutes from './routes/alerts.routes.js';
import statsRoutes from './routes/stats.routes.js';
import { notFound } from './middleware/notFound.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

app.use(express.json());
app.use(cors({ origin: process.env.CLIENT_URL }));

if (process.env.NODE_ENV !== 'production') {
  // skip runs per request, so it doesn't matter when NODE_ENV is set relative to this import.
  app.use(morgan('dev', { skip: () => process.env.NODE_ENV === 'test' }));
}

app.use('/api/health', healthRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/stats', statsRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
