const crypto = require("crypto");
const {
  findAll,
  findOne,
  findById,
  createDoc,
  updateById,
  emitUserNotification,
} = require("../utils/dualStore");
const {
  DEFAULT_SKILL_CATEGORIES,
  STANDARD_SEED_ASSESSMENTS,
  DEFAULT_PREDEFINED_INTERVIEW_TYPES,
} = require("../utils/skillProofDefaults");
const { runIsolatedSqlQuery } = require("../utils/sqlSandboxService");
const { evaluateCodingTestCases } = require("../utils/codeExecutionService");
const { generateStructuredJson } = require("../utils/aiProviderService");

const AUTO_GRADABLE_TYPES = new Set([
  "mcq",
  "multiple_select",
  "true_false",
  "output_prediction",
  "sql_query",
]);

const CODE_TYPES = new Set(["code_writing", "debugging"]);
const MANUAL_TYPES = new Set(["short_answer", "practical_task", "project_task"]);

let seededDefaults = false;

async function ensureSkillProofDefaults() {
  if (seededDefaults) return;
  const existingCategories = await findAll("skillCategories", {});
  if (existingCategories.length === 0) {
    for (const cat of DEFAULT_SKILL_CATEGORIES) {
      await createDoc("skillCategories", {
        ...cat,
        isDefault: true,
        isActive: true,
      });
    }
  }

  const existingAssessments = await findAll("skillAssessments", { assessmentKind: "platform_standard" });
  if (existingAssessments.length === 0) {
    const adminUsers = await findAll("users", { role: "admin" });
    const adminId = adminUsers[0]?._id ? String(adminUsers[0]._id) : "650000000000000000000001";

    for (const tpl of STANDARD_SEED_ASSESSMENTS) {
      const qIds = [];
      let totalMarks = 0;
      for (const q of tpl.questions) {
        const createdQ = await createDoc("skillQuestions", {
          ownerId: adminId,
          ownerRole: "admin",
          companyName: "SkillProof Standard",
          skill: tpl.targetSkill,
          category: tpl.category,
          difficulty: q.difficulty || tpl.difficulty,
          type: q.type,
          statement: q.statement,
          codeSnippet: q.codeSnippet || "",
          options: q.options || [],
          correctAnswer: q.correctAnswer || "",
          correctAnswers: q.correctAnswers || [],
          explanation: q.explanation || "",
          evaluationCriteria: q.evaluationCriteria || "",
          marks: q.marks || 5,
          codingConfig: q.codingConfig || { languageIds: [], starterCode: {}, testCases: [] },
          sqlConfig: q.sqlConfig || { schemaSql: "", seedSql: "", sampleTablesDescription: "", expectedQuery: "", orderMatters: false },
          isStandardTemplate: true,
          isActive: true,
        });
        qIds.push(createdQ._id);
        totalMarks += Number(q.marks || 5);
      }

      const passingPct = tpl.passingPercentage || 60;
      await createDoc("skillAssessments", {
        title: tpl.title,
        description: tpl.description,
        assessmentKind: "platform_standard",
        targetSkill: tpl.targetSkill,
        category: tpl.category,
        jobRole: tpl.jobRole,
        difficulty: tpl.difficulty,
        durationMinutes: tpl.durationMinutes,
        questionCount: qIds.length,
        maxMarks: totalMarks,
        passingMarks: Math.ceil((totalMarks * passingPct) / 100),
        passingPercentage: passingPct,
        deadline: null,
        allowedAttempts: 3,
        negativeMarkingEnabled: false,
        negativeMarksPerWrong: 0,
        randomizeQuestions: false,
        instructions: tpl.instructions,
        availability: "all_students",
        selectedStudentIds: [],
        companyName: "Placement Cell Platform Standard",
        createdBy: adminId,
        createdByRole: "admin",
        questionIds: qIds,
        isPublished: true,
        isActive: true,
      });
    }
  }

  const existingInterviewTypes = await findAll("interviewTypeTemplates", { isPredefined: true });
  if (existingInterviewTypes.length === 0) {
    for (const item of DEFAULT_PREDEFINED_INTERVIEW_TYPES) {
      await createDoc("interviewTypeTemplates", {
        ...item,
        isPredefined: true,
        isActive: true,
      });
    }
  }

  seededDefaults = true;
}

