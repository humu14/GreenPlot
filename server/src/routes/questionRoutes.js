const router = require('express').Router();
const { isObjectIdOrHexString } = require('mongoose');
const Question = require('../models/Question');
const { HttpError } = require('../middleware/error');
const { requireSession } = require('../middleware/session');
const { readText, escapeRegex, exactText } = require('../middleware/text');

router.use(requireSession);

const pageSize = 20;
const authorName = 'name';

router.get('/', async (req, res) => {
  const search = readText(req.query.search, 'search', 160);
  const tag = readText(req.query.tag, 'tag', 60);
  const pageInput = req.query.page ?? '1';
  if (typeof pageInput !== 'string' || !/^[1-9]\d{0,3}$/.test(pageInput)) {
    throw new HttpError(400, 'Enter a valid page number');
  }
  const page = Number(pageInput);
  const filters = [];
  if (search) {
    const match = new RegExp(escapeRegex(search), 'i');
    filters.push({ $or: [{ title: match }, { description: match }] });
  }
  if (tag) {
    const match = exactText(tag);
    filters.push({ $or: [{ cropTag: match }, { problemTag: match }] });
  }
  const questions = await Question.aggregate([
    { $match: filters.length ? { $and: filters } : {} },
    { $sort: { createdAt: -1, _id: -1 } },
    { $skip: (page - 1) * pageSize },
    { $limit: pageSize + 1 },
    { $project: {
      author: 1, title: 1, cropTag: 1, problemTag: 1, createdAt: 1, acceptedAnswer: 1,
      answerCount: { $size: '$answers' },
    } },
  ]);
  const hasMore = questions.length > pageSize && page < 9999;
  res.json({ questions: await Question.populate(questions.slice(0, pageSize), { path: 'author', select: authorName }), hasMore });
});

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const question = await Question.create({
    author: req.user._id,
    title: readText(body.title, 'title', 160, true),
    description: readText(body.description, 'description', 5000, true),
    cropTag: readText(body.cropTag, 'crop tag', 60, true),
    problemTag: readText(body.problemTag, 'problem tag', 60, true),
  });
  res.status(201).json({ _id: question._id });
});

router.get('/:id', async (req, res) => {
  const question = await Question.findById(req.params.id).select('-__v')
    .populate('author answers.author', authorName).lean();
  if (!question) throw new HttpError(404, 'Question not found');
  const accepted = String(question.acceptedAnswer);
  question.answers = question.answers.map(({ votes, ...answer }) => ({
    ...answer,
    accepted: String(answer._id) === accepted,
    upvoted: votes.some((voter) => voter.equals(req.user._id)),
    voteCount: votes.length,
  })).sort((a, b) => Number(b.accepted) - Number(a.accepted) || b.voteCount - a.voteCount || a.createdAt - b.createdAt);
  res.json(question);
});

router.post('/:id/answers', async (req, res) => {
  const text = readText(req.body?.text, 'answer', 5000, true);
  const result = await Question.updateOne({ _id: req.params.id }, {
    $push: { answers: { author: req.user._id, text } },
  }, { runValidators: true });
  if (!result.matchedCount) throw new HttpError(404, 'Question not found');
  res.sendStatus(201);
});

router.param('answerId', (req, res, next, answerId) => {
  if (!isObjectIdOrHexString(answerId)) return next(new HttpError(400, 'Invalid answer ID'));
  next();
});

router.put('/:id/answers/:answerId/accepted', async (req, res) => {
  const { id, answerId } = req.params;
  const question = await Question.findById(id).select('author').lean();
  if (!question) throw new HttpError(404, 'Question not found');
  if (!question.author.equals(req.user._id)) throw new HttpError(403, 'Only the asker can accept an answer');
  const result = await Question.updateOne({ _id: id, 'answers._id': answerId }, {
    $set: { acceptedAnswer: answerId },
  });
  if (!result.matchedCount) throw new HttpError(404, 'Answer not found');
  res.sendStatus(204);
});

async function setVote(req, res) {
  const { id, answerId } = req.params;
  const voter = req.user._id;
  const answer = { _id: answerId };
  const isUpvote = req.method === 'PUT';
  if (isUpvote) answer.author = { $ne: voter };
  const result = await Question.updateOne({ _id: id, answers: { $elemMatch: answer } }, {
    [isUpvote ? '$addToSet' : '$pull']: { 'answers.$.votes': voter },
  });
  if (!result.matchedCount) {
    if (isUpvote && await Question.exists({ _id: id, answers: { $elemMatch: { _id: answerId, author: voter } } })) {
      throw new HttpError(403, 'You can upvote answers from other members');
    }
    throw new HttpError(404, 'Answer not found');
  }
  res.sendStatus(204);
}

router.route('/:id/answers/:answerId/upvote').put(setVote).delete(setVote);

module.exports = router;
