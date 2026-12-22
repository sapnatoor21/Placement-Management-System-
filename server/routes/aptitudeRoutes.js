const express = require('express');
const mongoose = require('mongoose');
const protect = require('../middleware/authMiddleware');
const allowRoles = require('../middleware/roleMiddleware');
const AptitudeQuestion = require('../models/AptitudeQuestion');
const AptitudeAttempt = require('../models/AptitudeAttempt');

const router = express.Router();
const student = [protect, allowRoles('student')];
const admin = [protect, allowRoles('admin')];

router.get('/questions', ...student, async (req, res) => {
  try {
    const query = { isPublished: true };
    if (req.query.category && req.query.category !== 'All') query.category = req.query.category;
    const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
    const questions = await AptitudeQuestion.aggregate([
      { $match: query },
      { $sample: { size: limit } },
      { $project: { category: 1, difficulty: 1, question: 1, options: 1 } },
    ]);
    res.json({ success: true, questions });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Unable to load aptitude questions.' });
  }
});

router.post('/submit', ...student, async (req, res) => {
  try {
    const answers = req.body?.answers;
    if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: 'Submitted answers are required.' });
    }
    const requestedIds = Array.isArray(req.body?.questionIds) && req.body.questionIds.length
      ? req.body.questionIds.filter(mongoose.isValidObjectId)
      : Object.keys(answers).filter(mongoose.isValidObjectId);

    const questions = await AptitudeQuestion.find({ _id: { $in: requestedIds }, isPublished: true }).lean();
    if (!questions.length) {
      return res.status(400).json({ success: false, message: 'No valid questions were submitted.' });
    }

    const questionMap = new Map(questions.map((q) => [String(q._id), q]));
    const orderedQuestions = requestedIds
      .map((id) => questionMap.get(String(id)))
      .filter(Boolean);

    let score = 0;
    let answeredCount = 0;
    const review = orderedQuestions.map((q) => {
      const raw = answers[String(q._id)];
      const hasAnswer = raw !== undefined && raw !== null && raw !== '';
      const selected = hasAnswer ? Number(raw) : null;
      if (Number.isInteger(selected)) answeredCount++;
      const correct = Number.isInteger(selected) && selected === q.correctAnswer;
      if (correct) score++;
      return {
        questionId: q._id,
        question: q.question,
        category: q.category,
        options: q.options,
        selectedAnswer: Number.isInteger(selected) ? selected : null,
        correctAnswer: q.correctAnswer,
        isCorrect: correct,
        explanation: q.explanation,
      };
    });

    const totalMarks = orderedQuestions.length;
    const wrongCount = Math.max(0, answeredCount - score);
    const unansweredCount = Math.max(0, totalMarks - answeredCount);
    const percentage = totalMarks ? Math.round((score / totalMarks) * 100) : 0;

    const attempt = await AptitudeAttempt.create({
      studentId: req.user._id,
      testType: 'aptitude',
      title: req.body.title || 'Aptitude Practice',
      score,
      totalMarks,
      percentage,
      details: {
        review,
        correctCount: score,
        wrongCount,
        unansweredCount,
        category: req.body.category || 'All',
        durationSeconds: Number(req.body.durationSeconds) || 0,
      },
    });

    res.status(201).json({
      success: true,
      attempt: {
        id: attempt._id,
        _id: attempt._id,
        title: attempt.title,
        score,
        totalMarks,
        percentage,
        correctCount: score,
        wrongCount,
        unansweredCount,
        completedAt: attempt.completedAt,
        review,
      },
    });
  } catch (e) {
    console.error('Aptitude submit failed:', e.message);
    res.status(500).json({ success: false, message: 'Unable to save aptitude result.' });
  }
});

router.get('/history', ...student, async (req, res) => {
  const attempts = await AptitudeAttempt.find({ studentId: req.user._id, testType: 'aptitude' })
    .sort({ completedAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, attempts });
});

router.get('/admin/questions', ...admin, async (_req, res) => {
  const questions = await AptitudeQuestion.find({}).sort({ createdAt: -1 }).lean();
  res.json({ success: true, questions });
});

router.post('/admin/questions', ...admin, async (req, res) => {
  try {
    const q = await AptitudeQuestion.create({ ...req.body, createdBy: req.user._id });
    res.status(201).json({ success: true, question: q });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
});

router.patch('/admin/questions/:id', ...admin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid question ID.' });
  const allowed = ['category', 'difficulty', 'question', 'options', 'correctAnswer', 'explanation', 'isPublished'];
  const data = Object.fromEntries(Object.entries(req.body).filter(([k]) => allowed.includes(k)));
  const q = await AptitudeQuestion.findByIdAndUpdate(req.params.id, data, { new: true, runValidators: true });
  if (!q) return res.status(404).json({ success: false, message: 'Question not found.' });
  res.json({ success: true, question: q });
});

router.delete('/admin/questions/:id', ...admin, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: 'Invalid question ID.' });
  const q = await AptitudeQuestion.findByIdAndDelete(req.params.id);
  if (!q) return res.status(404).json({ success: false, message: 'Question not found.' });
  res.json({ success: true, message: 'Question deleted.' });
});

module.exports = router;
