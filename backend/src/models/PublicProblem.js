import mongoose from 'mongoose';

const publicProblemSchema = new mongoose.Schema(
  {
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', default: null },
    title: { type: String, required: true, trim: true },
    category: {
      type: String,
      enum: [
        'payment_delay',
        'eligibility_confusion',
        'portal_technical',
        'corruption_fraud',
        'lack_of_awareness',
        'implementation_gap',
        'misinformation',
        'other',
      ],
      default: 'other',
    },
    severity: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      required: true,
    },
    status: {
      type: String,
      enum: ['detected', 'acknowledged', 'in_progress', 'resolved'],
      default: 'detected',
    },
    mentionCount: { type: Number, default: 1 },
    summary: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    sampleEvidence: [{ type: String }],
    detectedByModel: { type: String, default: '' },
  },
  { timestamps: true }
);

publicProblemSchema.index({ schemeId: 1, severity: 1, status: 1 });

export const PublicProblem = mongoose.model('PublicProblem', publicProblemSchema);

