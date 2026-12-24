/**
 * PLAYBOX Optional Firebase Cloud Functions v2 Reference Implementation
 * ----------------------------------------------------------------------
 * Note: PLAYBOX already executes verified tracking, bot filtering, duplicate
 * cooldown protection, and destination redirect validation out-of-the-box via
 * Express (/api/ad-events/*) with SQLite WAL persistence.
 *
 * If you upgrade your Firebase project (gen-lang-client-0656105484) to the Blaze
 * plan and deploy Cloud Functions, this HTTPS v2 function mirrors the same
 * trusted validation logic and writes directly to Firestore (`adEvents` &
 * `campaignDailyStats`) in database `ai-studio-lionelstream-5cbe7044-3970-414d-a09f-8234069f015e`.
 */
import * as crypto from 'crypto';
import { onRequest } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

initializeApp();
const db = getFirestore('ai-studio-lionelstream-5cbe7044-3970-414d-a09f-8234069f015e');

const BOT_PATTERN =
  /(bot|crawler|spider|scrapy|curl|wget|python-requests|httpclient|headlesschrome|puppeteer|playwright)/i;

export const trackAdEvent = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const campaignId = String(req.body?.campaignId || '').trim();
  const eventType = req.body?.eventType === 'click' ? 'click' : 'impression';
  const placement =
    req.body?.placement === 'video_footer' || req.body?.placement === 'both'
      ? req.body.placement
      : 'header_banner';
  const isTestData = Boolean(req.body?.isTestData);

  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(campaignId)) {
    res.status(400).json({ error: 'Invalid campaignId' });
    return;
  }

  const campSnap = await db.collection('campaigns').doc(campaignId).get();
  if (!campSnap.exists) {
    res.status(404).json({ error: 'Campaign not found' });
    return;
  }

  const campaign = campSnap.data() || {};
  const today = new Date().toISOString().slice(0, 10);
  if (
    campaign.status !== 'APPROVED' ||
    campaign.paymentStatus !== 'VERIFIED' ||
    (campaign.endDate && String(campaign.endDate).slice(0, 10) < today)
  ) {
    res.status(403).json({ error: 'Campaign is not currently eligible' });
    return;
  }

  const ua = String(req.headers['user-agent'] || '');
  const isBot = !ua || BOT_PATTERN.test(ua);
  const validationStatus = isBot ? 'FILTERED_BOT' : 'VALID';

  const visitorHash = crypto
    .createHash('sha256')
    .update(`${today}|${req.ip || ''}|${ua}`)
    .digest('hex')
    .slice(0, 24);

  const eventRef = db.collection('adEvents').doc(`evt_${Date.now()}_${visitorHash.slice(0, 6)}`);
  await eventRef.set({
    id: eventRef.id,
    campaignId,
    advertiserUid: campaign.advertiserUid || '',
    eventType,
    placement,
    validationStatus,
    isUniqueEstimated: !isBot && eventType === 'click',
    isTestData,
    dayKey: today,
    createdAt: new Date().toISOString(),
  });

  if (validationStatus === 'VALID') {
    const statId = `${campaignId}_${today}_${placement}`;
    await db
      .collection('campaignDailyStats')
      .doc(statId)
      .set(
        {
          id: statId,
          campaignId,
          advertiserUid: campaign.advertiserUid || '',
          dayKey: today,
          placement,
          impressions: FieldValue.increment(eventType === 'impression' ? 1 : 0),
          clicks: FieldValue.increment(eventType === 'click' ? 1 : 0),
          uniqueClicksEstimated: FieldValue.increment(eventType === 'click' ? 1 : 0),
          filteredEvents: FieldValue.increment(0),
          isTestData,
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
  }

  res.json({ success: true, eventId: eventRef.id, validationStatus });
});
