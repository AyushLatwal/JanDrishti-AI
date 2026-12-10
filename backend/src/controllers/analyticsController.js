import mongoose from 'mongoose';
import { z } from 'zod';
import {
  getOverviewKPIs,
  getSentimentTrend,
  getPlatformBreakdown,
  getViralContent,
  getTopTopics,
  recalculateCreators,
  getGeoHeatmap,
  scanExistingRegions,
} from '../services/analyticsService.js';
import { syncSchemeData, getIntegrationsStatus } from '../services/social/ingestionService.js';
import {
  analyzePendingContent,
  generateStrategicInsights,
  detectPublicProblems,
  chatAboutProblems,
} from '../services/ai/aiService.js';
import { Comment } from '../models/Comment.js';
import { Creator } from '../models/Creator.js';
import { Scheme } from '../models/Scheme.js';
import { SocialPost } from '../models/SocialPost.js';
import { AIInsight } from '../models/AIInsight.js';
import { PublicProblem } from '../models/PublicProblem.js';
import { IngestionLog } from '../models/IngestionLog.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export const syncSchema = z.object({
  schemeId: z.string().min(1),
  platforms: z
    .array(z.enum(['youtube', 'x', 'facebook', 'instagram']))
    .optional()
    .default(['youtube', 'x', 'facebook', 'instagram']),
});

export const overview = asyncHandler(async (req, res) => {
  const data = await getOverviewKPIs(req.query.schemeId || null);
  res.json({ success: true, data });
});

export const trends = asyncHandler(async (req, res) => {
  const days = Math.min(Math.max(Number(req.query.days) || 30, 1), 365);
  const data = await getSentimentTrend(days, req.query.schemeId || null);
  res.json({ success: true, data });
});

export const platforms = asyncHandler(async (req, res) => {
  const data = await getPlatformBreakdown(req.query.schemeId || null);
  res.json({ success: true, data });
});

export const viral = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 20, 1), 100);
  const data = await getViralContent(req.query.schemeId || null, limit);
  res.json({ success: true, data });
});

export const topics = asyncHandler(async (req, res) => {
  const data = await getTopTopics(req.query.schemeId || null);
  res.json({ success: true, data });
});

export const comments = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.schemeId) filter.schemeId = req.query.schemeId;
  if (req.query.sentiment) filter['sentiment.label'] = req.query.sentiment;
  if (req.query.platform) filter.platform = req.query.platform;

  const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
  const data = await Comment.find(filter)
    .populate('schemeId', 'name')
    .sort({ likeCount: -1, publishedAt: -1 })
    .limit(limit)
    .lean();
  res.json({ success: true, data });
});

export const analyzeSentiment = asyncHandler(async (req, res) => {
  const result = await analyzePendingContent(req.body?.schemeId || null, 25, 8);
  res.json({ success: true, data: result });
});

export const listCreators = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 30, 1), 100);

  let targetSchemeIds = [];
  if (req.query.schemeId) {
    targetSchemeIds = [new mongoose.Types.ObjectId(req.query.schemeId)];
  } else {
    const activeSchemes = await Scheme.find().select('_id').lean();
    targetSchemeIds = activeSchemes.map((s) => s._id);
  }

  if (targetSchemeIds.length === 0) {
    return res.json({ success: true, data: [] });
  }

  const matchStage = {
    creatorId: { $ne: null },
    schemeId: { $in: targetSchemeIds },
  };
  if (req.query.platform) {
    matchStage.platform = req.query.platform;
  }

  const ranked = await SocialPost.aggregate([
    { $match: matchStage },
    {
      $group: {
        _id: '$creatorId',
        postCount: { $sum: 1 },
        totalViews: { $sum: '$metrics.views' },
        avgViews: { $avg: '$metrics.views' },
        avgEngagementRate: { $avg: '$metrics.engagementRate' },
        schemeIds: { $addToSet: '$schemeId' },
        lastActiveAt: { $max: '$publishedAt' },
      },
    },
    {
      $lookup: {
        from: 'creators',
        localField: '_id',
        foreignField: '_id',
        as: 'creator',
      },
    },
    { $unwind: '$creator' },
    {
      $lookup: {
        from: 'schemes',
        localField: 'schemeIds',
        foreignField: '_id',
        as: 'schemes',
      },
    },
    {
      $project: {
        _id: '$creator._id',
        platform: '$creator.platform',
        externalChannelId: '$creator.externalChannelId',
        name: '$creator.name',
        handle: '$creator.handle',
        profileUrl: '$creator.profileUrl',
        followersCount: '$creator.followersCount',
        postCount: 1,
        totalViews: { $round: ['$totalViews', 0] },
        avgViews: { $round: ['$avgViews', 0] },
        avgEngagementRate: { $round: [{ $ifNull: ['$avgEngagementRate', 0] }, 2] },
        consistencyScore: { $min: [100, { $multiply: ['$postCount', 20] }] },
        schemeIds: {
          $map: {
            input: '$schemes',
            as: 's',
            in: { _id: '$$s._id', name: '$$s.name', department: '$$s.department' },
          },
        },
        lastActiveAt: 1,
      },
    },
    { $sort: { postCount: -1, avgEngagementRate: -1, totalViews: -1, followersCount: -1 } },
    { $limit: limit },
  ]);

  res.json({ success: true, data: ranked });
});

