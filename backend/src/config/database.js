import mongoose from 'mongoose';
import config from './index.js';

const MAX_RETRIES = 5;
const RETRY_DELAY_MS = 3000;

/**
 * Connect to MongoDB with retry logic.
 * Mongoose buffers commands by default, so the app can start accepting
 * requests before the connection is fully established.
 */
export async function connectDatabase() {
  const cfg = config();
  const uri = cfg.mongoUri;

  mongoose.connection.on('connected', () => {
    console.log(`[db] Connected to MongoDB`);
  });

  mongoose.connection.on('error', (err) => {
    console.error(`[db] MongoDB connection error:`, err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn(`[db] MongoDB disconnected`);
  });

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      await mongoose.connect(uri, {
        // Mongoose 8 defaults are good; we only override what matters.
        serverSelectionTimeoutMS: 5000,
        heartbeatFrequencyMS: 10000,
      });
      return;
    } catch (err) {
      console.error(`[db] Connection attempt ${attempt}/${MAX_RETRIES} failed: ${err.message}`);
      if (attempt === MAX_RETRIES) {
        throw new Error(`Could not connect to MongoDB after ${MAX_RETRIES} attempts`);
      }
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
    }
  }
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

export function isConnected() {
  return mongoose.connection.readyState === 1;
}
