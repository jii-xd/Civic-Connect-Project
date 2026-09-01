import mongoose from 'mongoose';

const upvoteSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
    },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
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

/* Unique compound: one upvote per user per complaint. */
upvoteSchema.index({ complaint: 1, user: 1 }, { unique: true });

const Upvote = mongoose.model('Upvote', upvoteSchema);
export default Upvote;
