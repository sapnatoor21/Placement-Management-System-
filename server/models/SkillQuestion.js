const mongoose = require("mongoose");

const QUESTION_TYPES = [
  "mcq",
  "multiple_select",
  "true_false",
  "output_prediction",
  "code_writing",
  "debugging",
  "sql_query",
  "short_answer",
  "practical_task",
  "project_task",
];

const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

const skillQuestionSchema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    ownerRole: {
      type: String,
      enum: ["recruiter", "admin"],
      default: "recruiter",
    },
    companyName: { type: String, default: "", trim: true, maxlength: 150 },
    skill: { type: String, required: true, trim: true, maxlength: 100, index: true },
    category: { type: String, default: "Programming", trim: true, maxlength: 80 },
    difficulty: { type: String, enum: DIFFICULTIES, default: "Intermediate", index: true },
    type: { type: String, enum: QUESTION_TYPES, required: true, index: true },
    statement: { type: String, required: true, trim: true, maxlength: 5000 },
    codeSnippet: { type: String, default: "", maxlength: 10000 },
    options: { type: [String], default: [] },
    correctAnswer: { type: String, default: "", maxlength: 2000 },
    correctAnswers: { type: [String], default: [] },
    explanation: { type: String, default: "", maxlength: 2000 },
    evaluationCriteria: { type: String, default: "", maxlength: 2000 },
    marks: { type: Number, default: 5, min: 1, max: 100 },
    timeAllocationSeconds: { type: Number, default: 0, min: 0 },
    codingConfig: {
      languageIds: { type: [Number], default: [] },
      starterCode: { type: mongoose.Schema.Types.Mixed, default: {} },
      testCases: {
        type: [
          {
            input: { type: String, default: "" },
            expectedOutput: { type: String, default: "" },
            isHidden: { type: Boolean, default: false },
          },
        ],
        default: [],
      },
    },
    sqlConfig: {
      schemaSql: { type: String, default: "" },
      seedSql: { type: String, default: "" },
      sampleTablesDescription: { type: String, default: "" },
      expectedQuery: { type: String, default: "" },
      orderMatters: { type: Boolean, default: false },
    },
    isStandardTemplate: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SkillQuestion ||
  mongoose.model("SkillQuestion", skillQuestionSchema);

module.exports.QUESTION_TYPES = QUESTION_TYPES;
module.exports.DIFFICULTIES = DIFFICULTIES;
