import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { io } from 'socket.io-client';
import Editor from '@monaco-editor/react';
import {
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  PhoneOff,
  Users,
  MessageSquare,
  Code2,
  PenTool,
  ClipboardCheck,
  Send,
  Play,
  AlertTriangle,
  ShieldAlert,
  RefreshCw,
  ArrowLeft,
  Clock,
  Lock,
} from 'lucide-react';
import { api } from '../../services/api';
import { SharedWhiteboard } from './SharedWhiteboard';

const CODE_LANGUAGES = [
  { id: 63, monaco: 'javascript', name: 'JavaScript (Node.js)' },
  { id: 71, monaco: 'python', name: 'Python 3' },
  { id: 62, monaco: 'java', name: 'Java' },
  { id: 54, monaco: 'cpp', name: 'C++' },
];

const VideoTile = ({ track, label, isLocal = false, muted = false }) => {
  const videoRef = useRef(null);
  const audioRef = useRef(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!track || !el) return undefined;
    if (track.kind === Track.Kind.Video) {
      track.attach(el);
      return () => {
        track.detach(el);
      };
    }
    return undefined;
  }, [track]);

  useEffect(() => {
    const el = audioRef.current;
    if (!track || !el || isLocal) return undefined;
    if (track.kind === Track.Kind.Audio) {
      track.attach(el);
      return () => {
        track.detach(el);
      };
    }
    return undefined;
  }, [track, isLocal]);

  return (
    <div className="relative aspect-video overflow-hidden rounded-xl border border-[#2F3778] bg-[#161A42]">
      {track?.kind === Track.Kind.Video ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={isLocal || muted}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center text-indigo-200">
          <VideoOff size={28} />
          <p className="mt-2 text-xs font-semibold">{label}</p>
        </div>
      )}
      {track?.kind === Track.Kind.Audio && !isLocal && <audio ref={audioRef} autoPlay />}
      <div className="absolute bottom-2 left-2 rounded-md bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white">
        {label} {isLocal ? '(You)' : ''}
      </div>
    </div>
  );
};

