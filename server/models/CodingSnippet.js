const mongoose = require("mongoose");

const codingSnippetSchema = new mongoose.Schema(
  {
    studentId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    language: { type: String, required: true, trim: true, maxlength: 40 },
    sourceCode: { type: String, required: true, maxlength: 50000 },
    stdin: { type: String, default: "", maxlength: 10000 },
    lastStatus: { type: String, default: "", maxlength: 80 },
    lastOutput: { type: String, default: "", maxlength: 10000 },
    lastError: { type: String, default: "", maxlength: 10000 },
    lastRunAt: { type: Date, default: null },
  },
  { timestamps: true }
);

codingSnippetSchema.index({ studentId: 1, updatedAt: -1 });

module.exports =
  mongoose.models.CodingSnippet || mongoose.model("CodingSnippet", codingSnippetSchema);
