/**
 * AI processing pipeline — 6 stages per CONTRACT.md §5.
 *
 * Stages: transcription → classification → embedding → duplicate → routing → persist
 *
 * Each stage emits `complaint:progress` via Socket.IO. On completion the
 * complaint transitions to SUBMITTED (or MERGED if duplicate). On failure it
 * transitions to FAILED.
 */
import Complaint from '../models/Complaint.js';
import Department from '../models/Department.js';
import StatusHistory from '../models/StatusHistory.js';
import Notification from '../models/Notification.js';
import config from '../config/index.js';
import * as mlClient from '../services/mlClient.js';
import { classifyComplaint } from '../services/classifier.js';
import * as vectorStore from '../services/vectorStore.js';
import { scoreDuplicates } from '../services/duplicateScorer.js';
import { reverseGeocode } from '../services/geocoder.js';
import { uploadFile } from '../services/storage.js';
import { registerWorker } from './queueManager.js';

const cfg = config();

const STAGES = ['transcription', 'classification', 'embedding', 'duplicate', 'routing', 'persist'];

/** Socket.IO instance — set by server.js after boot. */
let io = null;
export function setIO(socketIO) { io = socketIO; }

function emit(room, event, payload) {
  if (io) io.to(room).emit(event, payload);
}

function emitProgress(complaintId, room, stage, status, data, startedAt) {
  const stageIndex = STAGES.indexOf(stage);
  emit(room, 'complaint:progress', {
    complaintId,
    stage,
    stageIndex,
    totalStages: STAGES.length,
    status,
    data: data || undefined,
    ms: Math.round(Date.now() - startedAt),
  });
}

/* ---------------------------------------------------------------- pipeline */

