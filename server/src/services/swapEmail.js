const nodemailer = require('nodemailer');
const HarvestSwap = require('../models/HarvestSwap');
const User = require('../models/User');
const { dayMs, timeZone } = require('./gardenTime');

const dhakaTime = new Intl.DateTimeFormat('en-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone });

const subject = 'GreenPlot harvest pickup confirmed';

function gmailCredentials() {
  const user = process.env.GMAIL_USER?.trim();
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, '');
  return user && pass ? { user, pass } : null;
}

function configured() {
  if (gmailCredentials()) return true;
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
}

async function sendGmail(swap, recipients, text, auth) {
  // Only one participant can start an SMTP attempt at a time. A crashed worker's lease expires.
  const lease = new Date(Date.now() + 120000);
  const claim = await HarvestSwap.findOneAndUpdate({
    _id: swap._id, confirmationSentAt: null,
    $or: [{ confirmationLeaseUntil: null }, { confirmationLeaseUntil: { $lte: new Date() } }],
  }, { $set: { confirmationLeaseUntil: lease } }).select('confirmationRecipients');
  if (!claim) return 'retry';
  const filter = { _id: swap._id, confirmationLeaseUntil: lease };
  try {
    const smtp = nodemailer.createTransport({
      service: 'gmail', auth, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    });
    for (const recipient of recipients) {
      if (claim.confirmationRecipients.some(id => id.equals(recipient._id))) continue;
      await smtp.sendMail({ from: auth.user, to: { address: recipient.email }, subject, text });
      const saved = await HarvestSwap.updateOne(filter, { $addToSet: { confirmationRecipients: recipient._id } });
      if (!saved.matchedCount) return 'retry';
    }
    await HarvestSwap.updateOne(filter, { $set: { confirmationSentAt: new Date() } });
    return 'sent';
  } finally {
    await HarvestSwap.updateOne(filter, { $unset: { confirmationLeaseUntil: 1 } });
  }
}

async function confirmPickup(swap) {
  if (swap.confirmationSentAt) return 'sent';
  if (!configured()) return 'unconfigured';
  if (Date.now() - swap.acceptedAt >= dayMs) return 'expired';
  const request = swap.requests.id(swap.acceptedRequest);
  const recipients = await User.find({ _id: { $in: [swap.owner, request.requester] }, suspended: false }).select('email').lean();
  if (recipients.length !== 2) return 'retry';
  const text = [
    `Your GreenPlot ${swap.mode} is confirmed for ${swap.quantity} of ${swap.produce}.`,
    `Pickup starts ${dhakaTime.format(swap.pickupStartsAt)} and ends ${dhakaTime.format(swap.pickupEndsAt)} (Dhaka time).`,
    swap.pickupDetails,
    'Open Harvest Swaps in GreenPlot to review the exchange.',
  ].join('\n\n');
  try {
    const gmail = gmailCredentials();
    if (gmail) return await sendGmail(swap, recipients, text, gmail);
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json', 'Idempotency-Key': `greenplot-swap/${swap._id}/${swap.acceptedRequest}`,
      },
      body: JSON.stringify(recipients.sort((a, b) => a.email.localeCompare(b.email)).map(({ email }) => ({
        from: process.env.RESEND_FROM_EMAIL.trim(), to: [email],
        subject, text,
      }))),
    });
    if (!response.ok) return 'retry';
    const result = await response.json();
    if (result.data?.length !== recipients.length) return 'retry';
    await HarvestSwap.updateOne({ _id: swap._id, confirmationSentAt: null }, { $set: { confirmationSentAt: new Date() } });
    return 'sent';
  } catch {
    return 'retry';
  }
}

module.exports = { configured, confirmPickup };
