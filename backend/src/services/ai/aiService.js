import axios from 'axios';
import { env } from '../../config/env.js';
import { SocialPost } from '../../models/SocialPost.js';
import { Comment } from '../../models/Comment.js';
import { AIInsight } from '../../models/AIInsight.js';
import { PublicProblem } from '../../models/PublicProblem.js';
import { Scheme } from '../../models/Scheme.js';
import { ApiUsage } from '../../models/ApiUsage.js';
import { GeminiKey } from '../../models/GeminiKey.js';
import { classifyLocally, isUnnecessaryComment } from './localNlp.js';
import { AppError } from '../../utils/errors.js';

function todayUTC() {
  return new Date().toISOString().slice(0, 10);
}

async function recordGeminiUsage(model, status, errorMessage = '') {
  const retryMatch = errorMessage.match(/retry in ([\w.]+)/i);
  const retryAfter = retryMatch ? retryMatch[1] : '';
  const isSuccess = status === 'ok';
  const isQuota = status === 'quota_exceeded';

  await ApiUsage.findOneAndUpdate(
    { service: 'gemini', date: todayUTC(), model },
    {
      $inc: {
        requestsCount: 1,
        successCount: isSuccess ? 1 : 0,
        quotaErrorCount: isQuota ? 1 : 0,
      },
      $set: {
        lastStatus: status,
        lastError: isSuccess ? '' : errorMessage.slice(0, 300),
        retryAfter,
        lastCheckedAt: new Date(),
      },
    },
    { upsert: true }
  ).catch(() => {});
}

export async function getGeminiQuotaStatus() {
  const today = todayUTC();
  const records = await ApiUsage.find({ service: 'gemini', date: today })
    .sort({ requestsCount: -1 })
    .lean();

  const totals = records.reduce(
    (acc, r) => {
      acc.requestsCount += r.requestsCount;
      acc.successCount += r.successCount;
      acc.quotaErrorCount += r.quotaErrorCount;
      return acc;
    },
    { requestsCount: 0, successCount: 0, quotaErrorCount: 0 }
  );

  return {
    date: today,
    configured: Boolean(env.GEMINI_API_KEY),
    activeModel: env.GEMINI_MODEL,
    totals,
    models: records,
  };
}

function maskKey(key) {
  if (!key || key.length < 10) return '****';
  return `${key.slice(0, 6)}...${key.slice(-4)}`;
}

async function getCandidateKeys() {
  const today = todayUTC();
  const dbKeys = await GeminiKey.find({ isActive: true }).select('+apiKey').sort({ createdAt: 1 }).lean();

  const candidates = [];
  for (const k of dbKeys) {
    // Reset daily status if it's a new UTC day
    const isSameDay = k.lastUsedDate === today;
    if (isSameDay && k.lastStatus === 'quota_exceeded') continue;
    candidates.push({ id: k._id, apiKey: k.apiKey });
  }

  if (env.GEMINI_API_KEY && !candidates.some((c) => c.apiKey === env.GEMINI_API_KEY)) {
    candidates.push({ id: null, apiKey: env.GEMINI_API_KEY });
  }
  return candidates;
}

async function updateKeyStats(keyId, status, errorMessage = '') {
  if (!keyId) return;
  const today = todayUTC();
  const existing = await GeminiKey.findById(keyId).select('lastUsedDate').lean();
  const sameDay = existing?.lastUsedDate === today;
  const retryMatch = errorMessage.match(/retry in ([\w.]+)/i);

  const updateOp = sameDay
    ? {
        $set: {
          lastStatus: status,
          lastError: status === 'ok' ? '' : errorMessage.slice(0, 300),
          retryAfter: retryMatch ? retryMatch[1] : '',
          lastCheckedAt: new Date(),
        },
        $inc: {
          requestsToday: 1,
          successToday: status === 'ok' ? 1 : 0,
        },
      }
    : {
        $set: {
          lastStatus: status,
          lastError: status === 'ok' ? '' : errorMessage.slice(0, 300),
          retryAfter: retryMatch ? retryMatch[1] : '',
          lastUsedDate: today,
          lastCheckedAt: new Date(),
          requestsToday: 1,
          successToday: status === 'ok' ? 1 : 0,
        },
      };

  await GeminiKey.updateOne({ _id: keyId }, updateOp).catch(() => {});
}