function sanitizeQuestionForStudent(q, includeAnswers = false) {
  if (!q) return null;
  const copy = {
    _id: String(q._id),
    skill: q.skill,
    category: q.category,
    difficulty: q.difficulty,
    type: q.type,
    statement: q.statement,
    codeSnippet: q.codeSnippet || "",
    options: Array.isArray(q.options) ? q.options : [],
    marks: Number(q.marks || 5),
    timeAllocationSeconds: Number(q.timeAllocationSeconds || 0),
    evaluationCriteria: includeAnswers ? q.evaluationCriteria || "" : "",
    codingConfig: q.codingConfig
      ? {
          languageIds: q.codingConfig.languageIds || [],
          starterCode: q.codingConfig.starterCode || {},
          testCases: (q.codingConfig.testCases || [])
            .filter((tc) => includeAnswers || !tc.isHidden)
            .map((tc) => ({
              input: tc.input || "",
              expectedOutput: tc.expectedOutput || "",
              isHidden: Boolean(tc.isHidden),
            })),
        }
      : undefined,
    sqlConfig: q.sqlConfig
      ? {
          schemaSql: q.sqlConfig.schemaSql || "",
          seedSql: q.sqlConfig.seedSql || "",
          sampleTablesDescription: q.sqlConfig.sampleTablesDescription || "",
          orderMatters: Boolean(q.sqlConfig.orderMatters),
          ...(includeAnswers ? { expectedQuery: q.sqlConfig.expectedQuery || "" } : {}),
        }
      : undefined,
  };
  if (includeAnswers) {
    copy.correctAnswer = q.correctAnswer || "";
    copy.correctAnswers = q.correctAnswers || [];
    copy.explanation = q.explanation || "";
  }
  return copy;
}

