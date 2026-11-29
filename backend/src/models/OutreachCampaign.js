import mongoose from 'mongoose';

const outreachCampaignSchema = new mongoose.Schema(
  {
    schemeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Scheme', required: true },
    creatorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Creator', required: true },
    initiatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, trim: true },
    verifiedBrief: { type: String, required: true },
    recipientEmail: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['draft', 'sent', 'accepted', 'declined', 'completed'],
      default: 'draft',
    },
    sentAt: { type: Date, default: null },
    responseNotes: { type: String, default: '' },
    campaignPostUrls: [{ type: String }],
    measuredReach: { type: Number, default: 0 },
  },
  { timestamps: true }
);

outreachCampaignSchema.index({ schemeId: 1, status: 1 });
outreachCampaignSchema.index({ creatorId: 1 });

export const OutreachCampaign = mongoose.model('OutreachCampaign', outreachCampaignSchema);

