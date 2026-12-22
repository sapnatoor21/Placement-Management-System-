const express = require("express");
const unifiedAuth = require("../middleware/unifiedAuth");
const allowRoles = require("../middleware/roleMiddleware");
const { createRateLimiter } = require("../utils/rateLimiter");
const {
  findAll,
  findById,
  createDoc,
  updateById,
} = require("../utils/dualStore");
const { ensureSkillProofDefaults } = require("../services/skillProofService");
const {
  getLiveKitPublicStatus,
  isInterviewParticipant,
  buildRoomName,
  generateLiveKitTokenForInterview,
  detectSchedulingConflict,
  notifyInterviewEvent,
} = require("../services/interviewService");
const { executeCode, getExecutionProviderConfig } = require("../utils/codeExecutionService");
const { sendInterviewScheduledEmail } = require("../utils/emailService");

const router = express.Router();

const tokenRateLimit = createRateLimiter({ windowMs: 60_000, max: 30, message: "Token request limit reached. Please wait a minute." });
const codeRateLimit = createRateLimiter({ windowMs: 60_000, max: 25, message: "Code execution rate limit reached. Please wait briefly." });

const VALID_DECISIONS = ["pending", "Shortlisted", "Next Round", "On Hold", "Rejected", "Selected"];

async function enrichInterviews(interviews, userRole) {
  const [users, profiles, drives] = await Promise.all([
    findAll("users", {}),
    findAll("studentProfiles", {}),
    findAll("drives", {}),
  ]);
  const userMap = new Map(users.map((u) => [String(u._id), u]));
  const profMap = new Map(profiles.map((p) => [String(p.user), p]));
  const driveMap = new Map(drives.map((d) => [String(d._id), d]));

  return interviews.map((iv) => {
    const stu = userMap.get(String(iv.studentId));
    const prof = profMap.get(String(iv.studentId));
    const rec = userMap.get(String(iv.recruiterId));
    const drv = iv.driveId ? driveMap.get(String(iv.driveId)) : null;

    const base = {
      ...iv,
      student: stu
        ? {
            _id: String(stu._id),
            name: prof?.fullName || stu.name,
            email: stu.email,
            course: prof?.course || stu.course || "",
            cgpa: prof?.currentCGPA ?? null,
          }
        : null,
      recruiter: rec
        ? {
            _id: String(rec._id),
            name: rec.name,
            companyName: iv.companyName || rec.companyName || "",
          }
        : null,
      drive: drv
        ? {
            _id: String(drv._id),
            companyName: drv.companyName,
            jobRole: drv.jobRole,
          }
        : null,
    };

    if (userRole === "student") {
      // Never leak confidential notes in any field
      delete base.confidentialNotes;
    }
    return base;
  });
}

// ==================== INFRASTRUCTURE STATUS ====================
router.get("/status", unifiedAuth, (_req, res) => {
  const execCfg = getExecutionProviderConfig();
  return res.json({
    success: true,
    livekit: getLiveKitPublicStatus(),
    executionConfigured: execCfg.configured,
    executionProvider: execCfg.primaryProvider,
    executionProviderLabel: execCfg.primaryLabel,
    judge0Configured: execCfg.configured,
  });
});

// ==================== INTERVIEW TYPES (PREDEFINED + COMPANY CUSTOM) ====================
router.get("/types", unifiedAuth, async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const all = await findAll("interviewTypeTemplates", { isActive: true }, { sort: { isPredefined: -1, createdAt: -1 } });
    const types = all.filter(
      (t) => t.isPredefined || req.user.role === "admin" || String(t.createdBy) === String(req.userId)
    );
    return res.json({ success: true, types });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to fetch interview types." });
  }
});

router.post("/types", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    if (!name) return res.status(400).json({ success: false, message: "Interview type name is required." });
    const created = await createDoc("interviewTypeTemplates", {
      createdBy: String(req.userId),
      companyName: req.user.companyName || req.user.name || "",
      name,
      description: String(body.description || "").trim(),
      instructions: String(body.instructions || "").trim(),
      durationMinutes: Math.max(10, Math.min(240, Number(body.durationMinutes || 30))),
      format: ["video", "coding_video", "whiteboard_video", "panel", "group_discussion"].includes(body.format)
        ? body.format
        : "video",
      evaluationCriteria: Array.isArray(body.evaluationCriteria)
        ? body.evaluationCriteria
            .filter((c) => c && String(c.name || "").trim())
            .map((c) => ({
              name: String(c.name).trim(),
              maxScore: Math.max(1, Math.min(100, Number(c.maxScore || 10))),
              description: String(c.description || "").trim(),
            }))
        : [],
      isPredefined: false,
      isActive: true,
    });
    return res.status(201).json({ success: true, type: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to create custom interview type." });
  }
});

