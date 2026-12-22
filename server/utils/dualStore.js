const mongoose = require("mongoose");
const { getOfflineContext } = require("./offlineStore");

const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");
const PlacementDrive = require("../models/PlacementDrive");
const Application = require("../models/Application");
const Notification = require("../models/Notification");

const SkillCategory = require("../models/SkillCategory");
const StudentSkill = require("../models/StudentSkill");
const SkillPassport = require("../models/SkillPassport");
const SkillQuestion = require("../models/SkillQuestion");
const SkillAssessment = require("../models/SkillAssessment");
const SkillAssessmentAttempt = require("../models/SkillAssessmentAttempt");
const SkillVerificationLog = require("../models/SkillVerificationLog");

const InterviewTypeTemplate = require("../models/InterviewTypeTemplate");
const Interview = require("../models/Interview");
const InterviewMessage = require("../models/InterviewMessage");
const InterviewNote = require("../models/InterviewNote");
const InterviewEvaluation = require("../models/InterviewEvaluation");
const InterviewAuditLog = require("../models/InterviewAuditLog");

const ResumeAnalysis = require("../models/ResumeAnalysis");
const ResumeVerification = require("../models/ResumeVerification");
const CodingProblem = require("../models/CodingProblem");
const CodingSubmission = require("../models/CodingSubmission");
const CodingAssessment = require("../models/CodingAssessment");
const AssessmentResult = require("../models/AssessmentResult");
const AssessmentActivityLog = require("../models/AssessmentActivityLog");
const CodingSnippet = require("../models/CodingSnippet");

const MODELS = {
  users: { Model: User, storeKey: "users" },
  studentProfiles: { Model: StudentProfile, storeKey: "studentProfiles" },
  drives: { Model: PlacementDrive, storeKey: "drives" },
  applications: { Model: Application, storeKey: "applications" },
  notifications: { Model: Notification, storeKey: "notifications" },
  skillCategories: { Model: SkillCategory, storeKey: "skillCategories" },
  studentSkills: { Model: StudentSkill, storeKey: "studentSkills" },
  skillPassports: { Model: SkillPassport, storeKey: "skillPassports" },
  skillQuestions: { Model: SkillQuestion, storeKey: "skillQuestions" },
  skillAssessments: { Model: SkillAssessment, storeKey: "skillAssessments" },
  skillAssessmentAttempts: { Model: SkillAssessmentAttempt, storeKey: "skillAssessmentAttempts" },
  skillVerificationLogs: { Model: SkillVerificationLog, storeKey: "skillVerificationLogs" },
  interviewTypeTemplates: { Model: InterviewTypeTemplate, storeKey: "interviewTypeTemplates" },
  interviews: { Model: Interview, storeKey: "interviews" },
  interviewMessages: { Model: InterviewMessage, storeKey: "interviewMessages" },
  interviewNotes: { Model: InterviewNote, storeKey: "interviewNotes" },
  interviewEvaluations: { Model: InterviewEvaluation, storeKey: "interviewEvaluations" },
  interviewAuditLogs: { Model: InterviewAuditLog, storeKey: "interviewAuditLogs" },
  resumeAnalyses: { Model: ResumeAnalysis, storeKey: "resumeAnalyses" },
  resumeVerifications: { Model: ResumeVerification, storeKey: "resumeVerifications" },
  codingProblems: { Model: CodingProblem, storeKey: "codingProblems" },
  codingSubmissions: { Model: CodingSubmission, storeKey: "codingSubmissions" },
  codingAssessments: { Model: CodingAssessment, storeKey: "codingAssessments" },
  assessmentResults: { Model: AssessmentResult, storeKey: "assessmentResults" },
  assessmentActivityLogs: { Model: AssessmentActivityLog, storeKey: "assessmentActivityLogs" },
  codingSnippets: { Model: CodingSnippet, storeKey: "codingSnippets" },
};

function isMongoOnline() {
  return mongoose.connection.readyState === 1;
}

function toPlain(doc) {
  if (!doc) return null;
  if (typeof doc.toObject === "function") return doc.toObject();
  return JSON.parse(JSON.stringify(doc));
}

function matchesQuery(item, query = {}) {
  for (const [k, v] of Object.entries(query || {})) {
    if (v === undefined) continue;
    const val = item?.[k];
    if (v && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date)) {
      if (v.$in && Array.isArray(v.$in)) {
        const set = v.$in.map(String);
        if (!set.includes(String(val))) return false;
        continue;
      }
      if (v.$ne !== undefined) {
        if (String(val) === String(v.$ne)) return false;
        continue;
      }
    }
    if (v === null) {
      if (val !== null && val !== undefined) return false;
      continue;
    }
    if (String(val ?? "") !== String(v)) return false;
  }
  return true;
}

