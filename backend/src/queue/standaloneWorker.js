/**
 * Standalone BullMQ worker process.
 *
 * Usage:  node src/queue/standaloneWorker.js
 *
 * Runs the same pipeline handler but in its own process — useful for
 * horizontal scaling without duplicating the HTTP server.
 */
import 'dotenv/config';
import { connectDatabase } from '../config/database.js';
import { initPipeline } from './pipeline.js';
import { initQueue } from './queueManager.js';

async function main() {
  console.log('[worker] Standalone pipeline worker starting...');
  await connectDatabase();
  initPipeline();
  await initQueue();
  console.log('[worker] Ready — listening for jobs');
}

main().catch((err) => {
  console.error('[worker] Fatal:', err);
  process.exit(1);
});
