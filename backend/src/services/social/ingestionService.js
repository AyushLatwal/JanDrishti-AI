import { env } from '../../config/env.js';
import { Scheme } from '../../models/Scheme.js';
import { Creator } from '../../models/Creator.js';
import { SocialPost } from '../../models/SocialPost.js';
import { Comment } from '../../models/Comment.js';
import { IngestionLog } from '../../models/IngestionLog.js';
import { ConnectedAccount } from '../../models/ConnectedAccount.js';
import { fetchYouTubeData } from './youtubeConnector.js';
import { fetchXData } from './xConnector.js';
import { fetchFacebookData, fetchInstagramData } from './metaConnector.js';
import { analyzePendingContent } from '../ai/aiService.js';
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
  const [fbCount, igCount] = await Promise.all([
    ConnectedAccount.countDocuments({ platform: 'facebook', isActive: true }),
    ConnectedAccount.countDocuments({ platform: 'instagram', isActive: true }),
  ]);

  return {
    youtube: { configured: Boolean(env.YOUTUBE_API_KEY) },
    x: { configured: Boolean(env.X_BEARER_TOKEN) },
    facebook: { configured: Boolean((env.META_ACCESS_TOKEN && env.META_PAGE_ID) || fbCount > 0) },
    instagram: { configured: Boolean((env.META_ACCESS_TOKEN && env.META_IG_BUSINESS_ID) || igCount > 0) },
    metaOAuth: { configured: Boolean(env.META_APP_ID && env.META_APP_SECRET) },
    geminiAI: { configured: Boolean(env.GEMINI_API_KEY), model: env.GEMINI_MODEL },
    smtpOutreach: { configured: Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) },
  };
}

export async function syncSchemeData(schemeId, platforms = ['youtube', 'x', 'facebook', 'instagram']) {
  const scheme = await Scheme.findById(schemeId);
  if (!scheme) {
    throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
  }

  const results = [];

  for (const platform of platforms) {
    const connector = CONNECTORS[platform];
    if (!connector) continue;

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
        results.push({ platform, status: 'not_configured', postsFetched: 0, commentsFetched: 0 });
        continue;
      }

      const creatorIdMap = new Map();
      for (const c of data.creators) {
        const creatorDoc = await Creator.findOneAndUpdate(
          { platform: c.platform, externalChannelId: c.externalChannelId },
          {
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
          { upsert: true, new: true }
        );
        creatorIdMap.set(c.externalChannelId, creatorDoc._id);
      }

      const postIdMap = new Map();
      for (const p of data.posts) {
        const { viralScore, isViral } = computeViralScore(p.metrics, p.publishedAt);
        const creatorId = p.externalChannelId ? creatorIdMap.get(p.externalChannelId) || null : null;
        const region = extractIndianState(`${p.title} ${p.content}`);

        const postDoc = await SocialPost.findOneAndUpdate(
          { platform: p.platform, externalId: p.externalId },
          {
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
          { upsert: true, new: true }
        );
        postIdMap.set(p.externalId, postDoc._id);
      }

      let commentsSaved = 0;
      for (const cm of data.comments) {
        const postId = postIdMap.get(cm.postExternalId);
        if (!postId) continue;

        await Comment.findOneAndUpdate(
          { platform: cm.platform, externalId: cm.externalId },
          {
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
          { upsert: true }
        );
        commentsSaved += 1;
      }

      await IngestionLog.create({
        platform,
        schemeId: scheme._id,
        status: 'success',
        postsFetched: data.posts.length,
        commentsFetched: commentsSaved,
        startedAt,
        completedAt: new Date(),
      });

      results.push({
        platform,
        status: 'success',
        postsFetched: data.posts.length,
        commentsFetched: commentsSaved,
      });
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
      results.push({ platform, status: 'failed', error: apiDetail });
    }
  }

  scheme.lastSyncedAt = new Date();
  await scheme.save();

  if (env.GEMINI_API_KEY) {
    await analyzePendingContent(scheme._id).catch((err) =>
      logger.warn({ err }, 'Post-ingestion AI analysis failed')
    );
  }
  await recalculateCreators(scheme._id).catch((err) =>
    logger.warn({ err }, 'Creator recalculation failed')
  );

  return { schemeId: scheme._id, results };
}

