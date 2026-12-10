import axios from 'axios';
import { env } from '../config/env.js';
import { z } from 'zod';
import { ConnectedAccount } from '../models/ConnectedAccount.js';
import {
  getGeminiQuotaStatus,
  testGeminiKey,
  listGeminiKeys,
  addGeminiKey,
  deleteGeminiKey,
  resetGeminiUsage,
} from '../services/ai/aiService.js';
import { AppError, asyncHandler } from '../utils/errors.js';

const META_GRAPH = 'https://graph.facebook.com/v21.0';

export const getMetaAuthUrl = asyncHandler(async (_req, res) => {
  if (!env.META_APP_ID || !env.META_APP_SECRET) {
    throw new AppError(
      'META_APP_ID and META_APP_SECRET must be configured in backend .env to use Continue with Facebook.',
      503,
      'META_OAUTH_NOT_CONFIGURED'
    );
  }

  const params = new URLSearchParams({
    client_id: env.META_APP_ID,
    redirect_uri: env.META_REDIRECT_URI,
    scope: 'pages_show_list,pages_read_engagement,pages_read_user_content,business_management',
    response_type: 'code',
  });

  res.json({
    success: true,
    data: { url: `https://www.facebook.com/v21.0/dialog/oauth?${params.toString()}` },
  });
});

export const metaOAuthCallback = asyncHandler(async (req, res) => {
  const { code, error, error_description: errorDesc } = req.query;

  if (error || !code) {
    const msg = encodeURIComponent(errorDesc || error || 'Authorization cancelled');
    return res.redirect(`${env.FRONTEND_URL}/settings?meta_error=${msg}`);
  }

  try {
    // 1. Exchange code for short-lived user token
    const tokenRes = await axios.get(`${META_GRAPH}/oauth/access_token`, {
      params: {
        client_id: env.META_APP_ID,
        client_secret: env.META_APP_SECRET,
        redirect_uri: env.META_REDIRECT_URI,
        code,
      },
      timeout: 15000,
    });

    // 2. Exchange for 60-day long-lived token
    const longRes = await axios.get(`${META_GRAPH}/oauth/access_token`, {
      params: {
        grant_type: 'fb_exchange_token',
        client_id: env.META_APP_ID,
        client_secret: env.META_APP_SECRET,
        fb_exchange_token: tokenRes.data.access_token,
      },
      timeout: 15000,
    });

    const longToken = longRes.data.access_token;
    const expiresInSec = Number(longRes.data.expires_in || 5184000);
    const tokenExpiresAt = new Date(Date.now() + expiresInSec * 1000);

    // 3. Fetch authorized Facebook Pages & linked Instagram Business accounts
    const accountsRes = await axios.get(`${META_GRAPH}/me/accounts`, {
      params: {
        access_token: longToken,
        fields: 'id,name,access_token,instagram_business_account{id,username,name}',
      },
      timeout: 15000,
    });

    let connectedCount = 0;
    for (const page of accountsRes.data?.data || []) {
      const pageToken = page.access_token || longToken;

      await ConnectedAccount.findOneAndUpdate(
        { platform: 'facebook', accountId: page.id },
        {
          $set: {
            name: page.name || `Page ${page.id}`,
            accessToken: pageToken,
            tokenExpiresAt,
            isActive: true,
          },
        },
        { upsert: true, new: true }
      );
      connectedCount += 1;

      const ig = page.instagram_business_account;
      if (ig?.id) {
        await ConnectedAccount.findOneAndUpdate(
          { platform: 'instagram', accountId: ig.id },
          {
            $set: {
              name: ig.name || ig.username || `IG ${ig.id}`,
              username: ig.username || '',
              linkedPageId: page.id,
              accessToken: pageToken,
              tokenExpiresAt,
              isActive: true,
            },
          },
          { upsert: true, new: true }
        );
        connectedCount += 1;
      }
    }

    return res.redirect(`${env.FRONTEND_URL}/settings?connected=meta&count=${connectedCount}`);
  } catch (err) {
    const msg = encodeURIComponent(err.response?.data?.error?.message || err.message);
    return res.redirect(`${env.FRONTEND_URL}/settings?meta_error=${msg}`);
  }
});

export const listConnectedAccounts = asyncHandler(async (_req, res) => {
  const accounts = await ConnectedAccount.find({ isActive: true }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: accounts });
});

export const disconnectAccount = asyncHandler(async (req, res) => {
  const deleted = await ConnectedAccount.findByIdAndDelete(req.params.id);
  if (!deleted) throw new AppError('Connected account not found', 404, 'ACCOUNT_NOT_FOUND');
  res.json({ success: true, data: { deleted: true } });
});

export const geminiUsage = asyncHandler(async (_req, res) => {
  const data = await getGeminiQuotaStatus();
  res.json({ success: true, data });
});

export const addGeminiKeySchema = z.object({
  label: z.string().min(2).max(80),
  apiKey: z.string().min(20).max(200),
});

export const geminiTest = asyncHandler(async (req, res) => {
  const data = await testGeminiKey(req.body?.keyId || null);
  res.json({ success: true, data });
});

export const getGeminiKeys = asyncHandler(async (_req, res) => {
  const keys = await listGeminiKeys();
  res.json({ success: true, data: keys });
});

export const createGeminiKey = asyncHandler(async (req, res) => {
  const created = await addGeminiKey(req.body);
  res.status(201).json({ success: true, data: created });
});

export const removeGeminiKey = asyncHandler(async (req, res) => {
  const result = await deleteGeminiKey(req.params.id);
  res.json({ success: true, data: result });
});

export const resetUsage = asyncHandler(async (_req, res) => {
  const result = await resetGeminiUsage();
  res.json({ success: true, data: result });
});

