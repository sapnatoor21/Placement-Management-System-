import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Play,
  ExternalLink,
  Search,
  Eye,
  EyeOff,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const QUESTION_TYPE_LABELS = [
  ['mcq', 'MCQ (Single Correct)'],
  ['multiple_select', 'Multiple Select'],
  ['true_false', 'True / False'],
  ['output_prediction', 'Output Prediction'],
  ['code_writing', 'Code Writing (Code Sandbox)'],
  ['debugging', 'Debugging Challenge (Code Sandbox)'],
  ['sql_query', 'SQL Query Challenge (Sandbox)'],
  ['short_answer', 'Short Subjective Answer'],
  ['practical_task', 'Practical Task'],
  ['project_task', 'Project Link / Repo Submission'],
];

const EMPTY_QUESTION = {
  skill: 'Python',
  category: 'Programming',
  difficulty: 'Intermediate',
  type: 'mcq',
  statement: '',
  codeSnippet: '',
  optionsText: 'Option A\nOption B\nOption C\nOption D',
  correctAnswer: '',
  correctAnswersText: '',
  explanation: '',
  evaluationCriteria: '',
  marks: 5,
  timeAllocationSeconds: 60,
  starterCodeJs: '// Write your solution\n',
  starterCodePy: '# Write your solution\n',
  languageIds: [63, 71],
  testCases: [{ input: '', expectedOutput: '', isHidden: false }],
  schemaSql: 'CREATE TABLE employees (id INT, name TEXT, dept TEXT, salary INT);',
  seedSql: "INSERT INTO employees VALUES (1, 'Asha', 'Engineering', 90000), (2, 'Riya', 'Analytics', 75000);",
  sampleTablesDescription: 'employees(id, name, dept, salary)',
  expectedQuery: 'SELECT name, salary FROM employees ORDER BY salary DESC;',
  orderMatters: false,
};

const EMPTY_ASSESSMENT = {
  title: '',
  description: '',
  targetSkill: 'Python',
  category: 'Programming',
  jobRole: '',
  difficulty: 'Intermediate',
  durationMinutes: 30,
  questionCount: 5,
  maxMarks: 25,
  passingPercentage: 60,
  passingMarks: '',
  deadline: '',
  allowedAttempts: 1,
  negativeMarkingEnabled: false,
  negativeMarksPerWrong: 1,
  randomizeQuestions: false,
  instructions: 'Read each question carefully. Coding questions run against sample and hidden test cases.',
  availability: 'all_students',
  selectedStudentIds: [],
  driveId: '',
  questionIds: [],
  isPublished: true,
};

