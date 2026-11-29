import mongoose from 'mongoose';

const aiInsightSchema = new mongoose.Schema(
  {
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', default: null },
    priority: { type: String, enum: ['high', 'medium', 'low'], required: true },
    category: {
      type: String,
      enum: ['awareness', 'concern', 'misinformation', 'strategy'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    summary: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    evidenceCount: { type: Number, default: 0 },
    generatedByModel: { type: String, default: '' },
  },
  { timestamps: true }
);

aiInsightSchema.index({ schemeId: 1, createdAt: -1 });

export const AIInsight = mongoose.model('AIInsight', aiInsightSchema);

