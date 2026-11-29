import axios from 'axios';
import { env } from '../../config/env.js';

const X_BASE = 'https://api.twitter.com/2';

export async function fetchXData(scheme, maxResults = 25) {
  if (!env.X_BEARER_TOKEN) {
    return { status: 'not_configured', posts: [], comments: [], creators: [] };
  }

  const terms = [scheme.name, ...(scheme.keywords || []).slice(0, 3)]
    .map((t) => `"${t}"`)
    .join(' OR ');
  const query = `(${terms}) -is:retweet`;

  const res = await axios.get(`${X_BASE}/tweets/search/recent`, {
    headers: { Authorization: `Bearer ${env.X_BEARER_TOKEN}` },
    params: {
      query,
      max_results: Math.min(Math.max(maxResults, 10), 100),
      expansions: 'author_id',
      'tweet.fields': 'created_at,public_metrics,entities',
      'user.fields': 'name,username,public_metrics,profile_image_url',
    },
    timeout: 15000,
  });

  const tweets = res.data?.data || [];
  const users = res.data?.includes?.users || [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const creators = users.map((u) => ({
    platform: 'x',
    externalChannelId: u.id,
    name: u.name || u.username,
    handle: `@${u.username}`,
    profileUrl: `https://x.com/${u.username}`,
    avatarUrl: u.profile_image_url || '',
    followersCount: Number(u.public_metrics?.followers_count || 0),
  }));

  const posts = tweets.map((t) => {
    const author = userMap.get(t.author_id);
    const m = t.public_metrics || {};
    const views = Number(m.impression_count || 0);
    const likes = Number(m.like_count || 0);
    const commentsCount = Number(m.reply_count || 0);
    const shares = Number(m.retweet_count || 0) + Number(m.quote_count || 0);
    const engagementRate =
      views > 0 ? Number((((likes + commentsCount + shares) / views) * 100).toFixed(2)) : 0;

    return {
      platform: 'x',
      externalId: t.id,
      externalChannelId: t.author_id,
      authorName: author?.name || author?.username || 'X User',
      title: '',
      content: t.text,
      url: author?.username ? `https://x.com/${author.username}/status/${t.id}` : '',
      hashtags: (t.entities?.hashtags || []).map((h) => h.tag),
      publishedAt: new Date(t.created_at || Date.now()),
      metrics: { views, likes, commentsCount, shares, engagementRate },
    };
  });

  return { status: 'success', posts, comments: [], creators };
}

