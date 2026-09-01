/**
 * Duplicate scoring engine — CONTRACT.md §7.
 *
 * finalScore = wR*reranker + wH*hybrid + wI*image + wL*location
 * (weights renormalized over available signals only)
 *
 * Bands:  >= 0.80 → DUPLICATE,  0.55–0.80 → POSSIBLE,  < 0.55 → NEW
 */
import config from '../config/index.js';
import Complaint from '../models/Complaint.js';
import * as mlClient from './mlClient.js';
import * as vectorStore from './vectorStore.js';

const cfg = config();

/**
 * Score a new complaint against existing nearby ones.
 *
 * @param {object} newComplaint  { title, description, latitude, longitude, category, embedding?, imageEmbedding? }
 * @returns {{ band: string, finalScore: number, candidates: object[] }}
 */
export async function scoreDuplicates(newComplaint) {
  const { latitude, longitude, category } = newComplaint;
  const text = `${newComplaint.title} ${newComplaint.description}`;
  const d = cfg.dup;

  // 1) Find geo-nearby complaints (hard gate: within DUP_GEO_RADIUS_M)
  const candidates = await Complaint.find({
    status: { $nin: ['PROCESSING', 'FAILED', 'MERGED'] },
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [longitude, latitude] },
        $maxDistance: d.geoRadiusM,
      },
    },
  })
    .select('title description location classification.category imageUrl embedding')
    .limit(d.topKHybrid)
    .lean();

  if (candidates.length === 0) {
    return { band: 'NEW', finalScore: 0, candidates: [] };
  }

  // 2) Compute component scores for each candidate
  const scored = [];

  // Reranker scores (batch)
  let rerankerScores = null;
  if (cfg.mlEnabled && cfg.featureRerank) {
    const docs = candidates.map((c) => `${c.title} ${c.description}`);
    const result = await mlClient.rerank(text, docs);
    if (result?.scores) rerankerScores = result.scores;
  }

  // Hybrid BM25 + semantic
  let hybridScores = null;
  if (newComplaint.embedding) {
    hybridScores = candidates.map((c) => {
      if (!c.embedding?.length) return 0;
      return cosineSimilarity(newComplaint.embedding, c.embedding);
    });
  }

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    const coords = c.location?.coordinates;
    const distanceM = coords
      ? haversine(latitude, longitude, coords[1], coords[0])
      : d.geoRadiusM;

    const components = {};
    const weights = {};

    // Reranker
    if (rerankerScores?.[i] != null) {
      components.reranker = rerankerScores[i];
      weights.reranker = d.weightReranker;
    }

    // Hybrid (semantic)
    if (hybridScores?.[i] != null) {
      components.hybrid = hybridScores[i];
      weights.hybrid = d.weightHybrid;
    }

    // Image similarity (placeholder — would need imageEmbedding from both)
    // components.image = ...; weights.image = d.weightImage;

    // Location score
    components.location = Math.max(0, Math.min(1, 1 - distanceM / d.geoRadiusM));
    weights.location = d.weightLocation;

    // Renormalize weights over available signals
    const totalWeight = Object.values(weights).reduce((s, w) => s + w, 0);
    let finalScore = 0;
    if (totalWeight > 0) {
      for (const key of Object.keys(weights)) {
        finalScore += (weights[key] / totalWeight) * (components[key] || 0);
      }
    }

    // Category mismatch penalty
    const candidateCategory = c.classification?.category || 'OTHER';
    if (category && candidateCategory !== category) {
      finalScore = Math.max(0, finalScore - d.categoryMismatchPenalty);
    }

    scored.push({
      complaintId: c._id,
      title: c.title,
      description: c.description?.slice(0, 200),
      distanceMeters: Math.round(distanceM),
      finalScore: Math.round(finalScore * 1000) / 1000,
      components,
      category: candidateCategory,
    });
  }

  // Sort by score descending
  scored.sort((a, b) => b.finalScore - a.finalScore);
  const top = scored[0];
  const band =
    top.finalScore >= d.thresholdDuplicate ? 'DUPLICATE' :
    top.finalScore >= d.thresholdPossible ? 'POSSIBLE' : 'NEW';

  return {
    band,
    finalScore: top.finalScore,
    candidates: scored.slice(0, d.topKRerank),
  };
}

/* ---------------------------------------------------------------- helpers */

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

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
