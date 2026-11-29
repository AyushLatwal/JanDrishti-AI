import mongoose from 'mongoose';

const commentSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: ['youtube', 'x', 'facebook', 'instagram'], required: true },
    externalId: { type: String, required: true },
    postId: { type: mongoose.Schema.Types.ObjectId, ref: 'SocialPost', required: true },
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', required: true },
    authorName: { type: String, default: '' },
    text: { type: String, required: true },
    publishedAt: { type: Date, required: true },
    likeCount: { type: Number, default: 0 },
    sentiment: {
      label: { type: String, enum: ['positive', 'negative', 'neutral', 'unprocessed'], default: 'unprocessed' },
      score: { type: Number, default: 0 },
    },
    topics: [{ type: String }],
    region: { type: String, default: null, index: true },
    isComplaint: { type: Boolean, default: false },
    isQuestion: { type: Boolean, default: false },
  },
  { timestamps: true }
);

commentSchema.index({ platform: 1, externalId: 1 }, { unique: true });
commentSchema.index({ schemeId: 1, 'sentiment.label': 1, publishedAt: -1 });

export const Comment = mongoose.model('Comment', commentSchema);