export async function listGeminiKeys() {
  const today = todayUTC();
  const keys = await GeminiKey.find().sort({ createdAt: -1 }).lean();
  return keys.map((k) => ({
    ...k,
    requestsToday: k.lastUsedDate === today ? k.requestsToday : 0,
    successToday: k.lastUsedDate === today ? k.successToday : 0,
    lastStatus: k.lastUsedDate !== today && k.lastStatus === 'quota_exceeded' ? 'untested' : k.lastStatus,
  }));
}

export async function addGeminiKey({ label, apiKey }) {
  const trimmed = apiKey.trim();
  if (trimmed.length < 20) {
    throw new AppError('Invalid Gemini API key format', 400, 'INVALID_API_KEY');
  }
  const maskedKey = maskKey(trimmed);
  const existing = await GeminiKey.findOne({ maskedKey, label: label.trim() });
  if (existing) {
    throw new AppError('A key with this label already exists', 409, 'KEY_EXISTS');
  }
  const doc = await GeminiKey.create({
    label: label.trim(),
    apiKey: trimmed,
    maskedKey,
  });
  return { _id: doc._id, label: doc.label, maskedKey: doc.maskedKey, lastStatus: doc.lastStatus };
}

export async function deleteGeminiKey(id) {
  const deleted = await GeminiKey.findByIdAndDelete(id);
  if (!deleted) throw new AppError('Gemini key not found', 404, 'KEY_NOT_FOUND');
  return { deleted: true };
}

export async function resetGeminiUsage() {
  await ApiUsage.deleteMany({ service: 'gemini', date: todayUTC() });
  return { reset: true };
}

export async function testGeminiKey(keyId = null) {
  let targetKey = env.GEMINI_API_KEY;
  if (keyId) {
    const doc = await GeminiKey.findById(keyId).select('+apiKey').lean();
    if (!doc) throw new AppError('Gemini key not found', 404, 'KEY_NOT_FOUND');
    targetKey = doc.apiKey;
  } else {
    const candidates = await getCandidateKeys();
    if (candidates.length > 0) {
      targetKey = candidates[0].apiKey;
      keyId = candidates[0].id;
    }
  }

  if (!targetKey) {
    throw new AppError('No Gemini API key configured. Add one in Settings.', 503, 'AI_NOT_CONFIGURED');
  }

  const model = env.GEMINI_MODEL;
  const started = Date.now();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${targetKey}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: 'OK' }] }] }),
    signal: AbortSignal.timeout(15000),
  });

  const data = await res.json();
  const latencyMs = Date.now() - started;

  if (res.ok) {
    await Promise.all([recordGeminiUsage(model, 'ok'), updateKeyStats(keyId, 'ok')]);
    return { ok: true, model, latencyMs, status: 'ok', message: 'Gemini API key is active and responding.' };
  }

  const msg = data?.error?.message || `Gemini HTTP ${res.status}`;
  const status = res.status === 429 ? 'quota_exceeded' : res.status === 503 ? 'high_demand' : 'error';
  await Promise.all([recordGeminiUsage(model, status, msg), updateKeyStats(keyId, status, msg)]);

  const retryMatch = msg.match(/retry in ([\w.]+)/i);
  return {
    ok: false,
    model,
    latencyMs,
    status,
    retryAfter: retryMatch ? retryMatch[1] : '',
    message: msg,
  };
}

async function callGemini(prompt, jsonMode = true) {
  const candidates = await getCandidateKeys();
  if (candidates.length === 0) {
    throw new AppError(
      'No active Gemini API keys available. Add a key in Settings or .env.',
      503,
      'AI_NOT_CONFIGURED'
    );
  }

  const models = [
    ...new Set([
      'gemini-3.5-flash-lite',
      'gemini-flash-lite-latest',
      env.GEMINI_MODEL,
      'gemini-flash-latest',
    ]),
  ];
  let lastError = null;

  for (const candidate of candidates) {
    for (const model of models) {
      try {
        const isGemma = model.startsWith('gemma-');
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${candidate.apiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              ...(jsonMode && !isGemma ? { responseMimeType: 'application/json' } : {}),
              temperature: jsonMode ? 0.2 : 0.4,
            },
          }),
          signal: AbortSignal.timeout(18000),
        });

        const data = await res.json();
        if (!res.ok) {
          const msg = data?.error?.message || `Gemini HTTP ${res.status}`;
          lastError = new Error(msg);
          const usageStatus = res.status === 429 ? 'quota_exceeded' : res.status === 503 ? 'high_demand' : 'error';
          await Promise.all([recordGeminiUsage(model, usageStatus, msg), updateKeyStats(candidate.id, usageStatus, msg)]);
          if (res.status === 429) {
            // Quota exhausted for this key -> immediately rotate to next key in pool
            break;
          }
          if (res.status === 503) {
            await new Promise((r) => setTimeout(r, 700));
          }
          continue;
        }

        let rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) {
          lastError = new Error('Empty response from Gemini API');
          await recordGeminiUsage(model, 'error', 'Empty response from Gemini API');
          continue;
        }
        await Promise.all([recordGeminiUsage(model, 'ok'), updateKeyStats(candidate.id, 'ok')]);
        if (jsonMode) {
          rawText = rawText.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
          return JSON.parse(rawText);
        }
        return rawText;
      } catch (err) {
        lastError = err;
      }
    }
  }

  throw new AppError(lastError?.message || 'Gemini API request failed', 502, 'AI_BAD_RESPONSE');
}