router.patch("/types/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("interviewTypeTemplates", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Interview type not found." });
    if (existing.isPredefined && req.user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Predefined interview types cannot be edited by recruiters." });
    }
    if (req.user.role !== "admin" && String(existing.createdBy) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only edit your own custom interview types." });
    }
    const updated = await updateById("interviewTypeTemplates", existing._id, { ...req.body, isPredefined: existing.isPredefined });
    return res.json({ success: true, type: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update interview type." });
  }
});

router.delete("/types/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("interviewTypeTemplates", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Interview type not found." });
    if (existing.isPredefined) {
      return res.status(403).json({ success: false, message: "Predefined interview types cannot be deleted." });
    }
    if (req.user.role !== "admin" && String(existing.createdBy) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only delete your own custom interview types." });
    }
    await updateById("interviewTypeTemplates", existing._id, { isActive: false });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to delete interview type." });
  }
});

// ==================== INTERVIEW LIST & HISTORY ANALYTICS ====================
router.get("/", unifiedAuth, async (req, res) => {
  try {
    let query = {};
    if (req.user.role === "student") query = { studentId: String(req.userId) };
    else if (req.user.role === "recruiter") query = { recruiterId: String(req.userId) };

    const raw = await findAll("interviews", query, { sort: { createdAt: -1 } });
    const enriched = await enrichInterviews(raw, req.user.role);
    return res.json({ success: true, interviews: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load interviews." });
  }
});

router.get("/history", unifiedAuth, async (req, res) => {
  try {
    let query = {};
    if (req.user.role === "student") query = { studentId: String(req.userId) };
    else if (req.user.role === "recruiter") query = { recruiterId: String(req.userId) };

    const [rawInterviews, allEvaluations] = await Promise.all([
      findAll("interviews", query, { sort: { createdAt: -1 } }),
      findAll("interviewEvaluations", {}, { sort: { createdAt: -1 } }),
    ]);

    const enriched = await enrichInterviews(rawInterviews, req.user.role);
    const evalMap = new Map();
    for (const ev of allEvaluations) {
      if (req.user.role === "student" && ev.sharedWithStudent === false) continue;
      const k = String(ev.interviewId);
      if (!evalMap.has(k)) evalMap.set(k, []);
      evalMap.get(k).push(ev);
    }

    const items = enriched.map((iv) => ({
      ...iv,
      evaluations: evalMap.get(String(iv._id)) || [],
    }));

    const completedRoundsCount = items.reduce(
      (acc, iv) => acc + (iv.rounds || []).filter((r) => r.status === "completed").length,
      0
    );
    const workloadMap = new Map();
    for (const iv of items) {
      for (const r of iv.rounds || []) {
        const key = r.interviewerName || iv.recruiter?.name || "Unassigned";
        const prev = workloadMap.get(key) || { interviewer: key, totalRounds: 0, completed: 0, upcoming: 0 };
        prev.totalRounds += 1;
        if (r.status === "completed") prev.completed += 1;
        else if (r.status === "scheduled" || r.status === "in_progress") prev.upcoming += 1;
        workloadMap.set(key, prev);
      }
    }

    const pipelineBreakdown = {
      scheduled: items.filter((i) => i.status === "scheduled" || i.status === "reschedule_requested").length,
      in_progress: items.filter((i) => i.status === "in_progress").length,
      completed: items.filter((i) => i.status === "completed").length,
      cancelled: items.filter((i) => i.status === "cancelled").length,
      selected: items.filter((i) => i.finalDecision === "Selected").length,
      shortlisted: items.filter((i) => i.finalDecision === "Shortlisted" || i.finalDecision === "Next Round").length,
    };

    return res.json({
      success: true,
      interviews: items,
      analytics: {
        totalInterviews: items.length,
        upcomingInterviews: pipelineBreakdown.scheduled + pipelineBreakdown.in_progress,
        completedInterviews: pipelineBreakdown.completed,
        completedRoundsCount,
        pipelineBreakdown,
        interviewerWorkload: Array.from(workloadMap.values()),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load interview history." });
  }
});

router.get("/:id", unifiedAuth, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (!isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "You are not authorized to view this interview." });
    }

    const [enrichedList, messages, notes, evaluations, auditLogs] = await Promise.all([
      enrichInterviews([iv], req.user.role),
      findAll("interviewMessages", { interviewId: String(iv._id) }, { sort: { createdAt: 1 } }),
      findAll("interviewNotes", { interviewId: String(iv._id) }, { sort: { createdAt: -1 } }),
      findAll("interviewEvaluations", { interviewId: String(iv._id) }, { sort: { roundNumber: 1, createdAt: -1 } }),
      req.user.role === "student"
        ? Promise.resolve([])
        : findAll("interviewAuditLogs", { interviewId: String(iv._id) }, { sort: { createdAt: -1 }, limit: 40 }),
    ]);

    const visibleNotes =
      req.user.role === "student" ? notes.filter((n) => n.isSharedWithCandidate === true) : notes;
    const visibleEvals =
      req.user.role === "student" ? evaluations.filter((e) => e.sharedWithStudent !== false) : evaluations;

    return res.json({
      success: true,
      interview: enrichedList[0],
      messages,
      notes: visibleNotes,
      evaluations: visibleEvals,
      auditLogs,
      livekit: getLiveKitPublicStatus(),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load interview details." });
  }
});

// ==================== SCHEDULE INTERVIEW (SINGLE OR MULTI-ROUND) ====================
router.post("/", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const body = req.body || {};
    const studentId = String(body.studentId || "").trim();
    if (!studentId) return res.status(400).json({ success: false, message: "Candidate selection is required." });

    const student = await findById("users", studentId);
    if (!student || student.role !== "student") {
      return res.status(404).json({ success: false, message: "Selected candidate account was not found." });
    }

    const drive = body.driveId ? await findById("drives", body.driveId) : null;
    if (drive && req.user.role === "recruiter" && drive.recruiter && String(drive.recruiter) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only schedule interviews for your own company drives." });
    }

    const rawRounds = Array.isArray(body.rounds) && body.rounds.length > 0
      ? body.rounds
      : [
          {
            roundName: body.roundName || body.interviewTypeName || "Round 1",
            interviewTypeName: body.interviewTypeName || "Technical Interview",
            format: body.format || "video",
            interviewerName: body.interviewerName || req.user.name,
            interviewerEmail: body.interviewerEmail || req.user.email,
            scheduledAt: body.scheduledAt,
            timezone: body.timezone || "Asia/Kolkata",
            durationMinutes: body.durationMinutes || 45,
            instructions: body.instructions || "",
            evaluationCriteria: body.evaluationCriteria || [],
          },
        ];

    for (let i = 0; i < rawRounds.length; i += 1) {
      const r = rawRounds[i];
      if (!r.scheduledAt || Number.isNaN(new Date(r.scheduledAt).getTime())) {
        return res.status(400).json({ success: false, message: `Round ${i + 1} requires a valid date and time.` });
      }
      if (!body.ignoreConflicts) {
        const conflict = await detectSchedulingConflict({
          studentId,
          recruiterId: String(req.userId),
          scheduledAt: r.scheduledAt,
          durationMinutes: r.durationMinutes || 30,
        });
        if (conflict) {
          return res.status(409).json({
            success: false,
            message: `Scheduling conflict detected for ${conflict.who} with "${conflict.roundName}" at ${new Date(conflict.scheduledAt).toLocaleString()}.`,
            conflict,
          });
        }
      }
    }

    const tempInterview = await createDoc("interviews", {
      driveId: drive ? String(drive._id) : body.driveId || null,
      applicationId: body.applicationId || null,
      studentId,
      recruiterId: String(req.userId),
      companyName: String(body.companyName || drive?.companyName || req.user.companyName || req.user.name || "").trim(),
      jobRole: String(body.jobRole || drive?.jobRole || "").trim(),
      title: String(body.title || `${rawRounds[0].interviewTypeName} - ${student.name}`).trim(),
      description: String(body.description || "").trim(),
      rounds: [],
      currentRoundIndex: 0,
      status: "scheduled",
      invitationStatus: "pending",
      recordingConsent: {
        required: true,
        studentConsented: false,
        recruiterConsented: false,
        enabled: false,
        status: "disabled",
      },
      sharedCode: {
        language: "javascript",
        languageId: 63,
        code: "// Live collaborative coding editor\n",
        prompt: String(body.codingPrompt || ""),
        updatedAt: new Date().toISOString(),
      },
      whiteboardElements: [],
      finalDecision: "pending",
    });

    const formattedRounds = rawRounds.map((r, idx) => ({
      roundNumber: idx + 1,
      roundName: String(r.roundName || `Round ${idx + 1}`).trim(),
      interviewTypeName: String(r.interviewTypeName || "Custom Interview").trim(),
      format: ["video", "coding_video", "whiteboard_video", "panel", "group_discussion"].includes(r.format)
        ? r.format
        : "video",
      interviewerName: String(r.interviewerName || req.user.name || "").trim(),
      interviewerEmail: String(r.interviewerEmail || req.user.email || "").trim(),
      interviewerId: r.interviewerId || String(req.userId),
      scheduledAt: new Date(r.scheduledAt).toISOString(),
      timezone: String(r.timezone || "Asia/Kolkata"),
      durationMinutes: Math.max(10, Math.min(240, Number(r.durationMinutes || 30))),
      instructions: String(r.instructions || "").trim(),
      evaluationCriteria: Array.isArray(r.evaluationCriteria) ? r.evaluationCriteria : [],
      status: "scheduled",
      roomName: buildRoomName(tempInterview._id, idx + 1),
      summaryDecision: "pending",
    }));

    const interview = await updateById("interviews", tempInterview._id, {
      rounds: formattedRounds,
    });

    if (body.applicationId) {
      const app = await findById("applications", body.applicationId);
      if (app) {
        const first = formattedRounds[0];
        await updateById("applications", app._id, {
          status: app.status === "Applied" || app.status === "Under Review" || app.status === "Shortlisted"
            ? "Technical Interview"
            : app.status,
          nextRound: {
            title: interview.title,
            round: first.roundName,
            date: first.scheduledAt,
            time: new Date(first.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            venue: "Built-in Digital Placement Room",
            meetLink: "",
          },
        });
      }
    }

    await createDoc("interviewAuditLogs", {
      interviewId: String(interview._id),
      actorId: String(req.userId),
      actorRole: req.user.role,
      action: "INTERVIEW_SCHEDULED",
      details: `Scheduled ${formattedRounds.length} round(s) starting ${new Date(formattedRounds[0].scheduledAt).toLocaleString()}`,
    });

    await notifyInterviewEvent(req, {
      userId: studentId,
      title: `Interview Invitation: ${interview.companyName || interview.title}`,
      message: `${formattedRounds[0].roundName} (${formattedRounds[0].interviewTypeName}) scheduled for ${new Date(formattedRounds[0].scheduledAt).toLocaleString()}.`,
      interviewId: interview._id,
      eventName: "interview:invited",
      payload: { interview },
    });

    const [enriched] = await enrichInterviews([interview], req.user.role);
    if (enriched?.student?.email && formattedRounds[0]) {
      const firstRound = formattedRounds[0];
      sendInterviewScheduledEmail({
        to: enriched.student.email,
        studentName: enriched.student.name || "Student",
        companyName: interview.companyName || enriched.drive?.companyName || "Campus Recruitment",
        jobRole: enriched.drive?.jobRole || interview.title || "the role",
        round: firstRound.roundName || "Interview",
        title: interview.title || firstRound.interviewTypeName || "",
        date: firstRound.scheduledAt,
        time: new Date(firstRound.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        venue: "Built-in Digital Placement Room",
        recipientId: studentId,
        senderId: req.userId,
        senderRole: req.user.role,
        senderName: req.user.name || interview.companyName || "Recruitment Team",
      }).catch((err) => console.warn("DIGITAL INTERVIEW INVITE EMAIL SKIPPED:", err.message));
    }
    return res.status(201).json({ success: true, interview: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to schedule interview." });
  }
});

// ==================== RESCHEDULE / UPDATE / CANCEL / ACCEPT ====================
router.patch("/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only the assigned recruiter or admin can update this interview." });
    }

    const body = req.body || {};
    const patch = {};
    if (body.title !== undefined) patch.title = String(body.title).trim();
    if (body.description !== undefined) patch.description = String(body.description).trim();
    if (body.finalDecision && VALID_DECISIONS.includes(body.finalDecision)) patch.finalDecision = body.finalDecision;
    if (body.finalFeedback !== undefined) patch.finalFeedback = String(body.finalFeedback).slice(0, 2000);
    if (body.currentRoundIndex !== undefined) {
      patch.currentRoundIndex = Math.max(0, Math.min((iv.rounds?.length || 1) - 1, Number(body.currentRoundIndex)));
    }

    if (Array.isArray(body.rounds)) {
      for (const r of body.rounds) {
        if (r.scheduledAt && !body.ignoreConflicts && r.status !== "cancelled" && r.status !== "completed") {
          const conflict = await detectSchedulingConflict({
            studentId: iv.studentId,
            recruiterId: iv.recruiterId,
            scheduledAt: r.scheduledAt,
            durationMinutes: r.durationMinutes || 30,
            excludeInterviewId: iv._id,
          });
          if (conflict) {
            return res.status(409).json({
              success: false,
              message: `Scheduling conflict with "${conflict.roundName}" at ${new Date(conflict.scheduledAt).toLocaleString()}.`,
            });
          }
        }
      }
      patch.rounds = body.rounds.map((r, idx) => ({
        ...r,
        roundNumber: Number(r.roundNumber || idx + 1),
        roomName: r.roomName || buildRoomName(iv._id, idx + 1),
        scheduledAt: new Date(r.scheduledAt).toISOString(),
      }));
    }

    const updated = await updateById("interviews", iv._id, patch);

    await createDoc("interviewAuditLogs", {
      interviewId: String(iv._id),
      actorId: String(req.userId),
      actorRole: req.user.role,
      action: "INTERVIEW_UPDATED",
      details: "Interview schedule or round configuration updated.",
    });

    await notifyInterviewEvent(req, {
      userId: iv.studentId,
      title: `Interview Updated: ${updated.title}`,
      message: "Your interview schedule or round details have been updated.",
      interviewId: iv._id,
      eventName: "interview:updated",
    });

    const [enriched] = await enrichInterviews([updated], req.user.role);
    const activeRound = (updated.rounds || []).find((r) => !["cancelled", "completed"].includes(r.status)) || (updated.rounds || [])[0];
    if (enriched?.student?.email && activeRound) {
      sendInterviewScheduledEmail({
        to: enriched.student.email,
        studentName: enriched.student.name || "Student",
        companyName: updated.companyName || enriched.drive?.companyName || "Campus Recruitment",
        jobRole: enriched.drive?.jobRole || updated.title || "the role",
        round: activeRound.roundName || "Interview",
        title: updated.title || "",
        date: activeRound.scheduledAt,
        time: activeRound.scheduledAt ? new Date(activeRound.scheduledAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "",
        venue: "Built-in Digital Placement Room",
        isUpdate: true,
        recipientId: iv.studentId,
        senderId: req.userId,
        senderRole: req.user.role,
        senderName: req.user.name || updated.companyName || "Recruitment Team",
      }).catch((err) => console.warn("DIGITAL INTERVIEW UPDATE EMAIL SKIPPED:", err.message));
    }
    return res.json({ success: true, interview: enriched });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update interview." });
  }
});

router.post("/:id/cancel", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only the assigned recruiter or admin can cancel this interview." });
    }
    const reason = String(req.body?.reason || "Cancelled by recruiter.").trim();
    const rounds = (iv.rounds || []).map((r) =>
      r.status === "completed" ? r : { ...r, status: "cancelled" }
    );
    const updated = await updateById("interviews", iv._id, {
      status: "cancelled",
      rounds,
      finalFeedback: reason,
    });
    await createDoc("interviewAuditLogs", {
      interviewId: String(iv._id),
      actorId: String(req.userId),
      actorRole: req.user.role,
      action: "INTERVIEW_CANCELLED",
      details: reason,
    });
    await notifyInterviewEvent(req, {
      userId: iv.studentId,
      title: `Interview Cancelled: ${iv.title}`,
      message: reason,
      interviewId: iv._id,
      eventName: "interview:cancelled",
    });
    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to cancel interview." });
  }
});

