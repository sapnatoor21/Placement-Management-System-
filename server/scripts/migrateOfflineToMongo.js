#!/usr/bin/env node
/**
 * Safe, idempotent migration utility: server/.offline-db.json -> MongoDB Atlas.
 *
 * Usage:
 *   node server/scripts/migrateOfflineToMongo.js --dry-run
 *   node server/scripts/migrateOfflineToMongo.js --execute
 *   node server/scripts/migrateOfflineToMongo.js --execute --merge
 *
 * Guarantees:
 * - Defaults to --dry-run (no database writes unless --execute is passed).
 * - Creates a timestamped backup copy of server/.offline-db.json before writing.
 * - Uses idempotent upserts keyed by _id (no duplicates on repeated runs).
 * - Refuses to merge into non-empty target collections unless --merge is explicitly passed.
 * - Verifies collection counts before and after migration.
 */

const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const mongoose = require("mongoose");

const OFFLINE_DB_PATH = path.join(__dirname, "..", ".offline-db.json");

const COLLECTION_MODELS = [
  ["users", () => require("../models/User")],
  ["studentProfiles", () => require("../models/StudentProfile")],
  ["drives", () => require("../models/PlacementDrive")],
  ["applications", () => require("../models/Application")],
  ["announcements", () => require("../models/Announcement")],
  ["resources", () => require("../models/Resource")],
  ["successStories", () => require("../models/SuccessStory")],
  ["enquiries", () => require("../models/Enquiry")],
  ["notifications", () => require("../models/Notification")],
  ["aptitudeQuestions", () => require("../models/AptitudeQuestion")],
  ["aptitudeAttempts", () => require("../models/AptitudeAttempt")],
  ["mockInterviews", () => require("../models/MockInterviewEvaluation")],
  ["reminders", () => require("../models/Reminder")],
  ["resumeStudios", () => require("../models/ResumeStudioDocument")],
  ["uploadedResumes", () => require("../models/Resume")],
  ["staffEmails", () => require("../models/StaffEmail")],
  ["skillCategories", () => require("../models/SkillCategory")],
  ["studentSkills", () => require("../models/StudentSkill")],
  ["skillPassports", () => require("../models/SkillPassport")],
  ["skillQuestions", () => require("../models/SkillQuestion")],
  ["skillAssessments", () => require("../models/SkillAssessment")],
  ["skillAssessmentAttempts", () => require("../models/SkillAssessmentAttempt")],
  ["skillVerificationLogs", () => require("../models/SkillVerificationLog")],
  ["interviewTypeTemplates", () => require("../models/InterviewTypeTemplate")],
  ["interviews", () => require("../models/Interview")],
  ["codingProblems", () => require("../models/CodingProblem")],
  ["codingSubmissions", () => require("../models/CodingSubmission")],
  ["codingAssessments", () => require("../models/CodingAssessment")],
];

function parseArgs(argv) {
  const execute = argv.includes("--execute");
  const merge = argv.includes("--merge");
  return { dryRun: !execute, execute, merge };
}

function toObjectIdIfValid(val) {
  if (typeof val === "string" && /^[0-9a-fA-F]{24}$/.test(val)) {
    return new mongoose.Types.ObjectId(val);
  }
  return val;
}

async function main() {
  const { dryRun, execute, merge } = parseArgs(process.argv.slice(2));
  console.log(`=== JSON-to-MongoDB Migration (${dryRun ? "DRY RUN" : "EXECUTE"}${merge ? " + MERGE" : ""}) ===`);

  if (!fs.existsSync(OFFLINE_DB_PATH)) {
    console.error("Offline database file not found:", OFFLINE_DB_PATH);
    process.exit(1);
  }

  const offlineData = JSON.parse(fs.readFileSync(OFFLINE_DB_PATH, "utf8"));
  const summary = [];
  for (const [key] of COLLECTION_MODELS) {
    const arr = Array.isArray(offlineData[key]) ? offlineData[key] : [];
    summary.push({ key, count: arr.length });
  }

  console.log("Source record counts in server/.offline-db.json:");
  for (const row of summary) {
    if (row.count > 0) console.log(`  - ${row.key}: ${row.count}`);
  }

  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "";
  if (!mongoUri) {
    console.log("\nMONGODB_URI is not configured in environment.");
    console.log("Add MONGODB_URI to Settings > Secrets (or server/.env) and re-run with --execute.");
    if (execute) process.exit(1);
    return;
  }

  if (dryRun) {
    console.log("\nDry run complete. No changes written. Pass --execute to migrate after confirming backups.");
    return;
  }

  // Create timestamped backup before touching MongoDB
  const backupPath = `${OFFLINE_DB_PATH}.bak-${Date.now()}`;
  fs.copyFileSync(OFFLINE_DB_PATH, backupPath);
  console.log("Backup created:", backupPath);

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 8000 });
  console.log("Connected to MongoDB:", mongoose.connection.host);

  try {
    // Safety check: refuse silent write into non-empty collections without --merge
    const nonEmpty = [];
    for (const [key, loadModel] of COLLECTION_MODELS) {
      const items = Array.isArray(offlineData[key]) ? offlineData[key] : [];
      if (items.length === 0) continue;
      let Model;
      try {
        Model = loadModel();
      } catch {
        continue;
      }
      const existingCount = await Model.collection.countDocuments();
      if (existingCount > 0) nonEmpty.push(`${key} (${existingCount})`);
    }

    if (nonEmpty.length > 0 && !merge) {
      console.error(
        "Aborting migration: target MongoDB already has records in:",
        nonEmpty.join(", "),
        "\nRe-run with --execute --merge if you intentionally want idempotent upserts into these collections."
      );
      process.exitCode = 1;
      return;
    }

    const report = [];
    for (const [key, loadModel] of COLLECTION_MODELS) {
      const items = Array.isArray(offlineData[key]) ? offlineData[key] : [];
      if (items.length === 0) continue;
      let Model;
      try {
        Model = loadModel();
      } catch (err) {
        console.warn(`Skipping ${key}: model load failed (${err.message})`);
        continue;
      }

      let upserted = 0;
      let matched = 0;
      for (const rawDoc of items) {
        const doc = { ...rawDoc };
        if (!doc._id) continue;
        doc._id = toObjectIdIfValid(doc._id);
        const res = await Model.collection.replaceOne(
          { _id: doc._id },
          doc,
          { upsert: true }
        );
        if (res.upsertedCount > 0) upserted += 1;
        else matched += 1;
      }
      const finalCount = await Model.collection.countDocuments();
      report.push({ key, source: items.length, upserted, matched, targetTotal: finalCount });
    }

    console.log("\nMigration verification report:");
    for (const r of report) {
      console.log(
        `  - ${r.key}: source=${r.source}, inserted=${r.upserted}, updated=${r.matched}, targetTotal=${r.targetTotal}`
      );
    }
    console.log("\nMigration finished. server/.offline-db.json was preserved and backed up.");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  console.error("Migration error:", err.message);
  process.exit(1);
});
