/**
 * Vector store abstraction — in-memory or Qdrant.
 *
 * The memory driver is zero-dependency and good for dev/small-scale. Qdrant
 * is recommended for production.
 */
import config from '../config/index.js';

const cfg = config();

/* ---------------------------------------------------------------- cosine */

function cosineSimilarity(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

/* ---------------------------------------------------------------- memory driver */

const store = new Map(); // id → { embedding, metadata }

const memoryDriver = {
  async upsert(id, embedding, metadata = {}) {
    store.set(String(id), { embedding, metadata });
  },

  async search(queryEmbedding, { topK = 10, filter } = {}) {
    const results = [];
    for (const [id, entry] of store) {
      if (filter && !filterMatch(entry.metadata, filter)) continue;
      const score = cosineSimilarity(queryEmbedding, entry.embedding);
      results.push({ id, score, metadata: entry.metadata });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, topK);
  },

  async delete(id) {
    store.delete(String(id));
  },

  async count() {
    return store.size;
  },
};

function filterMatch(metadata, filter) {
  for (const [key, value] of Object.entries(filter)) {
    if (metadata[key] !== value) return false;
  }
  return true;
}

/* ---------------------------------------------------------------- qdrant driver */

const qdrantDriver = {
  async upsert(id, embedding, metadata = {}) {
    try {
      await fetch(`${cfg.qdrantUrl}/collections/${cfg.qdrantCollection}/points`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          points: [{ id: String(id), vector: embedding, payload: metadata }],
        }),
      });
    } catch (err) {
      console.error('[vector] Qdrant upsert failed:', err.message);
    }
  },

  async search(queryEmbedding, { topK = 10, filter } = {}) {
    try {
      const body = { vector: queryEmbedding, limit: topK, with_payload: true };
      if (filter) {
        body.filter = {
          must: Object.entries(filter).map(([key, value]) => ({
            key, match: { value },
          })),
        };
      }
      const resp = await fetch(
        `${cfg.qdrantUrl}/collections/${cfg.qdrantCollection}/points/search`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      if (!resp.ok) return [];
      const data = await resp.json();
      return (data.result || []).map((r) => ({
        id: r.id,
        score: r.score,
        metadata: r.payload || {},
      }));
    } catch (err) {
      console.error('[vector] Qdrant search failed:', err.message);
      return [];
    }
  },

  async delete(id) {
    try {
      await fetch(`${cfg.qdrantUrl}/collections/${cfg.qdrantCollection}/points/delete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: [String(id)] }),
      });
    } catch (err) {
      console.error('[vector] Qdrant delete failed:', err.message);
    }
  },

  async count() {
    try {
      const resp = await fetch(`${cfg.qdrantUrl}/collections/${cfg.qdrantCollection}`);
      if (!resp.ok) return 0;
      const data = await resp.json();
      return data.result?.points_count || 0;
    } catch {
      return 0;
    }
  },
};

/* ---------------------------------------------------------------- public API */

function getDriver() {
  return cfg.vectorDriver === 'qdrant' ? qdrantDriver : memoryDriver;
}

export function upsert(id, embedding, metadata) {
  return getDriver().upsert(id, embedding, metadata);
}

export function search(queryEmbedding, options) {
  return getDriver().search(queryEmbedding, options);
}

export function deleteVector(id) {
  return getDriver().delete(id);
}

export function count() {
  return getDriver().count();
}