router.post("/:id/accept", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || String(iv.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Interview invitation not found." });
    }
    if (iv.status === "cancelled" || iv.status === "completed") {
      return res.status(400).json({ success: false, message: `Interview is already ${iv.status}.` });
    }
    const updated = await updateById("interviews", iv._id, {
      invitationStatus: "accepted",
      invitationAcceptedAt: new Date().toISOString(),
    });
    await createDoc("interviewAuditLogs", {
      interviewId: String(iv._id),
      actorId: String(req.userId),
      actorRole: "student",
      action: "INVITATION_ACCEPTED",
      details: "Candidate accepted the interview invitation.",
    });
    await notifyInterviewEvent(req, {
      userId: iv.recruiterId,
      title: "Interview Invitation Accepted",
      message: `${req.user.name} accepted the interview invitation for ${iv.title}.`,
      interviewId: iv._id,
      eventName: "interview:accepted",
    });
    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to accept invitation." });
  }
});

router.post("/:id/reschedule", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || String(iv.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Interview not found." });
    }
    if (iv.status === "cancelled" || iv.status === "completed") {
      return res.status(400).json({ success: false, message: `Cannot reschedule a ${iv.status} interview.` });
    }
    const proposedAt = req.body?.proposedAt;
    const reason = String(req.body?.reason || "").trim();
    if (!proposedAt || Number.isNaN(new Date(proposedAt).getTime()) || !reason) {
      return res.status(400).json({ success: false, message: "Proposed date/time and reason are required." });
    }

    const reqEntry = {
      _id: `${Date.now()}`,
      roundNumber: Number(req.body?.roundNumber || (iv.currentRoundIndex || 0) + 1),
      requestedBy: String(req.userId),
      proposedAt: new Date(proposedAt).toISOString(),
      reason,
      status: "pending",
      createdAt: new Date().toISOString(),
    };

    const requests = Array.isArray(iv.rescheduleRequests) ? [...iv.rescheduleRequests, reqEntry] : [reqEntry];
    const updated = await updateById("interviews", iv._id, {
      invitationStatus: "reschedule_requested",
      status: "reschedule_requested",
      rescheduleRequests: requests,
    });

    await notifyInterviewEvent(req, {
      userId: iv.recruiterId,
      title: `Reschedule Request: ${iv.title}`,
      message: `${req.user.name} requested rescheduling to ${new Date(proposedAt).toLocaleString()} (${reason}).`,
      interviewId: iv._id,
      eventName: "interview:reschedule-requested",
    });

    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to submit reschedule request." });
  }
});

