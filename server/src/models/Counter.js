import mongoose from 'mongoose';

// Named sequences (MongoDB has no auto-increment). One document per sequence, e.g. { _id: 'incident', seq: 42 }.
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  },
  { versionKey: false },
);

/**
 * Atomically increment the named sequence and return its new value (1 on first use).
 * A single findOneAndUpdate with upsert, so concurrent callers never receive the same number.
 */
counterSchema.statics.next = async function next(name) {
  const counter = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return counter.seq;
};

export default mongoose.models.Counter ?? mongoose.model('Counter', counterSchema);
