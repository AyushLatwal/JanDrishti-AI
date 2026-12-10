import mongoose from 'mongoose';

const apiUsageSchema = new mongoose.Schema(
  {
    service: { type: String, enum: ['gemini'], required: true },
    date: { type: String, required: true }, // YYYY-MM-DD (UTC)
    model: { type: String, required: true },
    requestsCount: { type: Number, default: 0 },
    successCount: { type: Number, default: 0 },
    quotaErrorCount: { type: Number, default: 0 },
    lastStatus: {
      type: String,
      enum: ['ok', 'quota_exceeded', 'high_demand', 'error'],
      default: 'ok',
    },
    lastError: { type: String, default: '' },
    retryAfter: { type: String, default: '' },
    lastCheckedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

apiUsageSchema.index({ service: 1, date: 1, model: 1 }, { unique: true });

export const ApiUsage = mongoose.model('ApiUsage', apiUsageSchema);