router.patch("/:id/reschedule/:reqId", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const action = req.body?.decision === "approved" ? "approved" : "rejected";
    const responseNote = String(req.body?.responseNote || "").trim();
    const requests = Array.isArray(iv.rescheduleRequests) ? [...iv.rescheduleRequests] : [];
    const idx = requests.findIndex((r) => String(r._id) === String(req.params.reqId));
    if (idx === -1) return res.status(404).json({ success: false, message: "Reschedule request not found." });

    const targetReq = { ...requests[idx] };
    targetReq.status = action;
    targetReq.reviewedBy = String(req.userId);
    targetReq.reviewedAt = new Date().toISOString();
    targetReq.responseNote = responseNote;
    requests[idx] = targetReq;

    let rounds = [...(iv.rounds || [])];
    if (action === "approved") {
      const rIdx = rounds.findIndex((r) => Number(r.roundNumber) === Number(targetReq.roundNumber));
      const slotDate = req.body?.newScheduledAt ? new Date(req.body.newScheduledAt) : new Date(targetReq.proposedAt);
      if (rIdx >= 0) {
        const conflict = await detectSchedulingConflict({
          studentId: iv.studentId,
          recruiterId: iv.recruiterId,
          scheduledAt: slotDate.toISOString(),
          durationMinutes: rounds[rIdx].durationMinutes || 30,
          excludeInterviewId: iv._id,
        });
        if (conflict) {
          return res.status(409).json({
            success: false,
            message: `Cannot approve: time slot conflicts with "${conflict.roundName}".`,
          });
        }
        rounds[rIdx] = {
          ...rounds[rIdx],
          scheduledAt: slotDate.toISOString(),
          status: "scheduled",
        };
      }
    }

    const updated = await updateById("interviews", iv._id, {
      rescheduleRequests: requests,
      rounds,
      status: "scheduled",
      invitationStatus: action === "approved" ? "accepted" : "pending",
    });

    await notifyInterviewEvent(req, {
      userId: iv.studentId,
      title: `Reschedule Request ${action === "approved" ? "Approved" : "Declined"}`,
      message:
        action === "approved"
          ? `Your interview "${iv.title}" was rescheduled to ${new Date(rounds[0]?.scheduledAt || targetReq.proposedAt).toLocaleString()}.`
          : `Your reschedule request for "${iv.title}" was declined. ${responseNote}`,
      interviewId: iv._id,
      eventName: "interview:reschedule-resolved",
    });

    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to review reschedule request." });
  }
});

