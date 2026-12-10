import { env } from '../../config/env.js';
import { Scheme } from '../../models/Scheme.js';
import { Creator } from '../../models/Creator.js';
import { SocialPost } from '../../models/SocialPost.js';
import { Comment } from '../../models/Comment.js';
import { IngestionLog } from '../../models/IngestionLog.js';
import { ConnectedAccount } from '../../models/ConnectedAccount.js';
import { GeminiKey } from '../../models/GeminiKey.js';
import { fetchYouTubeData } from './youtubeConnector.js';
import { fetchXData } from './xConnector.js';
import { fetchFacebookData, fetchInstagramData } from './metaConnector.js';
import { analyzePendingContent } from '../ai/aiService.js';
import { isSensibleComment, classifyLocally } from '../ai/localNlp.js';
import { recalculateCreators } from '../analyticsService.js';
import { extractIndianState } from '../../utils/geoExtractor.js';
import { AppError } from '../../utils/errors.js';
import { logger } from '../../utils/logger.js';

const CONNECTORS = {
  youtube: fetchYouTubeData,
  x: fetchXData,
  facebook: fetchFacebookData,
  instagram: fetchInstagramData,
};

function computeViralScore(metrics, publishedAt) {
  const weighted =
    (metrics.views || 0) * 0.01 +
    (metrics.likes || 0) * 1.5 +
    (metrics.commentsCount || 0) * 3 +
    (metrics.shares || 0) * 4;
  const ageHours = Math.max(1, (Date.now() - new Date(publishedAt).getTime()) / 3600000);
  const score = Number((weighted / Math.pow(ageHours + 2, 0.5)).toFixed(2));
  return { viralScore: score, isViral: score >= 500 };
}

export async function getIntegrationsStatus() {
  const [fbCount, igCount, geminiDbCount] = await Promise.all([
    ConnectedAccount.countDocuments({ platform: 'facebook', isActive: true }),
    ConnectedAccount.countDocuments({ platform: 'instagram', isActive: true }),
    GeminiKey.countDocuments({ isActive: true }),
  ]);

  return {
    youtube: { configured: Boolean(env.YOUTUBE_API_KEY) },
    x: { configured: Boolean(env.X_BEARER_TOKEN) },
    facebook: { configured: Boolean((env.META_ACCESS_TOKEN && env.META_PAGE_ID) || fbCount > 0) },
    instagram: { configured: Boolean((env.META_ACCESS_TOKEN && env.META_IG_BUSINESS_ID) || igCount > 0) },
    metaOAuth: { configured: Boolean(env.META_APP_ID && env.META_APP_SECRET) },
    geminiAI: { configured: Boolean(env.GEMINI_API_KEY || geminiDbCount > 0), model: env.GEMINI_MODEL },
  };
}