export const SkillProofStudioPage = ({ adminMode = false }) => {
  const { showToast } = useAuth();
  const [activeTab, setActiveTab] = useState('assessments');
  const [loading, setLoading] = useState(true);

  const [categories, setCategories] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [students, setStudents] = useState([]);
  const [drives, setDrives] = useState([]);
  const [verifications, setVerifications] = useState([]);
  const [verifFilter, setVerifFilter] = useState('Evidence Submitted');

  // Assessment builder state
  const [assessFormOpen, setAssessFormOpen] = useState(false);
  const [editingAssessId, setEditingAssessId] = useState(null);
  const [assessForm, setAssessForm] = useState(EMPTY_ASSESSMENT);
  const [savingAssess, setSavingAssess] = useState(false);

  // Question builder state
  const [qFilter, setQFilter] = useState({ skill: '', difficulty: '', type: '', search: '', scope: 'all' });
  const [qFormOpen, setQFormOpen] = useState(false);
  const [editingQId, setEditingQId] = useState(null);
  const [qForm, setQForm] = useState(EMPTY_QUESTION);
  const [sqlPreviewResult, setSqlPreviewResult] = useState(null);
  const [savingQ, setSavingQ] = useState(false);

  // Reports & evaluation state
  const [selectedReportAssessId, setSelectedReportAssessId] = useState('');
  const [reportData, setReportData] = useState(null);
  const [selectedAttempt, setSelectedAttempt] = useState(null);
  const [gradeInputs, setGradeInputs] = useState({});
  const [evalMeta, setEvalMeta] = useState({ strengths: '', weaknesses: '', overallFeedback: '', overrideReason: '' });
  const [savingEval, setSavingEval] = useState(false);

  // Verification decision state
  const [reviewDrafts, setReviewDrafts] = useState({});

  const loadCore = async () => {
    setLoading(true);
    try {
      const [cats, assessList, qList, stuList, drvList, verifList] = await Promise.all([
        api.skillProof.getCategories(),
        api.skillProof.getAssessments(),
        api.skillProof.getQuestions(),
        api.skillProof.getStudentsDirectory(),
        adminMode ? api.admin.getDrives().catch(() => []) : api.recruiter.getDrives().catch(() => []),
        api.skillProof.getVerifications(verifFilter).catch(() => []),
      ]);
      setCategories(cats);
      setAssessments(assessList);
      setQuestions(qList);
      setStudents(stuList);
      setDrives(Array.isArray(drvList) ? drvList : []);
      setVerifications(verifList);
      if (!selectedReportAssessId && assessList.length > 0) {
        setSelectedReportAssessId(String(assessList[0]._id));
      }
    } catch (err) {
      showToast?.(err.message || 'Unable to load SkillProof Studio.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCore();
  }, []);

  useEffect(() => {
    api.skillProof
      .getVerifications(verifFilter)
      .then(setVerifications)
      .catch(() => {});
  }, [verifFilter]);

  useEffect(() => {
    if (activeTab !== 'reports' || !selectedReportAssessId) return;
    api.skillProof
      .getAssessmentReports(selectedReportAssessId)
      .then((res) => {
        setReportData(res);
        setSelectedAttempt(null);
      })
      .catch((err) => showToast?.(err.message || 'Could not load reports.', 'error'));
  }, [activeTab, selectedReportAssessId]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      if (qFilter.scope === 'templates' && !q.isStandardTemplate) return false;
      if (qFilter.skill && String(q.skill).toLowerCase() !== qFilter.skill.toLowerCase()) return false;
      if (qFilter.difficulty && q.difficulty !== qFilter.difficulty) return false;
      if (qFilter.type && q.type !== qFilter.type) return false;
      if (qFilter.search) {
        const hay = `${q.statement} ${q.skill} ${q.category}`.toLowerCase();
        if (!hay.includes(qFilter.search.toLowerCase())) return false;
      }
      return true;
    });
  }, [questions, qFilter]);

  const openAssessmentBuilder = (existing = null) => {
    if (existing) {
      setEditingAssessId(existing._id);
      setAssessForm({
        ...EMPTY_ASSESSMENT,
        ...existing,
        deadline: existing.deadline ? new Date(existing.deadline).toISOString().slice(0, 16) : '',
        passingMarks: existing.passingMarks ?? '',
        driveId: existing.driveId || '',
        selectedStudentIds: existing.selectedStudentIds || [],
        questionIds: existing.questionIds || [],
      });
    } else {
      setEditingAssessId(null);
      setAssessForm({
        ...EMPTY_ASSESSMENT,
        assessmentKind: adminMode ? 'platform_standard' : 'company',
      });
    }
    setAssessFormOpen(true);
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    if (!assessForm.title.trim() || !assessForm.targetSkill.trim()) {
      showToast?.('Title and target skill are required.', 'error');
      return;
    }
    setSavingAssess(true);
    try {
      const payload = {
        ...assessForm,
        assessmentKind: adminMode ? assessForm.assessmentKind || 'platform_standard' : 'company',
        deadline: assessForm.deadline ? new Date(assessForm.deadline).toISOString() : null,
      };
      if (editingAssessId) {
        await api.skillProof.updateAssessment(editingAssessId, payload);
        showToast?.('Assessment updated.', 'success');
      } else {
        await api.skillProof.createAssessment(payload);
        showToast?.('Assessment created & saved.', 'success');
      }
      setAssessFormOpen(false);
      await loadCore();
    } catch (err) {
      showToast?.(err.message || 'Unable to save assessment.', 'error');
    } finally {
      setSavingAssess(false);
    }
  };

  const handleDeleteAssessment = async (id, title) => {
    try {
      await api.skillProof.deleteAssessment(id);
      showToast?.(`Deleted "${title}".`, 'info');
      await loadCore();
    } catch (err) {
      showToast?.(err.message || 'Unable to delete assessment.', 'error');
    }
  };

  const togglePublishAssessment = async (a) => {
    try {
      await api.skillProof.updateAssessment(a._id, { isPublished: !a.isPublished });
      showToast?.(a.isPublished ? 'Assessment unpublished.' : 'Assessment published to eligible students.', 'success');
      await loadCore();
    } catch (err) {
      showToast?.(err.message || 'Unable to update publish state.', 'error');
    }
  };

  const openQuestionBuilder = (existing = null) => {
    setSqlPreviewResult(null);
    if (existing) {
      setEditingQId(existing._id);
      setQForm({
        ...EMPTY_QUESTION,
        skill: existing.skill || 'Python',
        category: existing.category || 'Programming',
        difficulty: existing.difficulty || 'Intermediate',
        type: existing.type || 'mcq',
        statement: existing.statement || '',
        codeSnippet: existing.codeSnippet || '',
        optionsText: (existing.options || []).join('\n'),
        correctAnswer: existing.correctAnswer || '',
        correctAnswersText: (existing.correctAnswers || []).join('\n'),
        explanation: existing.explanation || '',
        evaluationCriteria: existing.evaluationCriteria || '',
        marks: existing.marks || 5,
        timeAllocationSeconds: existing.timeAllocationSeconds || 0,
        starterCodeJs: existing.codingConfig?.starterCode?.[63] || '',
        starterCodePy: existing.codingConfig?.starterCode?.[71] || '',
        languageIds: existing.codingConfig?.languageIds?.length ? existing.codingConfig.languageIds : [63, 71],
        testCases: existing.codingConfig?.testCases?.length
          ? existing.codingConfig.testCases
          : [{ input: '', expectedOutput: '', isHidden: false }],
        schemaSql: existing.sqlConfig?.schemaSql || '',
        seedSql: existing.sqlConfig?.seedSql || '',
        sampleTablesDescription: existing.sqlConfig?.sampleTablesDescription || '',
        expectedQuery: existing.sqlConfig?.expectedQuery || '',
        orderMatters: Boolean(existing.sqlConfig?.orderMatters),
      });
    } else {
      setEditingQId(null);
      setQForm(EMPTY_QUESTION);
    }
    setQFormOpen(true);
  };

  const handleTestSqlPreview = async () => {
    try {
      const res = await api.skillProof.runSqlPreview({
        schemaSql: qForm.schemaSql,
        seedSql: qForm.seedSql,
        query: qForm.expectedQuery,
        expectedQuery: qForm.expectedQuery,
        orderMatters: qForm.orderMatters,
      });
      setSqlPreviewResult(res.result);
    } catch (err) {
      showToast?.(err.message || 'SQL preview failed.', 'error');
    }
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    if (!qForm.skill.trim() || !qForm.statement.trim()) {
      showToast?.('Skill and statement are required.', 'error');
      return;
    }
    setSavingQ(true);
    try {
      const options = qForm.optionsText.split('\n').map((s) => s.trim()).filter(Boolean);
      const correctAnswers = qForm.correctAnswersText.split('\n').map((s) => s.trim()).filter(Boolean);
      const payload = {
        skill: qForm.skill.trim(),
        category: qForm.category.trim(),
        difficulty: qForm.difficulty,
        type: qForm.type,
        statement: qForm.statement.trim(),
        codeSnippet: qForm.codeSnippet,
        options: ['mcq', 'multiple_select', 'true_false', 'output_prediction'].includes(qForm.type) ? options : [],
        correctAnswer: qForm.correctAnswer.trim(),
        correctAnswers: qForm.type === 'multiple_select' ? correctAnswers : [],
        explanation: qForm.explanation,
        evaluationCriteria: qForm.evaluationCriteria,
        marks: Number(qForm.marks || 5),
        timeAllocationSeconds: Number(qForm.timeAllocationSeconds || 0),
        isStandardTemplate: adminMode,
        codingConfig:
          qForm.type === 'code_writing' || qForm.type === 'debugging'
            ? {
                languageIds: qForm.languageIds,
                starterCode: { 63: qForm.starterCodeJs, 71: qForm.starterCodePy },
                testCases: qForm.testCases.filter((tc) => tc.expectedOutput.trim() || tc.input.trim()),
              }
            : undefined,
        sqlConfig:
          qForm.type === 'sql_query'
            ? {
                schemaSql: qForm.schemaSql,
                seedSql: qForm.seedSql,
                sampleTablesDescription: qForm.sampleTablesDescription,
                expectedQuery: qForm.expectedQuery,
                orderMatters: qForm.orderMatters,
              }
            : undefined,
      };

      if (editingQId) {
        await api.skillProof.updateQuestion(editingQId, payload);
        showToast?.('Question updated.', 'success');
      } else {
        await api.skillProof.createQuestion(payload);
        showToast?.('Question added to bank.', 'success');
      }
      setQFormOpen(false);
      await loadCore();
    } catch (err) {
      showToast?.(err.message || 'Could not save question.', 'error');
    } finally {
      setSavingQ(false);
    }
  };

  const openAttemptReview = (rep) => {
    setSelectedAttempt(rep);
    const map = {};
    for (const ans of rep.questionBreakdown || []) {
      map[String(ans.questionId)] = {
        manualMarks: ans.manualMarks ?? ans.autoMarks ?? 0,
        feedback: ans.evaluatorFeedback || '',
      };
    }
    setGradeInputs(map);
    setEvalMeta({
      strengths: (rep.strengths || []).join(', '),
      weaknesses: (rep.weaknesses || []).join(', '),
      overallFeedback: rep.overallFeedback || '',
      overrideReason: '',
    });
  };

  const handleSubmitAttemptEvaluation = async () => {
    if (!selectedAttempt) return;
    setSavingEval(true);
    try {
      const grades = Object.entries(gradeInputs).map(([questionId, val]) => ({
        questionId,
        manualMarks: Number(val.manualMarks || 0),
        feedback: val.feedback || '',
      }));
      await api.skillProof.evaluateAttempt(selectedAttempt.assessmentId, selectedAttempt._id, {
        grades,
        ...evalMeta,
      });
      showToast?.('Candidate evaluation saved and Skill Passport updated.', 'success');
      const res = await api.skillProof.getAssessmentReports(selectedReportAssessId);
      setReportData(res);
      setSelectedAttempt(null);
    } catch (err) {
      showToast?.(err.message || 'Could not save evaluation.', 'error');
    } finally {
      setSavingEval(false);
    }
  };

  const handleReviewEvidence = async (skillId, status) => {
    const draft = reviewDrafts[skillId] || {};
    try {
      await api.skillProof.reviewSkillEvidence(skillId, {
        status,
        feedback: draft.feedback || '',
        expiresAt: draft.expiresAt || undefined,
      });
      showToast?.(`Skill marked as ${status}.`, 'success');
      const updated = await api.skillProof.getVerifications(verifFilter);
      setVerifications(updated);
    } catch (err) {
      showToast?.(err.message || 'Unable to review skill evidence.', 'error');
    }
  };

  if (loading && assessments.length === 0) {
    return (
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center text-xs text-[#66739A]">
        Loading SkillProof Assessment Studio...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3F5] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['assessments', `Assessments (${assessments.length})`],
            ['questions', `Question Bank (${questions.length})`],
            ['reports', 'Reports & Manual Review'],
            ['verifications', `Evidence Verification (${verifications.length})`],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#46527F] hover:bg-[#F5F6FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('questions');
              openQuestionBuilder();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-3.5 py-2 text-xs font-bold text-[#20245B] hover:bg-[#F5F6FF] whitespace-nowrap shrink-0"
          >
            <Plus size={14} /> New Question
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('assessments');
              openAssessmentBuilder();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] whitespace-nowrap shrink-0"
          >
            <Plus size={14} /> Create Assessment
          </button>
        </div>
      </div>

      {activeTab === 'assessments' && (
        <div className="space-y-6">
          {assessFormOpen && (
            <form onSubmit={handleSaveAssessment} className="rounded-xl border border-[#3154B8]/40 bg-white p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                <h3 className="text-base font-bold text-[#20245B]">
                  {editingAssessId ? 'Edit SkillProof Assessment' : 'Create SkillProof Assessment'}
                </h3>
                <button type="button" onClick={() => setAssessFormOpen(false)} className="text-xs text-[#66739A]">
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="text-xs font-semibold text-[#46527F]">
                  Assessment Title *
                  <input
                    type="text"
                    required
                    value={assessForm.title}
                    onChange={(e) => setAssessForm((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g., Backend SQL & Python Screening"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Target Skill *
                  <input
                    type="text"
                    required
                    value={assessForm.targetSkill}
                    onChange={(e) => setAssessForm((p) => ({ ...p, targetSkill: e.target.value }))}
                    placeholder="e.g., SQL, Python, React"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Category
                  <select
                    value={assessForm.category}
                    onChange={(e) => setAssessForm((p) => ({ ...p, category: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c._id || c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <label className="text-xs font-semibold text-[#46527F]">
                  Target Job Role
                  <input
                    type="text"
                    value={assessForm.jobRole}
                    onChange={(e) => setAssessForm((p) => ({ ...p, jobRole: e.target.value }))}
                    placeholder="e.g., Software Engineer"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Difficulty Level
                  <select
                    value={assessForm.difficulty}
                    onChange={(e) => setAssessForm((p) => ({ ...p, difficulty: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Duration (Minutes)
                  <input
                    type="number"
                    min="5"
                    max="300"
                    value={assessForm.durationMinutes}
                    onChange={(e) => setAssessForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Allowed Attempts
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={assessForm.allowedAttempts}
                    onChange={(e) => setAssessForm((p) => ({ ...p, allowedAttempts: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
                <label className="text-xs font-semibold text-[#46527F]">
                  Questions Count
                  <input
                    type="number"
                    min="1"
                    value={assessForm.questionCount}
                    onChange={(e) => setAssessForm((p) => ({ ...p, questionCount: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Max Marks
                  <input
                    type="number"
                    min="1"
                    value={assessForm.maxMarks}
                    onChange={(e) => setAssessForm((p) => ({ ...p, maxMarks: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Passing %
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={assessForm.passingPercentage}
                    onChange={(e) => setAssessForm((p) => ({ ...p, passingPercentage: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Passing Marks (Optional)
                  <input
                    type="number"
                    min="0"
                    value={assessForm.passingMarks}
                    onChange={(e) => setAssessForm((p) => ({ ...p, passingMarks: e.target.value }))}
                    placeholder="Auto from %"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Submission Deadline
                  <input
                    type="datetime-local"
                    value={assessForm.deadline}
                    onChange={(e) => setAssessForm((p) => ({ ...p, deadline: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-semibold text-[#46527F]">
                  Description
                  <textarea
                    rows={2}
                    value={assessForm.description}
                    onChange={(e) => setAssessForm((p) => ({ ...p, description: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Candidate Instructions
                  <textarea
                    rows={2}
                    value={assessForm.instructions}
                    onChange={(e) => setAssessForm((p) => ({ ...p, instructions: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="text-xs font-semibold text-[#46527F]">
                  Availability Target
                  <select
                    value={assessForm.availability}
                    onChange={(e) => setAssessForm((p) => ({ ...p, availability: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    <option value="all_students">All Eligible Students</option>
                    <option value="selected_students">Selected Students</option>
                    <option value="drive_applicants">Placement Drive Applicants</option>
                  </select>
                </label>

                {assessForm.availability === 'drive_applicants' && (
                  <label className="text-xs font-semibold text-[#46527F]">
                    Placement Drive
                    <select
                      value={assessForm.driveId}
                      onChange={(e) => setAssessForm((p) => ({ ...p, driveId: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    >
                      <option value="">Select drive...</option>
                      {drives.map((d) => (
                        <option key={d._id || d.id} value={d._id || d.id}>
                          {d.companyName} — {d.jobRole || d.jobTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <div className="flex flex-wrap items-center gap-4 pt-4 text-xs font-semibold text-[#46527F]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assessForm.randomizeQuestions}
                      onChange={(e) => setAssessForm((p) => ({ ...p, randomizeQuestions: e.target.checked }))}
                    />
                    <span>Randomize Questions</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assessForm.negativeMarkingEnabled}
                      onChange={(e) => setAssessForm((p) => ({ ...p, negativeMarkingEnabled: e.target.checked }))}
                    />
                    <span>Negative Marking</span>
                  </label>
                  {assessForm.negativeMarkingEnabled && (
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={assessForm.negativeMarksPerWrong}
                      onChange={(e) => setAssessForm((p) => ({ ...p, negativeMarksPerWrong: Number(e.target.value) }))}
                      className="w-20 rounded-lg border border-[#DCE3F5] px-2 py-1 text-xs tabular-nums"
                      aria-label="Negative marks per wrong answer"
                    />
                  )}
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assessForm.isPublished}
                      onChange={(e) => setAssessForm((p) => ({ ...p, isPublished: e.target.checked }))}
                    />
                    <span>Published</span>
                  </label>
                </div>
              </div>

              {assessForm.availability === 'selected_students' && (
                <div className="rounded-lg border border-[#DCE3F5] p-3 space-y-2">
                  <p className="text-xs font-bold text-[#20245B]">Assign Specific Students</p>
                  <div className="grid max-h-40 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-3">
                    {students.map((st) => {
                      const checked = assessForm.selectedStudentIds.includes(st._id);
                      return (
                        <label key={st._id} className="flex items-center gap-2 text-xs text-[#46527F] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setAssessForm((p) => ({
                                ...p,
                                selectedStudentIds: e.target.checked
                                  ? [...p.selectedStudentIds, st._id]
                                  : p.selectedStudentIds.filter((id) => id !== st._id),
                              }));
                            }}
                          />
                          <span className="truncate">{st.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="rounded-lg border border-[#DCE3F5] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-[#20245B]">
                    Select Questions ({assessForm.questionIds.length} selected)
                  </p>
                  <span className="text-[11px] text-[#66739A]">
                    Includes your Question Bank & Platform Standard templates
                  </span>
                </div>
                <div className="max-h-56 divide-y divide-[#EDF0F7] overflow-y-auto">
                  {questions.map((q) => {
                    const checked = assessForm.questionIds.includes(String(q._id));
                    return (
                      <label key={q._id} className="flex items-start gap-2.5 py-2 text-xs cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextIds = e.target.checked
                              ? [...assessForm.questionIds, String(q._id)]
                              : assessForm.questionIds.filter((id) => id !== String(q._id));
                            setAssessForm((p) => ({
                              ...p,
                              questionIds: nextIds,
                              questionCount: nextIds.length || p.questionCount,
                            }));
                          }}
                          className="mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#20245B] truncate">{q.statement}</p>
                          <p className="text-[11px] text-[#66739A]">
                            {q.skill} · {q.type} · {q.difficulty} · {q.marks} marks
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAssessFormOpen(false)}
                  className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-xs font-semibold text-[#46527F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAssess}
                  className="rounded-lg bg-[#3154B8] px-5 py-2 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
                >
                  {savingAssess ? 'Saving...' : editingAssessId ? 'Update Assessment' : 'Create Assessment'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {assessments.map((a) => {
              const canManage = adminMode || a.assessmentKind !== 'platform_standard';
              return (
                <div key={a._id} className="rounded-xl border border-[#DCE3F5] bg-white p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
                          {a.assessmentKind === 'platform_standard' ? 'Platform Standard' : a.companyName || 'Company Assessment'}
                        </p>
                        <h4 className="text-base font-bold text-[#20245B]">{a.title}</h4>
                      </div>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                          a.isPublished
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-slate-100 text-slate-600'
                        }`}
                      >
                        {a.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-xs text-[#66739A]">
                      {a.targetSkill} · {a.difficulty} · {a.durationMinutes} mins · {a.questionIds?.length || 0} questions
                    </p>
                    <p className="text-[11px] text-[#7380A2] tabular-nums">
                      Pass {a.passingPercentage}% · Attempts {a.allowedAttempts} · {a.availability?.replace('_', ' ')}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF0F7] pt-3">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReportAssessId(String(a._id));
                        setActiveTab('reports');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#3154B8] hover:underline"
                    >
                      <BarChart3 size={13} /> Reports
                    </button>
                    {canManage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => togglePublishAssessment(a)}
                          title={a.isPublished ? 'Unpublish' : 'Publish'}
                          className="rounded-lg border border-[#DCE3F5] p-1.5 text-[#46527F] hover:bg-[#F5F6FF]"
                        >
                          {a.isPublished ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => openAssessmentBuilder(a)}
                          className="rounded-lg border border-[#DCE3F5] p-1.5 text-[#20245B] hover:bg-[#F5F6FF]"
                          title="Edit"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAssessment(a._id, a.title)}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'questions' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 grid grid-cols-1 gap-3 md:grid-cols-5">
            <div className="relative md:col-span-2">
              <Search size={14} className="absolute left-3 top-2.5 text-[#7380A2]" />
              <input
                type="text"
                value={qFilter.search}
                onChange={(e) => setQFilter((p) => ({ ...p, search: e.target.value }))}
                placeholder="Search question bank..."
                className="w-full rounded-lg border border-[#DCE3F5] pl-8 pr-3 py-2 text-xs"
              />
            </div>
            <input
              type="text"
              value={qFilter.skill}
              onChange={(e) => setQFilter((p) => ({ ...p, skill: e.target.value }))}
              placeholder="Filter skill (e.g., SQL)"
              className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            />
            <select
              value={qFilter.type}
              onChange={(e) => setQFilter((p) => ({ ...p, type: e.target.value }))}
              className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            >
              <option value="">All Question Types</option>
              {QUESTION_TYPE_LABELS.map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>
            <select
              value={qFilter.difficulty}
              onChange={(e) => setQFilter((p) => ({ ...p, difficulty: e.target.value }))}
              className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            >
              <option value="">All Difficulties</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          {qFormOpen && (
            <form onSubmit={handleSaveQuestion} className="rounded-xl border border-[#3154B8]/40 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                <h3 className="text-base font-bold text-[#20245B]">
                  {editingQId ? 'Edit Question' : 'Create Question Bank Item'}
                </h3>
                <button type="button" onClick={() => setQFormOpen(false)} className="text-xs text-[#66739A]">
                  Close
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
                <label className="text-xs font-semibold text-[#46527F] md:col-span-2">
                  Question Type
                  <select
                    value={qForm.type}
                    onChange={(e) => setQForm((p) => ({ ...p, type: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    {QUESTION_TYPE_LABELS.map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Skill *
                  <input
                    type="text"
                    required
                    value={qForm.skill}
                    onChange={(e) => setQForm((p) => ({ ...p, skill: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Difficulty
                  <select
                    value={qForm.difficulty}
                    onChange={(e) => setQForm((p) => ({ ...p, difficulty: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Marks
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={qForm.marks}
                    onChange={(e) => setQForm((p) => ({ ...p, marks: Number(e.target.value) }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                  />
                </label>
              </div>

              <label className="block text-xs font-semibold text-[#46527F]">
                Question Statement *
                <textarea
                  rows={3}
                  required
                  value={qForm.statement}
                  onChange={(e) => setQForm((p) => ({ ...p, statement: e.target.value }))}
                  placeholder="Write the exact problem prompt..."
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                />
              </label>

              {(qForm.type === 'output_prediction' || qForm.type === 'debugging' || qForm.type === 'code_writing') && (
                <label className="block text-xs font-semibold text-[#46527F]">
                  Code Snippet / Buggy Code (Optional)
                  <textarea
                    rows={4}
                    value={qForm.codeSnippet}
                    onChange={(e) => setQForm((p) => ({ ...p, codeSnippet: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 font-mono text-xs"
                  />
                </label>
              )}

              {['mcq', 'multiple_select', 'true_false', 'output_prediction'].includes(qForm.type) && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <label className="text-xs font-semibold text-[#46527F]">
                    Options (One per line)
                    <textarea
                      rows={4}
                      value={qForm.optionsText}
                      onChange={(e) => setQForm((p) => ({ ...p, optionsText: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    />
                  </label>
                  {qForm.type === 'multiple_select' ? (
                    <label className="text-xs font-semibold text-[#46527F]">
                      Correct Answers (One exact option per line)
                      <textarea
                        rows={4}
                        value={qForm.correctAnswersText}
                        onChange={(e) => setQForm((p) => ({ ...p, correctAnswersText: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                      />
                    </label>
                  ) : (
                    <label className="text-xs font-semibold text-[#46527F]">
                      Exact Correct Answer *
                      <input
                        type="text"
                        value={qForm.correctAnswer}
                        onChange={(e) => setQForm((p) => ({ ...p, correctAnswer: e.target.value }))}
                        placeholder="Must match exact option or expected output"
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                      />
                    </label>
                  )}
                </div>
              )}

              {(qForm.type === 'code_writing' || qForm.type === 'debugging') && (
                <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-3">
                  <p className="text-xs font-bold text-[#20245B]">Coding Starter &amp; Test Cases (Code Sandbox)</p>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="text-xs font-semibold text-[#46527F]">
                      Starter Code (JavaScript)
                      <textarea
                        rows={3}
                        value={qForm.starterCodeJs}
                        onChange={(e) => setQForm((p) => ({ ...p, starterCodeJs: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#46527F]">
                      Starter Code (Python 3)
                      <textarea
                        rows={3}
                        value={qForm.starterCodePy}
                        onChange={(e) => setQForm((p) => ({ ...p, starterCodePy: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#46527F]">Test Cases</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQForm((p) => ({
                            ...p,
                            testCases: [...p.testCases, { input: '', expectedOutput: '', isHidden: true }],
                          }))
                        }
                        className="text-xs font-bold text-[#3154B8] hover:underline"
                      >
                        + Add Test Case
                      </button>
                    </div>
                    {qForm.testCases.map((tc, idx) => (
                      <div key={idx} className="grid grid-cols-1 gap-2 md:grid-cols-12 items-center">
                        <input
                          type="text"
                          value={tc.input}
                          onChange={(e) => {
                            const next = [...qForm.testCases];
                            next[idx] = { ...next[idx], input: e.target.value };
                            setQForm((p) => ({ ...p, testCases: next }));
                          }}
                          placeholder="stdin input"
                          className="md:col-span-5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                        <input
                          type="text"
                          value={tc.expectedOutput}
                          onChange={(e) => {
                            const next = [...qForm.testCases];
                            next[idx] = { ...next[idx], expectedOutput: e.target.value };
                            setQForm((p) => ({ ...p, testCases: next }));
                          }}
                          placeholder="expected stdout"
                          className="md:col-span-5 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 font-mono text-xs"
                        />
                        <label className="md:col-span-2 flex items-center gap-1.5 text-xs text-[#46527F]">
                          <input
                            type="checkbox"
                            checked={tc.isHidden}
                            onChange={(e) => {
                              const next = [...qForm.testCases];
                              next[idx] = { ...next[idx], isHidden: e.target.checked };
                              setQForm((p) => ({ ...p, testCases: next }));
                            }}
                          />
                          Hidden
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {qForm.type === 'sql_query' && (
                <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#20245B]">
                      <Database size={14} className="text-[#3154B8]" /> Isolated SQL Sandbox Configuration
                    </span>
                    <button
                      type="button"
                      onClick={handleTestSqlPreview}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Play size={12} /> Test SQL in Sandbox
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="text-xs font-semibold text-[#46527F]">
                      Schema SQL
                      <textarea
                        rows={3}
                        value={qForm.schemaSql}
                        onChange={(e) => setQForm((p) => ({ ...p, schemaSql: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#46527F]">
                      Seed Data SQL
                      <textarea
                        rows={3}
                        value={qForm.seedSql}
                        onChange={(e) => setQForm((p) => ({ ...p, seedSql: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <label className="text-xs font-semibold text-[#46527F]">
                      Expected SELECT Query (Kept Hidden from Students)
                      <textarea
                        rows={2}
                        value={qForm.expectedQuery}
                        onChange={(e) => setQForm((p) => ({ ...p, expectedQuery: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </label>
                    <label className="text-xs font-semibold text-[#46527F]">
                      Table Summary Shown to Students
                      <textarea
                        rows={2}
                        value={qForm.sampleTablesDescription}
                        onChange={(e) => setQForm((p) => ({ ...p, sampleTablesDescription: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 text-xs"
                      />
                    </label>
                  </div>
                  {sqlPreviewResult && (
                    <div className="rounded-lg border border-[#DCE3F5] bg-white p-3 text-xs">
                      {sqlPreviewResult.error ? (
                        <p className="text-rose-700 font-semibold">{sqlPreviewResult.error}</p>
                      ) : (
                        <p className="text-emerald-700 font-semibold tabular-nums">
                          Sandbox Query OK: returned {sqlPreviewResult.rowCount} row(s), columns [{(sqlPreviewResult.columns || []).join(', ')}].
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-semibold text-[#46527F]">
                  Explanation / Model Solution
                  <input
                    type="text"
                    value={qForm.explanation}
                    onChange={(e) => setQForm((p) => ({ ...p, explanation: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Evaluation Criteria (for manual grading)
                  <input
                    type="text"
                    value={qForm.evaluationCriteria}
                    onChange={(e) => setQForm((p) => ({ ...p, evaluationCriteria: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setQFormOpen(false)} className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-xs font-semibold text-[#46527F]">
                  Cancel
                </button>
                <button type="submit" disabled={savingQ} className="rounded-lg bg-[#3154B8] px-5 py-2 text-xs font-bold text-white">
                  {savingQ ? 'Saving...' : editingQId ? 'Update Question' : 'Save Question'}
                </button>
              </div>
            </form>
          )}

          <div className="rounded-xl border border-[#DCE3F5] bg-white divide-y divide-[#EDF0F7]">
            {filteredQuestions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#66739A]">No questions match your current filters.</div>
            ) : (
              filteredQuestions.map((q) => {
                const canEdit = adminMode || !q.isStandardTemplate;
                return (
                  <div key={q._id} className="p-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-bold text-[#20245B]">{q.statement}</p>
                      <p className="text-xs text-[#66739A]">
                        {q.skill} · {q.type} · {q.difficulty} · {q.marks} marks
                        {q.isStandardTemplate ? ' · Standard Template' : ''}
                      </p>
                    </div>
                    {canEdit && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openQuestionBuilder(q)}
                          className="rounded-lg border border-[#DCE3F5] p-1.5 text-[#20245B] hover:bg-[#F5F6FF]"
                        >
                          <Edit3 size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.skillProof.deleteQuestion(q._id);
                            showToast?.('Question removed.', 'info');
                            loadCore();
                          }}
                          className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-bold text-[#20245B] flex items-center gap-2">
              <span>Select Assessment:</span>
              <select
                value={selectedReportAssessId}
                onChange={(e) => setSelectedReportAssessId(e.target.value)}
                className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-normal"
              >
                {assessments.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.title} ({a.targetSkill})
                  </option>
                ))}
              </select>
            </label>
            {reportData?.summary && (
              <div className="flex flex-wrap items-center gap-5 text-xs tabular-nums">
                <span>Submissions: <strong>{reportData.summary.totalSubmissions}</strong></span>
                <span>Passed: <strong className="text-emerald-700">{reportData.summary.passedCount}</strong></span>
                <span>Pending Manual: <strong className="text-amber-700">{reportData.summary.pendingManualCount}</strong></span>
                <span>Average: <strong className="text-[#3154B8]">{reportData.summary.averagePercentage}%</strong></span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className={selectedAttempt ? 'lg:col-span-6' : 'lg:col-span-12'}>
              <div className="rounded-xl border border-[#DCE3F5] bg-white overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EDF0F7] bg-[#F8FAFF] text-[11px] uppercase text-[#66739A]">
                    <tr>
                      <th className="px-4 py-3">Candidate</th>
                      <th className="px-4 py-3">Score</th>
                      <th className="px-4 py-3">%</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0F7]">
                    {!reportData?.reports?.length ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-[#66739A]">
                          No student submissions recorded for this assessment yet.
                        </td>
                      </tr>
                    ) : (
                      reportData.reports.map((rep) => (
                        <tr key={rep._id} className="hover:bg-[#F8FAFF]">
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#20245B]">{rep.candidateName}</p>
                            <p className="text-[11px] text-[#66739A]">
                              {rep.course || rep.candidateEmail} · Attempt #{rep.attemptNumber}
                            </p>
                          </td>
                          <td className="px-4 py-3 tabular-nums font-semibold">
                            {rep.totalScore}/{rep.maxMarks}
                          </td>
                          <td className="px-4 py-3 tabular-nums font-bold text-[#20245B]">{rep.percentage}%</td>
                          <td className="px-4 py-3">
                            <span className={`font-semibold ${rep.status === 'evaluation_failed' ? 'text-rose-700' : rep.status === 'pending_manual_review' || rep.status === 'processing' ? 'text-amber-700' : rep.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                              {rep.status === 'evaluation_failed'
                                ? 'Evaluation Failed'
                                : rep.status === 'pending_manual_review' || rep.status === 'processing'
                                ? 'Evaluation Processing'
                                : rep.passed
                                ? 'Passed – SkillProof Verified'
                                : 'Not Passed – Retake Available'}
                            </span>
                            {rep.certificateId && (
                              <p className="font-mono text-[10px] text-emerald-800 mt-0.5">{rep.certificateId}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => openAttemptReview(rep)}
                              className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF]"
                            >
                              Inspect & Grade
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {selectedAttempt && (
              <div className="lg:col-span-6 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#20245B]">{selectedAttempt.candidateName}</h4>
                    <p className="text-xs text-[#66739A] tabular-nums">
                      Score {selectedAttempt.totalScore}/{selectedAttempt.maxMarks} ({selectedAttempt.percentage}%)
                    </p>
                  </div>
                  <button type="button" onClick={() => setSelectedAttempt(null)} className="text-xs text-[#66739A]">
                    Close
                  </button>
                </div>

                <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
                  {(selectedAttempt.questionBreakdown || []).map((ans, idx) => (
                    <div key={String(ans.questionId)} className="rounded-lg border border-[#EDF0F7] p-3 space-y-2 text-xs">
                      <p className="font-bold text-[#20245B]">
                        Q{idx + 1}. {ans.statement}
                      </p>
                      <p className="text-[11px] text-[#66739A]">
                        Type: {ans.questionType} · Max Marks: {ans.maxMarks}
                        {ans.evaluationMethod ? ` · Method: ${ans.evaluationMethod.toUpperCase()}` : ''}
                      </p>
                      <div className="rounded bg-[#F8FAFF] p-2 font-mono text-[11px] text-[#20245B] whitespace-pre-wrap">
                        {ans.selectedOption ||
                          (ans.selectedOptions?.length ? ans.selectedOptions.join(', ') : '') ||
                          ans.textAnswer ||
                          ans.codeAnswer ||
                          ans.sqlAnswer ||
                          ans.projectUrl ||
                          '(No response submitted)'}
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <label className="text-[11px] font-semibold text-[#46527F]">
                          Awarded Marks (/{ans.maxMarks})
                          <input
                            type="number"
                            min="0"
                            max={ans.maxMarks}
                            step="0.5"
                            value={gradeInputs[ans.questionId]?.manualMarks ?? 0}
                            onChange={(e) =>
                              setGradeInputs((p) => ({
                                ...p,
                                [ans.questionId]: { ...p[ans.questionId], manualMarks: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded border border-[#DCE3F5] px-2 py-1 text-xs tabular-nums"
                          />
                        </label>
                        <label className="sm:col-span-2 text-[11px] font-semibold text-[#46527F]">
                          Question Feedback
                          <input
                            type="text"
                            value={gradeInputs[ans.questionId]?.feedback ?? ''}
                            onChange={(e) =>
                              setGradeInputs((p) => ({
                                ...p,
                                [ans.questionId]: { ...p[ans.questionId], feedback: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded border border-[#DCE3F5] px-2 py-1 text-xs"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 border-t border-[#EDF0F7] pt-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={evalMeta.strengths}
                      onChange={(e) => setEvalMeta((p) => ({ ...p, strengths: e.target.value }))}
                      placeholder="Strengths (comma separated)"
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={evalMeta.weaknesses}
                      onChange={(e) => setEvalMeta((p) => ({ ...p, weaknesses: e.target.value }))}
                      placeholder="Areas to improve (comma separated)"
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={evalMeta.overallFeedback}
                    onChange={(e) => setEvalMeta((p) => ({ ...p, overallFeedback: e.target.value }))}
                    placeholder="Overall assessment feedback for the student..."
                    className="w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={evalMeta.overrideReason}
                    onChange={(e) => setEvalMeta((p) => ({ ...p, overrideReason: e.target.value }))}
                    placeholder="Reason for manual grade / override (recorded in audit history)"
                    className="w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingEval}
                    onClick={handleSubmitAttemptEvaluation}
                    className="w-full rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
                  >
                    {savingEval ? 'Saving Evaluation...' : 'Finalize Evaluation & Sync Skill Passport'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'verifications' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white p-4">
            <div>
              <h3 className="text-sm font-bold text-[#20245B]">Practical Skill Evidence Verification Queue</h3>
              <p className="text-xs text-[#66739A]">
                Review GitHub projects, live demos, and uploaded certificates before awarding Practical Project Verification.
              </p>
            </div>
            <select
              value={verifFilter}
              onChange={(e) => setVerifFilter(e.target.value)}
              className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            >
              <option value="Evidence Submitted">Evidence Submitted</option>
              <option value="All">All Student Skills</option>
              <option value="Verified">Verified</option>
              <option value="Needs Improvement">Needs Improvement</option>
              <option value="Expired">Expired</option>
            </select>
          </div>

          {verifications.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
              No student skill records match "{verifFilter}".
            </div>
          ) : (
            <div className="space-y-3">
              {verifications.map((sk) => {
                const draft = reviewDrafts[sk._id] || {};
                return (
                  <div key={sk._id} className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-[#20245B]">
                          {sk.studentName} · {sk.skillName} ({sk.proficiencyLevel})
                        </p>
                        <p className="text-xs text-[#66739A]">
                          {sk.course || sk.studentEmail} · {sk.category} · Current Status: <strong>{sk.verificationStatus}</strong>
                        </p>
                        {sk.relatedProject && <p className="mt-1 text-xs text-[#46527F]">Project: {sk.relatedProject}</p>}
                        {sk.description && <p className="text-xs text-[#66739A]">{sk.description}</p>}
                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                          {sk.githubUrl && (
                            <a href={sk.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline">
                              GitHub <ExternalLink size={12} />
                            </a>
                          )}
                          {sk.demoUrl && (
                            <a href={sk.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline">
                              Demo <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 border-t border-[#EDF0F7] pt-3 md:grid-cols-12 items-center">
                      <input
                        type="text"
                        value={draft.feedback ?? ''}
                        onChange={(e) =>
                          setReviewDrafts((p) => ({ ...p, [sk._id]: { ...p[sk._id], feedback: e.target.value } }))
                        }
                        placeholder="Verification note / feedback for student..."
                        className="md:col-span-6 rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs"
                      />
                      <div className="md:col-span-6 flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => handleReviewEvidence(sk._id, 'Needs Improvement')}
                          className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100"
                        >
                          Needs Improvement
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewEvidence(sk._id, 'Expired')}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
                        >
                          Mark Expired
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewEvidence(sk._id, 'Verified')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 size={13} /> Verify Skill
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default SkillProofStudioPage;
