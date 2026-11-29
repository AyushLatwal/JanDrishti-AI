import { z } from 'zod';
import {
  createOutreachCampaign,
  listOutreachCampaigns,
  updateOutreachCampaign,
} from '../services/outreachService.js';
import { asyncHandler } from '../utils/errors.js';

export const createOutreachSchema = z.object({
  schemeId: z.string().min(1),
  creatorId: z.string().min(1),
  title: z.string().min(3).max(200),
  verifiedBrief: z.string().min(10).max(5000),
  recipientEmail: z.string().email().optional().or(z.literal('')),
  status: z.enum(['draft', 'sent']).optional().default('draft'),
});

export const updateOutreachSchema = z.object({
  status: z.enum(['draft', 'sent', 'accepted', 'declined', 'completed']).optional(),
  responseNotes: z.string().max(2000).optional(),
  campaignPostUrls: z.array(z.string().url()).optional(),
  measuredReach: z.number().nonnegative().optional(),
});

export const listOutreach = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.schemeId) filter.schemeId = req.query.schemeId;
  if (req.query.status) filter.status = req.query.status;
  const campaigns = await listOutreachCampaigns(filter);
  res.json({ success: true, data: campaigns });
});

export const createOutreach = asyncHandler(async (req, res) => {
  const campaign = await createOutreachCampaign(req.body, req.user._id);
  res.status(201).json({ success: true, data: campaign });
});

export const updateOutreach = asyncHandler(async (req, res) => {
  const campaign = await updateOutreachCampaign(req.params.id, req.body);
  res.json({ success: true, data: campaign });
});

