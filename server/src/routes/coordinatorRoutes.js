const router = require('express').Router();
const Application = require('../models/CoordinatorApplication');
const Garden = require('../models/Garden');
const User = require('../models/User');
const { requireSession, requireRole } = require('../middleware/session');
const { HttpError, asyncHandler } = require('../middleware/error');
const { areaKey, coordinatorAreaKeys, readArea } = require('../services/gardenArea');

router.use(requireSession);

router.get('/', asyncHandler(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { applicant: req.user._id };
  res.json(await Application.find(filter).populate('applicant', 'name email').sort({ createdAt: -1 }));
}));

router.post('/', requireRole('gardener', 'coordinator'), asyncHandler(async (req, res) => {
  const { gardenId, gardenName, area, note, proofUrl } = req.body ?? {};
  let proof;
  try { proof = new URL(proofUrl); } catch { throw new HttpError(400, 'Provide a valid HTTPS link to your proof'); }
  if (proof.protocol !== 'https:' || proof.username || proof.password) throw new HttpError(400, 'Provide an HTTPS link to your proof');
  if (typeof note !== 'string' || (gardenName !== undefined && typeof gardenName !== 'string')) {
    throw new HttpError(400, 'Enter an application note and an optional proposed garden name');
  }
  const garden = gardenId && await Garden.findOne({ _id: gardenId, status: 'approved' }).select('name area');
  if (gardenId && !garden) throw new HttpError(404, 'Garden not found');
  const application = await Application.create({
    applicant: req.user._id,
    garden: garden?._id,
    gardenName: garden?.name ?? gardenName,
    area: garden ? garden.area : readArea(area),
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
      const applicant = await User.findOne({ _id: application.applicant, role: { $in: ['gardener', 'coordinator'] }, suspended: false }).session(session);
      if (!applicant) throw new HttpError(409, 'The applicant cannot become a coordinator');
      if (application.garden) {
        const assignment = await Garden.updateOne(
          { _id: application.garden, status: 'approved' },
          { $addToSet: { additionalCoordinators: application.applicant }, $inc: { __v: 1 } },
          { session },
        );
        if (!assignment.matchedCount) throw new HttpError(409, 'The garden is no longer available for assignment');
      } else {
        if (!application.area) throw new HttpError(409, 'Ask the applicant to resubmit with an area before approving');
        if (!coordinatorAreaKeys(applicant).includes(areaKey(application.area))) applicant.coordinatorAreas.push(application.area);
      }
      applicant.role = 'coordinator';
      await applicant.save({ session });
    }
  });
  res.status(204).end();
}));

module.exports = router;
