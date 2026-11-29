import mongoose from 'mongoose';

const socialPostSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: ['youtube', 'x', 'facebook', 'instagram'], required: true },
    externalId: { type: String, required: true },
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', required: true },
    creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Creator', default: null },
    authorName: { type: String, default: '' },
    title: { type: String, default: '' },
    content: { type: String, default: '' },
    url: { type: String, default: '' },
    hashtags: [{ type: String }],
    publishedAt: { type: Date, required: true },
    metrics: {
      views: { type: Number, default: 0 },
      likes: { type: Number, default: 0 },
      commentsCount: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      engagementRate: { type: Number, default: 0 },
    },
    viralScore: { type: Number, default: 0 },
    isViral: { type: Boolean, default: false },
    sentiment: {
      label: { type: String, enum: ['positive', 'negative', 'neutral', 'unprocessed'], default: 'unprocessed' },
      score: { type: Number, default: 0 },
    },
    topics: [{ type: String }],
    region: { type: String, default: null, index: true },
    misinformationFlag: {
      flagged: { type: Boolean, default: false },
      reason: { type: String, default: '' },
    },
  },
  { timestamps: true }
);

socialPostSchema.index({ platform: 1, externalId: 1 }, { unique: true });
socialPostSchema.index({ schemeId: 1, publishedAt: -1 });
socialPostSchema.index({ isViral: 1, viralScore: -1 });

export const SocialPost = mongoose.model('SocialPost', socialPostSchema);

