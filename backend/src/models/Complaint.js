import mongoose from 'mongoose';

const STATUSES = [
  'PROCESSING', 'SUBMITTED', 'ACKNOWLEDGED', 'IN_PROGRESS',
  'RESOLVED', 'CLOSED', 'MERGED', 'FAILED',
];
const SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const URGENCIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const CLASSIFICATION_STATES = ['PENDING', 'DONE', 'FAILED'];
const DUPLICATE_BANDS = ['DUPLICATE', 'POSSIBLE', 'NEW'];

const classificationSchema = new mongoose.Schema(
  {
    state: { type: String, enum: CLASSIFICATION_STATES, default: 'PENDING' },
    category: { type: String, default: 'OTHER' },
    subcategory: { type: String, default: '' },
    severity: { type: String, enum: SEVERITIES, default: 'MEDIUM' },
    urgency: { type: String, enum: URGENCIES, default: 'MEDIUM' },
    confidence: { type: Number, default: null },
    model: { type: String, default: '' },
    labels: [{ label: String, score: Number }],
  },
  { _id: false },
);

const routingSchema = new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    reason: { type: String, default: '' },
    confidence: { type: Number, default: null },
    rule: { type: String, default: '' },
  },
  { _id: false },
);

const complaintSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 300 },
    description: { type: String, required: true, trim: true, maxlength: 5000 },
    status: { type: String, enum: STATUSES, default: 'PROCESSING' },

    /* GeoJSON Point — enables $nearSphere and 2dsphere queries. */
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    address: { type: String, default: '' },

    /* Media */
    imageUrl: { type: String, default: '' },
    audioUrl: { type: String, default: '' },
    transcript: { type: String, default: '' },

    /* AI classification */
    classification: { type: classificationSchema, default: () => ({}) },

    /* Department assignment */
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    routing: { type: routingSchema, default: () => ({}) },

    /* Reporter */
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    /* Community */
    supportCount: { type: Number, default: 0, min: 0 },
    commentCount: { type: Number, default: 0, min: 0 },

    /* Embedding vector (stored in Mongo for portability; vector search done externally) */
    embedding: { type: [Number], default: [], select: false },

    /* Duplicate detection */
    duplicateOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    duplicateBand: { type: String, enum: DUPLICATE_BANDS, default: null },
    duplicateScore: { type: Number, default: null },

    /* Idempotency */
    idempotencyKey: { type: String, default: null },
    forceCreate: { type: Boolean, default: false },

    /* Resolution */
    resolvedAt: { type: Date, default: null },
    resolutionImages: [String],
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        delete ret.embedding; // never send the raw vector to clients
        return ret;
      },
    },
  },
);

/* ---------------------------------------------------------------- indexes */
complaintSchema.index({ location: '2dsphere' });
complaintSchema.index({ status: 1, department: 1 });
complaintSchema.index({ reporter: 1, createdAt: -1 });
complaintSchema.index({ department: 1, createdAt: -1 });
complaintSchema.index({ createdAt: -1 });
complaintSchema.index({ idempotencyKey: 1 }, { sparse: true });
complaintSchema.index(
  { title: 'text', description: 'text' },
  { weights: { title: 3, description: 1 }, name: 'complaint_text' },
);

const Complaint = mongoose.model('Complaint', complaintSchema);
export default Complaint;
export { STATUSES, SEVERITIES, URGENCIES, CLASSIFICATION_STATES, DUPLICATE_BANDS };
