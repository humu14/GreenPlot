const { createHash, randomBytes } = require('node:crypto');
const { readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const mongoose = require('mongoose');
const User = require('../src/models/User');
const Garden = require('../src/models/Garden');
const CropJournal = require('../src/models/CropJournal');
const Seed = require('../src/models/Seed');
const SeedRequest = require('../src/models/SeedRequest');
const PlotBooking = require('../src/models/PlotBooking');
const PlantingSchedule = require('../src/models/PlantingSchedule');
const PlantIdentification = require('../src/models/PlantIdentification');
const CoordinatorApplication = require('../src/models/CoordinatorApplication');
const AreaCoordinator = require('../src/models/AreaCoordinator');
const Harvest = require('../src/models/Harvest');
const Question = require('../src/models/Question');
const TaskReminder = require('../src/models/TaskReminder');
const HarvestSwap = require('../src/models/HarvestSwap');
const Workshop = require('../src/models/Workshop');
const { areaKey } = require('../src/services/gardenArea');
const demo = require('./demo-data');

const serverDir = path.resolve(__dirname, '..');
const localPhotos = require('../src/services/journalPhotos');
const photoDir = path.join(__dirname, 'demo-photos');
const credentialsPath = path.join(serverDir, 'demo-logins.local.json');
require('dotenv').config({ path: path.join(serverDir, '.env'), quiet: true });

const seedId = (type, key) => new mongoose.Types.ObjectId(
  createHash('sha256').update(`greenplot-demo-v1/${type}/${key}`).digest('hex').slice(0, 24)
);
const userId = (key) => seedId('user', key);
const gardenId = (key) => seedId('garden', key);
const seedKey = (key) => seedId('seed', key);
const today = new Date(`${dhakaDate()}T00:00:00Z`);
const day = (offset) => new Date(today.getTime() + offset * 86400000);
const names = Object.fromEntries(demo.gardens.map(({ key, name }) => [key, name]));

function dhakaDate() {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function credentials() {
  try {
    return JSON.parse(await readFile(credentialsPath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const logins = Object.fromEntries(demo.gardeners.map(([key, name, , role]) => [key, {
    name, role, email: `${key}@demo.greenplot.test`, password: randomBytes(18).toString('base64url'),
  }]));
  try {
    await writeFile(credentialsPath, JSON.stringify(logins, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    return logins;
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return JSON.parse(await readFile(credentialsPath, 'utf8'));
  }
}

async function loadPhotos() {
  return Object.fromEntries(await Promise.all(['rooftop', 'community', 'tomato', 'chili', 'greens'].map(async (key) => {
    const file = path.join(photoDir, `${key}.jpg`);
    const data = await readFile(file);
    if (data.subarray(0, 3).toString('hex') !== 'ffd8ff' || data.length > 3 * 1024 * 1024) {
      throw new Error(`Expected a JPEG of up to 3 MB for ${key}`);
    }
    return [key, { contentType: 'image/jpeg', data }];
  })));
}

async function journalPhoto(key, slot) {
  const filename = `greenplot-demo-${key}-${slot}.jpg`;
  await localPhotos.restore(filename);
  return `/uploads/${filename}`;
}

async function journals() {
  const cases = demo.journals;
  return Promise.all(cases.map(async ([owner, garden, plot, cropIndex, status, visibility, sow], index) => {
    const [cropType, variety, , first, second] = demo.crops[cropIndex];
    const key = `journal-${index + 1}`;
    const [coverPhoto, closeup] = await Promise.all([
      journalPhoto(key, 'cover'),
      journalPhoto(key, 'entry'),
    ]);
    return {
      _id: seedId('journal', key), owner: userId(owner), garden: names[garden], plot: String(plot),
      cropType, variety, status, visibility, sowingDate: day(sow), coverPhoto,
      seedSource: cropIndex === 2 ? 'Saved from last season' : 'GreenPlot Seed Library',
      createdAt: day(sow), updatedAt: day(-2 - index),
      entries: [
        { date: day(sow + 2), note: 'Sowed a small batch and labelled the bed with the variety and sowing date.', stage: 'seed' },
        { date: day(sow + 16), note: first, stage: 'vegetative' },
        { date: day(-2 - index), note: second, stage: status === 'harvested' ? 'harvest' : cropIndex === 2 ? 'vegetative' : 'fruiting', photos: [closeup] },
      ],
    };
  }));
}

function seedOffers() {
  return demo.seeds.map(([key, owner, cropType, variety, stock, unit, growingNotes]) => {
    const inUse = demo.loans.filter((loan) => loan[1] === key && loan[4] === 'approved')
      .reduce((total, loan) => total + loan[3], 0);
    return {
      _id: seedKey(key), owner: userId(owner), cropType, variety, quantity: stock,
      available: stock - inUse, unit, harvestYear: today.getUTCFullYear(), growingNotes,
    };
  });
}

function seedLoans() {
  const owners = Object.fromEntries(demo.seeds.map(([key, owner]) => [key, owner]));
  return demo.loans.map(([key, seed, borrower, quantity, status, message]) => {
    const borrowed = status === 'returned';
    return {
      _id: seedId('request', key), seed: seedKey(seed), owner: userId(owners[seed]), borrower: userId(borrower),
      quantity, status, message, createdAt: day(borrowed ? -85 : -8),
      decidedAt: ['approved', 'declined', 'returned'].includes(status) ? day(borrowed ? -82 : -6) : undefined,
      returnedAt: borrowed ? day(-16) : undefined, returnedQuantity: borrowed ? quantity : undefined,
    };
  });
}

function bookings() {
  const cases = [
    ['nabila', 'dhanmondi', 1, -35, 55, 'approved', -3],
    ['sadia', 'dhanmondi', 1, 5, 75, 'waitlisted'],
    ['arman', 'dhanmondi', 1, 11, 80, 'waitlisted'],
    ['nabila', 'dhanmondi', 2, 9, 75, 'pending'],
    ['arman', 'dhanmondi', 3, -34, 55, 'approved', -29, true],
    ['meher', 'mirpur', 2, -27, 70, 'approved', -4],
    ['sadia', 'mohakhali', 4, -45, 48, 'approved', -2],
    ['nabila', 'mohakhali', 4, 10, 50, 'waitlisted'],
    ['meher', 'banani', 2, 10, 60, 'declined'],
    ['tahsin', 'mohakhali', 6, 12, 40, 'cancelled'],
    ['arman', 'banani', 3, -95, -15, 'released', -77],
  ];
  return cases.map(([gardener, garden, plotNumber, start, end, status, tended, warned], index) => {
    const released = status === 'released';
    const approved = status === 'approved' || released;
    return {
      _id: seedId('booking', index), gardener: userId(gardener), garden: gardenId(garden), plotNumber,
      startsOn: day(start), endsOn: day(end), status, createdAt: day(approved ? start - 4 : -8 + index / 2),
      approvedAt: approved ? day(start - 2) : undefined, lastTendedAt: tended == null ? undefined : day(tended),
      warnedAt: warned ? day(-4) : released ? day(-52) : undefined,
      releaseAfter: warned ? day(3) : released ? day(-45) : undefined, releasedAt: released ? day(-42) : undefined,
    };
  });
}

function identifications(photos) {
  const cases = [
    ['nabila', 'dhanmondi', 'tomato', 'Solanum lycopersicum', 'Tomato', 0.94, 'Stake tall stems and water at soil level.'],
    ['nabila', 'mohakhali', 'greens', 'Amaranthus tricolor', 'Red amaranth', 0.56, 'Keep the soil evenly moist as leaves develop.', 'sadia'],
    ['sadia', 'mohakhali', 'chili', 'Capsicum annuum', 'Chili pepper', 0.58, 'Give the plant a sunny spot and a well-drained container.', 'imran'],
    ['farhana', 'dhanmondi', 'greens', 'Amaranthus tricolor', 'Red amaranth', 0.54, 'Harvest outer leaves as needed.'],
    ['arman', 'banani', 'tomato', 'Solanum lycopersicum', 'Tomato', 0.87, 'Check ties as the stem gets thicker.'],
    ['meher', 'mirpur', 'chili', 'Capsicum annuum', 'Chili pepper', 0.91, 'Water when the upper layer of soil starts to dry.'],
  ];
  return cases.map(([owner, garden, image, species, commonName, confidence, care, confirmedBy], index) => ({
    _id: seedId('identification', index), owner: userId(owner),
    garden: confidence < 0.6 ? gardenId(garden) : undefined,
    photo: { contentType: photos[image].contentType, data: photos[image].data },
    suggestions: [{ species, confidence, commonNames: [commonName], care: [care] }],
    lowConfidence: confidence < 0.6, createdAt: day(-9 + index),
    sharedAt: confidence < 0.6 ? day(-8 + index) : undefined,
    confirmations: confirmedBy ? [{ member: userId(confirmedBy), species }] : [],
  }));
}

function moduleThreeRecords() {
  const harvests = [
    ['nabila', 'Tomato', 'Winter', -3, 2.75, 'kg', 'excellent', 'Picked the ripe fruit from the rooftop trellis.'],
    ['nabila', 'Tomato', 'Winter', -12, 1.6, 'kg', 'good', 'The first large picking from this bed.'],
    ['nabila', 'Tomato', 'Winter', -7, 6, 'count', 'good', 'Six smaller tomatoes went into the kitchen basket.'],
    ['nabila', 'Red amaranth', 'Winter', -5, 0.9, 'kg', 'excellent', 'Cut the outer leaves and left the crowns.'],
    ['nabila', 'Chili pepper', 'Monsoon', -110, 18, 'count', 'fair', 'Picked before the afternoon rain.'],
    ['sadia', 'Chili pepper', 'Winter', -4, 24, 'count', 'good', 'First picking from the shared bed.'],
    ['arman', 'Tomato', 'Winter', -8, 3.2, 'kg', 'good', 'Set aside the softer fruit for cooking.'],
    ['meher', 'Red amaranth', 'Winter', -2, 1.35, 'kg', 'excellent', 'Harvested just before the morning watering.'],
  ].map(([owner, crop, season, offset, quantity, unit, quality, note], index) => ({
    _id: seedId('harvest', index), owner: userId(owner), crop, season, date: day(offset), quantity, unit, quality, note,
  }));
  const questions = [
    {
      key: 'split-tomatoes', author: 'nabila', title: 'Why are my rooftop tomatoes splitting after rain?',
      description: 'The fruits look fine until a heavy shower, then small cracks form around the stem. How can I keep the next batch from splitting?',
      cropTag: 'Tomato', problemTag: 'Watering', accepted: 0, posted: -11,
      answers: [
        ['farhana', 'Keep the potting mix evenly moist between showers. Mulch helps slow drying so the next rain is less of a sudden change.', ['nabila', 'sadia'], -10],
        ['arman', 'I pick fruit just as it starts to color when heavy rain is forecast, then let it finish ripening indoors.', ['meher'], -9],
      ],
    },
    {
      key: 'amaranth-regrowth', author: 'sadia', title: 'Can I get a second harvest from red amaranth?',
      description: 'I have enough leaves for a first picking. Where should I cut if I want the plants to keep growing?',
      cropTag: 'Red amaranth', problemTag: 'Harvesting', posted: -6,
      answers: [['meher', 'Take a few outer leaves from each plant and leave the growing tips. I give the bed time to put on fresh leaves before picking again.', ['farhana'], -5]],
    },
    {
      key: 'chili-flowers', author: 'arman', title: 'Why are chili flowers dropping on my balcony?',
      description: 'The plant gets morning sun and makes plenty of flowers, but few pods set. What should I check first?',
      cropTag: 'Chili pepper', problemTag: 'Flowering', posted: -2, answers: [],
    },
  ].map(({ key, author, accepted, posted, answers, ...question }) => {
    const responses = answers.map(([member, text, voters, answered], index) => ({
      _id: seedId('answer', `${key}/${index}`), author: userId(member), text, votes: voters.map(userId),
      createdAt: day(answered), updatedAt: day(answered),
    }));
    return {
      ...question, _id: seedId('question', key), author: userId(author), answers: responses,
      acceptedAnswer: responses[accepted]?._id ?? null, createdAt: day(posted), updatedAt: day(posted),
    };
  });
  return [[Harvest, harvests], [Question, questions]];
}

async function seedMissing(models) {
  await Promise.all(models.map(([Model]) => Model.init()));
  return mongoose.connection.transaction(async (session) => {
    const counts = [];
    for (const [Model, records] of models) {
      const present = await Model.distinct('_id', { _id: { $in: records.map(({ _id }) => _id) } }).session(session);
      const installed = new Set(present.map(String));
      const missing = records.filter(({ _id }) => !installed.has(String(_id)));
      if (missing.length) await Model.create(missing, { session, ordered: true });
      // Restore empty image fields on demo records only. Preserve replacement photos.
      for (const record of records) {
        if (!installed.has(String(record._id))) continue;
        if (Model === Garden || Model === HarvestSwap) {
          await Model.updateOne({ _id: record._id, 'photos.0': { $exists: false } },
            { $set: { photos: record.photos } }, { session, timestamps: false });
        } else if (Model === PlantIdentification) {
          await Model.updateOne({ _id: record._id, 'photo.data': null },
            { $set: { photo: record.photo } }, { session, timestamps: false });
        } else if (Model === CropJournal) {
          await Model.updateOne({ _id: record._id, coverPhoto: { $in: [null, ''] } },
            { $set: { coverPhoto: record.coverPhoto } }, { session, timestamps: false });
        }
      }
      counts.push(missing.length);
    }
    return counts;
  });
}

async function memberFeatureRecords() {
  const at = (offset, hours) => new Date(Number(day(offset)) + (hours - 6) * 3600000);
  const tasks = [];
  for (const [index, title, offset, hours, repeatDays] of [
    [0, 'Water the tomato beds', -4, 7, 1],
    [0, 'Check the chili supports', 1, 16, 7],
    [6, 'Water the Mohakhali plot', 0, 17, 2],
  ]) {
    const booking = await PlotBooking.findOne({ _id: seedId('booking', index), status: 'approved' }).lean();
    if (!booking || day(offset) < booking.startsOn || day(offset) > booking.endsOn) continue;
    tasks.push({
      _id: seedId('plot-task', title), garden: booking.garden, gardener: booking.gardener, booking: booking._id,
      title, startsAt: at(offset, hours), nextDueAt: at(offset, hours), repeatDays, reminderMinutes: 15,
    });
  }
  const workshops = [
    {
      _id: seedId('workshop', 'trellises'), garden: gardenId('dhanmondi'), organizer: userId('farhana'),
      title: 'Build a rooftop tomato trellis', location: 'Dhanmondi garden tool bench',
      description: 'Tie a rooftop trellis, then practice supporting stems without cutting into them.',
      startsAt: at(5, 10), endsAt: at(5, 11), capacity: 1,
      registrations: [
        { member: userId('nabila'), status: 'confirmed', registeredAt: at(-2, 9) },
        { member: userId('sadia'), status: 'waitlisted', registeredAt: at(-1, 10) },
      ],
    },
    {
      _id: seedId('workshop', 'compost'), garden: gardenId('mohakhali'), organizer: userId('imran'),
      title: 'Compost mixing morning', location: 'Mohakhali compost station',
      description: 'Turn the shared pile and check its moisture before adding dry leaves.',
      startsAt: at(-5, 9), endsAt: at(-5, 11), capacity: 8,
      registrations: [{ member: userId('nabila'), status: 'confirmed', attendance: 'present', registeredAt: at(-8, 10) }],
    },
  ];
  const swaps = [
    ['tomatoes', 'nabila', 'dhanmondi', 'Tomatoes', '2 kg', 'swap', 'tomato', 'open'],
    ['greens', 'sadia', 'mohakhali', 'Red amaranth', '3 bunches', 'giveaway', 'greens', 'open'],
    ['chilies', 'meher', 'mirpur', 'Chili peppers', '15 pieces', 'swap', 'chili', 'pending'],
  ];
  const listings = await Promise.all(swaps.map(async ([key, owner, garden, produce, quantity, mode, photo, status]) => ({
    _id: seedId('swap', key), owner: userId(owner), garden: gardenId(garden), produce, quantity, mode, status,
    pickupStartsAt: at(3, 15), pickupEndsAt: at(3, 17), pickupDetails: 'Meet by the garden entrance.',
    photos: [{ contentType: 'image/jpeg', data: await readFile(path.join(photoDir, `${photo}.jpg`)) }],
    requests: key === 'tomatoes' ? [{ requester: userId('sadia'), message: 'I can bring a bunch of amaranth.' }] : [],
  })));
  return [[TaskReminder, tasks], [HarvestSwap, listings], [Workshop, workshops]];
}

function demoAreas() {
  return demo.gardens.map(({ area, coordinator }) => ({
    _id: areaKey(area), area, coordinator: userId(coordinator),
  }));
}

function demoApplications() {
  return [
    ['sadia', 'Gulshan', 'pending', 'I coordinate Saturday compost sessions and would like to manage the shared beds.'],
    ['imran', 'Banani', 'approved', 'I manage the terrace water supply and shared keys.'],
    ['meher', 'Mirpur', 'rejected', 'I can volunteer for cleanup days and help look after the seedlings.'],
  ].map(([applicant, area, status, note]) => ({
    _id: seedId('application', applicant), applicant: userId(applicant), area,
    note, status, proofUrl: 'https://example.com/',
  }));
}

async function seedDemo() {
  const photos = await loadPhotos();
  const existing = await User.find({ _id: { $in: demo.gardeners.map(([key]) => userId(key)) } }).select('email').lean();
  const logins = existing.length === demo.gardeners.length ? {} : await credentials();
  for (const [key] of demo.gardeners) {
    const account = existing.find(user => user._id.equals(userId(key)));
    if (account) logins[key] = { email: account.email };
  }
  const cropJournals = await journals();
  const models = [
    [User, demo.gardeners.map(([key, name, area, role, memberships]) => ({
      _id: userId(key), name, area, role, gardenMemberships: memberships.map(gardenId),
      email: logins[key].email, password: logins[key].password,
    }))],
    [Garden, demo.gardens.map(({ key, coordinator, image, sizes, ...fields }) => ({
      ...fields, _id: gardenId(key), areaKey: areaKey(fields.area),
      contactEmail: logins[coordinator].email,
      photos: [{ contentType: photos[image].contentType, data: photos[image].data }],
      plots: sizes.map((size, index) => ({
        number: index + 1, size, sunlight: ['full sun', 'full sun', 'partial shade', 'full sun', 'partial shade', 'full shade'][index % 6],
        available: index !== sizes.length - 1,
      })),
    }))],
    [CropJournal, cropJournals],
    [Seed, seedOffers()],
    [SeedRequest, seedLoans()],
    [PlotBooking, bookings()],
    [PlantingSchedule, demo.schedules.map(([crop, season, sowMonths, transplantMonths, harvestMonths, transplantDays, harvestDays]) => ({
      _id: seedId('schedule', `${crop}/${season}`), crop, season, sowMonths, transplantMonths, harvestMonths, transplantDays, harvestDays,
    }))],
    [PlantIdentification, identifications(photos)],
    [CoordinatorApplication, demoApplications()],
  ];

  const counts = await seedMissing(models);
  console.log('Added', models.map(([Model], index) => counts[index] + ' ' + Model.modelName).join(', '));
  if (counts[0]) console.log('New demo credentials saved to', credentialsPath);
}

async function repairAreas() {
  const active = await User.distinct('_id', {
    _id: { $in: demoAreas().map(record => record.coordinator) },
    role: 'coordinator', suspended: { $ne: true },
  });
  const areas = demoAreas().filter(record => active.some(id => id.equals(record.coordinator)));
  const [added] = await seedMissing([[AreaCoordinator, areas]]);
  console.log('Added coordinator areas:', added);
  // Older demo databases used garden names instead of coordinator areas.
  for (const { key, area } of demo.gardens) {
    await Garden.updateOne({ _id: gardenId(key), area: null, areaKey: null },
      { $set: { area, areaKey: areaKey(area) } }, { timestamps: false });
  }
  for (const { _id, area } of demoApplications()) {
    await CoordinatorApplication.updateOne({ _id, area: null }, { $set: { area } }, { timestamps: false });
  }
}

async function main() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    if (process.argv.includes('--areas-only')) {
      await repairAreas();
      return;
    }
    await seedDemo();
    await repairAreas();
    const models = [...moduleThreeRecords(), ...await memberFeatureRecords()];
    const counts = await seedMissing(models);
    console.log(`Added ${models.map(([Model], index) => `${counts[index]} ${Model.modelName}`).join(', ')}.`);
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  console.error(`Demo seeding failed: ${error.name}${error.code ? ` (${error.code})` : ''}`);
  if (error.name === 'ValidationError') console.error(error.message);
  process.exitCode = 1;
});
