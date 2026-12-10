import mongoose from 'mongoose';

const geminiKeySchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    apiKey: { type: String, required: true, select: false },
    maskedKey: { type: String, required: true },
    isActive: { type: Boolean, default: true },
    lastStatus: {
      type: String,
      enum: ['ok', 'quota_exceeded', 'high_demand', 'error', 'untested'],
      default: 'untested',
    },
    lastError: { type: String, default: '' },
    retryAfter: { type: String, default: '' },
    requestsToday: { type: Number, default: 0 },
    successToday: { type: Number, default: 0 },
    lastUsedDate: { type: String, default: '' },
    lastCheckedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

geminiKeySchema.index({ maskedKey: 1 });

export const GeminiKey = mongoose.model('GeminiKey', geminiKeySchema);