// ==================== LIVEKIT TOKEN & ROOM LIFECYCLE ====================
router.post("/:id/livekit/token", unifiedAuth, tokenRateLimit, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });

    const roundNumber = req.body?.roundNumber;
    const tokenPayload = await generateLiveKitTokenForInterview({
      interview: iv,
      user: req.user,
      roundNumber,
    });

    const otherUserId = String(req.userId) === String(iv.studentId) ? iv.recruiterId : iv.studentId;
    await notifyInterviewEvent(req, {
      userId: otherUserId,
      title: "Participant Joining Interview Room",
      message: `${req.user.name} (${req.user.role}) joined "${iv.title}".`,
      interviewId: iv._id,
      eventName: "interview:participant-joining",
      payload: { userId: req.userId, name: req.user.name, role: req.user.role },
    });

    return res.json({ success: true, configured: true, ...tokenPayload });
  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      configured: error.status === 503 ? false : undefined,
      message: error.message || "Unable to issue video room token.",
    });
  }
});

router.post("/:id/start", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only the assigned recruiter or admin can start the round." });
    }
    const rIdx = Number(req.body?.roundIndex ?? iv.currentRoundIndex ?? 0);
    const rounds = [...(iv.rounds || [])];
    if (rounds[rIdx]) {
      rounds[rIdx] = {
        ...rounds[rIdx],
        status: "in_progress",
        startedAt: rounds[rIdx].startedAt || new Date().toISOString(),
      };
    }
    const updated = await updateById("interviews", iv._id, {
      status: "in_progress",
      currentRoundIndex: rIdx,
      rounds,
    });
    req.app?.get("io")?.to(`interview:${String(iv._id)}`).emit("interview:started", { interviewId: String(iv._id), roundIndex: rIdx });
    await notifyInterviewEvent(req, {
      userId: iv.studentId,
      title: "Interview Room Live",
      message: `${iv.companyName || "Recruiter"} started ${rounds[rIdx]?.roundName || "your interview"}. You can join now.`,
      interviewId: iv._id,
      eventName: "interview:started",
    });
    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to start interview." });
  }
});