export const LiveInterviewRoom = ({
  interviewId,
  user,
  onExit,
  showToast,
}) => {
  const [interview, setInterview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [workspaceTab, setWorkspaceTab] = useState('stage');

  // LiveKit state
  const roomRef = useRef(null);
  const [livekitStatus, setLivekitStatus] = useState(null);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [livekitError, setLivekitError] = useState('');
  const [lkConnectionState, setLkConnectionState] = useState('disconnected');
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);
  const [videoDevices, setVideoDevices] = useState([]);
  const [selectedCameraId, setSelectedCameraId] = useState('');
  const [mediaTracks, setMediaTracks] = useState([]);

  // Socket.IO collaborative state
  const socketRef = useRef(null);
  const [roomParticipants, setRoomParticipants] = useState([]);
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState('');
  const [sharedCode, setSharedCode] = useState({
    language: 'javascript',
    languageId: 63,
    code: '// Live collaborative coding editor\n',
    prompt: '',
  });
  const [stdin, setStdin] = useState('');
  const [codeOutput, setCodeOutput] = useState(null);
  const [runningCode, setRunningCode] = useState(false);
  const [whiteboardElements, setWhiteboardElements] = useState([]);
  const [recordingConsent, setRecordingConsent] = useState(null);

  // Recruiter private notes & evaluation
  const [notes, setNotes] = useState([]);
  const [evaluations, setEvaluations] = useState([]);
  const [noteInput, setNoteInput] = useState('');
  const [shareNoteWithStudent, setShareNoteWithStudent] = useState(false);

  const [evalForm, setEvalForm] = useState({
    recommendation: 'Next Round',
    strengths: '',
    weaknesses: '',
    feedback: '',
    sharedWithStudent: true,
    finalizeDecision: false,
    criteriaScores: [],
  });
  const [savingEval, setSavingEval] = useState(false);

  const isStaff = user?.role === 'recruiter' || user?.role === 'admin';
  const currentRound = interview?.rounds?.[interview?.currentRoundIndex || 0] || interview?.rounds?.[0];

  const syncTracksFromRoom = (room) => {
    if (!room) {
      setMediaTracks([]);
      return;
    }
    const list = [];
    for (const pub of room.localParticipant.trackPublications.values()) {
      if (pub.track) {
        list.push({
          sid: pub.trackSid || `local_${pub.kind}`,
          track: pub.track,
          label: user?.name || 'You',
          isLocal: true,
        });
      }
    }
    for (const participant of room.remoteParticipants.values()) {
      for (const pub of participant.trackPublications.values()) {
        if (pub.isSubscribed && pub.track) {
          list.push({
            sid: pub.trackSid || `${participant.identity}_${pub.kind}`,
            track: pub.track,
            label: participant.name || participant.identity,
            isLocal: false,
          });
        }
      }
    }
    setMediaTracks(list);
  };

  const connectLiveKit = async (roundNumber) => {
    setLivekitError('');
    setLkConnectionState('connecting');
    try {
      const tokenData = await api.interviews.getLiveKitToken(interviewId, roundNumber);
      if (!tokenData.configured) {
        setLkConnectionState('unconfigured');
        setLivekitError(tokenData.message || 'LiveKit is not configured on the server.');
        return;
      }

      const room = new Room({ adaptiveStream: true, dynacast: true });
      roomRef.current = room;

      room
        .on(RoomEvent.Connected, () => {
          setLkConnectionState('connected');
          syncTracksFromRoom(room);
        })
        .on(RoomEvent.Reconnecting, () => setLkConnectionState('reconnecting'))
        .on(RoomEvent.Reconnected, () => {
          setLkConnectionState('connected');
          syncTracksFromRoom(room);
        })
        .on(RoomEvent.Disconnected, () => {
          setLkConnectionState('disconnected');
          setMediaTracks([]);
        })
        .on(RoomEvent.TrackSubscribed, () => syncTracksFromRoom(room))
        .on(RoomEvent.TrackUnsubscribed, () => syncTracksFromRoom(room))
        .on(RoomEvent.LocalTrackPublished, () => syncTracksFromRoom(room))
        .on(RoomEvent.LocalTrackUnpublished, () => syncTracksFromRoom(room))
        .on(RoomEvent.ParticipantConnected, () => syncTracksFromRoom(room))
        .on(RoomEvent.ParticipantDisconnected, () => syncTracksFromRoom(room));

      await room.connect(tokenData.url, tokenData.token);
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        await room.localParticipant.setCameraEnabled(true);
      } catch (mediaErr) {
        setLivekitError(
          mediaErr?.message || 'Camera/microphone permissions were denied or unavailable on this device.'
        );
      }
      syncTracksFromRoom(room);

      if (navigator.mediaDevices?.enumerateDevices) {
        const devices = await navigator.mediaDevices.enumerateDevices();
        setVideoDevices(devices.filter((d) => d.kind === 'videoinput'));
      }
    } catch (err) {
      setLkConnectionState(err.status === 503 ? 'unconfigured' : 'error');
      setLivekitError(err.message || 'Unable to join LiveKit video room.');
    }
  };

  useEffect(() => {
    let active = true;
    async function init() {
      setLoading(true);
      try {
        const details = await api.interviews.get(interviewId);
        if (!active) return;
        setInterview(details.interview);
        setMessages(details.messages || []);
        setNotes(details.notes || []);
        setEvaluations(details.evaluations || []);
        setLivekitStatus(details.livekit);
        setRecordingConsent(details.interview?.recordingConsent || null);
        if (details.interview?.sharedCode) setSharedCode(details.interview.sharedCode);
        if (details.interview?.whiteboardElements) setWhiteboardElements(details.interview.whiteboardElements);

        const r = details.interview?.rounds?.[details.interview?.currentRoundIndex || 0];
        if (r?.evaluationCriteria?.length) {
          setEvalForm((prev) => ({
            ...prev,
            criteriaScores: r.evaluationCriteria.map((c) => ({
              name: c.name,
              score: Math.round((c.maxScore || 10) * 0.7),
              maxScore: c.maxScore || 10,
            })),
          }));
        }

        if (details.livekit?.configured) {
          connectLiveKit(r?.roundNumber);
        } else {
          setLkConnectionState('unconfigured');
          setLivekitError(
            'LiveKit video infrastructure is not configured (LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET missing). Collaborative code editor, whiteboard, chat, and evaluation remain live.'
          );
        }
      } catch (err) {
        showToast?.(err.message || 'Unable to enter interview room.', 'error');
        onExit?.();
      } finally {
        if (active) setLoading(false);
      }
    }
    init();

    const token = localStorage.getItem('kmv_placement_auth_token');
    const apiUrl = import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
      : window.location.origin;

    const socket = io(apiUrl, { auth: { token }, transports: ['websocket', 'polling'] });
    socketRef.current = socket;

    socket.emit('interview:join', { interviewId }, (ack) => {
      if (!active || !ack?.ok) return;
      if (ack.sharedCode) setSharedCode(ack.sharedCode);
      if (ack.whiteboardElements) setWhiteboardElements(ack.whiteboardElements);
      if (ack.messages) setMessages(ack.messages);
      if (ack.participants) setRoomParticipants(ack.participants);
      if (ack.recordingConsent) setRecordingConsent(ack.recordingConsent);
    });

    socket.on('interview:presence', (data) => {
      if (String(data.interviewId) === String(interviewId)) {
        setRoomParticipants(data.participants || []);
      }
    });
    socket.on('interview:chat-message', (msg) => {
      if (String(msg.interviewId) === String(interviewId)) {
        setMessages((prev) => (prev.some((m) => String(m._id) === String(msg._id)) ? prev : [...prev, msg]));
      }
    });
    socket.on('interview:code-updated', (data) => {
      if (String(data.interviewId) === String(interviewId) && data.sharedCode) {
        setSharedCode(data.sharedCode);
      }
    });
    socket.on('interview:code-result', (data) => {
      if (String(data.interviewId) === String(interviewId)) {
        setCodeOutput(data.result);
      }
    });
    socket.on('interview:whiteboard-updated', (data) => {
      if (String(data.interviewId) === String(interviewId) && Array.isArray(data.elements)) {
        setWhiteboardElements(data.elements);
      }
    });
    socket.on('interview:recording-updated', (consent) => {
      setRecordingConsent(consent);
    });
    socket.on('interview:ended', (data) => {
      if (String(data.interviewId) === String(interviewId)) {
        showToast?.(`Interview round ended by ${data.endedBy}.`, 'info');
        roomRef.current?.disconnect();
        onExit?.();
      }
    });

    return () => {
      active = false;
      socket.emit('interview:leave', { interviewId });
      socket.disconnect();
      roomRef.current?.disconnect();
    };
  }, [interviewId]);

  useEffect(() => {
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [interviewId]);

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const toggleMic = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !micEnabled;
    await room.localParticipant.setMicrophoneEnabled(next);
    setMicEnabled(next);
  };

  const toggleCam = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !camEnabled;
    await room.localParticipant.setCameraEnabled(next);
    setCamEnabled(next);
    syncTracksFromRoom(room);
  };

  const toggleScreenShare = async () => {
    const room = roomRef.current;
    if (!room) return;
    const next = !screenSharing;
    try {
      await room.localParticipant.setScreenShareEnabled(next);
      setScreenSharing(next);
      syncTracksFromRoom(room);
    } catch (err) {
      showToast?.(err.message || 'Screen sharing was cancelled.', 'error');
    }
  };

  const handleSwitchCamera = async (deviceId) => {
    setSelectedCameraId(deviceId);
    if (roomRef.current && deviceId) {
      await roomRef.current.switchActiveDevice('videoinput', deviceId);
    }
  };

  const handleLeave = () => {
    roomRef.current?.disconnect();
    onExit?.();
  };

  const handleEndForAll = async () => {
    try {
      await api.interviews.endRound(interviewId, { roundIndex: interview?.currentRoundIndex || 0 });
      showToast?.('Interview round ended for all participants.', 'success');
      roomRef.current?.disconnect();
      onExit?.();
    } catch (err) {
      showToast?.(err.message || 'Unable to end interview round.', 'error');
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    try {
      const res = await api.interviews.sendMessage(interviewId, { message: chatText.trim() });
      setChatText('');
      if (res.message) {
        setMessages((prev) =>
          prev.some((m) => String(m._id) === String(res.message._id)) ? prev : [...prev, res.message]
        );
      }
    } catch (err) {
      showToast?.(err.message || 'Could not send chat message.', 'error');
    }
  };

  const emitCodeUpdate = (patch) => {
    const next = { ...sharedCode, ...patch };
    setSharedCode(next);
    socketRef.current?.emit('interview:code-update', { interviewId, ...next });
  };

  const handleRunRoomCode = async () => {
    setRunningCode(true);
    setCodeOutput(null);
    try {
      const res = await api.interviews.runRoomCode(interviewId, {
        sourceCode: sharedCode.code,
        languageId: sharedCode.languageId,
        stdin,
      });
      setCodeOutput(res.result);
    } catch (err) {
      showToast?.(err.message || 'Code execution unavailable.', 'error');
    } finally {
      setRunningCode(false);
    }
  };

  const handleWhiteboardOp = (opPayload) => {
    if (opPayload.op === 'add' && opPayload.element) {
      setWhiteboardElements((prev) => [...prev, opPayload.element]);
    } else if (opPayload.op === 'undo') {
      setWhiteboardElements((prev) => prev.slice(0, -1));
    } else if (opPayload.op === 'clear') {
      setWhiteboardElements([]);
    }
    socketRef.current?.emit('interview:whiteboard-op', { interviewId, ...opPayload });
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    try {
      const res = await api.interviews.addNote(interviewId, {
        content: noteInput.trim(),
        isSharedWithCandidate: shareNoteWithStudent,
      });
      setNotes((prev) => [res.note, ...prev]);
      setNoteInput('');
      showToast?.(shareNoteWithStudent ? 'Shared note saved.' : 'Confidential recruiter note saved.', 'success');
    } catch (err) {
      showToast?.(err.message || 'Unable to save note.', 'error');
    }
  };

  const handleToggleRecordingConsent = async (consented) => {
    try {
      const res = await api.interviews.setRecordingConsent(interviewId, consented);
      setRecordingConsent(res.recordingConsent);
      showToast?.(
        'Recording consent recorded. Server-side video recording remains disabled unless LiveKit Egress storage is configured.',
        'info'
      );
    } catch (err) {
      showToast?.(err.message || 'Unable to update recording consent.', 'error');
    }
  };

  const handleSubmitEvaluation = async (e) => {
    e.preventDefault();
    setSavingEval(true);
    try {
      const res = await api.interviews.submitEvaluation(interviewId, {
        ...evalForm,
        roundNumber: currentRound?.roundNumber || 1,
      });
      setEvaluations((prev) => [res.evaluation, ...prev]);
      showToast?.('Interview round evaluation saved.', 'success');
    } catch (err) {
      showToast?.(err.message || 'Unable to save evaluation.', 'error');
    } finally {
      setSavingEval(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center text-xs text-[#66739A]">
        Preparing Digital Placement Interview Room...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Room Header Bar */}
      <div className="rounded-xl border border-[#DCE3F5] bg-[#20245B] p-4 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-blue-200">
            <button
              type="button"
              onClick={handleLeave}
              className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-xs font-semibold text-white hover:bg-white/20"
            >
              <ArrowLeft size={13} /> Back
            </button>
            <span>{interview?.companyName || 'Interview Room'}</span>
            <span>·</span>
            <span>{currentRound?.roundName || 'Round 1'} ({currentRound?.interviewTypeName})</span>
            <span>·</span>
            <span className="capitalize">Media: {lkConnectionState}</span>
          </div>
          <h3 className="truncate text-lg font-bold">{interview?.title}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs tabular-nums" title="Session elapsed time">
            <Clock size={13} />
            <span>{formatTimer(elapsedSec)}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs">
            <Users size={13} />
            <span className="tabular-nums">{roomParticipants.length} in room</span>
          </div>
          {lkConnectionState === 'connected' && (
            <>
              <button
                type="button"
                onClick={toggleMic}
                className={`rounded-lg p-2 ${micEnabled ? 'bg-white/15 text-white' : 'bg-rose-600 text-white'}`}
                title={micEnabled ? 'Mute Mic' : 'Unmute Mic'}
              >
                {micEnabled ? <Mic size={16} /> : <MicOff size={16} />}
              </button>
              <button
                type="button"
                onClick={toggleCam}
                className={`rounded-lg p-2 ${camEnabled ? 'bg-white/15 text-white' : 'bg-rose-600 text-white'}`}
                title={camEnabled ? 'Turn Camera Off' : 'Turn Camera On'}
              >
                {camEnabled ? <Video size={16} /> : <VideoOff size={16} />}
              </button>
              <button
                type="button"
                onClick={toggleScreenShare}
                className={`rounded-lg p-2 ${screenSharing ? 'bg-emerald-600 text-white' : 'bg-white/15 text-white'}`}
                title="Share Screen"
              >
                <MonitorUp size={16} />
              </button>
              {videoDevices.length > 1 && (
                <select
                  value={selectedCameraId}
                  onChange={(e) => handleSwitchCamera(e.target.value)}
                  className="rounded-lg bg-white/15 px-2 py-1.5 text-xs text-white"
                >
                  {videoDevices.map((d, i) => (
                    <option key={d.deviceId} value={d.deviceId} className="text-[#20245B]">
                      {d.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
          <button
            type="button"
            onClick={handleLeave}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/10"
          >
            <PhoneOff size={14} /> Leave
          </button>
          {isStaff && (
            <button
              type="button"
              onClick={handleEndForAll}
              className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
            >
              End Round for All
            </button>
          )}
        </div>
      </div>

      {/* Explicit Recording Consent & Status Bar */}
      <div className="rounded-xl border border-[#DCE3F5] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-[#46527F]">
          <ShieldAlert size={15} className="text-[#3154B8]" />
          <span>
            <strong>Recording Status:</strong> Disabled (requires LiveKit Egress storage). Explicit two-party consent:{' '}
            Student ({recordingConsent?.studentConsented ? 'Consented' : 'Pending'}) · Interviewer (
            {recordingConsent?.recruiterConsented ? 'Consented' : 'Pending'})
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              handleToggleRecordingConsent(
                user?.role === 'student' ? !recordingConsent?.studentConsented : !recordingConsent?.recruiterConsented
              )
            }
            className="rounded-lg border border-[#DCE3F5] px-3 py-1 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
          >
            {(user?.role === 'student' ? recordingConsent?.studentConsented : recordingConsent?.recruiterConsented)
              ? 'Withdraw Recording Consent'
              : 'Give Recording Consent'}
          </button>
        </div>
      </div>

      {/* Workspace Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          ['stage', 'Video Stage', Video],
          ['code', 'Live Shared Code', Code2],
          ['whiteboard', 'Shared Whiteboard', PenTool],
          ['chat', `Interview Chat (${messages.length})`, MessageSquare],
          ['evaluation', isStaff ? 'Private Notes & Rubric' : 'Feedback & Notes', ClipboardCheck],
        ].map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setWorkspaceTab(id)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
              workspaceTab === id
                ? 'bg-[#20245B] text-white'
                : 'border border-[#DCE3F5] bg-white text-[#46527F] hover:bg-[#F5F6FF]'
            }`}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {workspaceTab === 'stage' && (
        <div className="space-y-4">
          {livekitError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <div>
                  <p className="font-bold">LiveKit Real-Time Video Notice</p>
                  <p className="mt-0.5">{livekitError}</p>
                </div>
              </div>
              {livekitStatus?.configured && (
                <button
                  type="button"
                  onClick={() => connectLiveKit(currentRound?.roundNumber)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-bold text-white"
                >
                  <RefreshCw size={12} /> Reconnect Media
                </button>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {mediaTracks.filter((t) => t.track.kind === Track.Kind.Video).length > 0 ? (
              mediaTracks
                .filter((t) => t.track.kind === Track.Kind.Video)
                .map((t) => <VideoTile key={t.sid} track={t.track} label={t.label} isLocal={t.isLocal} />)
            ) : (
              <>
                <div className="rounded-xl border border-[#DCE3F5] bg-[#161A42] p-8 text-center text-white aspect-video flex flex-col items-center justify-center">
                  <VideoOff className="mb-2 h-8 w-8 text-indigo-300" />
                  <p className="text-sm font-bold">{interview?.student?.name || 'Candidate'}</p>
                  <p className="mt-1 text-xs text-indigo-200">
                    {lkConnectionState === 'connected' ? 'Camera muted or awaiting stream' : 'Awaiting LiveKit media configuration'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE3F5] bg-[#161A42] p-8 text-center text-white aspect-video flex flex-col items-center justify-center">
                  <VideoOff className="mb-2 h-8 w-8 text-indigo-300" />
                  <p className="text-sm font-bold">{currentRound?.interviewerName || interview?.recruiter?.name || 'Interviewer'}</p>
                  <p className="mt-1 text-xs text-indigo-200">
                    {lkConnectionState === 'connected' ? 'Camera muted or awaiting stream' : 'Use Shared Code, Whiteboard & Chat tabs anytime'}
                  </p>
                </div>
              </>
            )}
          </div>
          {mediaTracks
            .filter((t) => t.track.kind === Track.Kind.Audio && !t.isLocal)
            .map((t) => (
              <VideoTile key={t.sid} track={t.track} label={t.label} isLocal={false} />
            ))}
        </div>
      )}

      {workspaceTab === 'code' && (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <select
              value={sharedCode.languageId}
              onChange={(e) => {
                const langObj = CODE_LANGUAGES.find((l) => l.id === Number(e.target.value)) || CODE_LANGUAGES[0];
                emitCodeUpdate({ languageId: langObj.id, language: langObj.monaco });
              }}
              className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-semibold"
            >
              {CODE_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={runningCode}
              onClick={handleRunRoomCode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-1.5 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
            >
              <Play size={13} /> {runningCode ? 'Running...' : 'Run Code'}
            </button>
          </div>

          {isStaff ? (
            <input
              type="text"
              value={sharedCode.prompt || ''}
              onChange={(e) => emitCodeUpdate({ prompt: e.target.value })}
              placeholder="Interviewer coding problem prompt (visible to candidate)..."
              className="w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            />
          ) : (
            sharedCode.prompt && (
              <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-3 text-xs text-[#20245B]">
                <strong>Problem Prompt:</strong> {sharedCode.prompt}
              </div>
            )
          )}

          <div className="overflow-hidden rounded-lg border border-[#DCE3F5]">
            <Editor
              height="340px"
              language={sharedCode.language || 'javascript'}
              theme="vs-dark"
              value={sharedCode.code || ''}
              onChange={(val) => emitCodeUpdate({ code: val || '' })}
              options={{ minimap: { enabled: false }, fontSize: 13, automaticLayout: true }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="text-xs font-semibold text-[#46527F]">
              Standard Input (stdin)
              <textarea
                rows={3}
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="rounded-lg border border-[#DCE3F5] bg-[#0F172A] p-3 text-xs text-slate-200 font-mono whitespace-pre-wrap">
              <p className="mb-1 text-[11px] font-bold text-slate-400">Execution Output</p>
              {codeOutput
                ? codeOutput.stdout || codeOutput.stderr || codeOutput.compileOutput || codeOutput.statusDescription || 'Executed'
                : 'Click "Run Code" to execute via the configured remote code sandbox.'}
            </div>
          </div>
        </div>
      )}

      {workspaceTab === 'whiteboard' && (
        <SharedWhiteboard elements={whiteboardElements} onEmitOp={handleWhiteboardOp} />
      )}

      {workspaceTab === 'chat' && (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-3">
          <div className="h-80 space-y-2.5 overflow-y-auto pr-1">
            {messages.length === 0 ? (
              <p className="py-12 text-center text-xs text-[#66739A]">
                No messages yet. Share questions, problem links, or clarifications here.
              </p>
            ) : (
              messages.map((m) => (
                <div key={String(m._id)} className="rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3 text-xs">
                  <div className="flex items-center justify-between text-[11px] text-[#66739A]">
                    <span className="font-bold text-[#20245B]">
                      {m.senderName} ({m.senderRole})
                    </span>
                    <span className="tabular-nums">{new Date(m.createdAt).toLocaleTimeString()}</span>
                  </div>
                  <p className="mt-1 text-[#20245B] whitespace-pre-wrap">{m.message}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="flex items-center gap-2 border-t border-[#EDF0F7] pt-3">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder="Type a message in the interview room..."
              className="flex-1 rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
            >
              <Send size={13} /> Send
            </button>
          </form>
        </div>
      )}

      {workspaceTab === 'evaluation' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className={isStaff ? 'lg:col-span-6 space-y-4' : 'lg:col-span-12 space-y-4'}>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
              <div className="flex items-center gap-2 border-b border-[#EDF0F7] pb-2">
                <Lock size={14} className="text-[#3154B8]" />
                <h4 className="text-sm font-bold text-[#20245B]">
                  {isStaff ? 'Interview Notes (Confidential vs Candidate-Shared)' : 'Shared Interview Notes'}
                </h4>
              </div>

              {isStaff && (
                <form onSubmit={handleAddNote} className="space-y-2">
                  <textarea
                    rows={3}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Record technical observations, coding approach, or communication notes..."
                    className="w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-[#46527F] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shareNoteWithStudent}
                        onChange={(e) => setShareNoteWithStudent(e.target.checked)}
                      />
                      <span>Share this note with candidate (unchecked = strictly confidential)</span>
                    </label>
                    <button type="submit" className="rounded-lg bg-[#20245B] px-3.5 py-1.5 text-xs font-bold text-white">
                      Save Note
                    </button>
                  </div>
                </form>
              )}

              <div className="divide-y divide-[#EDF0F7]">
                {notes.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#66739A]">No notes recorded yet.</p>
                ) : (
                  notes.map((n) => (
                    <div key={String(n._id)} className="py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#66739A]">
                        <span className="font-bold text-[#20245B]">{n.authorName}</span>
                        <span>{n.isSharedWithCandidate ? 'Shared with Candidate' : 'Confidential Recruiter Only'}</span>
                      </div>
                      <p className="text-[#46527F] whitespace-pre-wrap">{n.content}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {evaluations.length > 0 && (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#20245B]">Submitted Round Evaluations</h4>
                {evaluations.map((ev) => (
                  <div key={String(ev._id)} className="rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3 text-xs space-y-1">
                    <p className="font-bold text-[#20245B]">
                      Round {ev.roundNumber} · {ev.recommendation} · {ev.overallRating}%
                    </p>
                    {ev.strengths && <p className="text-emerald-700">Strengths: {ev.strengths}</p>}
                    {ev.weaknesses && <p className="text-amber-700">Improvements: {ev.weaknesses}</p>}
                    {ev.feedback && <p className="text-[#46527F]">{ev.feedback}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {isStaff && (
            <form onSubmit={handleSubmitEvaluation} className="lg:col-span-6 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <h4 className="text-sm font-bold text-[#20245B] border-b border-[#EDF0F7] pb-2">
                Submit Structured Round Evaluation
              </h4>

              {evalForm.criteriaScores.map((c, idx) => (
                <div key={c.name} className="flex items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-[#20245B]">{c.name}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <input
                      type="number"
                      min="0"
                      max={c.maxScore}
                      value={c.score}
                      onChange={(e) => {
                        const next = [...evalForm.criteriaScores];
                        next[idx] = { ...next[idx], score: Number(e.target.value) };
                        setEvalForm((p) => ({ ...p, criteriaScores: next }));
                      }}
                      className="w-20 rounded-lg border border-[#DCE3F5] px-2 py-1 text-xs"
                    />
                    <span className="text-[#66739A]">/ {c.maxScore}</span>
                  </div>
                </div>
              ))}

              <label className="block text-xs font-semibold text-[#46527F]">
                Round Recommendation
                <select
                  value={evalForm.recommendation}
                  onChange={(e) => setEvalForm((p) => ({ ...p, recommendation: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                >
                  <option value="Shortlisted">Shortlisted</option>
                  <option value="Next Round">Advance to Next Round</option>
                  <option value="Selected">Selected (Final Offer)</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </label>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="text-xs font-semibold text-[#46527F]">
                  Strengths
                  <input
                    type="text"
                    value={evalForm.strengths}
                    onChange={(e) => setEvalForm((p) => ({ ...p, strengths: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Weaknesses / Areas to Improve
                  <input
                    type="text"
                    value={evalForm.weaknesses}
                    onChange={(e) => setEvalForm((p) => ({ ...p, weaknesses: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#46527F]">
                Detailed Feedback
                <textarea
                  rows={3}
                  value={evalForm.feedback}
                  onChange={(e) => setEvalForm((p) => ({ ...p, feedback: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                />
              </label>

              <div className="space-y-2 text-xs text-[#46527F]">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evalForm.sharedWithStudent}
                    onChange={(e) => setEvalForm((p) => ({ ...p, sharedWithStudent: e.target.checked }))}
                  />
                  <span>Publish structured feedback to student dashboard</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={evalForm.finalizeDecision}
                    onChange={(e) => setEvalForm((p) => ({ ...p, finalizeDecision: e.target.checked }))}
                  />
                  <span>Mark overall interview final decision with this recommendation</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={savingEval}
                className="w-full rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
              >
                {savingEval ? 'Saving...' : 'Submit Evaluation'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
};

export default LiveInterviewRoom;
