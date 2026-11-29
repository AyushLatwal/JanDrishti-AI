import mongoose from 'mongoose';

const connectedAccountSchema = new mongoose.Schema(
  {
    platform: { type: String, enum: ['facebook', 'instagram'], required: true },
    accountId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    username: { type: String, default: '', trim: true },
    linkedPageId: { type: String, default: '' },
    accessToken: { type: String, required: true, select: false },
    tokenExpiresAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
    connectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

connectedAccountSchema.index({ platform: 1, accountId: 1 }, { unique: true });

export const ConnectedAccount = mongoose.model('ConnectedAccount', connectedAccountSchema);

