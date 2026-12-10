import axios from 'axios';
import { env } from '../../config/env.js';
import { ConnectedAccount } from '../../models/ConnectedAccount.js';

const META_BASE = 'https://graph.facebook.com/v21.0';

async function handleMetaTokenError(err, platform, accountId) {
  const errCode = err.response?.data?.error?.code;
  const errMsg = err.response?.data?.error?.message || err.message;
  if (errCode === 190 || /expired|invalid oauth|session has expired/i.test(errMsg)) {
    if (accountId) {
      await ConnectedAccount.updateOne({ platform, accountId }, { $set: { isActive: false } }).catch(() => {});
    }
    throw new Error(`Meta ${platform} token expired. Reconnect via Settings → Continue with Facebook & Instagram.`);
  }
  throw err;
}

function matchesScheme(text, scheme) {
  const lower = (text || '').toLowerCase();
  const terms = [scheme.name, ...(scheme.keywords || []), ...(scheme.hashtags || [])]
    .map((t) => t.replace(/^#/, '').toLowerCase())
    .filter(Boolean);
  return terms.some((term) => lower.includes(term));
}

export async function fetchFacebookData(scheme) {
  const dbAccounts = await ConnectedAccount.find({ platform: 'facebook', isActive: true })
    .select('+accessToken')
    .lean();

  const targets = dbAccounts.map((a) => ({
    pageId: a.accountId,
    token: a.accessToken,
    name: a.name,
  }));

  if (env.META_ACCESS_TOKEN && env.META_PAGE_ID && !targets.some((t) => t.pageId === env.META_PAGE_ID)) {
    targets.push({ pageId: env.META_PAGE_ID, token: env.META_ACCESS_TOKEN, name: 'Facebook Page' });
  }

  if (targets.length === 0) {
    return { status: 'not_configured', posts: [], comments: [], creators: [] };
  }

  const posts = [];
  const comments = [];

  for (const target of targets) {
    let res;
    try {
      res = await axios.get(`${META_BASE}/${target.pageId}/posts`, {
        params: {
          access_token: target.token,
          fields: 'id,message,created_time,permalink_url,shares,likes.summary(true),comments.summary(true){id,message,from,created_time,like_count}',
          limit: 25,
        },
        timeout: 15000,
      });
    } catch (err) {
      await handleMetaTokenError(err, 'facebook', target.pageId);
    }

    const rawPosts = (res.data?.data || []).filter((p) => matchesScheme(p.message, scheme));
    for (const p of rawPosts) {
      const likes = Number(p.likes?.summary?.total_count || 0);
      const commentsCount = Number(p.comments?.summary?.total_count || 0);
      const shares = Number(p.shares?.count || 0);

      posts.push({
        platform: 'facebook',
        externalId: p.id,
        externalChannelId: target.pageId,
        authorName: target.name,
        title: '',
        content: p.message || '',
        url: p.permalink_url || '',
        hashtags: [],
        publishedAt: new Date(p.created_time || Date.now()),
        metrics: { views: 0, likes, commentsCount, shares, engagementRate: 0 },
      });

      for (const c of p.comments?.data || []) {
        if (!c.message) continue;
        comments.push({
          platform: 'facebook',
          externalId: c.id,
          postExternalId: p.id,
          authorName: c.from?.name || 'Facebook User',
          text: c.message,
          publishedAt: new Date(c.created_time || Date.now()),
          likeCount: Number(c.like_count || 0),
        });
      }
    }
  }

  return { status: 'success', posts, comments, creators: [] };
}

export async function fetchInstagramData(scheme) {
  const dbAccounts = await ConnectedAccount.find({ platform: 'instagram', isActive: true })
    .select('+accessToken')
    .lean();

  const targets = dbAccounts.map((a) => ({
    igId: a.accountId,
    token: a.accessToken,
    name: a.name,
  }));

  if (env.META_ACCESS_TOKEN && env.META_IG_BUSINESS_ID && !targets.some((t) => t.igId === env.META_IG_BUSINESS_ID)) {
    targets.push({ igId: env.META_IG_BUSINESS_ID, token: env.META_ACCESS_TOKEN, name: 'Instagram Business Account' });
  }

  if (targets.length === 0) {
    return { status: 'not_configured', posts: [], comments: [], creators: [] };
  }

  const tag = (scheme.hashtags?.[0] || scheme.name).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  const posts = [];
  const comments = [];
  const primary = targets[0];

  try {
    const tagSearch = await axios.get(`${META_BASE}/ig_hashtag_search`, {
      params: { user_id: primary.igId, q: tag, access_token: primary.token },
      timeout: 15000,
    });

    const hashtagId = tagSearch.data?.data?.[0]?.id;
    if (hashtagId) {
      const mediaRes = await axios.get(`${META_BASE}/${hashtagId}/recent_media`, {
        params: {
          user_id: primary.igId,
          fields: 'id,caption,permalink,timestamp,like_count,comments_count',
          access_token: primary.token,
        },
        timeout: 15000,
      });

      for (const m of mediaRes.data?.data || []) {
        posts.push({
          platform: 'instagram',
          externalId: m.id,
          externalChannelId: primary.igId,
          authorName: 'Instagram Creator',
          title: '',
          content: m.caption || '',
          url: m.permalink || '',
          hashtags: [tag],
          publishedAt: new Date(m.timestamp || Date.now()),
          metrics: {
            views: 0,
            likes: Number(m.like_count || 0),
            commentsCount: Number(m.comments_count || 0),
            shares: 0,
            engagementRate: 0,
          },
        });
      }
    }
    return { status: 'success', posts, comments, creators: [] };
  } catch (err) {
    const msg = err.response?.data?.error?.message || '';
    if (!msg.includes('Instagram Public Content Access')) {
      await handleMetaTokenError(err, 'instagram', primary.igId);
    }

    for (const target of targets) {
      const ownMediaRes = await axios.get(`${META_BASE}/${target.igId}/media`, {
        params: {
          fields: 'id,caption,permalink,timestamp,like_count,comments_count,comments{id,text,username,timestamp,like_count}',
          limit: 25,
          access_token: target.token,
        },
        timeout: 15000,
      });

      const matched = (ownMediaRes.data?.data || []).filter((m) => matchesScheme(m.caption, scheme));
      for (const m of matched) {
        posts.push({
          platform: 'instagram',
          externalId: m.id,
          externalChannelId: target.igId,
          authorName: target.name,
          title: '',
          content: m.caption || '',
          url: m.permalink || '',
          hashtags: [tag],
          publishedAt: new Date(m.timestamp || Date.now()),
          metrics: {
            views: 0,
            likes: Number(m.like_count || 0),
            commentsCount: Number(m.comments_count || 0),
            shares: 0,
            engagementRate: 0,
          },
        });

        for (const c of m.comments?.data || []) {
          if (!c.text) continue;
          comments.push({
            platform: 'instagram',
            externalId: c.id,
            postExternalId: m.id,
            authorName: c.username || 'Instagram User',
            text: c.text,
            publishedAt: new Date(c.timestamp || Date.now()),
            likeCount: Number(c.like_count || 0),
          });
        }
      }
    }

    return { status: 'success', posts, comments, creators: [] };
  }
}