async function callGeminiJSON(prompt) {
  return callGemini(prompt, true);
}

export async function analyzePendingContent(schemeId = null, batchSize = 25, maxBatches = 60) {
  const scopeFilter = schemeId ? { schemeId } : {};
  const baseFilter = { 'sentiment.label': 'unprocessed', ...scopeFilter };

  let processedPosts = 0;
  let processedComments = 0;
  let removedIrrelevantComments = 0;

  // Clean up any existing greeting/spam comments in scope
  const existingComments = await Comment.find(scopeFilter).select('_id text').lean();
  const noiseIds = existingComments.filter((c) => isUnnecessaryComment(c.text)).map((c) => c._id);
  if (noiseIds.length > 0) {
    await Comment.deleteMany({ _id: { $in: noiseIds } });
    removedIrrelevantComments += noiseIds.length;
  }

  const [allPosts, allComments] = await Promise.all([
    SocialPost.find(baseFilter).limit(batchSize * maxBatches).lean(),
    Comment.find(baseFilter).limit(batchSize * maxBatches).lean(),
  ]);

  const chunk = (arr, size) =>
    Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

  const postChunks = chunk(allPosts, batchSize);
  const commentChunks = chunk(allComments, batchSize);

  const processPostChunk = async (posts) => {
    let results;
    try {
      const prompt = `Analyze these government scheme social media posts. Return a JSON array with one object per item:
[{"id": string, "sentiment": "positive"|"negative"|"neutral", "score": number (-1 to 1), "topics": string[], "misinformationFlagged": boolean, "misinformationReason": string}]
Items:
${JSON.stringify(posts.map((p) => ({ id: String(p._id), text: `${p.title} ${p.content}`.slice(0, 500) })))}`;
      results = await callGeminiJSON(prompt);
    } catch {
      results = posts.map((p) => {
        const local = classifyLocally(`${p.title} ${p.content}`);
        return {
          id: String(p._id),
          sentiment: local.sentiment,
          score: local.score,
          topics: local.topics,
          misinformationFlagged: false,
          misinformationReason: '',
        };
      });
    }

    const ops = (Array.isArray(results) ? results : []).map((r) => {
      const label = ['positive', 'negative', 'neutral'].includes(r.sentiment) ? r.sentiment : 'neutral';
      return {
        updateOne: {
          filter: { _id: r.id },
          update: {
            $set: {
              sentiment: { label, score: Number(r.score || 0) },
              topics: Array.isArray(r.topics) ? r.topics.slice(0, 5) : [],
              misinformationFlag: {
                flagged: Boolean(r.misinformationFlagged),
                reason: r.misinformationReason || '',
              },
            },
          },
        },
      };
    });
    if (ops.length > 0) {
      await SocialPost.bulkWrite(ops);
      processedPosts += ops.length;
    }
  };

  const processCommentChunk = async (comments) => {
    let results;
    try {
      const prompt = `You are filtering and classifying citizen comments on Indian government schemes.
For each comment:
- Set "relevant": true ONLY if it contains meaningful feedback, an opinion, a question, a complaint, or discussion about the scheme, government, eligibility, benefits, or implementation.
- Set "relevant": false for spam, self-promotion, channel plugs, emojis-only, generic praise/filler, or unrelated chatter.
- Classify "sentiment" strictly as "positive", "negative", or "neutral".
Return a JSON array with one object per item:
[{"id": string, "relevant": boolean, "sentiment": "positive"|"negative"|"neutral", "score": number (-1 to 1), "topics": string[], "isComplaint": boolean, "isQuestion": boolean}]
Items:
${JSON.stringify(comments.map((c) => ({ id: String(c._id), text: c.text.slice(0, 350) })))}`;
      results = await callGeminiJSON(prompt);
    } catch {
      results = comments.map((c) => ({
        id: String(c._id),
        ...classifyLocally(c.text),
      }));
    }

    const irrelevantIds = [];
    const ops = [];
    for (const r of Array.isArray(results) ? results : []) {
      if (r.relevant === false) {
        irrelevantIds.push(r.id);
        continue;
      }
      const label = ['positive', 'negative', 'neutral'].includes(r.sentiment) ? r.sentiment : 'neutral';
      ops.push({
        updateOne: {
          filter: { _id: r.id },
          update: {
            $set: {
              sentiment: { label, score: Number(r.score || 0) },
              topics: Array.isArray(r.topics) ? r.topics.slice(0, 4) : [],
              isComplaint: Boolean(r.isComplaint),
              isQuestion: Boolean(r.isQuestion),
            },
          },
        },
      });
    }
    if (ops.length > 0) {
      await Comment.bulkWrite(ops);
      processedComments += ops.length;
    }
    if (irrelevantIds.length > 0) {
      await Comment.deleteMany({ _id: { $in: irrelevantIds } });
      removedIrrelevantComments += irrelevantIds.length;
    }
  };

  // Process sequentially so free-tier Gemini never gets burst 503s and stays well under Vercel's 60s limit
  for (const chunkItems of postChunks) {
    await processPostChunk(chunkItems);
  }
  for (const chunkItems of commentChunks) {
    await processCommentChunk(chunkItems);
  }

  return { processedPosts, processedComments, removedIrrelevantComments };
}

