import mongoose from 'mongoose';

const creatorSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: ['youtube', 'x', 'facebook', 'instagram'], required: true },
    externalChannelId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    handle: { type: String, default: '', trim: true },
    profileUrl: { type: String, default: '' },
    avatarUrl: { type: String, default: '' },
    followersCount: { type: Number, default: 0 },
    schemeIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Scheme' }],
    postCount: { type: Number, default: 0 },
    totalViews: { type: Number, default: 0 },
    avgViews: { type: Number, default: 0 },
    avgEngagementRate: { type: Number, default: 0 },
    consistencyScore: { type: Number, default: 0 },
    sentimentBreakdown: {
      positive: { type: Number, default: 0 },
      negative: { type: Number, default: 0 },
      neutral: { type: Number, default: 0 },
    },
    lastActiveAt: { type: Date, default: null },
  },
  { timestamps: true }
);

creatorSchema.index({ platform: 1, externalChannelId: 1 }, { unique: true });
creatorSchema.index({ avgEngagementRate: -1, postCount: -1 });

export const Creator = mongoose.model('Creator', creatorSchema);

