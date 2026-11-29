import mongoose from 'mongoose';
import { Scheme } from '../models/Scheme.js';
import { SocialPost } from '../models/SocialPost.js';
import { Comment } from '../models/Comment.js';
import { Creator } from '../models/Creator.js';
import { extractIndianState } from '../utils/geoExtractor.js';

function toObjectId(id) {
  return id ? new mongoose.Types.ObjectId(id) : null;
}

export async function getOverviewKPIs(schemeId = null) {
  const match = schemeId ? { schemeId: toObjectId(schemeId) } : {};

  const [activeSchemes, postStats, commentSentiments] = await Promise.all([
    Scheme.countDocuments({ status: { $in: ['Active', 'Monitoring'] } }),
    SocialPost.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalPosts: { $sum: 1 },
          totalViews: { $sum: '$metrics.views' },
          totalLikes: { $sum: '$metrics.likes' },
          totalCommentsCount: { $sum: '$metrics.commentsCount' },
          totalShares: { $sum: '$metrics.shares' },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
        },
      },
    ]),
    Comment.aggregate([
      { $match: match },
      {
        $group: {
          _id: null,
          totalComments: { $sum: 1 },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const p = postStats[0] || {
    totalPosts: 0,
    totalViews: 0,
    totalLikes: 0,
    totalCommentsCount: 0,
    totalShares: 0,
    positive: 0,
    negative: 0,
    neutral: 0,
  };
  const c = commentSentiments[0] || { totalComments: 0, positive: 0, negative: 0, neutral: 0 };

  const totalMentions = p.totalPosts + c.totalComments;
  const totalEngagements = p.totalViews + p.totalLikes + p.totalCommentsCount + p.totalShares;
  const pos = p.positive + c.positive;
  const neg = p.negative + c.negative;
  const neu = p.neutral + c.neutral;
  const classified = pos + neg + neu;

  return {
    activeSchemes,
    totalMentions,
    totalEngagements,
    sentiment: {
      positivePct: classified > 0 ? Number(((pos / classified) * 100).toFixed(1)) : 0,
      negativePct: classified > 0 ? Number(((neg / classified) * 100).toFixed(1)) : 0,
      neutralPct: classified > 0 ? Number(((neu / classified) * 100).toFixed(1)) : 0,
      counts: { positive: pos, negative: neg, neutral: neu, classified },
    },
  };
}

export async function getSentimentTrend(days = 30, schemeId = null) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const match = {
    publishedAt: { $gte: since },
    'sentiment.label': { $in: ['positive', 'negative', 'neutral'] },
  };
  if (schemeId) match.schemeId = toObjectId(schemeId);

  const pipeline = [
    { $match: match },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m-%d', date: '$publishedAt' } },
        positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
        neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
        negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
        total: { $sum: 1 },
      },
    },
  ];

  const [postRows, commentRows] = await Promise.all([
    SocialPost.aggregate(pipeline),
    Comment.aggregate(pipeline),
  ]);

  const byDate = new Map();
  for (const row of [...postRows, ...commentRows]) {
    const existing = byDate.get(row._id) || {
      date: row._id,
      positive: 0,
      neutral: 0,
      negative: 0,
      total: 0,
    };
    existing.positive += row.positive;
    existing.neutral += row.neutral;
    existing.negative += row.negative;
    existing.total += row.total;
    byDate.set(row._id, existing);
  }

  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export async function getPlatformBreakdown(schemeId = null) {
  const match = schemeId ? { schemeId: toObjectId(schemeId) } : {};
  return SocialPost.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$platform',
        posts: { $sum: 1 },
        views: { $sum: '$metrics.views' },
        likes: { $sum: '$metrics.likes' },
        comments: { $sum: '$metrics.commentsCount' },
        shares: { $sum: '$metrics.shares' },
        avgEngagementRate: { $avg: '$metrics.engagementRate' },
      },
    },
    {
      $project: {
        _id: 0,
        platform: '$_id',
        posts: 1,
        views: 1,
        engagement: { $add: ['$likes', '$comments', '$shares'] },
        avgEngagementRate: { $round: ['$avgEngagementRate', 2] },
      },
    },
    { $sort: { posts: -1 } },
  ]);
}

export async function getViralContent(schemeId = null, limit = 20) {
  const filter = schemeId ? { schemeId } : {};
  return SocialPost.find(filter)
    .populate('schemeId', 'name department')
    .populate('creatorId', 'name handle platform followersCount')
    .sort({ viralScore: -1, 'metrics.views': -1 })
    .limit(limit)
    .lean();
}

export async function getTopTopics(schemeId = null, limit = 15) {
  const match = schemeId ? { schemeId: toObjectId(schemeId) } : {};
  return Comment.aggregate([
    { $match: { ...match, topics: { $exists: true, $ne: [] } } },
    { $unwind: '$topics' },
    {
      $group: {
        _id: '$topics',
        count: { $sum: 1 },
        positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
        negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
        neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
      },
    },
    { $sort: { count: -1 } },
    { $limit: limit },
    { $project: { _id: 0, topic: '$_id', count: 1, positive: 1, negative: 1, neutral: 1 } },
  ]);
}

