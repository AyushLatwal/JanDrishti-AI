import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { OutreachCampaign } from '../models/OutreachCampaign.js';
import { Creator } from '../models/Creator.js';
import { Scheme } from '../models/Scheme.js';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

function getTransporter() {
  if (!env.SMTP_HOST || !env.SMTP_USER || !env.SMTP_PASS) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
}

export async function createOutreachCampaign(payload, userId) {
  const [scheme, creator] = await Promise.all([
    Scheme.findById(payload.schemeId),
    Creator.findById(payload.creatorId),
  ]);
  if (!scheme) throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
  if (!creator) throw new AppError('Creator not found', 404, 'CREATOR_NOT_FOUND');

  const campaign = await OutreachCampaign.create({
    ...payload,
    initiatedBy: userId,
    sentAt: payload.status === 'sent' ? new Date() : null,
  });

  if (payload.status === 'sent' && payload.recipientEmail) {
    await dispatchOutreachEmail(campaign, scheme, creator);
  }

  return campaign;
}

async function dispatchOutreachEmail(campaign, scheme, creator) {
  const transporter = getTransporter();
  if (!transporter) {
    logger.warn({ campaignId: campaign._id }, 'SMTP not configured; outreach recorded without email dispatch');
    return false;
  }

  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: campaign.recipientEmail,
    subject: `[Official Collaboration] ${scheme.name} - ${campaign.title}`,
    text: `Dear ${creator.name},\n\nThe ${scheme.department} invites you for a voluntary public awareness collaboration regarding ${scheme.name}.\n\nVerified Information Brief:\n${campaign.verifiedBrief}\n\nRegards,\nJanDrishti Government Outreach`,
  });
  return true;
}

export async function listOutreachCampaigns(filter = {}) {
  return OutreachCampaign.find(filter)
    .populate('schemeId', 'name department')
    .populate('creatorId', 'name handle platform followersCount')
    .populate('initiatedBy', 'name email department')
    .sort({ createdAt: -1 })
    .lean();
}

export async function updateOutreachCampaign(id, updates) {
  const campaign = await OutreachCampaign.findById(id);
  if (!campaign) throw new AppError('Outreach campaign not found', 404, 'OUTREACH_NOT_FOUND');

  Object.assign(campaign, updates);
  if (updates.status === 'sent' && !campaign.sentAt) {
    campaign.sentAt = new Date();
  }
  await campaign.save();
  return campaign;
}

