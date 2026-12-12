import Incident from '../models/Incident.js';
import * as incidentService from '../services/incident.service.js';
import { escapeRegex } from '../utils/escapeRegex.js';

// Express 5 forwards rejected promises from async handlers to the error handler.

function notFoundError() {
  const err = new Error('Incident not found');
  err.status = 404;
  return err;
}

export async function createIncident(req, res) {
  const incident = await Incident.create({
    ...req.validated.body,
    status: 'triggered',
    timeline: [{ type: 'created', message: 'Incident created' }],
  });
  res.status(201).json(incident);
}

export async function listIncidents(req, res) {
  const { status, severity, service, environment, q, page, limit } = req.validated.query;

  const filter = {};
  if (status) filter.status = status;
  if (severity) filter.severity = severity;
  if (service) filter.service = service.toLowerCase(); // the model stores service lowercased
  if (environment) filter.environment = environment;
  if (q) filter.title = { $regex: escapeRegex(q), $options: 'i' };

  const [data, total] = await Promise.all([
    Incident.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Incident.countDocuments(filter),
  ]);

  res.json({ data, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
}

export async function getIncident(req, res) {
  const incident = await Incident.findById(req.validated.params.id);
  if (!incident) throw notFoundError();
  res.json(incident);
}

export async function updateIncident(req, res) {
  const incident = await Incident.findById(req.validated.params.id);
  if (!incident) throw notFoundError();

  const previousSeverity = incident.severity;
  incident.set(req.validated.body);

  if (incident.severity !== previousSeverity) {
    incident.timeline.push({ type: 'severity_change', from: previousSeverity, to: incident.severity });
  }

  // save() rather than findByIdAndUpdate so schema validators and hooks run.
  await incident.save();
  res.json(incident);
}

export async function deleteIncident(req, res) {
  const incident = await Incident.findByIdAndDelete(req.validated.params.id);
  if (!incident) throw notFoundError();
  res.status(204).end();
}

// Lifecycle: the transition rules live in the service; handlers only map request to response.

export async function acknowledgeIncident(req, res) {
  res.json(await incidentService.acknowledge(req.validated.params.id, req.validated.body));
}

export async function resolveIncident(req, res) {
  res.json(await incidentService.resolve(req.validated.params.id, req.validated.body));
}

export async function reopenIncident(req, res) {
  res.json(await incidentService.reopen(req.validated.params.id, req.validated.body));
}

export async function addNote(req, res) {
  res.status(201).json(await incidentService.addNote(req.validated.params.id, req.validated.body));
}
