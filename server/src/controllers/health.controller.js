import mongoose from 'mongoose';

const CONNECTION_STATES = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getHealth(req, res) {
  res.json({
    status: 'ok',
    db: CONNECTION_STATES[mongoose.connection.readyState] || 'unknown',
  });
}
