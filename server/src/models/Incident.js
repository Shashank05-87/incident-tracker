import mongoose from 'mongoose';

import Counter from './Counter.js';
import {
  STATUSES,
  OPEN_STATUSES,
  SEVERITIES,
  ENVIRONMENTS,
  TIMELINE_TYPES,
} from '../utils/constants.js';

const INCIDENT_NUMBER_START = 1001;

// `type` is Mongoose's reserved key for declaring a field's type, so the timeline's own `type`
// field must use the explicit { type: String, ... } form.
const timelineEntrySchema = new mongoose.Schema(
  {
    type: { type: String, enum: TIMELINE_TYPES, required: true },
    message: { type: String },
    from: { type: String },
    to: { type: String },
    author: { type: String },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const incidentSchema = new mongoose.Schema(
  {
    incidentNumber: { type: Number, unique: true },
    title: { type: String, required: true, trim: true, minlength: 3, maxlength: 120 },
    description: { type: String, maxlength: 2000 },
    service: { type: String, required: true, trim: true, lowercase: true },
    environment: { type: String, enum: ENVIRONMENTS, default: 'prod' },
    source: { type: String, default: 'manual' },
    severity: { type: String, enum: SEVERITIES, required: true },
    status: { type: String, enum: STATUSES, default: 'triggered' },
    assignee: { type: String },
    fingerprint: { type: String },
    alertCount: { type: Number, default: 1, min: 1 },
    lastAlertAt: { type: Date },
    acknowledgedAt: { type: Date },
    resolvedAt: { type: Date },
    postmortem: {
      summary: { type: String },
      rootCause: { type: String },
    },
    timeline: { type: [timelineEntrySchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform(doc, ret) {
        delete ret._id;
        return ret;
      },
    },
  },
);

incidentSchema.virtual('key').get(function () {
  return `INC-${this.incidentNumber}`;
});

// Assign the human-readable number on first save. Mongoose 9 pre hooks take no next(): throw to fail.
// Only runs through document validation (Model.create / doc.save); bulkWrite and update-with-upsert
// skip it and would leave incidentNumber unset.
incidentSchema.pre('validate', async function () {
  if (!this.isNew || this.incidentNumber != null) return;
  this.incidentNumber = INCIDENT_NUMBER_START - 1 + (await Counter.next('incident'));
});

incidentSchema.index({ status: 1, severity: 1 });
incidentSchema.index({ createdAt: -1 });
// At most one open incident per fingerprint: makes concurrent identical first alerts collapse into one
// incident (the loser gets a duplicate-key error and retries as a dedup). Manual incidents (no
// fingerprint) and resolved incidents are outside the index. $type rather than $exists so a null
// fingerprint is never indexed.
incidentSchema.index(
  { fingerprint: 1 },
  {
    unique: true,
    partialFilterExpression: { fingerprint: { $type: 'string' }, status: { $in: [...OPEN_STATUSES] } },
  },
);

export default mongoose.models.Incident ?? mongoose.model('Incident', incidentSchema);