router.post("/:id/end", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only authorized interviewers/admin can end the interview." });
    }

    const rIdx = Number(req.body?.roundIndex ?? iv.currentRoundIndex ?? 0);
    const rounds = [...(iv.rounds || [])];
    if (rounds[rIdx]) {
      rounds[rIdx] = {
        ...rounds[rIdx],
        status: "completed",
        endedAt: new Date().toISOString(),
        endedBy: String(req.userId),
      };
    }

    const advanceToNext = Boolean(req.body?.advanceToNextRound) && rIdx + 1 < rounds.length;
    const allCompleted = rounds.every((r) => r.status === "completed" || r.status === "cancelled");
    const nextStatus = advanceToNext ? "scheduled" : allCompleted || !advanceToNext ? "completed" : "scheduled";

    const updated = await updateById("interviews", iv._id, {
      rounds,
      currentRoundIndex: advanceToNext ? rIdx + 1 : rIdx,
      status: advanceToNext ? "scheduled" : "completed",
    });

    await createDoc("interviewAuditLogs", {
      interviewId: String(iv._id),
      actorId: String(req.userId),
      actorRole: req.user.role,
      action: "INTERVIEW_ENDED",
      details: `Ended Round ${rIdx + 1}${advanceToNext ? ` and advanced to Round ${rIdx + 2}` : ""}`,
    });

    req.app?.get("io")?.to(`interview:${String(iv._id)}`).emit("interview:ended", {
      interviewId: String(iv._id),
      endedBy: req.user.name,
      nextStatus,
    });

    await notifyInterviewEvent(req, {
      userId: iv.studentId,
      title: `Interview Round Ended: ${iv.title}`,
      message: advanceToNext
        ? `Round ${rIdx + 1} completed. You have been advanced to Round ${rIdx + 2}.`
        : "Your interview session has ended.",
      interviewId: iv._id,
      eventName: "interview:ended",
    });

    return res.json({ success: true, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to end interview." });
  }
});