async function runPipeline(jobData) {
  const { complaintId } = jobData;
  const room = `complaint:${complaintId}`;
  const userRoom = jobData.userId ? `user:${jobData.userId}` : null;

  const complaint = await Complaint.findById(complaintId);
  if (!complaint) {
    console.error(`[pipeline] Complaint ${complaintId} not found`);
    return;
  }

  const started = Date.now();

  try {
    /* ---- Stage 1: Transcription ---- */
    emitProgress(complaintId, room, 'transcription', 'running', null, started);
    if (complaint.audioUrl && cfg.mlEnabled && cfg.featureTranscription) {
      // Audio was stored; the URL is in complaint.audioUrl
      // For the pipeline, the audio buffer was passed in jobData if memory driver
      const result = jobData.audioBuffer
        ? await mlClient.transcribe(Buffer.from(jobData.audioBuffer), 'audio.webm', 'audio/webm')
        : null;
      if (result?.text) {
        complaint.transcript = result.text;
      }
    }
    emitProgress(complaintId, room, 'transcription', 'done', null, started);

    /* ---- Stage 2: Classification ---- */
    emitProgress(complaintId, room, 'classification', 'running', null, started);
    const fullText = `${complaint.title} ${complaint.description} ${complaint.transcript || ''}`.trim();
    const classification = await classifyComplaint(fullText);
    complaint.classification = {
      state: 'DONE',
      category: classification.category,
      subcategory: classification.subcategory,
      severity: classification.severity,
      urgency: classification.urgency,
      confidence: classification.confidence,
      model: classification.model,
      labels: classification.labels || [],
    };
    emitProgress(complaintId, room, 'classification', 'done', { category: classification.category, severity: classification.severity }, started);

    /* ---- Stage 3: Embedding ---- */
    emitProgress(complaintId, room, 'embedding', 'running', null, started);
    if (cfg.mlEnabled && cfg.featureSemantic) {
      const result = await mlClient.embed([fullText]);
      if (result?.embeddings?.[0]) {
        complaint.embedding = result.embeddings[0];
        await vectorStore.upsert(String(complaintId), result.embeddings[0], {
          category: classification.category,
          status: 'PROCESSING',
        });
      }
    }
    emitProgress(complaintId, room, 'embedding', 'done', null, started);

    /* ---- Stage 4: Duplicate detection ---- */
    emitProgress(complaintId, room, 'duplicate', 'running', null, started);
    const coords = complaint.location?.coordinates;
    const dupResult = await scoreDuplicates({
      title: complaint.title,
      description: complaint.description,
      latitude: coords?.[1],
      longitude: coords?.[0],
      category: classification.category,
      embedding: complaint.embedding,
    });

    complaint.duplicateBand = dupResult.band;
    complaint.duplicateScore = dupResult.finalScore;

    if (dupResult.band === 'DUPLICATE' && !complaint.forceCreate) {
      complaint.status = 'MERGED';
      complaint.duplicateOf = dupResult.candidates[0]?.complaintId || null;
      await complaint.save();
      emitProgress(complaintId, room, 'duplicate', 'done', { band: 'DUPLICATE' }, started);
      emit(room, 'complaint:duplicateFound', {
        complaintId,
        band: dupResult.band,
        finalScore: dupResult.finalScore,
        candidates: dupResult.candidates,
      });
      return; // Pipeline stops — complaint is MERGED.
    }

    if (dupResult.band === 'POSSIBLE') {
      emit(room, 'complaint:duplicateFound', {
        complaintId,
        band: dupResult.band,
        finalScore: dupResult.finalScore,
        candidates: dupResult.candidates,
      });
    }
    emitProgress(complaintId, room, 'duplicate', 'done', { band: dupResult.band }, started);

    /* ---- Stage 5: Routing ---- */
    emitProgress(complaintId, room, 'routing', 'running', null, started);
    const department = await routeToDepartment(classification.category);
    complaint.department = department._id;
    complaint.routing = {
      department: department._id,
      reason: `Matched category ${classification.category} to ${department.code}`,
      confidence: classification.confidence,
      rule: 'category-map',
    };
    emitProgress(complaintId, room, 'routing', 'done', { department: department.code }, started);

    /* ---- Stage 6: Persist ---- */
    emitProgress(complaintId, room, 'persist', 'running', null, started);

    // Reverse-geocode if no address
    if (!complaint.address && coords) {
      complaint.address = await reverseGeocode(coords[1], coords[0]);
    }

    complaint.status = 'SUBMITTED';
    await complaint.save();

    // Create initial status history entry
    await StatusHistory.create({
      complaint: complaintId,
      fromStatus: 'PROCESSING',
      toStatus: 'SUBMITTED',
      changedBy: complaint.reporter,
      remark: 'Processed by AI pipeline',
    });

    emitProgress(complaintId, room, 'persist', 'done', null, started);

    // Notify
    emit(room, 'complaint:submitted', { complaint: complaint.toJSON() });
    if (userRoom) {
      emit(userRoom, 'complaint:created', { complaint: complaint.toJSON() });
    }

    // Department room notification
    if (department) {
      emit(`department:${department._id}`, 'complaint:created', {
        complaint: complaint.toJSON(),
      });
    }

    // Create notification for reporter
    const notification = await Notification.create({
      user: complaint.reporter,
      type: 'complaint:submitted',
      title: 'Report filed successfully',
      body: `Your report "${complaint.title}" has been processed and filed.`,
      complaint: complaintId,
    });
    if (userRoom) {
      const unreadCount = await Notification.countDocuments({ user: complaint.reporter, read: false });
      emit(userRoom, 'notification:new', { notification: notification.toJSON(), unreadCount });
    }

    console.log(`[pipeline] Complaint ${complaintId} processed in ${Date.now() - started}ms → SUBMITTED`);
  } catch (err) {
    console.error(`[pipeline] Complaint ${complaintId} FAILED:`, err);
    complaint.status = 'FAILED';
    complaint.classification = { ...complaint.classification?.toObject?.() || {}, state: 'FAILED' };
    await complaint.save().catch(() => {});
    emit(room, 'complaint:failed', {
      complaintId,
      stage: 'unknown',
      message: err.message,
    });
  }
}

/* ---------------------------------------------------------------- routing map */

/** Category → department code mapping from CONTRACT.md §2-3. */
const CATEGORY_DEPT_MAP = {
  ROAD_DAMAGE: 'GCC_WORKS',
  GARBAGE: 'GCC_GENERAL',
  DRAINAGE: 'GCC_SWD',
  SEWAGE: 'CMWSSB',
  WATER_SUPPLY: 'CMWSSB',
  STREETLIGHT: 'GCC_ELECTRICAL',
  ELECTRICITY: 'TANGEDCO',
  TRAFFIC: 'GCTP',
  PUBLIC_INFRASTRUCTURE: 'GCC_GENERAL',
  POLLUTION: 'TNPCB',
  PUBLIC_TRANSPORT: 'MTC',
  FOOD_SAFETY: 'TN_FOOD_SAFETY',
  OTHER: 'GCC_GENERAL',
};

async function routeToDepartment(category) {
  const code = CATEGORY_DEPT_MAP[category] || 'GCC_GENERAL';
  let dept = await Department.findOne({ code, active: true });
  if (!dept) {
    dept = await Department.findOne({ code: 'GCC_GENERAL' });
  }
  if (!dept) {
    // Last resort: create the fallback department
    dept = await Department.create({
      name: 'Greater Chennai Corporation - General',
      code: 'GCC_GENERAL',
      supportedCategories: ['OTHER'],
    });
  }
  return dept;
}

/* ---------------------------------------------------------------- init */

export function initPipeline() {
  registerWorker('process-complaint', runPipeline);
  console.log('[pipeline] Worker registered');
}
