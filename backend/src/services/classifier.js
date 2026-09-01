/**
 * Rule-based classifier — CONTRACT.md category taxonomy.
 *
 * When ML is disabled (or the zero-shot call fails), this keyword matcher
 * assigns category, subcategory, severity, and urgency based on text content.
 */
import config from '../config/index.js';
import * as mlClient from './mlClient.js';

const cfg = config();

/* ---------------------------------------------------------------- taxonomy */

const CATEGORY_KEYWORDS = {
  ROAD_DAMAGE: {
    keywords: ['pothole', 'road damage', 'cracked road', 'footpath', 'subsidence', 'manhole', 'road broken', 'road crack'],
    subcategories: {
      POTHOLE: ['pothole', 'pot hole'],
      CRACKED_ROAD: ['crack', 'cracked road'],
      DAMAGED_FOOTPATH: ['footpath', 'sidewalk', 'pavement'],
      ROAD_SUBSIDENCE: ['subsidence', 'sinking', 'cave in'],
      MISSING_MANHOLE_COVER: ['manhole', 'man hole'],
    },
  },
  GARBAGE: {
    keywords: ['garbage', 'trash', 'waste', 'bin', 'dump', 'rubbish', 'litter', 'dead animal'],
    subcategories: {
      OVERFLOWING_BIN: ['overflow', 'overflowing bin', 'full bin'],
      UNCOLLECTED_GARBAGE: ['uncollected', 'not collected', 'garbage pile'],
      ILLEGAL_DUMPING: ['illegal dump', 'dumping', 'open dump'],
      DEAD_ANIMAL: ['dead animal', 'animal carcass', 'dead dog', 'dead cat'],
    },
  },
  DRAINAGE: {
    keywords: ['drain', 'drainage', 'stormwater', 'waterlog', 'flood', 'water stagnant'],
    subcategories: {
      BLOCKED_STORMWATER_DRAIN: ['blocked drain', 'clogged drain', 'stormwater'],
      WATERLOGGING: ['waterlog', 'flood', 'water stagnant', 'standing water'],
      BROKEN_DRAIN_COVER: ['drain cover', 'broken drain'],
    },
  },
  SEWAGE: {
    keywords: ['sewage', 'sewer', 'sewerage', 'septic'],
    subcategories: {
      SEWAGE_OVERFLOW: ['sewage overflow', 'sewage spill'],
      SEWAGE_LEAK: ['sewage leak', 'sewer leak'],
      BLOCKED_SEWER_LINE: ['blocked sewer', 'clogged sewer'],
    },
  },
  WATER_SUPPLY: {
    keywords: ['water supply', 'no water', 'water leak', 'water pipe', 'pipeline', 'contaminated water', 'tap water', 'water not coming'],
    subcategories: {
      NO_WATER_SUPPLY: ['no water', 'water not coming', 'water supply issue'],
      WATER_LEAK: ['water leak', 'leaking pipe', 'pipe burst'],
      CONTAMINATED_WATER: ['contaminated', 'dirty water', 'brown water', 'smell water'],
      BURST_PIPELINE: ['burst pipe', 'pipeline burst', 'pipe broken'],
    },
  },
  STREETLIGHT: {
    keywords: ['streetlight', 'street light', 'lamp post', 'light pole', 'lamp not working'],
    subcategories: {
      LIGHT_NOT_WORKING: ['not working', 'not functioning', 'dark street'],
      LIGHT_ALWAYS_ON: ['always on', 'daytime', 'on during day'],
      DAMAGED_LIGHT_POLE: ['damaged pole', 'broken pole', 'fallen pole'],
    },
  },
  ELECTRICITY: {
    keywords: ['electricity', 'power', 'electric', 'transformer', 'wire', 'current'],
    subcategories: {
      POWER_OUTAGE: ['power outage', 'power cut', 'no power', 'no electricity', 'blackout'],
      HANGING_WIRE: ['hanging wire', 'loose wire', 'dangling wire', 'exposed wire'],
      TRANSFORMER_ISSUE: ['transformer', 'transformer fire', 'transformer burst'],
      ELECTRIC_POLE_DAMAGE: ['electric pole', 'pole damage', 'pole fallen'],
    },
  },
  TRAFFIC: {
    keywords: ['traffic', 'signal', 'signage', 'parking', 'obstruction', 'road block'],
    subcategories: {
      SIGNAL_NOT_WORKING: ['signal not working', 'traffic light', 'signal down'],
      MISSING_SIGNAGE: ['sign missing', 'no sign', 'signage'],
      ILLEGAL_PARKING: ['illegal parking', 'wrong parking', 'no parking zone'],
      ROAD_OBSTRUCTION: ['obstruction', 'road block', 'road blocked'],
    },
  },
  PUBLIC_INFRASTRUCTURE: {
    keywords: ['bus shelter', 'park damage', 'public toilet', 'bridge', 'bench', 'playground'],
    subcategories: {
      DAMAGED_BUS_SHELTER: ['bus shelter', 'bus stop'],
      DAMAGED_PARK: ['park', 'playground', 'garden'],
      BROKEN_PUBLIC_TOILET: ['toilet', 'restroom', 'lavatory'],
      DAMAGED_BRIDGE: ['bridge', 'flyover', 'overpass'],
    },
  },
  POLLUTION: {
    keywords: ['pollution', 'air quality', 'noise', 'industrial waste', 'smoke', 'emission'],
    subcategories: {
      AIR_POLLUTION: ['air pollution', 'smoke', 'emission', 'air quality'],
      WATER_POLLUTION: ['water pollution', 'polluted water', 'chemical water'],
      NOISE_POLLUTION: ['noise', 'loud', 'noise pollution'],
      INDUSTRIAL_WASTE: ['industrial waste', 'factory waste', 'chemical waste'],
    },
  },
  PUBLIC_TRANSPORT: {
    keywords: ['bus', 'metro', 'train', 'railway', 'transport'],
    subcategories: {
      BUS_ISSUE: ['bus', 'mtc'],
      METRO_ISSUE: ['metro', 'cmrl'],
      RAILWAY_ISSUE: ['train', 'railway', 'rail'],
    },
  },
  FOOD_SAFETY: {
    keywords: ['food', 'hygiene', 'adulteration', 'food stall', 'restaurant'],
    subcategories: {
      UNHYGIENIC_FOOD_STALL: ['unhygienic', 'dirty food', 'food stall'],
      ADULTERATION: ['adulteration', 'adulterated'],
    },
  },
};