// ==================== IN-ROOM CHAT, NOTES, CODE EXECUTION & CONSENT ====================
router.get("/:id/messages", unifiedAuth, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || !isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const messages = await findAll("interviewMessages", { interviewId: String(iv._id) }, { sort: { createdAt: 1 } });
    return res.json({ success: true, messages });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/:id/messages", unifiedAuth, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || !isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const text = String(req.body?.message || "").trim();
    const attachmentUrl = String(req.body?.attachmentUrl || "").trim();
    if (!text && !attachmentUrl) {
      return res.status(400).json({ success: false, message: "Message cannot be empty." });
    }
    if (attachmentUrl && !/^https?:\/\/\S+$/i.test(attachmentUrl)) {
      return res.status(400).json({ success: false, message: "Attachment URL must be HTTP or HTTPS." });
    }

    const msg = await createDoc("interviewMessages", {
      interviewId: String(iv._id),
      roundNumber: Number((iv.currentRoundIndex || 0) + 1),
      senderId: String(req.userId),
      senderName: req.user.name,
      senderRole: req.user.role,
      message: text.slice(0, 3000),
      attachmentUrl,
      attachmentName: String(req.body?.attachmentName || "").trim().slice(0, 200),
    });

    req.app?.get("io")?.to(`interview:${String(iv._id)}`).emit("interview:chat-message", msg);
    return res.status(201).json({ success: true, message: msg });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to send message." });
  }
});

router.get("/:id/notes", unifiedAuth, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || !isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const notes = await findAll("interviewNotes", { interviewId: String(iv._id) }, { sort: { createdAt: -1 } });
    const visible = req.user.role === "student" ? notes.filter((n) => n.isSharedWithCandidate === true) : notes;
    return res.json({ success: true, notes: visible });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

router.post("/:id/notes", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only authorized interviewers can add notes." });
    }
    const content = String(req.body?.content || "").trim();
    if (!content) return res.status(400).json({ success: false, message: "Note content is required." });

    const note = await createDoc("interviewNotes", {
      interviewId: String(iv._id),
      roundNumber: Number(req.body?.roundNumber || (iv.currentRoundIndex || 0) + 1),
      authorId: String(req.userId),
      authorName: req.user.name,
      content: content.slice(0, 5000),
      isSharedWithCandidate: Boolean(req.body?.isSharedWithCandidate),
    });

    return res.status(201).json({ success: true, note });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to save note." });
  }
});

router.post("/:id/code/run", unifiedAuth, codeRateLimit, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || !isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const { sourceCode, languageId, stdin = "" } = req.body || {};
    if (!sourceCode || !languageId) {
      return res.status(400).json({ success: false, message: "sourceCode and languageId are required." });
    }
    const result = await executeCode({ sourceCode, languageId, stdin });
    req.app?.get("io")?.to(`interview:${String(iv._id)}`).emit("interview:code-result", {
      interviewId: String(iv._id),
      runBy: req.user.name,
      result,
    });
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(error.status || 502).json({ success: false, message: error.message || "Code execution failed." });
  }
});

