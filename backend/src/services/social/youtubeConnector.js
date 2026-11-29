import axios from 'axios';
import { env } from '../../config/env.js';

const YT_BASE = 'https://www.googleapis.com/youtube/v3';

const SPAM_PATTERNS = [
  /https?:\/\//i,
  /\b(subscribe|my channel|telegram|whatsapp|dm me|follow me|click here|earn money|promo)\b/i,
  /^(nice|good|great|super|awesome|thanks|thank you|ok|okay|first|hi|hello|jai hind)[!.\s]*$/i,
];

function isMeaningfulComment(text) {
  if (!text) return false;
  if (SPAM_PATTERNS.some((rx) => rx.test(text))) return false;
  const cleaned = text.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim();
  if (cleaned.length < 15) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  return words.length >= 4;
}

export async function fetchYouTubeData(scheme, maxResults = 50) {
  if (!env.YOUTUBE_API_KEY) {
    return { status: 'not_configured', posts: [], comments: [], creators: [] };
  }

  const query = [scheme.name, ...(scheme.keywords || []).slice(0, 3)].join(' | ');
  const searchRes = await axios.get(`${YT_BASE}/search`, {
    params: {
      key: env.YOUTUBE_API_KEY,
      part: 'snippet',
      type: 'video',
      q: query,
      maxResults,
      order: 'relevance',
      regionCode: 'IN',
    },
    timeout: 15000,
  });

  const items = searchRes.data?.items || [];
  if (items.length === 0) {
    return { status: 'success', posts: [], comments: [], creators: [] };
  }

  const videoIds = items.map((i) => i.id?.videoId).filter(Boolean);
  const channelIds = [...new Set(items.map((i) => i.snippet?.channelId).filter(Boolean))];

  const [videosRes, channelsRes] = await Promise.all([
    axios.get(`${YT_BASE}/videos`, {
      params: { key: env.YOUTUBE_API_KEY, part: 'snippet,statistics', id: videoIds.join(',') },
      timeout: 15000,
    }),
    axios.get(`${YT_BASE}/channels`, {
      params: { key: env.YOUTUBE_API_KEY, part: 'snippet,statistics', id: channelIds.join(',') },
      timeout: 15000,
    }),
  ]);

  const creators = (channelsRes.data?.items || []).map((ch) => ({
    platform: 'youtube',
    externalChannelId: ch.id,
    name: ch.snippet?.title || 'Unknown Channel',
    handle: ch.snippet?.customUrl || '',
    profileUrl: `https://www.youtube.com/channel/${ch.id}`,
    avatarUrl: ch.snippet?.thumbnails?.default?.url || '',
    followersCount: Number(ch.statistics?.subscriberCount || 0),
  }));

  const posts = (videosRes.data?.items || []).map((v) => {
    const views = Number(v.statistics?.viewCount || 0);
    const likes = Number(v.statistics?.likeCount || 0);
    const commentsCount = Number(v.statistics?.commentCount || 0);
    const engagementRate = views > 0 ? Number((((likes + commentsCount) / views) * 100).toFixed(2)) : 0;

    return {
      platform: 'youtube',
      externalId: v.id,
      externalChannelId: v.snippet?.channelId || '',
      authorName: v.snippet?.channelTitle || '',
      title: v.snippet?.title || '',
      content: v.snippet?.description || '',
      url: `https://www.youtube.com/watch?v=${v.id}`,
      hashtags: (v.snippet?.tags || []).slice(0, 10),
      publishedAt: new Date(v.snippet?.publishedAt || Date.now()),
      metrics: { views, likes, commentsCount, shares: 0, engagementRate },
    };
  });

  const comments = [];
  const seenTexts = new Set();

  const commentResults = await Promise.allSettled(
    videoIds.slice(0, 30).map((videoId) =>
      axios.get(`${YT_BASE}/commentThreads`, {
        params: {
          key: env.YOUTUBE_API_KEY,
          part: 'snippet',
          videoId,
          maxResults: 100,
          order: 'relevance',
          textFormat: 'plainText',
        },
        timeout: 12000,
      }).then((cRes) => ({ videoId, items: cRes.data?.items || [] }))
    )
  );

  for (const res of commentResults) {
    if (res.status !== 'fulfilled') continue;
    const { videoId, items: threadItems } = res.value;
    for (const item of threadItems) {
      const top = item.snippet?.topLevelComment;
      const text = top?.snippet?.textDisplay;
      if (!text || !isMeaningfulComment(text)) continue;

      const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim();
      if (seenTexts.has(normalized)) continue;
      seenTexts.add(normalized);

      comments.push({
        platform: 'youtube',
        externalId: top.id,
        postExternalId: videoId,
        authorName: top.snippet.authorDisplayName || 'YouTube User',
        text,
        publishedAt: new Date(top.snippet.publishedAt || Date.now()),
        likeCount: Number(top.snippet.likeCount || 0),
      });
    }
  }

  return { status: 'success', posts, comments, creators };
}

