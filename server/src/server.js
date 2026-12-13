require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const journalRoutes = require('./routes/journalRoutes');
const seedRoutes = require('./routes/seedRoutes');
const seedRequestRoutes = require('./routes/seedRequestRoutes');
const gardenRoutes = require('./routes/gardenRoutes');
const coordinatorRoutes = require('./routes/coordinatorRoutes');
const identificationRoutes = require('./routes/identificationRoutes');
const bookingRoutes = require('./routes/bookingRoutes');
const plantingRoutes = require('./routes/plantingRoutes');
const harvestRoutes = require('./routes/harvestRoutes');
const questionRoutes = require('./routes/questionRoutes');
const calendarRoutes = require('./routes/calendarRoutes');
const taskRoutes = require('./routes/taskRoutes');
const swapRoutes = require('./routes/swapRoutes');
const weatherRoutes = require('./routes/weatherRoutes');
const workshopRoutes = require('./routes/workshopRoutes');
const { notFound, errorHandler } = require('./middleware/error');
const { importAreaApprovals } = require('./services/gardenArea');
const { startWeatherChecks } = require('./services/weather');

const syncImages = require('../scripts/sync-images');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL || '*' }));
app.use(express.json());
app.use(morgan('dev', { skip: (req) => /^\/api\/google-calendar\/callback\/?$/i.test(req.path) }));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

app.use('/api/auth', authRoutes);
app.use('/api/journals', journalRoutes);
app.use('/api/seeds', seedRoutes);
app.use('/api/seed-requests', seedRequestRoutes);
app.use('/api/gardens', gardenRoutes);
app.use('/api/coordinator-applications', coordinatorRoutes);
app.use('/api/identifications', identificationRoutes);
app.use('/api/plot-bookings', bookingRoutes);
app.use('/api/planting-calendar', plantingRoutes);
app.use('/api/harvests', harvestRoutes);
app.use('/api/questions', questionRoutes);
app.use('/api/google-calendar', calendarRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/harvest-swaps', swapRoutes);
app.use('/api/weather', weatherRoutes);
app.use('/api/workshops', workshopRoutes);

app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 1683;

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    await importAreaApprovals();
    await syncImages().catch(error => console.warn('Image sync failed:', error.name, error.code || ''));
    console.log('MongoDB connected');
    app.listen(PORT, () => console.log(`GreenPlot API running on http://127.0.0.1:${PORT}`));
    startWeatherChecks();
  })
  .catch((err) => {
    console.error('Server startup failed:', err.message);
    process.exit(1);
  });