router.post("/:id/recording-consent", unifiedAuth, async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv || !isInterviewParticipant(iv, req.user)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const consent = Boolean(req.body?.consented);
    const current = iv.recordingConsent || { required: true, studentConsented: false, recruiterConsented: false, enabled: false, status: "disabled" };
    const next = {
      ...current,
      ...(req.user.role === "student" ? { studentConsented: consent } : { recruiterConsented: consent }),
      enabled: false, // Recording remains disabled when LiveKit Egress infrastructure isn't provisioned
      status: "disabled",
    };
    const updated = await updateById("interviews", iv._id, { recordingConsent: next });
    req.app?.get("io")?.to(`interview:${String(iv._id)}`).emit("interview:recording-updated", next);
    return res.json({ success: true, recordingConsent: updated.recordingConsent, livekit: getLiveKitPublicStatus() });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// ==================== STRUCTURED INTERVIEW EVALUATIONS ====================
router.post("/:id/evaluations", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const iv = await findById("interviews", req.params.id);
    if (!iv) return res.status(404).json({ success: false, message: "Interview not found." });
    if (req.user.role !== "admin" && String(iv.recruiterId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only the assigned recruiter or admin can submit evaluations." });
    }

    const recommendation = String(req.body?.recommendation || "").trim();
    if (!["Shortlisted", "Next Round", "On Hold", "Rejected", "Selected"].includes(recommendation)) {
      return res.status(400).json({ success: false, message: "Select a valid recommendation." });
    }

    const roundNumber = Number(req.body?.roundNumber || (iv.currentRoundIndex || 0) + 1);
    const criteriaScores = Array.isArray(req.body?.criteriaScores)
      ? req.body.criteriaScores.map((c) => ({
          name: String(c.name || "").trim(),
          score: Math.max(0, Math.min(Number(c.maxScore || 10), Number(c.score || 0))),
          maxScore: Math.max(1, Number(c.maxScore || 10)),
        }))
      : [];

    const totalEarned = criteriaScores.reduce((acc, c) => acc + c.score, 0);
    const totalMax = criteriaScores.reduce((acc, c) => acc + c.maxScore, 0);
    const overallRating = totalMax > 0 ? Math.round((totalEarned / totalMax) * 100) : Number(req.body?.overallRating || 0);

    const evaluation = await createDoc("interviewEvaluations", {
      interviewId: String(iv._id),
      roundNumber,
      evaluatorId: String(req.userId),
      evaluatorName: req.user.name,
      criteriaScores,
      overallRating,
      strengths: String(req.body?.strengths || "").slice(0, 2000),
      weaknesses: String(req.body?.weaknesses || "").slice(0, 2000),
      feedback: String(req.body?.feedback || "").slice(0, 3000),
      recommendation,
      sharedWithStudent: req.body?.sharedWithStudent !== undefined ? Boolean(req.body.sharedWithStudent) : true,
    });

    const rounds = (iv.rounds || []).map((r) =>
      Number(r.roundNumber) === roundNumber ? { ...r, summaryDecision: recommendation, status: "completed" } : r
    );
    const updated = await updateById("interviews", iv._id, {
      rounds,
      finalDecision: req.body?.finalizeDecision ? recommendation : iv.finalDecision === "pending" ? recommendation : iv.finalDecision,
      finalFeedback: req.body?.finalizeDecision ? String(req.body?.feedback || "") : iv.finalFeedback,
      status: recommendation === "Rejected" || recommendation === "Selected" || req.body?.finalizeDecision ? "completed" : iv.status,
    });

    if (iv.applicationId && (recommendation === "Selected" || recommendation === "Rejected" || recommendation === "Shortlisted")) {
      const app = await findById("applications", iv.applicationId);
      if (app && !["Selected", "Rejected", "Withdrawn"].includes(app.status)) {
        await updateById("applications", app._id, {
          status: recommendation === "Selected" ? "Selected" : recommendation === "Rejected" ? "Rejected" : "Shortlisted",
          recruiterFeedback: evaluation.sharedWithStudent ? evaluation.feedback : app.recruiterFeedback,
        });
      }
    }

    if (evaluation.sharedWithStudent) {
      await notifyInterviewEvent(req, {
        userId: iv.studentId,
        title: `Interview Evaluation Published: ${iv.title}`,
        message: `Round ${roundNumber} result: ${recommendation} (${overallRating}%).`,
        interviewId: iv._id,
        eventName: "interview:evaluated",
      });
    }

    return res.status(201).json({ success: true, evaluation, interview: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to submit evaluation." });
  }
});

module.exports = router;