export async function generateStrategicInsights(schemeId = null) {
  const match = schemeId ? { schemeId } : {};
  const [scheme, recentPosts, recentComments] = await Promise.all([
    schemeId ? Scheme.findById(schemeId).lean() : null,
    SocialPost.find(match).sort({ publishedAt: -1 }).limit(30).lean(),
    Comment.find(match).sort({ publishedAt: -1 }).limit(50).lean(),
  ]);

  if (recentPosts.length === 0 && recentComments.length === 0) {
    throw new AppError(
      'No ingested social media data available yet. Sync a scheme first before generating AI insights.',
      400,
      'NO_DATA_FOR_INSIGHTS'
    );
  }

  const prompt = `You are an AI advisor for Indian government departments analyzing real public social media feedback.
Scheme scope: ${scheme ? `${scheme.name} (${scheme.department})` : 'All monitored government schemes'}
Posts sample (${recentPosts.length}):
${JSON.stringify(recentPosts.slice(0, 15).map((p) => ({ platform: p.platform, sentiment: p.sentiment?.label, topics: p.topics, text: (p.title || p.content).slice(0, 220) })))}
Citizen comments sample (${recentComments.length}):
${JSON.stringify(recentComments.slice(0, 25).map((c) => ({ platform: c.platform, sentiment: c.sentiment?.label, isComplaint: c.isComplaint, isQuestion: c.isQuestion, text: c.text.slice(0, 180) })))}

Generate 3 to 5 concrete, evidence-based strategic recommendations as a JSON array:
[{"priority": "high"|"medium"|"low", "category": "awareness"|"concern"|"misinformation"|"strategy", "title": string, "summary": string, "recommendedAction": string}]`;

  const generated = await callGeminiJSON(prompt);
  const docs = (Array.isArray(generated) ? generated : []).map((item) => ({
    schemeId: schemeId || null,
    priority: ['high', 'medium', 'low'].includes(item.priority) ? item.priority : 'medium',
    category: ['awareness', 'concern', 'misinformation', 'strategy'].includes(item.category)
      ? item.category
      : 'strategy',
    title: item.title,
    summary: item.summary,
    recommendedAction: item.recommendedAction,
    evidenceCount: recentPosts.length + recentComments.length,
    generatedByModel: env.GEMINI_MODEL,
  }));

  const saved = await AIInsight.insertMany(docs);
  return saved;
}

