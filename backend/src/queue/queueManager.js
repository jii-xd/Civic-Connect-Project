/**
 * Queue abstraction — memory (dev) or BullMQ (production).
 *
 * The memory driver runs jobs in-process with concurrency support.
 * BullMQ requires a running Redis/Valkey instance.
 */
import config from '../config/index.js';

const cfg = config();
const handlers = new Map();
let bullQueue = null;
let bullWorker = null;

/* ---------------------------------------------------------------- memory driver */

let concurrency = 0;
const pending = [];

async function runMemoryJob(name, data) {
  const handler = handlers.get(name);
  if (!handler) {
    console.error(`[queue] No handler registered for "${name}"`);
    return;
  }
  try {
    await handler(data);
  } catch (err) {
    console.error(`[queue] Job "${name}" failed:`, err.message);
  }
}

function drainPending() {
  while (pending.length > 0 && concurrency < cfg.pipelineConcurrency) {
    const { name, data } = pending.shift();
    concurrency++;
    runMemoryJob(name, data).finally(() => {
      concurrency--;
      drainPending();
    });
  }
}

const memoryDriver = {
  async addJob(name, data) {
    pending.push({ name, data });
    drainPending();
  },

  registerWorker(name, handler) {
    handlers.set(name, handler);
  },

  async close() {
    handlers.clear();
    pending.length = 0;
  },
};

/* ---------------------------------------------------------------- bullmq driver */

async function ensureBull() {
  if (bullQueue) return;
  const { Queue, Worker } = await import('bullmq');
  const { default: IORedis } = await import('ioredis');
  const connection = new IORedis(cfg.redisUrl, { maxRetriesPerRequest: null });

  bullQueue = new Queue('civicconnect', { connection });

  bullWorker = new Worker(
    'civicconnect',
    async (job) => {
      const handler = handlers.get(job.name);
      if (!handler) {
        console.error(`[queue] No handler for job "${job.name}"`);
        return;
      }
      await handler(job.data);
    },
    {
      connection,
      concurrency: cfg.pipelineConcurrency,
    },
  );

  bullWorker.on('failed', (job, err) => {
    console.error(`[queue] BullMQ job ${job?.id} (${job?.name}) failed:`, err.message);
  });

  bullWorker.on('completed', (job) => {
    console.log(`[queue] BullMQ job ${job.id} (${job.name}) completed`);
  });
}

const bullDriver = {
  async addJob(name, data) {
    await ensureBull();
    await bullQueue.add(name, data, {
      attempts: cfg.pipelineMaxAttempts,
      backoff: { type: 'exponential', delay: 2000 },
      removeOnComplete: 100,
      removeOnFail: 200,
    });
  },

  registerWorker(name, handler) {
    handlers.set(name, handler);
  },

  async close() {
    if (bullWorker) await bullWorker.close();
    if (bullQueue) await bullQueue.close();
  },
};

/* ---------------------------------------------------------------- public API */

function getDriver() {
  return cfg.queueDriver === 'bullmq' ? bullDriver : memoryDriver;
}

export function addJob(name, data) {
  return getDriver().addJob(name, data);
}

export function registerWorker(name, handler) {
  getDriver().registerWorker(name, handler);
}

export async function initQueue() {
  if (cfg.queueDriver === 'bullmq') {
    await ensureBull();
  }
  console.log(`[queue] Initialized (driver=${cfg.queueDriver})`);
}

export function closeQueue() {
  return getDriver().close();
}
