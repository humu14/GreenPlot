const router = require('express').Router();
const Application = require('../models/CoordinatorApplication');
const AreaCoordinator = require('../models/AreaCoordinator');
const User = require('../models/User');
const { requireSession, requireRole } = require('../middleware/session');
const { HttpError, asyncHandler } = require('../middleware/error');
const { areaKey, readArea } = require('../services/gardenArea');

router.use(requireSession);

router.get('/', asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { applicant: req.user._id };
  res.json(await Application.find(filter).populate('applicant', 'name email').sort({ createdAt: -1 }));
}));

router.post('/', requireRole('gardener', 'coordinator'), asyncHandler(async (req, res) => {
  const { gardenId, gardenName, gardenAddress, requestNewGarden = false, area, note, proofUrl } = req.body ?? {};
  if (typeof requestNewGarden !== 'boolean') throw new HttpError(400, 'Choose whether to request a new garden');
  if (requestNewGarden && ![gardenName, gardenAddress].every(value => typeof value === 'string' && value.trim())) {
    throw new HttpError(400, 'Enter the garden name and address');
  }
  if (gardenId) throw new HttpError(400, 'Apply to coordinate a neighborhood or area');
  let proof;
  try { proof = new URL(proofUrl); } catch { throw new HttpError(400, 'Provide a valid HTTPS link to your proof'); }
  if (proof.protocol !== 'https:' || proof.username || proof.password) throw new HttpError(400, 'Provide an HTTPS link to your proof');
  if (typeof note !== 'string' || (gardenName !== undefined && typeof gardenName !== 'string')) {
    throw new HttpError(400, 'Enter an application note and an optional proposed garden name');
  }
  const application = await Application.create({
    applicant: req.user._id,
    requestNewGarden,
    gardenAddress: requestNewGarden ? gardenAddress : undefined,
    gardenName,
    area: readArea(area),
    note,
    proofUrl: proof.href,
  });
  res.status(201).json(application);
}));

router.patch('/:id', requireRole('admin'), asyncHandler(async (req, res) => {
  const status = req.body?.status;
  if (!['approved', 'rejected'].includes(status)) throw new HttpError(400, 'Choose approval or rejection');
  await Application.db.transaction(async (session) => {
    const application = await Application.findOneAndUpdate({ _id: req.params.id, status: 'pending' }, { status }, { session, returnDocument: 'after' });
    if (!application) throw new HttpError(409, 'This application is no longer pending');
    if (status === 'approved') {
      if (application.garden || !application.area) {
        throw new HttpError(409, 'Ask the applicant to submit a new area application');
      }
      const applicant = await User.findOne({ _id: application.applicant, role: { $in: ['gardener', 'coordinator'] }, suspended: false }).session(session);
      if (!applicant) throw new HttpError(409, 'The applicant cannot become a coordinator');
      const area = readArea(application.area);
      const key = areaKey(area);
      const assignment = await AreaCoordinator.findById(key).session(session);
      if (assignment && !assignment.coordinator.equals(applicant._id)) {
        const active = await User.exists({ _id: assignment.coordinator, role: 'coordinator', suspended: false }).session(session);
        if (active) throw new HttpError(409, 'This area already has a coordinator');
        assignment.coordinator = applicant._id;
        await assignment.save({ session });
      } else if (!assignment) {
        try {
          await new AreaCoordinator({ _id: key, area, coordinator: applicant._id }).save({ session });
        } catch (error) {
          if (error.code === 11000) throw new HttpError(409, 'This area already has a coordinator');
          throw error;
        }
      }
      applicant.role = 'coordinator';
      await applicant.save({ session });
    }
  });
  res.status(204).end();
}));

module.exports = router;