/* ---------------------------------------------------------------- severity */

const CRITICAL_KEYWORDS = [
  'danger', 'dangerous', 'emergency', 'life threatening', 'electrocution',
  'collapse', 'fatal', 'death', 'fire', 'explosion', 'burst',
  'hanging wire', 'exposed wire', 'child fell', 'accident',
];
const HIGH_KEYWORDS = [
  'urgent', 'severe', 'major', 'critical', 'broken', 'burst',
  'overflow', 'flood', 'no water', 'no power', 'blackout',
  'contaminated', 'injured',
];
const MEDIUM_KEYWORDS = [
  'damaged', 'not working', 'blocked', 'leak', 'crack',
  'missing', 'illegal',
];

/* ---------------------------------------------------------------- engine */

function matchCategory(text) {
  const lower = text.toLowerCase();
  let bestCategory = 'OTHER';
  let bestScore = 0;
  let bestSubcategory = 'OTHER';

  for (const [category, { keywords, subcategories }] of Object.entries(CATEGORY_KEYWORDS)) {
    let score = 0;
    for (const kw of keywords) {
      if (lower.includes(kw)) score++;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = category;
      // Find subcategory
      bestSubcategory = category;
      for (const [sub, subKws] of Object.entries(subcategories)) {
        if (subKws.some((kw) => lower.includes(kw))) {
          bestSubcategory = sub;
          break;
        }
      }
    }
  }

  return { category: bestCategory, subcategory: bestSubcategory };
}

function matchSeverity(text) {
  const lower = text.toLowerCase();
  if (CRITICAL_KEYWORDS.some((kw) => lower.includes(kw))) return 'CRITICAL';
  if (HIGH_KEYWORDS.some((kw) => lower.includes(kw))) return 'HIGH';
  if (MEDIUM_KEYWORDS.some((kw) => lower.includes(kw))) return 'MEDIUM';
  return 'LOW';
}

/**
 * Classify a complaint's text into category, subcategory, severity, urgency.
 *
 * @param {string} text  title + description concatenated
 * @returns {Promise<{category, subcategory, severity, urgency, confidence, model, labels}>}
 */
export async function classifyComplaint(text) {
  // Try zero-shot via ML service first
  if (cfg.classifierMode === 'zeroshot' && cfg.mlEnabled) {
    const categories = Object.keys(CATEGORY_KEYWORDS);
    const result = await mlClient.classify(text, categories);
    if (result?.labels?.length) {
      const topLabel = result.labels[0];
      const category = topLabel.label;
      const { subcategory } = matchCategory(text); // sub from keywords
      return {
        category,
        subcategory,
        severity: matchSeverity(text),
        urgency: matchSeverity(text),
        confidence: topLabel.score,
        model: result.model || 'zeroshot',
        labels: result.labels,
      };
    }
  }

  // Fallback: rule-based
  const { category, subcategory } = matchCategory(text);
  const severity = matchSeverity(text);

  return {
    category,
    subcategory,
    severity,
    urgency: severity,
    confidence: null,
    model: 'rules',
    labels: [],
  };
}
