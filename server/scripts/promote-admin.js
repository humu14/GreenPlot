require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const User = require('../src/models/User');

async function run() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !process.env.MONGO_URI) throw new Error('Set MONGO_URI and run npm run promote-admin -- <existing-user-email>');
  await mongoose.connect(process.env.MONGO_URI);
  const result = await User.updateOne({ email, suspended: false }, { role: 'admin' });
  if (!result.matchedCount) throw new Error('No active account found for that email');
  console.log('The account now has administrator access.');
}

run().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
