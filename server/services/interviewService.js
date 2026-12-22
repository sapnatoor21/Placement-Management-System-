const { AccessToken } = require("livekit-server-sdk");
const {
  findAll,
  findById,
  createDoc,
  updateById,
  emitUserNotification,
} = require("../utils/dualStore");

function getLiveKitConfig() {
  const url = String(process.env.LIVEKIT_URL || "").trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || "").trim();
  return {
    configured: Boolean(url && apiKey && apiSecret),
    url,
    apiKey,
    apiSecret,
  };
}

function getLiveKitPublicStatus() {
  const cfg = getLiveKitConfig();
  return {
    configured: cfg.configured,
    url: cfg.configured ? cfg.url : "",
    recordingSupported: false,
    recordingNotice: "Cloud video recording requires LiveKit Egress and external object storage configuration; recording is disabled.",
    message: cfg.configured
      ? "LiveKit video infrastructure is configured and ready."
      : "LiveKit credentials (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET) are not configured on the server. Configure them in Settings > Secrets to enable live browser WebRTC audio/video.",
  };
}

function isInterviewParticipant(interview, user) {
  if (!interview || !user) return false;
  const uid = String(user._id || user.id);
  const role = String(user.role || "").toLowerCase();
  if (role === "admin") return true;
  if (String(interview.studentId) === uid) return true;
  if (String(interview.recruiterId) === uid) return true;
  const roundMatch = (interview.rounds || []).some(
    (r) => r.interviewerId && String(r.interviewerId) === uid
  );
  return roundMatch;
}

function buildRoomName(interviewId, roundNumber) {
  return `kmv-int-${String(interviewId).slice(-12)}-r${Number(roundNumber || 1)}`;
}

async function generateLiveKitTokenForInterview({ interview, user, roundNumber }) {
  const cfg = getLiveKitConfig();
  if (!cfg.configured) {
    const err = new Error(
      "LiveKit video room is not configured on this server. Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET in Settings > Secrets."
    );
    err.status = 503;
    throw err;
  }

  if (!isInterviewParticipant(interview, user)) {
    const err = new Error("You are not an authorized participant in this interview.");
    err.status = 403;
    throw err;
  }

  if (["cancelled", "completed"].includes(interview.status)) {
    const err = new Error(`This interview is already ${interview.status}.`);
    err.status = 400;
    throw err;
  }

  const rounds = Array.isArray(interview.rounds) ? interview.rounds : [];
  const targetRound =
    rounds.find((r) => Number(r.roundNumber) === Number(roundNumber)) ||
    rounds[interview.currentRoundIndex || 0] ||
    rounds[0];

  if (!targetRound) {
    const err = new Error("No active interview round found.");
    err.status = 404;
    throw err;
  }

  if (["cancelled", "completed"].includes(targetRound.status)) {
    const err = new Error(`Round ${targetRound.roundNumber} is already ${targetRound.status}.`);
    err.status = 400;
    throw err;
  }

  // Enforce joining window: allow joining up to 60 minutes before scheduledAt through duration + 240 min after, or anytime if in_progress
  const now = Date.now();
  const schedMs = targetRound.scheduledAt ? new Date(targetRound.scheduledAt).getTime() : now;
  const durationMs = Number(targetRound.durationMinutes || 45) * 60 * 1000;
  const earliestMs = schedMs - 60 * 60 * 1000;
  const latestMs = schedMs + durationMs + 240 * 60 * 1000;

  if (targetRound.status !== "in_progress" && now < earliestMs) {
    const err = new Error(
      `This interview room opens 60 minutes before the scheduled start time (${new Date(schedMs).toLocaleString()}).`
    );
    err.status = 403;
    throw err;
  }
  if (targetRound.status !== "in_progress" && now > latestMs) {
    const err = new Error("The scheduled joining window for this interview round has expired.");
    err.status = 403;
    throw err;
  }

  const roomName = targetRound.roomName || buildRoomName(interview._id, targetRound.roundNumber);
  const participantIdentity = `user-${String(user._id)}`;
  const isStaff = ["recruiter", "admin"].includes(String(user.role || "").toLowerCase());

  const at = new AccessToken(cfg.apiKey, cfg.apiSecret, {
    identity: participantIdentity,
    name: user.name || (isStaff ? "Interviewer" : "Candidate"),
    ttl: "2h",
    metadata: JSON.stringify({
      role: user.role,
      interviewId: String(interview._id),
      roundNumber: targetRound.roundNumber,
    }),
  });

  at.addGrant({
    roomJoin: true,
    room: roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
    roomAdmin: isStaff,
  });

  const token = await at.toJwt();

  await createDoc("interviewAuditLogs", {
    interviewId: String(interview._id),
    actorId: String(user._id),
    actorRole: user.role,
    action: "LIVEKIT_TOKEN_ISSUED",
    details: `Issued room token for Round ${targetRound.roundNumber} (${roomName})`,
  });

  return {
    token,
    url: cfg.url,
    roomName,
    identity: participantIdentity,
    roundNumber: targetRound.roundNumber,
  };
}

async function detectSchedulingConflict({ studentId, recruiterId, scheduledAt, durationMinutes = 30, excludeInterviewId = null }) {
  const startMs = new Date(scheduledAt).getTime();
  if (Number.isNaN(startMs)) return null;
  const endMs = startMs + Number(durationMinutes || 30) * 60 * 1000;

  const allInterviews = await findAll("interviews", {});
  for (const iv of allInterviews) {
    if (excludeInterviewId && String(iv._id) === String(excludeInterviewId)) continue;
    if (["cancelled", "completed"].includes(iv.status)) continue;

    const sameStudent = studentId && String(iv.studentId) === String(studentId);
    const sameRecruiter = recruiterId && String(iv.recruiterId) === String(recruiterId);
    if (!sameStudent && !sameRecruiter) continue;

    for (const r of iv.rounds || []) {
      if (["cancelled", "completed"].includes(r.status)) continue;
      const rStart = new Date(r.scheduledAt).getTime();
      const rEnd = rStart + Number(r.durationMinutes || 30) * 60 * 1000;
      if (startMs < rEnd && endMs > rStart) {
        return {
          conflictWithInterviewId: String(iv._id),
          who: sameStudent ? "candidate" : "recruiter",
          roundName: r.roundName,
          scheduledAt: r.scheduledAt,
        };
      }
    }
  }
  return null;
}

async function notifyInterviewEvent(req, { userId, title, message, interviewId, eventName = "interview:updated", payload = {} }) {
  await emitUserNotification(req, {
    userId,
    title,
    message,
    type: "interview",
    link: "/interviews",
  });
  try {
    req?.app?.get("io")?.to(`user:${String(userId)}`).emit(eventName, {
      interviewId: String(interviewId),
      ...payload,
    });
  } catch {}
}

module.exports = {
  getLiveKitConfig,
  getLiveKitPublicStatus,
  isInterviewParticipant,
  buildRoomName,
  generateLiveKitTokenForInterview,
  detectSchedulingConflict,
  notifyInterviewEvent,
};