export async function recalculateCreators(schemeId = null) {
  const match = { creatorId: { $ne: null } };
  if (schemeId) match.schemeId = toObjectId(schemeId);

  const stats = await SocialPost.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$creatorId',
        postCount: { $sum: 1 },
        totalViews: { $sum: '$metrics.views' },
        avgViews: { $avg: '$metrics.views' },
        avgEngagementRate: { $avg: '$metrics.engagementRate' },
        positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
        negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
        neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
        lastActiveAt: { $max: '$publishedAt' },
      },
    },
  ]);

  for (const s of stats) {
    const consistencyScore = Math.min(100, s.postCount * 10);
    await Creator.updateOne(
      { _id: s._id },
      {
        $set: {
          postCount: s.postCount,
          totalViews: Math.round(s.totalViews),
          avgViews: Math.round(s.avgViews),
          avgEngagementRate: Number((s.avgEngagementRate || 0).toFixed(2)),
          consistencyScore,
          sentimentBreakdown: {
            positive: s.positive,
            negative: s.negative,
            neutral: s.neutral,
          },
          lastActiveAt: s.lastActiveAt,
        },
      }
    );
  }

  return stats.length;
}

export async function getGeoHeatmap(schemeId = null) {
  const match = schemeId ? { schemeId: toObjectId(schemeId) } : {};

  const [commentRegions, postRegions, unlocatedComments, unlocatedPosts] = await Promise.all([
    Comment.aggregate([
      { $match: { ...match, region: { $ne: null } } },
      {
        $group: {
          _id: '$region',
          mentions: { $sum: 1 },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
          complaints: { $sum: { $cond: ['$isComplaint', 1, 0] } },
          topics: { $push: '$topics' },
        },
      },
    ]),
    SocialPost.aggregate([
      { $match: { ...match, region: { $ne: null } } },
      {
        $group: {
          _id: '$region',
          mentions: { $sum: 1 },
          negative: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'negative'] }, 1, 0] } },
          positive: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'positive'] }, 1, 0] } },
          neutral: { $sum: { $cond: [{ $eq: ['$sentiment.label', 'neutral'] }, 1, 0] } },
          topics: { $push: '$topics' },
        },
      },
    ]),
    Comment.countDocuments({ ...match, region: null }),
    SocialPost.countDocuments({ ...match, region: null }),
  ]);

  const map = new Map();
  const mergeRow = (row, isComment) => {
    const existing = map.get(row._id) || {
      state: row._id,
      mentions: 0,
      negative: 0,
      positive: 0,
      neutral: 0,
      complaints: 0,
      topicCounts: new Map(),
    };
    existing.mentions += row.mentions;
    existing.negative += row.negative;
    existing.positive += row.positive;
    existing.neutral += row.neutral;
    if (isComment) existing.complaints += row.complaints || 0;

    for (const topicArr of row.topics || []) {
      for (const t of topicArr || []) {
        existing.topicCounts.set(t, (existing.topicCounts.get(t) || 0) + 1);
      }
    }
    map.set(row._id, existing);
  };

  commentRegions.forEach((r) => mergeRow(r, true));
  postRegions.forEach((r) => mergeRow(r, false));

  const regions = [...map.values()]
    .map((r) => {
      const issueCount = r.negative + r.complaints;
      const negRatio = r.mentions > 0 ? issueCount / r.mentions : 0;
      const problemIntensity = Math.min(100, Math.round(negRatio * 70 + Math.min(r.mentions, 10) * 3));
      const topTopics = [...r.topicCounts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([topic]) => topic);

      return {
        state: r.state,
        mentions: r.mentions,
        negative: r.negative,
        positive: r.positive,
        neutral: r.neutral,
        complaints: r.complaints,
        problemIntensity,
        topTopics,
      };
    })
    .sort((a, b) => b.problemIntensity - a.problemIntensity || b.mentions - a.mentions);

  return {
    regions,
    unlocatedCount: unlocatedComments + unlocatedPosts,
  };
}

export async function scanExistingRegions() {
  const [posts, comments] = await Promise.all([
    SocialPost.find({ region: null }).select('_id title content').lean(),
    Comment.find({ region: null }).select('_id text').lean(),
  ]);

  const postOps = [];
  for (const p of posts) {
    const region = extractIndianState(`${p.title} ${p.content}`);
    if (region) postOps.push({ updateOne: { filter: { _id: p._id }, update: { $set: { region } } } });
  }

  const commentOps = [];
  for (const c of comments) {
    const region = extractIndianState(c.text);
    if (region) commentOps.push({ updateOne: { filter: { _id: c._id }, update: { $set: { region } } } });
  }

  if (postOps.length > 0) await SocialPost.bulkWrite(postOps);
  if (commentOps.length > 0) await Comment.bulkWrite(commentOps);

  return { updatedPosts: postOps.length, updatedComments: commentOps.length };
}