function compareSort(a, b, sortObj = {}) {
  for (const [field, dir] of Object.entries(sortObj)) {
    const va = a?.[field];
    const vb = b?.[field];
    const na = va instanceof Date ? va.getTime() : typeof va === "string" && /^\d{4}-\d{2}-\d{2}/.test(va) ? new Date(va).getTime() : va;
    const nb = vb instanceof Date ? vb.getTime() : typeof vb === "string" && /^\d{4}-\d{2}-\d{2}/.test(vb) ? new Date(vb).getTime() : vb;
    if (na === nb) continue;
    if (na === undefined || na === null) return dir > 0 ? 1 : -1;
    if (nb === undefined || nb === null) return dir > 0 ? -1 : 1;
    if (na < nb) return dir > 0 ? -1 : 1;
    if (na > nb) return dir > 0 ? 1 : -1;
  }
  return 0;
}

async function findAll(col, query = {}, { sort = null, limit = 0 } = {}) {
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    let q = Model.find(query);
    if (sort) q = q.sort(sort);
    if (limit > 0) q = q.limit(limit);
    const docs = await q.lean();
    return docs;
  }
  const { store } = getOfflineContext();
  let items = (store[storeKey] || []).filter((item) => matchesQuery(item, query));
  if (sort) items = [...items].sort((a, b) => compareSort(a, b, sort));
  if (limit > 0) items = items.slice(0, limit);
  return items.map(toPlain);
}

async function findOne(col, query = {}) {
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    return Model.findOne(query).lean();
  }
  const { store } = getOfflineContext();
  const found = (store[storeKey] || []).find((item) => matchesQuery(item, query));
  return found ? toPlain(found) : null;
}

async function findById(col, id) {
  if (!id) return null;
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Model.findById(id).lean();
  }
  const { store } = getOfflineContext();
  const found = (store[storeKey] || []).find((item) => String(item._id) === String(id));
  return found ? toPlain(found) : null;
}

async function createDoc(col, payload) {
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    const doc = await Model.create(payload);
    return doc.toObject();
  }
  const { store, saveStore, newObjectId } = getOfflineContext();
  const now = new Date().toISOString();
  const doc = {
    _id: newObjectId(),
    ...JSON.parse(JSON.stringify(payload)),
    createdAt: payload.createdAt || now,
    updatedAt: payload.updatedAt || now,
  };
  if (!Array.isArray(store[storeKey])) store[storeKey] = [];
  store[storeKey].unshift(doc);
  saveStore();
  return toPlain(doc);
}

async function updateById(col, id, patch) {
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    if (!mongoose.isValidObjectId(id)) return null;
    return Model.findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true }).lean();
  }
  const { store, saveStore } = getOfflineContext();
  const idx = (store[storeKey] || []).findIndex((item) => String(item._id) === String(id));
  if (idx === -1) return null;
  const updated = {
    ...store[storeKey][idx],
    ...JSON.parse(JSON.stringify(patch)),
    updatedAt: new Date().toISOString(),
  };
  store[storeKey][idx] = updated;
  saveStore();
  return toPlain(updated);
}

async function deleteById(col, id) {
  const { Model, storeKey } = MODELS[col];
  if (isMongoOnline()) {
    if (!mongoose.isValidObjectId(id)) return false;
    const res = await Model.findByIdAndDelete(id);
    return Boolean(res);
  }
  const { store, saveStore } = getOfflineContext();
  const idx = (store[storeKey] || []).findIndex((item) => String(item._id) === String(id));
  if (idx === -1) return false;
  store[storeKey].splice(idx, 1);
  saveStore();
  return true;
}

async function emitUserNotification(req, { userId, title, message, type = "general", link = "" }) {
  if (!userId) return null;
  const notif = await createDoc("notifications", {
    userId: String(userId),
    title: String(title || "Notification").slice(0, 180),
    message: String(message || "").slice(0, 1000),
    type,
    link,
    isRead: false,
  });
  try {
    req?.app?.get("io")?.to(`user:${String(userId)}`).emit("notification:new", notif);
  } catch {}
  return notif;
}

module.exports = {
  isMongoOnline,
  findAll,
  findOne,
  findById,
  createDoc,
  updateById,
  deleteById,
  emitUserNotification,
};