export const getCreator = asyncHandler(async (req, res) => {
  const creator = await Creator.findById(req.params.id).populate('schemeIds', 'name department').lean();
  if (!creator) throw new AppError('Creator not found', 404, 'CREATOR_NOT_FOUND');
  res.json({ success: true, data: creator });
});

export const recalcCreators = asyncHandler(async (req, res) => {
  const updated = await recalculateCreators(req.body?.schemeId || null);
  res.json({ success: true, data: { updated } });
});

export const listInsights = asyncHandler(async (req, res) => {
  const filter = req.query.schemeId ? { schemeId: req.query.schemeId } : {};
  const insights = await AIInsight.find(filter)
    .populate('schemeId', 'name department')
    .sort({ createdAt: -1 })
    .limit(30)
    .lean();
  res.json({ success: true, data: insights });
});

export const generateInsights = asyncHandler(async (req, res) => {
  const insights = await generateStrategicInsights(req.body?.schemeId || null);
  res.status(201).json({ success: true, data: insights });
});

export const triggerSync = asyncHandler(async (req, res) => {
  const result = await syncSchemeData(req.body.schemeId, req.body.platforms);
  res.json({ success: true, data: result });
});

export const ingestionLogs = asyncHandler(async (req, res) => {
  const filter = req.query.schemeId ? { schemeId: req.query.schemeId } : {};
  const logs = await IngestionLog.find(filter)
    .populate('schemeId', 'name')
    .sort({ startedAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: logs });
});

export const integrationsStatus = asyncHandler(async (_req, res) => {
  res.json({ success: true, data: await getIntegrationsStatus() });
});

export const updateProblemSchema = z.object({
  status: z.enum(['detected', 'acknowledged', 'in_progress', 'resolved']),
});

export const chatProblemSchema = z.object({
  question: z.string().min(2).max(1000),
  schemeId: z.string().optional().nullable(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string() }))
    .optional()
    .default([]),
});

export const listProblems = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.schemeId) filter.schemeId = req.query.schemeId;
  if (req.query.severity) filter.severity = req.query.severity;
  if (req.query.status) filter.status = req.query.status;

  const problems = await PublicProblem.find(filter)
    .populate('schemeId', 'name department')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: problems });
});

export const detectProblems = asyncHandler(async (req, res) => {
  const problems = await detectPublicProblems(req.body?.schemeId || null);
  res.status(201).json({ success: true, data: problems });
});

export const updateProblemStatus = asyncHandler(async (req, res) => {
  const problem = await PublicProblem.findByIdAndUpdate(
    req.params.id,
    { status: req.body.status },
    { new: true }
  );
  if (!problem) throw new AppError('Public problem not found', 404, 'PROBLEM_NOT_FOUND');
  res.json({ success: true, data: problem });
});

export const chatProblems = asyncHandler(async (req, res) => {
  const result = await chatAboutProblems(req.body);
  res.json({ success: true, data: result });
});

export const heatmap = asyncHandler(async (req, res) => {
  const data = await getGeoHeatmap(req.query.schemeId || null);
  res.json({ success: true, data });
});

export const scanRegions = asyncHandler(async (_req, res) => {
  const result = await scanExistingRegions();
  res.json({ success: true, data: result });
});

