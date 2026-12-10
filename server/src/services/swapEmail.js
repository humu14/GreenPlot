const HarvestSwap = require('../models/HarvestSwap');
const User = require('../models/User');
const { dayMs, timeZone } = require('./gardenTime');

const dhakaTime = new Intl.DateTimeFormat('en-BD', { dateStyle: 'medium', timeStyle: 'short', timeZone });

function configured() {
  return Boolean(process.env.RESEND_API_KEY?.trim() && process.env.RESEND_FROM_EMAIL?.trim());
}

async function confirmPickup(swap) {
  if (swap.confirmationSentAt) return 'sent';
  if (!configured()) return 'unconfigured';
  // Resend remembers batch idempotency keys for 24 hours.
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
    const response = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
        'Content-Type': 'application/json', 'Idempotency-Key': `greenplot-swap/${swap._id}/${swap.acceptedRequest}`,
      },
      body: JSON.stringify(recipients.sort((a, b) => a.email.localeCompare(b.email)).map(({ email }) => ({
        from: process.env.RESEND_FROM_EMAIL.trim(), to: [email],
        subject: 'GreenPlot harvest pickup confirmed', text,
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
