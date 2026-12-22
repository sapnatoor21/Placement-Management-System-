const mongoose = require('mongoose');

const testCaseSchema = new mongoose.Schema(
  {
    input: { type: String, default: '' },
    expectedOutput: { type: String, default: '' },
    explanation: { type: String, default: '' },
    isHidden: { type: Boolean, default: false },
  },
  { _id: false }
);

const codingProblemSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard'], default: 'Easy' },
    topic: { type: String, default: 'Arrays', trim: true },
    tags: { type: [String], default: [] },
    description: { type: String, required: true },
    inputFormat: { type: String, default: '' },
    outputFormat: { type: String, default: '' },
    constraints: { type: [String], default: [] },
    supportedLanguages: {
      type: [String],
      default: ['python', 'java', 'cpp', 'javascript'],
    },
    starterCode: {
      python: { type: String, default: '' },
      java: { type: String, default: '' },
      cpp: { type: String, default: '' },
      javascript: { type: String, default: '' },
    },
    sampleTestCases: { type: [testCaseSchema], default: [] },
    hiddenTestCases: { type: [testCaseSchema], default: [] },
    timeLimitSec: { type: Number, default: 2, min: 1, max: 10 },
    memoryLimitKb: { type: Number, default: 128000, min: 32000, max: 512000 },
    marks: { type: Number, default: 100, min: 10 },
    isPublished: { type: Boolean, default: true },
    createdBy: { type: String, default: 'system' },
  },
  { timestamps: true }
);

module.exports = mongoose.models.CodingProblem || mongoose.model('CodingProblem', codingProblemSchema);
