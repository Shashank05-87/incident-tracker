// Test database helper: an in-memory MongoDB per test file. Not named *.test.js, so `node --test`
// doesn't run it on its own.
process.env.NODE_ENV = 'test';

import { before, after, afterEach } from 'node:test';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

export function setupTestDb() {
  let mongod;

  before(async () => {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
  });

  // Clear every collection, counters included, so incident numbers restart at INC-1001.
  afterEach(async () => {
    const collections = Object.values(mongoose.connection.collections);
    await Promise.all(collections.map((c) => c.deleteMany({})));
  });

  after(async () => {
    await mongoose.disconnect();
    await mongod?.stop();
  });
}
