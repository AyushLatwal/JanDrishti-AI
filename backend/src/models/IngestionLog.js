import mongoose from 'mongoose';

const ingestionLogSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: ['youtube', 'x', 'facebook', 'instagram'], required: true },
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', required: true },
    status: { type: String, enum: ['success', 'partial', 'failed', 'not_configured'], required: true },
    postsFetched: { type: Number, default: 0 },
    commentsFetched: { type: Number, default: 0 },
    errorMessage: { type: String, default: '' },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

ingestionLogSchema.index({ schemeId: 1, startedAt: -1 });

export const IngestionLog = mongoose.model('IngestionLog', ingestionLogSchema);