export async function syncSchemeData(schemeId, platforms = ['youtube', 'x', 'facebook', 'instagram']) {
  const scheme = await Scheme.findById(schemeId);
  if (!scheme) {
    throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
  }

  const syncPlatform = async (platform) => {
    const connector = CONNECTORS[platform];
    if (!connector) return null;

    const startedAt = new Date();
    try {
      const data = await connector(scheme);

      if (data.status === 'not_configured') {
        await IngestionLog.create({
          platform,
          schemeId: scheme._id,
          status: 'not_configured',
          startedAt,
          completedAt: new Date(),
          errorMessage: `Missing API credentials for ${platform}`,
        });
        return { platform, status: 'not_configured', postsFetched: 0, commentsFetched: 0 };
      }

      if (data.creators.length > 0) {
        await Creator.bulkWrite(
          data.creators.map((c) => ({
            updateOne: {
              filter: { platform: c.platform, externalChannelId: c.externalChannelId },
              update: {
                $set: {
                  name: c.name,
                  handle: c.handle,
                  profileUrl: c.profileUrl,
                  avatarUrl: c.avatarUrl,
                  followersCount: c.followersCount,
                  lastActiveAt: new Date(),
                },
                $addToSet: { schemeIds: scheme._id },
              },
              upsert: true,
            },
          }))
        );
      }

      const creatorDocs = data.creators.length > 0
        ? await Creator.find({
            platform,
            externalChannelId: { $in: data.creators.map((c) => c.externalChannelId) },
          }).select('_id externalChannelId').lean()
        : [];
      const creatorIdMap = new Map(creatorDocs.map((c) => [c.externalChannelId, c._id]));

      if (data.posts.length > 0) {
        await SocialPost.bulkWrite(
          data.posts.map((p) => {
            const { viralScore, isViral } = computeViralScore(p.metrics, p.publishedAt);
            const creatorId = p.externalChannelId ? creatorIdMap.get(p.externalChannelId) || null : null;
            const region = extractIndianState(`${p.title} ${p.content}`);
            return {
              updateOne: {
                filter: { platform: p.platform, externalId: p.externalId },
                update: {
                  $set: {
                    schemeId: scheme._id,
                    creatorId,
                    authorName: p.authorName,
                    title: p.title,
                    content: p.content,
                    url: p.url,
                    hashtags: p.hashtags,
                    publishedAt: p.publishedAt,
                    metrics: p.metrics,
                    viralScore,
                    isViral,
                    region,
                  },
                },
                upsert: true,
              },
            };
          })
        );
      }

      const postDocs = data.posts.length > 0
        ? await SocialPost.find({
            platform,
            externalId: { $in: data.posts.map((p) => p.externalId) },
          }).select('_id externalId').lean()
        : [];
      const postIdMap = new Map(postDocs.map((p) => [p.externalId, p._id]));

      const commentOps = [];
      for (const cm of data.comments) {
        const postId = postIdMap.get(cm.postExternalId);
        if (!postId || !isSensibleComment(cm.text)) continue;
        commentOps.push({
          updateOne: {
            filter: { platform: cm.platform, externalId: cm.externalId },
            update: {
              $set: {
                postId,
                schemeId: scheme._id,
                authorName: cm.authorName,
                text: cm.text,
                publishedAt: cm.publishedAt,
                likeCount: cm.likeCount,
                region: extractIndianState(cm.text),
              },
            },
            upsert: true,
          },
        });
      }
      if (commentOps.length > 0) {
        await Comment.bulkWrite(commentOps);
      }
      const commentsSaved = commentOps.length;

      await IngestionLog.create({
        platform,
        schemeId: scheme._id,
        status: 'success',
        postsFetched: data.posts.length,
        commentsFetched: commentsSaved,
        startedAt,
        completedAt: new Date(),
      });

      return {
        platform,
        status: 'success',
        postsFetched: data.posts.length,
        commentsFetched: commentsSaved,
      };
    } catch (err) {
      const apiDetail =
        err.response?.data?.error?.message ||
        err.response?.data?.detail ||
        err.response?.data?.title ||
        err.message;
      logger.error({ err: apiDetail, platform, schemeId }, 'Social ingestion failed');
      await IngestionLog.create({
        platform,
        schemeId: scheme._id,
        status: 'failed',
        errorMessage: apiDetail,
        startedAt,
        completedAt: new Date(),
      });
      return { platform, status: 'failed', error: apiDetail };
    }
  };

  const results = (await Promise.all(platforms.map(syncPlatform))).filter(Boolean);

  scheme.lastSyncedAt = new Date();
  await scheme.save();

  if (env.GEMINI_API_KEY) {
    // Cap post-sync AI batches to 2 (40 items) so serverless sync finishes fast under 60s
    await analyzePendingContent(scheme._id, 20, 2).catch((err) =>
      logger.warn({ err }, 'Post-ingestion AI analysis failed')
    );
  }

  // Classify any remaining unprocessed posts/comments locally in milliseconds so schemes never stay Unprocessed
  const [remainingPosts, remainingComments] = await Promise.all([
    SocialPost.find({ schemeId: scheme._id, 'sentiment.label': 'unprocessed' }).select('_id title content').lean(),
    Comment.find({ schemeId: scheme._id, 'sentiment.label': 'unprocessed' }).select('_id text').lean(),
  ]);

  if (remainingPosts.length > 0) {
    await SocialPost.bulkWrite(
      remainingPosts.map((p) => {
        const local = classifyLocally(`${p.title} ${p.content}`);
        return {
          updateOne: {
            filter: { _id: p._id },
            update: { $set: { sentiment: { label: local.sentiment, score: local.score }, topics: local.topics } },
          },
        };
      })
    );
  }

  if (remainingComments.length > 0) {
    await Comment.bulkWrite(
      remainingComments.map((c) => {
        const local = classifyLocally(c.text);
        return {
          updateOne: {
            filter: { _id: c._id },
            update: {
              $set: {
                sentiment: { label: local.sentiment, score: local.score },
                topics: local.topics,
                isComplaint: local.isComplaint,
                isQuestion: local.isQuestion,
              },
            },
          },
        };
      })
    );
  }
  await recalculateCreators(scheme._id).catch((err) =>
    logger.warn({ err }, 'Creator recalculation failed')
  );

  return { schemeId: scheme._id, results };
}