function normalizeStr(val) {
  return String(val ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

function setsEqual(arrA, arrB) {
  const a = new Set((arrA || []).map(normalizeStr).filter(Boolean));
  const b = new Set((arrB || []).map(normalizeStr).filter(Boolean));
  if (a.size !== b.size) return false;
  for (const item of a) {
    if (!b.has(item)) return false;
  }
  return true;
}

function generateCertificateId(assessmentId, studentId, attemptNumber = 1) {
  const hash = crypto
    .createHash("sha256")
    .update(`${String(assessmentId)}:${String(studentId)}:${Number(attemptNumber || 1)}`)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
  return `SP-${hash}`;
}

const DESCRIPTIVE_EVAL_SCHEMA = {
  type: "OBJECT",
  properties: {
    awardedMarks: { type: "NUMBER" },
    feedback: { type: "STRING" },
    keyStrengths: { type: "ARRAY", items: { type: "STRING" } },
    missingConcepts: { type: "ARRAY", items: { type: "STRING" } },
  },
  required: ["awardedMarks", "feedback"],
};

async function evaluateDescriptiveWithAI({ question, answerText, maxMarks }) {
  const cleaned = String(answerText || "").trim();
  const limitMarks = Number(maxMarks || question?.marks || 5);
  if (!cleaned) {
    return {
      awardedMarks: 0,
      feedback: "No response provided (0 marks).",
      evaluationMethod: "unanswered",
      failed: false,
      error: "",
    };
  }

  const systemInstruction = [
    "You are an impartial technical assessment grader for a university Placement Management System.",
    "Evaluate the student's descriptive/practical answer strictly against the question statement, evaluation criteria, and expected concepts.",
    "Award fair partial marks proportional to accuracy, completeness, and technical clarity.",
    `awardedMarks must be a number between 0 and ${limitMarks}.`,
    "Keep feedback concise, constructive, and specific (2-3 sentences max).",
    "Return JSON only matching the requested schema.",
  ].join(" ");

  const userPrompt = [
    `Question Type: ${question?.type || "short_answer"}`,
    `Skill: ${question?.skill || "General"}`,
    `Difficulty: ${question?.difficulty || "Intermediate"}`,
    `Max Marks: ${limitMarks}`,
    `Question Statement:\n${String(question?.statement || "").trim()}`,
    question?.evaluationCriteria
      ? `Evaluation Criteria / Rubric:\n${String(question.evaluationCriteria).trim()}`
      : "",
    question?.explanation
      ? `Reference Explanation / Key Concepts:\n${String(question.explanation).trim()}`
      : "",
    question?.correctAnswer
      ? `Reference Answer:\n${String(question.correctAnswer).trim()}`
      : "",
    `Student Answer:\n${cleaned.slice(0, 6000)}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const maxTries = 2;
  let lastError = "";
  for (let attempt = 1; attempt <= maxTries; attempt += 1) {
    try {
      const parsed = await generateStructuredJson(
        systemInstruction,
        userPrompt,
        DESCRIPTIVE_EVAL_SCHEMA,
        { timeoutMs: 25000 }
      );
      const rawMarks = Number(parsed?.awardedMarks);
      if (!Number.isFinite(rawMarks)) {
        throw new Error("AI evaluator returned an invalid score.");
      }
      const awardedMarks = Math.max(0, Math.min(limitMarks, Math.round(rawMarks * 100) / 100));
      const feedback = String(parsed?.feedback || "Evaluated automatically based on answer quality.").slice(0, 1800);
      return {
        awardedMarks,
        feedback,
        evaluationMethod: "ai",
        failed: false,
        error: "",
      };
    } catch (err) {
      lastError = String(err?.message || "AI evaluation service is unavailable.");
      const status = Number(err?.status || err?.statusCode || 0);
      // Do not retry configuration/auth errors (400/401/403/503)
      if ([400, 401, 403, 503].includes(status)) break;
    }
  }

  return {
    awardedMarks: 0,
    feedback: "",
    evaluationMethod: "failed",
    failed: true,
    error: lastError.slice(0, 600),
  };
}

async function evaluateAttemptAnswers({ attempt, assessment, questionsMap }) {
  let autoScore = 0;
  let manualScore = 0;
  let maxMarks = 0;
  let needsManualEvaluation = false;
  let aiEvaluationFailed = false;
  const aiErrors = [];

  const negEnabled = Boolean(assessment.negativeMarkingEnabled);
  const negPenalty = negEnabled ? Number(assessment.negativeMarksPerWrong || 0) : 0;

  const answerByQ = new Map(
    (attempt.answers || []).map((a) => [String(a.questionId), { ...a }])
  );

  const evaluatedAnswers = [];

  for (const qId of attempt.questionOrder || []) {
    const q = questionsMap.get(String(qId));
    if (!q) continue;
    const qMarks = Number(q.marks || 5);
    maxMarks += qMarks;
    const ans = answerByQ.get(String(qId)) || {
      questionId: String(qId),
      questionType: q.type,
    };
    ans.questionType = q.type;
    ans.maxMarks = qMarks;
    ans.evaluationError = "";

    if (q.type === "mcq" || q.type === "true_false" || q.type === "output_prediction") {
      const userVal = normalizeStr(ans.selectedOption || ans.textAnswer);
      const expected = normalizeStr(q.correctAnswer);
      const hasAnswer = Boolean(userVal);
      const isCorrect = hasAnswer && userVal === expected;
      const earned = isCorrect ? qMarks : hasAnswer && negPenalty > 0 ? -negPenalty : 0;
      ans.isCorrect = isCorrect;
      ans.autoMarks = earned;
      ans.needsManualEvaluation = false;
      ans.evaluationMethod = hasAnswer ? "auto" : "unanswered";
      if (!hasAnswer) {
        ans.evaluatorFeedback = "Unanswered (0 marks).";
      }
      autoScore += earned;
    } else if (q.type === "multiple_select") {
      const selected = Array.isArray(ans.selectedOptions) ? ans.selectedOptions : [];
      const hasAnswer = selected.length > 0;
      const isCorrect = hasAnswer && setsEqual(selected, q.correctAnswers || []);
      const earned = isCorrect ? qMarks : hasAnswer && negPenalty > 0 ? -negPenalty : 0;
      ans.isCorrect = isCorrect;
      ans.autoMarks = earned;
      ans.needsManualEvaluation = false;
      ans.evaluationMethod = hasAnswer ? "auto" : "unanswered";
      if (!hasAnswer) {
        ans.evaluatorFeedback = "Unanswered (0 marks).";
      }
      autoScore += earned;
    } else if (q.type === "sql_query") {
      const query = String(ans.sqlAnswer || "").trim();
      if (!query) {
        ans.isCorrect = false;
        ans.autoMarks = 0;
        ans.needsManualEvaluation = false;
        ans.evaluationMethod = "unanswered";
        ans.evaluatorFeedback = "Unanswered (0 marks).";
      } else {
        try {
          const sqlRes = await runIsolatedSqlQuery({
            schemaSql: q.sqlConfig?.schemaSql || "",
            seedSql: q.sqlConfig?.seedSql || "",
            studentQuery: query,
            expectedQuery: q.sqlConfig?.expectedQuery || "",
            orderMatters: Boolean(q.sqlConfig?.orderMatters),
          });
          ans.sqlExecutionPreview = {
            columns: sqlRes.columns,
            rowCount: sqlRes.rowCount,
            rows: sqlRes.rows.slice(0, 10),
            matchesExpected: sqlRes.matchesExpected,
          };
          if (sqlRes.matchesExpected === true) {
            ans.isCorrect = true;
            ans.autoMarks = qMarks;
            ans.needsManualEvaluation = false;
            ans.evaluationMethod = "auto";
            autoScore += qMarks;
          } else if (sqlRes.matchesExpected === false) {
            ans.isCorrect = false;
            ans.autoMarks = 0;
            ans.needsManualEvaluation = false;
            ans.evaluationMethod = "auto";
          } else {
            ans.isCorrect = null;
            ans.autoMarks = 0;
            ans.needsManualEvaluation = true;
            ans.evaluationMethod = "pending";
            needsManualEvaluation = true;
          }
        } catch (sqlErr) {
          ans.isCorrect = false;
          ans.autoMarks = 0;
          ans.needsManualEvaluation = false;
          ans.evaluationMethod = "auto";
          ans.sqlExecutionPreview = { error: sqlErr.message };
        }
      }
    } else if (CODE_TYPES.has(q.type)) {
      const code = String(ans.codeAnswer || "").trim();
      const testCases = q.codingConfig?.testCases || [];
      if (!code) {
        ans.isCorrect = false;
        ans.autoMarks = 0;
        ans.needsManualEvaluation = false;
        ans.evaluationMethod = "unanswered";
        ans.evaluatorFeedback = "Unanswered (0 marks).";
      } else if (testCases.length > 0 && ans.languageId) {
        const evalRes = await evaluateCodingTestCases({
          sourceCode: code,
          languageId: Number(ans.languageId),
          testCases,
        });
        ans.testResults = evalRes.results || [];
        if (evalRes.evaluated) {
          const ratio = evalRes.totalCount > 0 ? evalRes.passedCount / evalRes.totalCount : 0;
          const earned = Math.round(qMarks * ratio * 100) / 100;
          ans.isCorrect = evalRes.passedCount === evalRes.totalCount;
          ans.autoMarks = earned;
          ans.needsManualEvaluation = false;
          ans.evaluationMethod = "auto";
          autoScore += earned;
        } else {
          ans.isCorrect = null;
          ans.autoMarks = 0;
          ans.needsManualEvaluation = true;
          ans.evaluationMethod = "pending";
          needsManualEvaluation = true;
        }
      } else {
        ans.isCorrect = null;
        ans.autoMarks = 0;
        ans.needsManualEvaluation = true;
        ans.evaluationMethod = "pending";
        needsManualEvaluation = true;
      }
    } else if (MANUAL_TYPES.has(q.type)) {
      if (ans.manualMarks !== null && ans.manualMarks !== undefined) {
        manualScore += Number(ans.manualMarks);
        ans.needsManualEvaluation = false;
        ans.evaluationMethod = "manual";
      } else {
        const combinedResponse = [
          String(ans.textAnswer || "").trim(),
          ans.projectUrl ? `Project URL: ${String(ans.projectUrl).trim()}` : "",
          ans.fileUrl ? `Attached File: ${String(ans.fileUrl).trim()}` : "",
        ]
          .filter(Boolean)
          .join("\n");

        if (!combinedResponse) {
          ans.isCorrect = false;
          ans.autoMarks = 0;
          ans.needsManualEvaluation = false;
          ans.evaluationMethod = "unanswered";
          ans.evaluatorFeedback = "Unanswered (0 marks).";
        } else {
          const aiRes = await evaluateDescriptiveWithAI({
            question: q,
            answerText: combinedResponse,
            maxMarks: qMarks,
          });
          if (aiRes.failed) {
            ans.isCorrect = null;
            ans.autoMarks = 0;
            ans.needsManualEvaluation = false;
            ans.evaluationMethod = "failed";
            ans.evaluationError = aiRes.error;
            ans.evaluatorFeedback = "AI evaluation failed. Retry evaluation once the AI provider is available.";
            aiEvaluationFailed = true;
            aiErrors.push(aiRes.error);
          } else {
            ans.autoMarks = aiRes.awardedMarks;
            ans.isCorrect = aiRes.awardedMarks >= qMarks * 0.5;
            ans.needsManualEvaluation = false;
            ans.evaluationMethod = "ai";
            ans.evaluatorFeedback = aiRes.feedback;
            autoScore += aiRes.awardedMarks;
          }
        }
      }
    }

    evaluatedAnswers.push(ans);
  }

  autoScore = Math.max(0, Math.round(autoScore * 100) / 100);
  manualScore = Math.max(0, Math.round(manualScore * 100) / 100);
  const totalScore = Math.max(0, Math.round((autoScore + manualScore) * 100) / 100);
  const effectiveMax = maxMarks || Number(assessment.maxMarks || 1);
  const percentage = Math.round((totalScore / effectiveMax) * 1000) / 10;
  const passingPct = Number(assessment.passingPercentage ?? 60);
  const passingMarks = Number(assessment.passingMarks || 0);

  let status = "evaluated";
  if (aiEvaluationFailed) {
    status = "evaluation_failed";
  } else if (needsManualEvaluation) {
    status = "pending_manual_review";
  }

  const passed =
    status === "evaluated" &&
    (percentage >= passingPct || (passingMarks > 0 && totalScore >= passingMarks));

  const certificateId =
    status === "evaluated" && passed
      ? attempt.certificateId || generateCertificateId(assessment._id, attempt.studentId, attempt.attemptNumber)
      : null;

  return {
    evaluatedAnswers,
    autoScore,
    manualScore,
    totalScore,
    maxMarks: effectiveMax,
    percentage,
    passed,
    needsManualEvaluation,
    aiEvaluationFailed,
    aiEvaluationError: aiErrors[0] || "",
    certificateId,
    status,
  };
}

async function syncSkillPassportAfterEvaluation({ req, attempt, assessment, reviewerId = null }) {
  const studentId = String(attempt.studentId);
  const targetSkillName = String(assessment.targetSkill || "").trim();
  if (!targetSkillName) return null;

  const isStandard = assessment.assessmentKind === "platform_standard";
  const verificationSource = isStandard ? "platform_assessment" : "company_assessment";
  const existingSkills = await findAll("studentSkills", { studentId });
  let skill = existingSkills.find(
    (s) => String(s.skillName || "").trim().toLowerCase() === targetSkillName.toLowerCase()
  );

  const isVerifiedPass = attempt.status === "evaluated" && Boolean(attempt.passed);
  const certId = isVerifiedPass
    ? attempt.certificateId || generateCertificateId(assessment._id, studentId, attempt.attemptNumber)
    : null;
  const verifiedTimestamp = attempt.issuedAt || attempt.evaluatedAt || new Date().toISOString();

  const historyEntry = {
    attemptId: String(attempt._id),
    assessmentId: String(assessment._id),
    assessmentTitle: assessment.title,
    source: verificationSource,
    companyName: assessment.companyName || (isStandard ? "Placement Cell Standard" : ""),
    score: attempt.totalScore,
    maxMarks: attempt.maxMarks,
    percentage: attempt.percentage,
    passed: isVerifiedPass,
    status: attempt.status,
    certificateId: certId,
    date: new Date().toISOString(),
  };

  let nextVerificationStatus = "Assessment Completed";
  if (attempt.status === "evaluation_failed") {
    nextVerificationStatus = "Assessment Pending";
  } else if (attempt.status === "pending_manual_review" || attempt.status === "processing") {
    nextVerificationStatus = "Assessment Pending";
  } else if (isVerifiedPass) {
    nextVerificationStatus = "Verified";
  } else {
    nextVerificationStatus = "Needs Improvement";
  }

  const expiryDate = isVerifiedPass
    ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
    : null;

  if (!skill) {
    skill = await createDoc("studentSkills", {
      studentId,
      skillName: targetSkillName,
      category: assessment.category || "Other",
      proficiencyLevel:
        isVerifiedPass && attempt.percentage >= 85
          ? "Advanced"
          : isVerifiedPass && attempt.percentage >= 65
          ? "Intermediate"
          : "Beginner",
      description: `Assessed through ${assessment.title}.`,
      verificationStatus: nextVerificationStatus,
      verificationSource,
      assessmentId: String(assessment._id),
      assessmentTitle: assessment.title,
      companyName: assessment.companyName || "",
      score: attempt.totalScore,
      maxMarks: attempt.maxMarks,
      percentage: attempt.percentage,
      certificateId: certId,
      verifiedAt: isVerifiedPass ? verifiedTimestamp : null,
      expiresAt: expiryDate,
      lastReviewedBy: reviewerId ? String(reviewerId) : null,
      assessmentHistory: [historyEntry],
    });
  } else {
    const prevHistory = Array.isArray(skill.assessmentHistory) ? skill.assessmentHistory : [];
    const filteredHistory = prevHistory.filter((h) => String(h.attemptId) !== String(attempt._id));
    // Never downgrade an already verified skill when a subsequent attempt fails, is incomplete, or hits an AI error
    const shouldKeepExistingVerified = skill.verificationStatus === "Verified" && !isVerifiedPass;
    const resolvedStatus = shouldKeepExistingVerified ? "Verified" : nextVerificationStatus;
    const resolvedCertId = isVerifiedPass ? certId : shouldKeepExistingVerified ? skill.certificateId || null : null;

    skill = await updateById("studentSkills", skill._id, {
      verificationStatus: resolvedStatus,
      verificationSource: isVerifiedPass ? verificationSource : skill.verificationSource || verificationSource,
      assessmentId: isVerifiedPass ? String(assessment._id) : skill.assessmentId,
      assessmentTitle: isVerifiedPass ? assessment.title : skill.assessmentTitle,
      companyName: isVerifiedPass ? assessment.companyName || "" : skill.companyName,
      score: isVerifiedPass ? attempt.totalScore : skill.score ?? attempt.totalScore,
      maxMarks: isVerifiedPass ? attempt.maxMarks : skill.maxMarks ?? attempt.maxMarks,
      percentage: isVerifiedPass ? attempt.percentage : skill.percentage ?? attempt.percentage,
      certificateId: resolvedCertId,
      verifiedAt: isVerifiedPass ? verifiedTimestamp : skill.verifiedAt,
      expiresAt: isVerifiedPass ? expiryDate : skill.expiresAt,
      lastFeedback: attempt.overallFeedback || skill.lastFeedback || "",
      lastReviewedBy: reviewerId ? String(reviewerId) : skill.lastReviewedBy,
      assessmentHistory: [historyEntry, ...filteredHistory],
    });
  }

  await createDoc("skillVerificationLogs", {
    studentId,
    skillId: String(skill._id),
    skillName: targetSkillName,
    action:
      attempt.status === "evaluation_failed"
        ? "AI Evaluation Failed (Retry Available)"
        : attempt.status === "pending_manual_review"
        ? "Assessment Submitted (Pending Review)"
        : isVerifiedPass
        ? `Skill Verified via Assessment${certId ? ` (${certId})` : ""}`
        : "Assessment Completed (Not Passed)",
    source: verificationSource,
    assessmentId: String(assessment._id),
    assessmentName: assessment.title,
    companyName: assessment.companyName || "",
    score: attempt.totalScore,
    maxMarks: attempt.maxMarks,
    percentage: attempt.percentage,
    status: nextVerificationStatus,
    notes: attempt.overallFeedback || attempt.aiEvaluationError || "",
    performedBy: reviewerId ? String(reviewerId) : studentId,
  });

  if (attempt.status === "evaluated") {
    await emitUserNotification(req, {
      userId: studentId,
      title: isVerifiedPass ? `Skill Verified: ${targetSkillName}` : `Assessment Result: ${assessment.title}`,
      message: isVerifiedPass
        ? `You passed "${assessment.title}" with ${attempt.percentage}%. SkillProof ID: ${certId}. Your Skill Passport has been updated.`
        : `Your attempt for "${assessment.title}" scored ${attempt.percentage}% (${attempt.totalScore}/${attempt.maxMarks}). Retake is available if attempts remain.`,
      type: "skillproof",
      link: "/student/skillproof",
    });
  }

  return skill;
}

async function getOrCreatePassport(studentId) {
  let passport = await findOne("skillPassports", { studentId: String(studentId) });
  if (!passport) {
    passport = await createDoc("skillPassports", {
      studentId: String(studentId),
      headline: "",
      shareToken: null,
      shareEnabled: false,
      visibilitySettings: {
        showCourseAndCollege: true,
        showCgpa: false,
        showEmail: false,
        showEvidenceLinks: true,
        showScores: true,
        showCompanyNames: true,
        showSelfDeclared: false,
      },
    });
  }
  return passport;
}

function generateShareToken() {
  return crypto.randomBytes(18).toString("base64url");
}

function isSkillExpired(skill) {
  if (!skill?.expiresAt) return false;
  return new Date(skill.expiresAt).getTime() < Date.now();
}

module.exports = {
  AUTO_GRADABLE_TYPES,
  CODE_TYPES,
  MANUAL_TYPES,
  ensureSkillProofDefaults,
  sanitizeQuestionForStudent,
  evaluateAttemptAnswers,
  evaluateDescriptiveWithAI,
  generateCertificateId,
  syncSkillPassportAfterEvaluation,
  getOrCreatePassport,
  generateShareToken,
  isSkillExpired,
};
