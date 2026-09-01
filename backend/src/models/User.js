import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../config/index.js';

const ROLES = ['CITIZEN', 'OFFICER', 'ADMIN'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 255,
    },
    password: { type: String, required: true, minlength: 6, select: false },
    phone: { type: String, trim: true, maxlength: 20, default: '' },
    role: { type: String, enum: ROLES, default: 'CITIZEN' },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    active: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id;
        delete ret._id;
        delete ret.__v;
        delete ret.password;
        return ret;
      },
    },
  },
);

/* ---------------------------------------------------------------- indexes */
userSchema.index({ role: 1 });
userSchema.index({ department: 1 });

/* ------------------------------------------------------------ pre-save */
userSchema.pre('save', async function preSave(next) {
  if (!this.isModified('password')) return next();
  try {
    const rounds = config().bcryptRounds;
    this.password = await bcrypt.hash(this.password, rounds);
    return next();
  } catch (err) {
    return next(err);
  }
});

/* --------------------------------------------------------- instance methods */
userSchema.methods.comparePassword = function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

const User = mongoose.model('User', userSchema);
export default User;
