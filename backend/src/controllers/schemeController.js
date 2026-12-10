import { z } from 'zod';
import { Scheme } from '../models/Scheme.js';
import { SocialPost } from '../models/SocialPost.js';
import { Comment } from '../models/Comment.js';
import { AIInsight } from '../models/AIInsight.js';
import { PublicProblem } from '../models/PublicProblem.js';
import { IngestionLog } from '../models/IngestionLog.js';
import { Creator } from '../models/Creator.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export const createSchemeSchema = z.object({
  name: z.string().min(2).max(150),
  department: z.string().min(2).max(150),
  description: z.string().max(1000).optional().default(''),
  keywords: z.array(z.string().min(1)).optional().default([]),
  hashtags: z.array(z.string().min(1)).optional().default([]),
  status: z.enum(['Active', 'Monitoring', 'Paused']).optional().default('Active'),
});

export const updateSchemeSchema = createSchemeSchema.partial();

function slugify(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const listSchemes = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.department) filter.department = req.query.department;

  const schemes = await Scheme.find(filter).sort({ createdAt: -1 }).lean();

  const aggPipeline = [
    {
      $group: {
        _id: '$schemeId',
        mentions: { $sum: 1 },
        positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
        classified: {
          $sum: { $cond: [{ $ne: ['$sentiment.label', 'unprocessed'] }, 1, 0] },
        },
      },
    },
  ];

  const [postCounts, commentCounts] = await Promise.all([
    SocialPost.aggregate(aggPipeline),
    Comment.aggregate(aggPipeline),
  ]);

  const countMap = new Map();
  for (const c of [...postCounts, ...commentCounts]) {
    const key = String(c._id);
    const existing = countMap.get(key) || { mentions: 0, positive: 0, classified: 0 };
    existing.mentions += c.mentions;
    existing.positive += c.positive;
    existing.classified += c.classified;
    countMap.set(key, existing);
  }
  const enriched = schemes.map((s) => {
    const stat = countMap.get(String(s._id));
    return {
      ...s,
      mentions: stat?.mentions || 0,
      sentimentScore:
        stat && stat.classified > 0 ? Math.round((stat.positive / stat.classified) * 100) : null,
    };
  });

  res.json({ success: true, data: enriched });
});

export const createScheme = asyncHandler(async (req, res) => {
  const slug = slugify(req.body.name);
  const existing = await Scheme.findOne({ slug });
  if (existing) {
    throw new AppError('A scheme with this name already exists', 409, 'SCHEME_EXISTS');
  }

  const scheme = await Scheme.create({
    ...req.body,
    slug,
    keywords: req.body.keywords.length > 0 ? req.body.keywords : [req.body.name],
    createdBy: req.user._id,
  });

  res.status(201).json({ success: true, data: scheme });
});

export const getScheme = asyncHandler(async (req, res) => {
  const scheme = await Scheme.findById(req.params.id).lean();
  if (!scheme) throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
  res.json({ success: true, data: scheme });
});

export const updateScheme = asyncHandler(async (req, res) => {
  const scheme = await Scheme.findByIdAndUpdate(req.params.id, req.body, {
    new: true,
    runValidators: true,
  });
  if (!scheme) throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
  res.json({ success: true, data: scheme });
});

export const deleteScheme = asyncHandler(async (req, res) => {
  const scheme = await Scheme.findByIdAndDelete(req.params.id);
  if (!scheme) throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');

  await Promise.all([
    SocialPost.deleteMany({ schemeId: scheme._id }),
    Comment.deleteMany({ schemeId: scheme._id }),
    AIInsight.deleteMany({ schemeId: scheme._id }),
    PublicProblem.deleteMany({ schemeId: scheme._id }),
    IngestionLog.deleteMany({ schemeId: scheme._id }),
    Creator.updateMany({ schemeIds: scheme._id }, { $pull: { schemeIds: scheme._id } }),
  ]);
  await Creator.deleteMany({ schemeIds: { $size: 0 } });

  res.json({ success: true, data: { deleted: true } });
});