export async function detectPublicProblems(schemeId = null) {
  const match = schemeId ? { schemeId } : {};
  const [scheme, problemComments, negativePosts] = await Promise.all([
    schemeId ? Scheme.findById(schemeId).lean() : null,
    Comment.find({
      ...match,
      $or: [
        { 'sentiment.label': 'negative' },
        { isComplaint: true },
        { isQuestion: true },
      ],
    })
      .sort({ likeCount: -1, publishedAt: -1 })
      .limit(80)
      .lean(),
    SocialPost.find({
      ...match,
      $or: [{ 'sentiment.label': 'negative' }, { 'misinformationFlag.flagged': true }],
    })
      .sort({ viralScore: -1 })
      .limit(20)
      .lean(),
  ]);

  if (problemComments.length === 0 && negativePosts.length === 0) {
    throw new AppError(
      'No negative feedback, complaints, or questions found yet. Sync and classify social data first.',
      400,
      'NO_PROBLEMS_DATA'
    );
  }

  const prompt = `You are an AI Public Problem Detection System for Indian government departments.
Analyze these real citizen complaints, questions, and negative social posts.
Scope: ${scheme ? `${scheme.name} (${scheme.department})` : 'All monitored government schemes'}

Citizen complaints/questions (${problemComments.length}):
${JSON.stringify(problemComments.slice(0, 50).map((c) => ({ likes: c.likeCount, text: c.text.slice(0, 220) })))}

Negative/flagged posts (${negativePosts.length}):
${JSON.stringify(negativePosts.slice(0, 10).map((p) => ({ text: (p.title || p.content).slice(0, 220) })))}

Cluster the recurring public issues into 3 to 6 distinct, concrete Public Problems as a JSON array:
[{
  "title": string (concise problem headline),
  "category": "payment_delay"|"eligibility_confusion"|"portal_technical"|"corruption_fraud"|"lack_of_awareness"|"implementation_gap"|"misinformation"|"other",
  "severity": "critical"|"high"|"medium"|"low",
  "mentionCount": number (estimated count from the provided items),
  "summary": string (what citizens are experiencing and why),
  "recommendedAction": string (specific corrective action for the department),
  "sampleEvidence": string[] (2-3 exact short quotes from the provided items)
}]`;

  const detected = await callGeminiJSON(prompt);
  const validCategories = [
    'payment_delay',
    'eligibility_confusion',
    'portal_technical',
    'corruption_fraud',
    'lack_of_awareness',
    'implementation_gap',
    'misinformation',
    'other',
  ];
  const validSeverities = ['critical', 'high', 'medium', 'low'];

  const docs = (Array.isArray(detected) ? detected : []).map((item) => ({
    schemeId: schemeId || null,
    title: item.title,
    category: validCategories.includes(item.category) ? item.category : 'other',
    severity: validSeverities.includes(item.severity) ? item.severity : 'medium',
    status: 'detected',
    mentionCount: Math.max(1, Number(item.mentionCount || 1)),
    summary: item.summary,
    recommendedAction: item.recommendedAction,
    sampleEvidence: Array.isArray(item.sampleEvidence) ? item.sampleEvidence.slice(0, 3) : [],
    detectedByModel: env.GEMINI_MODEL,
  }));

  return PublicProblem.insertMany(docs);
}

export async function chatAboutProblems({ question, schemeId = null, history = [] }) {
  const match = schemeId ? { schemeId } : {};

  const [scheme, problems, sampleComments] = await Promise.all([
    schemeId ? Scheme.findById(schemeId).lean() : null,
    PublicProblem.find(match).populate('schemeId', 'name department').sort({ createdAt: -1 }).limit(15).lean(),
    Comment.find({
      ...match,
      $or: [{ 'sentiment.label': 'negative' }, { isComplaint: true }, { isQuestion: true }],
    })
      .sort({ likeCount: -1, publishedAt: -1 })
      .limit(25)
      .lean(),
  ]);

  const recentHistory = (history || [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Officer' : 'Assistant'}: ${String(m.text || '').slice(0, 400)}`)
    .join('\n');

  const prompt = `You are the MIRA AI Public Problem Assistant helping Indian government officers investigate real citizen issues.
Answer strictly using the real detected problems and citizen feedback below. If the data does not contain enough information, say so clearly—never invent statistics or fake quotes.
Keep your answer concise, structured, and actionable.

Scope: ${scheme ? `${scheme.name} (${scheme.department})` : 'All monitored schemes'}

Detected Public Problems (${problems.length}):
${JSON.stringify(problems.map((p) => ({
  title: p.title,
  scheme: p.schemeId?.name || 'General',
  category: p.category,
  severity: p.severity,
  status: p.status,
  mentions: p.mentionCount,
  summary: p.summary,
  recommendedAction: p.recommendedAction,
  evidence: p.sampleEvidence,
})))}

Top Citizen Complaints / Questions (${sampleComments.length}):
${JSON.stringify(sampleComments.slice(0, 15).map((c) => ({
  platform: c.platform,
  region: c.region || 'unspecified',
  likes: c.likeCount,
  text: c.text.slice(0, 200),
})))}

${recentHistory ? `Recent Conversation:\n${recentHistory}\n` : ''}
Officer Question: ${question}`;

  const reply = await callGemini(prompt, false);
  return { reply: reply.trim() };
}

