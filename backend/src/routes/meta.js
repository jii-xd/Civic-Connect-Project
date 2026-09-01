/**
 * META routes — CONTRACT.md §4 META section.
 * Taxonomy endpoint + health check.
 */
import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { isConnected } from '../config/database.js';
import * as mlClient from '../services/mlClient.js';
import config from '../config/index.js';

const router = Router();

const cfg = config();

/* ------------------------------------------------- CATEGORY TAXONOMY */
const CATEGORIES = {
  ROAD_DAMAGE: ['POTHOLE', 'CRACKED_ROAD', 'DAMAGED_FOOTPATH', 'ROAD_SUBSIDENCE', 'MISSING_MANHOLE_COVER'],
  GARBAGE: ['OVERFLOWING_BIN', 'UNCOLLECTED_GARBAGE', 'ILLEGAL_DUMPING', 'DEAD_ANIMAL'],
  DRAINAGE: ['BLOCKED_STORMWATER_DRAIN', 'WATERLOGGING', 'BROKEN_DRAIN_COVER'],
  SEWAGE: ['SEWAGE_OVERFLOW', 'SEWAGE_LEAK', 'BLOCKED_SEWER_LINE'],
  WATER_SUPPLY: ['NO_WATER_SUPPLY', 'WATER_LEAK', 'CONTAMINATED_WATER', 'BURST_PIPELINE'],
  STREETLIGHT: ['LIGHT_NOT_WORKING', 'LIGHT_ALWAYS_ON', 'DAMAGED_LIGHT_POLE'],
  ELECTRICITY: ['POWER_OUTAGE', 'HANGING_WIRE', 'TRANSFORMER_ISSUE', 'ELECTRIC_POLE_DAMAGE'],
  TRAFFIC: ['SIGNAL_NOT_WORKING', 'MISSING_SIGNAGE', 'ILLEGAL_PARKING', 'ROAD_OBSTRUCTION'],
  PUBLIC_INFRASTRUCTURE: ['DAMAGED_BUS_SHELTER', 'DAMAGED_PARK', 'BROKEN_PUBLIC_TOILET', 'DAMAGED_BRIDGE'],
  POLLUTION: ['AIR_POLLUTION', 'WATER_POLLUTION', 'NOISE_POLLUTION', 'INDUSTRIAL_WASTE'],
  PUBLIC_TRANSPORT: ['BUS_ISSUE', 'METRO_ISSUE', 'RAILWAY_ISSUE'],
  FOOD_SAFETY: ['UNHYGIENIC_FOOD_STALL', 'ADULTERATION'],
  OTHER: ['OTHER'],
};

const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

const STATUSES = [
  'PROCESSING', 'SUBMITTED', 'ACKNOWLEDGED', 'IN_PROGRESS',
  'RESOLVED', 'CLOSED', 'MERGED', 'FAILED',
];

/* ----------------------------------------------- GET /meta/taxonomy */
router.get('/taxonomy', authenticate, (_req, res) => {
  return res.json({
    success: true,
    data: { categories: CATEGORIES, severities: SEVERITIES, statuses: STATUSES },
  });
});

/* -------------------------------------------------------- GET /health */
/**
 * Health check — mounted at `/health` (outside /api) by server.js.
 */
export async function healthHandler(_req, res) {
  const mongoOk = isConnected();
  const queueOk = true; // memory driver is always "up"
  const mlHealth = await mlClient.healthCheck();

  const allOk = mongoOk;
  return res.status(allOk ? 200 : 503).json({
    success: true,
    data: {
      status: allOk ? 'ok' : 'degraded',
      mongo: mongoOk ? 'connected' : 'disconnected',
      queue: cfg.queueDriver,
      ml: mlHealth,
    },
  });
}

export default router;
