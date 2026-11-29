import mongoose from 'mongoose';

const schemeSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    department: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    keywords: [{ type: String, trim: true }],
    hashtags: [{ type: String, trim: true }],
    status: { type: String, enum: ['Active', 'Monitoring', 'Paused'], default: 'Active' },
    lastSyncedAt: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

schemeSchema.index({ status: 1, department: 1 });

export const Scheme = mongoose.model('Scheme', schemeSchema);

