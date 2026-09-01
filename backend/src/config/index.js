/**
 * CivicConnect AI — central configuration.
 *
 * Every environment knob from .env.example is read here and exported as a
 * frozen object. Modules import `config` once rather than scattering
 * `process.env.*` calls everywhere.
 */

function requiredEnv(key) {
  const value = process.env[key];
  if (!value) throw new Error(`Missing required environment variable: ${key}`);
  return value;
}

function optionalEnv(key, fallback = '') {
  return process.env[key] || fallback;
}

function intEnv(key, fallback) {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed)) return fallback;
  return parsed;
}

function floatEnv(key, fallback) {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = parseFloat(raw);
  if (Number.isNaN(parsed)) return fallback;
  return parsed;
}

function boolEnv(key, fallback = false) {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  return raw === 'true' || raw === '1';
}

export function loadConfig() {
  return Object.freeze({
    // Core
    nodeEnv: optionalEnv('NODE_ENV', 'development'),
    port: intEnv('PORT', 5000),
    clientUrl: optionalEnv('CLIENT_URL', 'http://localhost:5173'),
    logLevel: optionalEnv('LOG_LEVEL', 'info'),
    isDev: optionalEnv('NODE_ENV', 'development') === 'development',
    isProd: optionalEnv('NODE_ENV', 'development') === 'production',

    // Database
    mongoUri: optionalEnv('MONGO_URI', 'mongodb://localhost:27017/civicconnect'),

    // Auth
    jwtSecret: optionalEnv('JWT_SECRET', 'dev_only_change_me_1a2b3c4d5e6f7g8h9i0j'),
    jwtExpiresIn: optionalEnv('JWT_EXPIRES_IN', '7d'),
    bcryptRounds: intEnv('BCRYPT_ROUNDS', 10),

    // Storage
    storageDriver: optionalEnv('STORAGE_DRIVER', 'local'),
    uploadDir: optionalEnv('UPLOAD_DIR', './uploads'),
    publicUploadBase: optionalEnv('PUBLIC_UPLOAD_BASE', 'http://localhost:5000/uploads'),
    maxImageMb: intEnv('MAX_IMAGE_MB', 8),
    maxAudioMb: intEnv('MAX_AUDIO_MB', 15),

    // MinIO
    minio: Object.freeze({
      endpoint: optionalEnv('MINIO_ENDPOINT', 'localhost'),
      port: intEnv('MINIO_PORT', 9000),
      useSsl: boolEnv('MINIO_USE_SSL', false),
      accessKey: optionalEnv('MINIO_ACCESS_KEY', 'minioadmin'),
      secretKey: optionalEnv('MINIO_SECRET_KEY', 'minioadmin'),
      bucket: optionalEnv('MINIO_BUCKET', 'civicconnect'),
      publicUrl: optionalEnv('MINIO_PUBLIC_URL', 'http://localhost:9000'),
    }),

    // Queue
    queueDriver: optionalEnv('QUEUE_DRIVER', 'memory'),
    redisUrl: optionalEnv('REDIS_URL', 'redis://localhost:6379'),
    pipelineConcurrency: intEnv('PIPELINE_CONCURRENCY', 2),
    pipelineMaxAttempts: intEnv('PIPELINE_MAX_ATTEMPTS', 3),
    socketRedisAdapter: boolEnv('SOCKET_REDIS_ADAPTER', false),

    // ML Service
    mlEnabled: boolEnv('ML_ENABLED', false),
    mlServiceUrl: optionalEnv('ML_SERVICE_URL', 'http://localhost:8000'),
    mlTimeoutMs: intEnv('ML_TIMEOUT_MS', 60000),
    mlBreakerThreshold: intEnv('ML_BREAKER_THRESHOLD', 3),
    mlBreakerResetMs: intEnv('ML_BREAKER_RESET_MS', 60000),

    // Feature flags
    featureTranscription: boolEnv('FEATURE_TRANSCRIPTION', true),
    featureSemantic: boolEnv('FEATURE_SEMANTIC', true),
    featureRerank: boolEnv('FEATURE_RERANK', true),
    featureImageSimilarity: boolEnv('FEATURE_IMAGE_SIMILARITY', true),
    classifierMode: optionalEnv('CLASSIFIER_MODE', 'rules'),

    // Ollama (LLM classifier)
    ollamaUrl: optionalEnv('OLLAMA_URL', 'http://localhost:11434'),
    ollamaModel: optionalEnv('OLLAMA_MODEL', 'llama3.1:8b'),

    // Vector store
    vectorDriver: optionalEnv('VECTOR_DRIVER', 'memory'),
    qdrantUrl: optionalEnv('QDRANT_URL', 'http://localhost:6333'),
    qdrantCollection: optionalEnv('QDRANT_COLLECTION', 'complaints'),

    // Duplicate detection
    dup: Object.freeze({
      geoRadiusM: intEnv('DUP_GEO_RADIUS_M', 100),
      weightReranker: floatEnv('DUP_WEIGHT_RERANKER', 0.45),
      weightHybrid: floatEnv('DUP_WEIGHT_HYBRID', 0.20),
      weightImage: floatEnv('DUP_WEIGHT_IMAGE', 0.20),
      weightLocation: floatEnv('DUP_WEIGHT_LOCATION', 0.15),
      thresholdDuplicate: floatEnv('DUP_THRESHOLD_DUPLICATE', 0.80),
      thresholdPossible: floatEnv('DUP_THRESHOLD_POSSIBLE', 0.55),
      categoryMismatchPenalty: floatEnv('DUP_CATEGORY_MISMATCH_PENALTY', 0.15),
      rrfK: intEnv('DUP_RRF_K', 60),
      topKHybrid: intEnv('DUP_TOP_K_HYBRID', 20),
      topKRerank: intEnv('DUP_TOP_K_RERANK', 5),
    }),

    // Geocoding
    nominatimUrl: optionalEnv('NOMINATIM_URL', 'https://nominatim.openstreetmap.org'),
    nominatimUserAgent: optionalEnv('NOMINATIM_USER_AGENT', 'CivicConnectAI/1.0 (contact: you@example.com)'),
    geocodingEnabled: boolEnv('GEOCODING_ENABLED', true),

    // Rate limiting
    rateLimitWindowMs: intEnv('RATE_LIMIT_WINDOW_MS', 900000),
    rateLimitMax: intEnv('RATE_LIMIT_MAX', 300),
    rateLimitSubmitMax: intEnv('RATE_LIMIT_SUBMIT_MAX', 20),

    // Seed
    seedAdminEmail: optionalEnv('SEED_ADMIN_EMAIL', 'admin@civicconnect.local'),
    seedAdminPassword: optionalEnv('SEED_ADMIN_PASSWORD', 'Admin@12345'),
    seedOfficerPassword: optionalEnv('SEED_OFFICER_PASSWORD', 'Officer@12345'),
    seedCitizenPassword: optionalEnv('SEED_CITIZEN_PASSWORD', 'Citizen@12345'),
  });
}

/** Singleton — created on first import. */
let _config;
export default function config() {
  if (!_config) _config = loadConfig();
  return _config;
}
