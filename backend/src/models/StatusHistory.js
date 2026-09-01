import mongoose from 'mongoose';

const statusHistorySchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
    },
    fromStatus: { type: String, default: null },
    toStatus: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    remark: { type: String, default: '' },
    imageUrl: { type: String, default: '' },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  },
);

statusHistorySchema.index({ complaint: 1, createdAt: 1 });

const StatusHistory = mongoose.model('StatusHistory', statusHistorySchema);
export default StatusHistory;
