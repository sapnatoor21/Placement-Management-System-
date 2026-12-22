
import { getApiBaseUrl } from '../utils/apiUrl';

const API_BASE_URL = getApiBaseUrl();
const TOKEN_KEY = 'kmv_placement_auth_token';

async function request(endpoint, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);

  const headers = {
    ...(options.body && !(typeof FormData !== 'undefined' && options.body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get('content-type') || '';
  const result = contentType.includes('application/json')
    ? await response.json()
    : await response.text();

  if (!response.ok || (result && result.success === false)) {
    const isObj = typeof result === 'object' && result !== null;
    const message = isObj ? result.message || result.error : result;
    const err = new Error(message || `Request failed (${response.status})`);
    err.status = response.status;
    if (isObj) {
      if (result.errorCode || result.code) err.code = result.errorCode || result.code;
      if (result.isDomainRestriction) err.isDomainRestriction = true;
      if (result.requiresVerification) err.requiresVerification = true;
      if (typeof result.sandboxMode === 'boolean') err.sandboxMode = result.sandboxMode;
      if (result.emailMode) err.emailMode = result.emailMode;
      if (result.retryAfterSeconds) err.retryAfterSeconds = Number(result.retryAfterSeconds);
    }
    throw err;
  }

  return result;
}

function getArray(result, key) {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.[key])) return result[key];
  if (Array.isArray(result?.data)) return result.data;
  if (Array.isArray(result?.data?.[key])) return result.data[key];

  return [];
}

async function downloadAuthorizedFile(endpoint, fallbackFilename) {
  const token = localStorage.getItem(TOKEN_KEY);
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let msg = `Download failed (${response.status})`;
    try {
      const errJson = await response.json();
      if (errJson?.message) msg = errJson.message;
    } catch {}
    throw new Error(msg);
  }
  const blob = await response.blob();
  const disp = response.headers.get('content-disposition') || '';
  const match = disp.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function uploadWithProgress(endpoint, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}${endpoint}`);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

    if (xhr.upload && typeof onProgress === 'function') {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && event.total > 0) {
          onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)));
        }
      };
    }

    xhr.onload = () => {
      if (typeof onProgress === 'function') onProgress(100);
      let result = xhr.responseText;
      try {
        result = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300 && !(result && result.success === false)) {
        resolve(result);
      } else {
        const msg =
          typeof result === 'object' && result !== null
            ? result.message || result.error
            : result;
        reject(new Error(msg || `Upload failed (${xhr.status})`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.onabort = () => reject(new Error('Upload was cancelled.'));
    xhr.send(formData);
  });
}

export const api = {
  // Authentication
  auth: {
    async login(email, password, role) {
      const result = await request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, ...(role ? { role } : {}) }),
      });

      return {
        ...result,
        user: result.user || result.data?.user,
        token: result.token || result.data?.token,
      };
    },

    async sendRecruiterSetupOTP(email) {
      return request('/auth/recruiter/send-setup-otp', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    async verifyRecruiterSetupOTP(email, otp) {
      return request('/auth/recruiter/verify-setup-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
    },

    async setRecruiterPassword({ email, setupToken, newPassword, confirmPassword }) {
      return request('/auth/recruiter/set-password', {
        method: 'POST',
        body: JSON.stringify({ email, setupToken, newPassword, confirmPassword }),
      });
    },

    async sendLoginOTP(email, role) {
      return request('/auth/send-login-otp', { method: 'POST', body: JSON.stringify({ email, role }) });
    },

    async verifyLoginOTP(email, otp, role) {
      const result = await request('/auth/verify-login-otp', { method: 'POST', body: JSON.stringify({ email, otp, role }) });
      return { ...result, user: result.user || result.data?.user, token: result.token || result.data?.token };
    },

    async sendVerificationOTP(email) {
      return request('/auth/send-verification-otp', { method: 'POST', body: JSON.stringify({ email }) });
    },

    async verifyEmailOTP(email, otp) {
      const result = await request('/auth/verify-email-otp', { method: 'POST', body: JSON.stringify({ email, otp }) });
      return { ...result, user: result.user || result.data?.user, token: result.token || result.data?.token };
    },

    async registerStudent(formData) {
      const result = await request('/auth/register-student', {
        method: 'POST',
        body: JSON.stringify(formData),
      });

      return {
        ...result,
        user: result.user || result.data?.user,
        token: result.token || result.data?.token,
      };
    },

    async getMe() {
      const result = await request('/auth/me');
      return result.user || result.data?.user || result.data || result;
    },

    async forgotPassword(email) {
      return request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },

    async verifyForgotPasswordOTP(email, otp) {
      return request('/auth/verify-forgot-password-otp', {
        method: 'POST',
        body: JSON.stringify({ email, otp }),
      });
    },

    async resetPassword(email, otp, newPassword, confirmPassword) {
      return request('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, otp, newPassword, confirmPassword }),
      });
    },

    async changePassword(email, currentPassword, newPassword) {
      return request('/auth/change-password', { method: 'PUT', body: JSON.stringify({ email, currentPassword, newPassword }) });
    },

    async logout() {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem('kmv_placement_auth_user');
    },
  },

  // Student
  student: {
    async getProfile() {
      const result = await request('/student/profile');
      const profile = result.profile || result.data?.profile || result.data || result;
      return {
        ...profile,
        cgpa: profile.currentCGPA ?? profile.cgpa ?? '',
        skills: profile.technicalSkills || profile.skills || [],
        bio: profile.professionalSummary || profile.bio || '',
        linkedin: profile.linkedinUrl || profile.linkedin || '',
        github: profile.githubUrl || profile.github || '',
        projects: (profile.projects || []).map((item) => ({ ...item, techStack: item.techStack || item.technologies || [] })),
        certifications: (profile.certifications || []).map((item) => ({ ...item, title: item.title || item.name || '', issueDate: item.issueDate || (item.year ? `${item.year}-01-01` : '') })),
      };
    },

    async updateProfile(userIdOrData, maybeProfileData) {
      // Backward-compatible with older screens that pass (userId, data).
      const profileData = maybeProfileData ?? userIdOrData ?? {};
      const toList = (value) => Array.isArray(value) ? value : String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
      const payload = {
        ...profileData,
        fullName: profileData.fullName ?? profileData.name,
        currentCGPA: profileData.currentCGPA ?? profileData.cgpa ?? '',
        technicalSkills: toList(profileData.technicalSkills ?? profileData.skills),
        softSkills: toList(profileData.softSkills),
        programmingLanguages: toList(profileData.programmingLanguages),
        toolsAndTechnologies: toList(profileData.toolsAndTechnologies),
        languagesKnown: toList(profileData.languagesKnown),
        achievements: Array.isArray(profileData.achievements) ? profileData.achievements.filter(Boolean) : toList(profileData.achievements),
        preferredRoles: toList(profileData.preferredRoles),
        preferredIndustries: toList(profileData.preferredIndustries),
        preferredLocations: toList(profileData.preferredLocations),
        professionalSummary: profileData.professionalSummary ?? profileData.bio,
        linkedinUrl: profileData.linkedinUrl ?? profileData.linkedin,
        githubUrl: profileData.githubUrl ?? profileData.github,
        projects: (profileData.projects || []).map((item) => ({
          title: item.title || '',
          description: item.description || '',
          technologies: toList(item.technologies ?? item.techStack),
          githubUrl: item.githubUrl || '',
          liveUrl: item.liveUrl || '',
        })),
        certifications: (profileData.certifications || []).map((item) => ({
          name: item.name || item.title || '',
          issuer: item.issuer || '',
          year: item.year || (item.issueDate ? Number(String(item.issueDate).slice(0, 4)) : null),
          credentialUrl: item.credentialUrl || '',
          isDemo: Boolean(item.isDemo),
        })),
      };
      const result = await request('/student/profile', { method: 'PUT', body: JSON.stringify(payload) });
      const profile = result.profile || result.data?.profile || result.data || result;
      return {
        ...profile,
        cgpa: profile.currentCGPA ?? '',
        skills: profile.technicalSkills || [],
        bio: profile.professionalSummary || '',
        linkedin: profile.linkedinUrl || '',
        github: profile.githubUrl || '',
        projects: (profile.projects || []).map((item) => ({ ...item, techStack: item.techStack || item.technologies || [] })),
        certifications: (profile.certifications || []).map((item) => ({ ...item, title: item.title || item.name || '', issueDate: item.issueDate || (item.year ? `${item.year}-01-01` : '') })),
      };
    },

    async getStats() {
      const result = await request('/student/stats');
      return result.stats || result.data?.stats || result.data || result;
    },

    async getApplications() {
      const result = await request('/student/applications');
      const statusMap = { 'Applied': 'applied', 'Under Review': 'under_review', 'Shortlisted': 'shortlisted', 'Written Test': 'assessment_round', 'Technical Interview': 'interview_scheduled', 'HR Interview': 'interview_scheduled', 'Selected': 'selected', 'Rejected': 'rejected', 'Withdrawn': 'withdrawn' };
      return getArray(result, 'applications').map(app => ({ ...app, status: statusMap[app.status] || app.status, drive: app.drive ? { ...app.drive, jobTitle: app.drive.jobRole || app.drive.jobTitle } : app.drive, interviewDetails: app.nextRound ? { ...app.nextRound, scheduledDate: app.nextRound.date ? new Date(app.nextRound.date).toLocaleDateString() : '', meetingLink: app.nextRound.meetLink || '', timeString: app.nextRound.time || '', roundName: app.nextRound.round || app.nextRound.title || '' } : app.interviewDetails }));
    },

    async saveAssessmentResult(assessmentData) {
      return request('/student/assessments', { method: 'POST', body: JSON.stringify(assessmentData) });
    },
    async saveAssessment(assessmentData) { return this.saveAssessmentResult(assessmentData); },
    async getAssessmentHistory() {
      const result = await request('/student/assessments');
      return getArray(result, 'assessments').map(item => ({ ...item, id: item._id || item.id }));
    },
    async getAssessments() { return this.getAssessmentHistory(); },
    async getHistory() {
      const result = await request('/student/history');
      return result.history || result.data || result;
    },
    async getSavedJobs() {
      const result = await request('/student/saved-jobs');
      return getArray(result, 'savedJobs').map((d) => ({ ...d, id: d._id || d.id, jobTitle: d.jobRole || d.jobTitle, ctcSalary: d.package || d.ctc || 'Not specified' }));
    },
    async saveJob(driveId) {
      return request(`/student/saved-jobs/${encodeURIComponent(driveId)}`, { method: 'POST' });
    },
    async unsaveJob(driveId) {
      return request(`/student/saved-jobs/${encodeURIComponent(driveId)}`, { method: 'DELETE' });
    },
  },

  // Public site data from MongoDB-backed endpoints
  public: {
    async getHomeStats() {
      return request('/public/home-stats');
    },
    async getSiteSettings() { const r = await request('/public/site-settings'); return r.settings || {}; },
    async getPlacementHighlights() { return request('/public/placement-highlights'); },
    async getLocations() { const r = await request('/public/locations'); return getArray(r, 'locations'); },
    async askAI(question) {
      return request('/advanced/ask-ai', { method: 'POST', body: JSON.stringify({ question }) });
    },
    async submitEnquiry(data) {
      return request('/public/enquiries', { method: 'POST', body: JSON.stringify(data) });
    },
  },

  // Placement drives
  drives: {
    async searchDrives(params = {}) {
      const qs = new URLSearchParams();
      Object.entries(params || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== '' && String(v) !== 'All') {
          qs.set(k, String(v).trim());
        }
      });
      const query = qs.toString();
      const result = await request(`/public/placement-drives${query ? `?${query}` : ''}`);
      const drives = getArray(result, 'drives');
      const total = Number.isFinite(Number(result?.total)) ? Number(result.total) : drives.length;
      return {
        drives,
        count: Number.isFinite(Number(result?.count)) ? Number(result.count) : drives.length,
        total,
        page: Number(result?.page || params.page || 1),
        limit: Number(result?.limit || params.limit || 50),
        totalPages: Number(result?.totalPages || 1),
      };
    },
    async getAllDrives(params = {}) {
      const { drives } = await this.searchDrives(params);
      return drives;
    },
  },

  // Applications
  applications: {
    async getMyApplications() {
      const result = await request('/applications/my-applications');
      return getArray(result, 'applications');
    },

    async apply(driveId, applicationData = {}) {
      return request(`/applications/apply/${encodeURIComponent(driveId)}`, {
        method: 'POST',
        body: JSON.stringify(applicationData),
      });
    },
  },

  // Announcements
  announcements: {
    async getAnnouncements() {
      const result = await request('/announcements');
      return getArray(result, 'announcements');
    },
    async getManageAnnouncements() {
      const result = await request('/announcements/manage');
      return getArray(result, 'announcements');
    },
    async createAnnouncement(data) {
      const result = await request('/announcements', { method: 'POST', body: JSON.stringify(data) });
      return result.notice || result;
    },
    async updateAnnouncement(id, data) { return request(`/announcements/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async deleteAnnouncement(id) { return request(`/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  },

  successStories: {
    async getAll() { const result = await request('/success-stories'); return getArray(result, 'stories'); },
    async getManageAll() { const result = await request('/success-stories/manage/all'); return getArray(result, 'stories'); },
    async create(data) { const result = await request('/success-stories', { method: 'POST', body: JSON.stringify(data) }); return result.story || result; },
    async update(id, data) { const result = await request(`/success-stories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); return result.story || result; },
    async remove(id) { return request(`/success-stories/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
  },

  resources: {
    async getAll(filters = {}) {
      const query = new URLSearchParams(filters).toString();
      const result = await request(`/resources${query ? `?${query}` : ''}`);
      return getArray(result, 'resources');
    },
    async getMyProgress() {
      const result = await request('/resources/my-progress');
      return getArray(result, 'progress');
    },
    async updateProgress(id, patch) {
      return request(`/resources/${encodeURIComponent(id)}/progress`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      });
    },
    getDownloadUrl(id) {
      return `${API_BASE_URL}/resources/${encodeURIComponent(id)}/download`;
    },
    async upload(data) { return request('/resources/upload', { method: 'POST', body: data }); },
    async getManageAll() { const result = await request('/resources/manage/all'); return getArray(result, 'resources'); },
    async update(id, data) { return request(`/resources/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async remove(id) { return request(`/resources/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
  },

  resume: {
    async upload(file, targetRole = '', onProgress, jobDescription = '') {
      const form = new FormData();
      form.append('resume', file);
      if (targetRole) form.append('targetRole', targetRole);
      if (jobDescription) form.append('jobDescription', jobDescription);
      if (typeof onProgress === 'function') {
        return uploadWithProgress('/resume', form, onProgress);
      }
      return request('/resume', { method: 'POST', body: form });
    },
    async getAll() { const result = await request('/resume'); return getArray(result, 'resumes'); },
    async getDefault() { return request('/resume/default'); },
    async setDefault(id) { return request(`/resume/${encodeURIComponent(id)}/default`, { method: 'PATCH' }); },
    async remove(id) { return request(`/resume/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    async atsCheck(id, payload = {}) {
      return request(`/resume/${encodeURIComponent(id)}/ats-check`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async analyzeUploaded(id, targetRole = '') {
      return request(`/resume/${encodeURIComponent(id)}/analyze`, {
        method: 'POST',
        body: JSON.stringify({ targetRole }),
      });
    },
    async generateUploadedReference(id, targetRole = '') {
      return request(`/resume/${encodeURIComponent(id)}/reference`, {
        method: 'POST',
        body: JSON.stringify({ targetRole }),
      });
    },
    getFileUrl(id) {
      return `${API_BASE_URL}/resume/${encodeURIComponent(id)}/file`;
    },
    getPreviewUrl(id) {
      return `${API_BASE_URL}/resume/${encodeURIComponent(id)}/preview`;
    },
  },

  resumeStudio: {
    async list() { const r = await request('/resume-studio'); return r.resumes || []; },
    async get(id) { return request(`/resume-studio/${encodeURIComponent(id)}`); },
    async create(data) { return request('/resume-studio', { method: 'POST', body: JSON.stringify(data) }); },
    async update(id, data) { return request(`/resume-studio/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async duplicate(id) { return request(`/resume-studio/${encodeURIComponent(id)}/duplicate`, { method: 'POST' }); },
    async remove(id) { return request(`/resume-studio/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    async restore(id, version) { return request(`/resume-studio/${encodeURIComponent(id)}/restore/${version}`, { method: 'POST' }); },
    async share(id, permissions = 'view') { return request(`/resume-studio/${encodeURIComponent(id)}/share`, { method: 'POST', body: JSON.stringify({ permissions }) }); },
    async revokeShare(id) { return request(`/resume-studio/${encodeURIComponent(id)}/share`, { method: 'DELETE' }); },
    async getShared(token) { return request(`/resume-studio/shared/${encodeURIComponent(token)}`); },
    async atsCheck(payload) { return request('/resume-studio/ats-check', { method: 'POST', body: JSON.stringify(payload) }); },
    async analyze(payload) { return request('/resume-studio/ai/analyze', { method: 'POST', body: JSON.stringify(payload) }); },
    async generateReference(payload) { return request('/resume-studio/ai/reference', { method: 'POST', body: JSON.stringify(payload) }); },
    async generateWithAi(payload) { return request('/resume-studio/ai/generate', { method: 'POST', body: JSON.stringify(payload) }); },
    async regenerateSection(payload) { return request('/resume-studio/ai/regenerate-section', { method: 'POST', body: JSON.stringify(payload) }); },
    async matchJobDescription(payload) { return request('/resume-studio/ai/match-jd', { method: 'POST', body: JSON.stringify(payload) }); },
    async getSkillGapRoadmap(payload) { return request('/resume-studio/ai/skill-gap', { method: 'POST', body: JSON.stringify(payload) }); },
    async generateInterviewQuestions(payload) { return request('/resume-studio/ai/interview-questions', { method: 'POST', body: JSON.stringify(payload) }); },
    async polishBullet(payload) { return request('/resume-studio/ai/polish-bullet', { method: 'POST', body: JSON.stringify(payload) }); },
  },
  resumeDraft: {
    async get() { return request('/resume-draft'); },
    async save(data) { return request('/resume-draft', { method: 'PUT', body: JSON.stringify({ data }) }); },
  },

  aptitude: {
    async getQuestions(category = 'All', limit = 10) { const result = await request(`/aptitude/questions?category=${encodeURIComponent(category)}&limit=${limit}`); return getArray(result, 'questions'); },
    async submit(data) { return request('/aptitude/submit', { method: 'POST', body: JSON.stringify(data) }); },
    async getHistory() { const result = await request('/aptitude/history'); return getArray(result, 'attempts'); },
    async getAdminQuestions() { const result = await request('/aptitude/admin/questions'); return getArray(result, 'questions'); },
    async createQuestion(data) { return request('/aptitude/admin/questions', { method: 'POST', body: JSON.stringify(data) }); },
    async updateQuestion(id,data) { return request(`/aptitude/admin/questions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async deleteQuestion(id) { return request(`/aptitude/admin/questions/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
  },

  career: {
    async getRecommendations() { const r=await request('/career/recommendations'); return r.recommendations||[]; },
    async getDashboard() { return request('/career/dashboard'); },
    async getTasks() { const r=await request('/career/tasks'); return r.tasks || []; },
    async createTask(data) { return request('/career/tasks',{method:'POST',body:JSON.stringify(data)}); },
    async updateTask(id,data) { return request(`/career/tasks/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(data)}); },
    async deleteTask(id) { return request(`/career/tasks/${encodeURIComponent(id)}`,{method:'DELETE'}); },
    async generateGuidance(data) { return request('/career/guidance',{method:'POST',body:JSON.stringify(data)}); },
    async getReports() { const r=await request('/career/reports'); return r.reports || []; },
    async getReport(id) { return request(`/career/reports/${encodeURIComponent(id)}`); },
    async skillGap(data) { return request('/career/skill-gap',{method:'POST',body:JSON.stringify(data)}); },
  },
  staffMail: {
    async getStatus() { return request('/staff-mail/status'); },
    async getRecipients() { const r = await request('/staff-mail/recipients'); return r.students || []; },
    async send(data) { return request('/staff-mail/send', { method: 'POST', body: JSON.stringify(data) }); },
    async getHistory() { const r = await request('/staff-mail/history'); return r.emails || []; },
  },
  advanced: {
    async evaluateMockInterview(data) {
      return request('/advanced/mock-interview/evaluate', { method: 'POST', body: JSON.stringify(data) });
    },
    async getMockInterviewHistory() {
      const result = await request('/advanced/mock-interview/history');
      return getArray(result, 'history');
    },
    async getCareerGuidance(data) {
      return request('/advanced/career-guidance', { method: 'POST', body: JSON.stringify(data) });
    },
    async runCode(data) {
      return request('/advanced/coding/run', { method: 'POST', body: JSON.stringify(data) });
    },
    async getCodingHistory() {
      const result = await request('/advanced/coding/history');
      return getArray(result, 'history');
    },
  },

  // Notifications
  notifications: {
    async getMyNotifications() {
      const result = await request('/notifications');
      return getArray(result, 'notifications');
    },
    async getHistory(params = {}) {
      const qs = new URLSearchParams();
      if (params.status) qs.set('status', params.status);
      if (params.category && params.category !== 'all') qs.set('category', params.category);
      if (params.search) qs.set('search', params.search);
      if (params.page) qs.set('page', String(params.page));
      if (params.limit) qs.set('limit', String(params.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      return request(`/notifications${suffix}`);
    },
    async markRead(notificationId) {
      return request(`/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'PATCH' });
    },
    async markAllRead() {
      return request('/notifications/read-all', { method: 'PATCH' });
    },
    async remove(notificationId) {
      return request(`/notifications/${encodeURIComponent(notificationId)}`, { method: 'DELETE' });
    },
  },

  // Recruiter methods
  recruiter: {
    async getProfile() {
      const result = await request('/recruiter/profile');
      return result.profile || result.recruiter || result.data || result;
    },
    async updateProfile(_userId, data) {
      return request('/recruiter/profile', { method: 'PUT', body: JSON.stringify(data) });
    },
    async getDashboard() {
      return request('/recruiter/dashboard');
    },
    async getMyDrives() {
      const result = await request('/recruiter/drives');
      return getArray(result, 'drives').map((drive) => ({ ...drive, id: drive._id || drive.id, jobTitle: drive.jobRole || drive.jobTitle, ctcSalary: drive.package || drive.ctc || 'Not specified', status: String(drive.status || '').toLowerCase(), applicantsCount: drive.applicants || 0 }));
    },
    async getDrives() {
      return this.getMyDrives();
    },
    async createDrive(_userId, data) {
      const normalizedJobType = data.jobType === 'Full-Time' ? 'Full-time' : data.jobType;
      const statusNorm = String(data.status || 'Open').toLowerCase() === 'draft' ? 'Draft' : (String(data.status || 'Open').toLowerCase() === 'closed' ? 'Closed' : 'Open');
      const payload = {
        companyName: data.companyName,
        industry: data.industry || '',
        jobRole: data.jobTitle || data.jobRole,
        description: data.description,
        responsibilities: data.responsibilities || '',
        qualification: data.qualification || '',
        location: data.location,
        workMode: data.workMode || 'On-site',
        vacancies: data.vacancies ? Number(data.vacancies) : 1,
        stipend: data.stipend || '',
        jobType: normalizedJobType,
        opportunityType: data.opportunityType || normalizedJobType,
        package: data.ctcSalary || data.package,
        eligibility: `Minimum CGPA ${data.eligibilityCriteria?.minCgpa ?? 0}; courses: ${(data.eligibilityCriteria?.allowedCourses || []).join(', ')}`,
        eligibleCourses: data.eligibilityCriteria?.allowedCourses || data.eligibleCourses || [],
        eligibleSemesters: data.eligibleSemesters || [],
        requiredExperience: data.requiredExperience || 'Fresher',
        minCGPA: data.eligibilityCriteria?.minCgpa ?? data.minCGPA ?? 0,
        maxBacklogs: data.eligibilityCriteria?.maxBacklogs ?? data.maxBacklogs ?? 0,
        skills: data.skillsRequired || data.skills || [],
        selectionProcess: data.selectionProcess || [],
        requiredDocuments: data.requiredDocuments || [],
        applicationDeadline: data.applicationDeadline,
        status: statusNorm,
      };
      return request('/recruiter/drives', { method: 'POST', body: JSON.stringify(payload) });
    },
    async updateDrive(driveId, data) {
      const s = data.status ? String(data.status).toLowerCase() : '';
      const statusVal = s === 'open' ? 'Open' : (s === 'draft' ? 'Draft' : (s === 'closed' ? 'Closed' : undefined));
      const payload = { ...data, ...(statusVal ? { status: statusVal } : {}) };
      return request(`/recruiter/drives/${encodeURIComponent(driveId)}`, { method: 'PUT', body: JSON.stringify(payload) });
    },
    async deleteDrive(driveId) {
      return request(`/recruiter/drives/${encodeURIComponent(driveId)}`, { method: 'DELETE' });
    },
    async getApplications() {
      const result = await request('/recruiter/applications');
      return getArray(result, 'applications').map((app) => ({ ...app, driveId: String(app.drive?._id || app.driveId?._id || app.driveId || ''), drive: app.drive ? { ...app.drive, jobTitle: app.drive.jobRole || app.drive.jobTitle } : app.drive, status: ({ 'Applied': 'applied', 'Under Review': 'under_review', 'Shortlisted': 'shortlisted', 'Written Test': 'assessment_round', 'Technical Interview': 'interview_scheduled', 'HR Interview': 'interview_scheduled', 'Selected': 'selected', 'Rejected': 'rejected' })[app.status] || app.status }));
    },
    async getDriveApplicants(driveId) {
      const applications = await this.getApplications();
      return applications.filter((app) => String(app.drive?._id || app.driveId?._id || app.driveId) === String(driveId));
    },
    async updateApplicationStatus(applicationId, status, note = '', extra = {}) {
      return request(`/recruiter/applications/${encodeURIComponent(applicationId)}/status`, { method: 'PATCH', body: JSON.stringify({ status, note, ...extra }) });
    },
    async updateApplicantStatus(applicationId, uiStatus, feedbackNote = '', interviewDetails, extra = {}) {
      const statusMap = { under_review: 'Under Review', shortlisted: 'Shortlisted', assessment_round: 'Written Test', interview_scheduled: 'Technical Interview', selected: 'Selected', rejected: 'Rejected' };
      const result = await this.updateApplicationStatus(applicationId, statusMap[uiStatus] || uiStatus, feedbackNote, extra);
      if (interviewDetails) await request(`/applications/${encodeURIComponent(applicationId)}/schedule`, { method: 'PATCH', body: JSON.stringify({ title: interviewDetails.roundName || 'Interview', round: interviewDetails.roundName || 'Technical Interview', date: interviewDetails.scheduledDate, time: interviewDetails.timeString || '', meetLink: interviewDetails.meetingLink || '' }) });
      return result;
    },
  },

  // Personal private cloud, reminders and admin knowledge base
  files: {
    async list() { const r = await request('/files'); return getArray(r, 'files'); },
    async upload(file, folder='My Files') { const body=new FormData(); body.append('file',file); body.append('folder',folder); return request('/files',{method:'POST',body}); },
    uploadWithProgress(file, folder='My Files', onProgress) {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE_URL}/files`);
        const token = localStorage.getItem(TOKEN_KEY);
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable && typeof onProgress === 'function') {
            onProgress(Math.round((ev.loaded / ev.total) * 100));
          }
        };
        xhr.onload = () => {
          let payload = {};
          try { payload = JSON.parse(xhr.responseText || '{}'); } catch {}
          if (xhr.status >= 200 && xhr.status < 300) resolve(payload);
          else reject(new Error(payload.message || `Upload failed (HTTP ${xhr.status}).`));
        };
        xhr.onerror = () => reject(new Error('Network error during file upload.'));
        const body = new FormData();
        body.append('file', file);
        body.append('folder', folder);
        xhr.send(body);
      });
    },
    previewUrl(id) { return `${API_BASE_URL}/files/${encodeURIComponent(id)}/preview`; },
    async addVersion(id,file) { const body=new FormData(); body.append('file',file); return request(`/files/${encodeURIComponent(id)}/version`,{method:'POST',body}); },
    async download(id) { return request(`/files/${encodeURIComponent(id)}/download`); },
    async versions(id) { const r=await request(`/files/${encodeURIComponent(id)}/versions`); return getArray(r,'versions'); },
    async restoreVersion(id,version) { return request(`/files/${encodeURIComponent(id)}/restore/${version}`,{method:'POST'}); },
    async share(id,permissions='view',expiresAt) { return request(`/files/${encodeURIComponent(id)}/share`,{method:'POST',body:JSON.stringify({permissions,expiresAt})}); },
    async revoke(id) { return request(`/files/${encodeURIComponent(id)}/share`,{method:'DELETE'}); },
    async remove(id) { return request(`/files/${encodeURIComponent(id)}`,{method:'DELETE'}); },
  },
  reminders: {
    async list() { const r=await request('/reminders'); return getArray(r,'reminders'); },
    async create(data) { return request('/reminders',{method:'POST',body:JSON.stringify(data)}); },
    async update(id,data) { return request(`/reminders/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(data)}); },
    async remove(id) { return request(`/reminders/${encodeURIComponent(id)}`,{method:'DELETE'}); },
  },
  knowledge: {
    async list() { const r=await request('/admin/knowledge'); return getArray(r,'documents'); },
    async add({title,description,file,text,isPublished=true}) { const body=new FormData();body.append('title',title);body.append('description',description||'');body.append('isPublished',String(isPublished));if(file)body.append('document',file);if(text)body.append('text',text);return request('/admin/knowledge',{method:'POST',body}); },
    async update(id,data) { return request(`/admin/knowledge/${encodeURIComponent(id)}`,{method:'PATCH',body:JSON.stringify(data)}); },
    async remove(id) { return request(`/admin/knowledge/${encodeURIComponent(id)}`,{method:'DELETE'}); },
  },

  // Admin methods
  admin: {
    async getDashboard() { return request('/admin/dashboard'); },
    async getProfile() { const r = await request('/admin/profile'); return r.profile || r; },
    async updateProfile(data) { return request('/admin/profile', { method: 'PUT', body: JSON.stringify(data) }); },
    async getStudents() { const result = await request('/admin/students'); return getArray(result, 'students'); },
    async updateStudent(userId, data) { return request(`/admin/students/${encodeURIComponent(userId)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async getRecruiters() { const result = await request('/admin/recruiters'); return getArray(result, 'recruiters'); },
    async updateRecruiter(userId, data) { return request(`/admin/recruiters/${encodeURIComponent(userId)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async getAllStudents() {
      const users = await this.getStudents();
      return users.map(u => ({ user: { id: u._id || u.id, name: u.name, email: u.email, phone: u.phone, isActive: u.isActive !== false, isDemoData: Boolean(u.isDemoData) }, profile: u.profile ? { ...u.profile, cgpa: u.profile.currentCGPA, skills: u.profile.technicalSkills || [], backlogs: u.profile.backlogs || 0, placementStatus: u.profile.placementStatus || 'Looking for Opportunities' } : null }));
    },
    async getAllRecruiters() {
      const users = await this.getRecruiters();
      return users.map(u => ({
        user: {
          id: u._id || u.id,
          name: u.name,
          email: u.email,
          phone: u.phone,
          isActive: u.isActive !== false,
          isEmailVerified: Boolean(u.isEmailVerified),
          isDemoData: Boolean(u.isDemoData),
          isCompanyVerified: Boolean(u.isCompanyVerified),
          verificationStatus: u.verificationStatus || 'Pending',
          accountStatus: u.accountStatus || (u.isActive === false ? 'Inactive' : 'Active'),
          requiresPasswordSetup: Boolean(u.requiresPasswordSetup),
          invitationStatus: u.invitationStatus || 'none',
          invitedAt: u.invitedAt || u.createdAt || null,
          invitationSentAt: u.invitationSentAt || null,
          onboardingCompletedAt: u.onboardingCompletedAt || null,
          lastLoginAt: u.lastLoginAt || null,
        },
        profile: {
          companyName: u.companyName || '',
          companyLogo: u.companyLogo || '',
          industry: u.industry || '',
          website: u.website || '',
          location: u.location || '',
          address: u.address || '',
          city: u.city || '',
          state: u.state || '',
          companySize: u.companySize || '',
          linkedinProfile: u.linkedinProfile || '',
          contactPerson: u.contactPerson || '',
          designation: u.designation || '',
          aboutCompany: u.aboutCompany || '',
        },
      }));
    },
    async createRecruiter(data) {
      return request('/admin/recruiters', { method: 'POST', body: JSON.stringify(data) });
    },
    async resendRecruiterInvite(userId) {
      return request(`/admin/recruiters/${encodeURIComponent(userId)}/resend-invite`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
    },
    async getEmailStatus() {
      return request('/admin/email-status');
    },
    async getIntegrationHealth(checkEmail = false) {
      return request(`/admin/integrations/health${checkEmail ? '?checkEmail=true' : ''}`);
    },
    async probeAiProvider(provider, options = {}) {
      return request('/admin/integrations/probe', {
        method: 'POST',
        body: JSON.stringify({ provider, confirmedPaid: Boolean(options.confirmedPaid) }),
      });
    },
    async testCloudinaryPdf() {
      return request('/admin/integrations/test/cloudinary', { method: 'POST' });
    },
    async testLiveKit() {
      return request('/admin/integrations/test/livekit', { method: 'POST' });
    },
    async testByteLabs() {
      return request('/admin/integrations/test/bytelabs', { method: 'POST' });
    },
    async testOnlineCompiler() {
      return request('/admin/integrations/test/onlinecompiler', { method: 'POST' });
    },
    async toggleUserStatus(userId) {
      const result = await request(`/admin/users/${encodeURIComponent(userId)}/status`, { method: 'PATCH', body: JSON.stringify({}) });
      return result.user || result;
    },
    async getAnalytics() { return request('/admin/stats'); },
    async getPlacements() { return request('/admin/placements'); },
    async getSiteSettings() { const r = await request('/admin/site-settings'); return r.settings || {}; },
    async updateSiteSettings(data) { return request('/admin/site-settings', { method: 'PATCH', body: JSON.stringify(data) }); },
    async getEnquiries() { const result = await request('/admin/enquiries'); return getArray(result, 'enquiries'); },
    async createEnquiry(data) { return request('/admin/enquiries', { method: 'POST', body: JSON.stringify(data) }); },
    async updateEnquiry(id, data) { return request(`/admin/enquiries/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) }); },
    async deleteEnquiry(id) { return request(`/admin/enquiries/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    async replyToEnquiry(id, data) { return request(`/admin/enquiries/${encodeURIComponent(id)}/reply`, { method: 'POST', body: JSON.stringify(data) }); },
    async getDrives() {
      const result = await request('/admin/drives');
      return getArray(result, 'drives').map(d => ({ ...d, id: d._id || d.id, jobTitle: d.jobRole || d.jobTitle, ctcSalary: d.package || d.ctc || 'Not specified' }));
    },
    async createDrive(data) { const result = await request('/admin/drives', { method: 'POST', body: JSON.stringify(data) }); return result.drive || result; },
    async updateDrive(id, data) { const result = await request(`/admin/drives/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(data) }); return result.drive || result; },
    async updateDriveApproval(id, approvalStatus, rejectionReason = '') {
      return request(`/admin/drives/${encodeURIComponent(id)}/approval`, { method: 'PATCH', body: JSON.stringify({ approvalStatus, rejectionReason }) });
    },
    async deleteDrive(id) { return request(`/admin/drives/${encodeURIComponent(id)}`, { method: 'DELETE' }); },
    async getApplications() {
      const result = await request('/admin/applications');
      const statusMap = { 'Applied': 'applied', 'Under Review': 'under_review', 'Shortlisted': 'shortlisted', 'Written Test': 'assessment_round', 'Technical Interview': 'interview_scheduled', 'HR Interview': 'interview_scheduled', 'Selected': 'selected', 'Rejected': 'rejected' };
      return getArray(result, 'applications').map(a => ({ ...a, id: a._id || a.id, student: a.studentId, drive: a.driveId ? { ...a.driveId, jobTitle: a.driveId.jobRole || a.driveId.jobTitle } : null, driveId: String(a.driveId?._id || a.driveId || ''), status: statusMap[a.status] || a.status }));
    },
    async updateApplicantStatus(applicationId, uiStatus, note = '', interviewDetails) {
      const statusMap = { under_review: 'Under Review', shortlisted: 'Shortlisted', assessment_round: 'Written Test', interview_scheduled: 'Technical Interview', selected: 'Selected', rejected: 'Rejected' };
      const result = await request(`/admin/applications/${encodeURIComponent(applicationId)}/status`, { method: 'PATCH', body: JSON.stringify({ status: statusMap[uiStatus] || uiStatus, note }) });
      if (interviewDetails) await request(`/applications/${encodeURIComponent(applicationId)}/schedule`, { method: 'PATCH', body: JSON.stringify({ title: interviewDetails.roundName || 'Interview', round: interviewDetails.roundName || 'Technical Interview', date: interviewDetails.scheduledDate, time: interviewDetails.timeString || '', meetLink: interviewDetails.meetingLink || '' }) });
      return result;
    },
  },

  // TPO Resume Intelligence & Screening
  tpoScreening: {
    async getOverview() {
      return request('/tpo-screening/overview');
    },
    async uploadBulkZip(file, { driveId = '', companyName = '', jobRole = '' } = {}) {
      const body = new FormData();
      body.append('zipFile', file);
      if (driveId) body.append('driveId', driveId);
      if (companyName) body.append('companyName', companyName);
      if (jobRole) body.append('jobRole', jobRole);
      return request('/tpo-screening/bulk-upload', { method: 'POST', body });
    },
    async getBatches() {
      const r = await request('/tpo-screening/batches');
      return getArray(r, 'batches');
    },
    async runScreening(payload) {
      return request('/tpo-screening/screen', { method: 'POST', body: JSON.stringify(payload) });
    },
    async getResults(filters = {}) {
      const params = new URLSearchParams();
      Object.entries(filters || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== '') params.set(k, String(v).trim());
      });
      const qs = params.toString();
      return request(`/tpo-screening/results${qs ? `?${qs}` : ''}`);
    },
    async getResultDetail(id) {
      return request(`/tpo-screening/results/${encodeURIComponent(id)}`);
    },
    async downloadCandidateResume(id, fallbackName = 'candidate_resume.pdf') {
      return downloadAuthorizedFile(`/tpo-screening/resumes/${encodeURIComponent(id)}/file`, fallbackName);
    },
    async updateShortlist(id, payload) {
      return request(`/tpo-screening/results/${encodeURIComponent(id)}/shortlist`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    async bulkShortlist(payload) {
      return request('/tpo-screening/shortlist/bulk', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    },
    async exportShortlist(filters = {}, format = 'xlsx') {
      const params = new URLSearchParams({ format });
      Object.entries(filters || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== '') params.set(k, String(v).trim());
      });
      return downloadAuthorizedFile(`/tpo-screening/shortlist/export?${params.toString()}`, `kmv_shortlist.${format}`);
    },
    async getBatchAnalytics(filters = {}) {
      const params = new URLSearchParams();
      Object.entries(filters || {}).forEach(([k, v]) => {
        if (v !== undefined && v !== null && String(v).trim() !== '') params.set(k, String(v).trim());
      });
      const qs = params.toString();
      return request(`/tpo-screening/analytics${qs ? `?${qs}` : ''}`);
    },
    async notifyStudent(id, message) {
      return request(`/tpo-screening/results/${encodeURIComponent(id)}/notify`, {
        method: 'POST',
        body: JSON.stringify({ message }),
      });
    },
  },

  // SkillProof – Verified Skills & Company Assessments
  skillProof: {
    async getCategories() {
      const r = await request('/skillproof/categories');
      return r.categories || [];
    },
    async createCategory(data) {
      return request('/skillproof/categories', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateCategory(id, data) {
      return request(`/skillproof/categories/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteCategory(id) {
      return request(`/skillproof/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async getDashboard() {
      return request('/skillproof/dashboard');
    },
    async getSkills(studentId) {
      const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
      const r = await request(`/skillproof/skills${qs}`);
      return r.skills || [];
    },
    async addSkill(data) {
      return request('/skillproof/skills', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateSkill(id, data) {
      return request(`/skillproof/skills/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteSkill(id) {
      return request(`/skillproof/skills/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async uploadEvidenceFile(file) {
      const form = new FormData();
      form.append('evidenceFile', file);
      return request('/skillproof/evidence/upload', { method: 'POST', body: form });
    },
    async getPassport() {
      return request('/skillproof/passport');
    },
    async updatePassportVisibility(data) {
      return request('/skillproof/passport/visibility', { method: 'PATCH', body: JSON.stringify(data) });
    },
    async enablePassportShare() {
      return request('/skillproof/passport/share', { method: 'POST' });
    },
    async revokePassportShare() {
      return request('/skillproof/passport/share', { method: 'DELETE' });
    },
    async getPublicPassport(token) {
      return request(`/skillproof/passport/public/${encodeURIComponent(token)}`);
    },
    async getStudentsDirectory() {
      const r = await request('/skillproof/students-directory');
      return r.students || [];
    },
    async getVerifications(status = 'All') {
      const r = await request(`/skillproof/verifications?status=${encodeURIComponent(status)}`);
      return r.skills || [];
    },
    async reviewSkillEvidence(skillId, data) {
      return request(`/skillproof/verifications/${encodeURIComponent(skillId)}`, { method: 'POST', body: JSON.stringify(data) });
    },
    async getCodeLanguages() {
      return request('/skillproof/code/languages');
    },
    async runCode(data) {
      return request('/skillproof/code/run', { method: 'POST', body: JSON.stringify(data) });
    },
    async runSqlPreview(data) {
      return request('/skillproof/sql/run', { method: 'POST', body: JSON.stringify(data) });
    },
    async getQuestions(filters = {}) {
      const qs = new URLSearchParams(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      ).toString();
      const r = await request(`/skillproof/questions${qs ? `?${qs}` : ''}`);
      return r.questions || [];
    },
    async createQuestion(data) {
      return request('/skillproof/questions', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateQuestion(id, data) {
      return request(`/skillproof/questions/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteQuestion(id) {
      return request(`/skillproof/questions/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async getAssessments() {
      const r = await request('/skillproof/assessments');
      return r.assessments || [];
    },
    async getAssessment(id) {
      return request(`/skillproof/assessments/${encodeURIComponent(id)}`);
    },
    async createAssessment(data) {
      return request('/skillproof/assessments', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateAssessment(id, data) {
      return request(`/skillproof/assessments/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteAssessment(id) {
      return request(`/skillproof/assessments/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async startAssessment(id) {
      return request(`/skillproof/assessments/${encodeURIComponent(id)}/start`, { method: 'POST' });
    },
    async saveAttemptAnswer(attemptId, data) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}/answer`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async runAttemptCode(attemptId, data) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}/run-code`, { method: 'POST', body: JSON.stringify(data) });
    },
    async runAttemptSql(attemptId, data) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}/run-sql`, { method: 'POST', body: JSON.stringify(data) });
    },
    async submitAttempt(attemptId, data = {}) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}/submit`, { method: 'POST', body: JSON.stringify(data) });
    },
    async retryEvaluation(attemptId) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}/retry-evaluation`, { method: 'POST' });
    },
    async getAttemptResult(attemptId) {
      return request(`/skillproof/attempts/${encodeURIComponent(attemptId)}`);
    },
    async getAssessmentReports(id) {
      return request(`/skillproof/assessments/${encodeURIComponent(id)}/reports`);
    },
    async evaluateAttempt(assessmentId, attemptId, data) {
      return request(`/skillproof/assessments/${encodeURIComponent(assessmentId)}/evaluate/${encodeURIComponent(attemptId)}`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
  },

  // Digital Placement Experience – Live Recruitment & Video Interviews
  interviews: {
    async getStatus() {
      return request('/interviews/status');
    },
    async getTypes() {
      const r = await request('/interviews/types');
      return r.types || [];
    },
    async createType(data) {
      return request('/interviews/types', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateType(id, data) {
      return request(`/interviews/types/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteType(id) {
      return request(`/interviews/types/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async list() {
      const r = await request('/interviews');
      return r.interviews || [];
    },
    async getHistory() {
      return request('/interviews/history');
    },
    async get(id) {
      return request(`/interviews/${encodeURIComponent(id)}`);
    },
    async schedule(data) {
      return request('/interviews', { method: 'POST', body: JSON.stringify(data) });
    },
    async update(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async cancel(id, reason = '') {
      return request(`/interviews/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: JSON.stringify({ reason }) });
    },
    async acceptInvitation(id) {
      return request(`/interviews/${encodeURIComponent(id)}/accept`, { method: 'POST' });
    },
    async requestReschedule(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}/reschedule`, { method: 'POST', body: JSON.stringify(data) });
    },
    async resolveReschedule(id, reqId, data) {
      return request(`/interviews/${encodeURIComponent(id)}/reschedule/${encodeURIComponent(reqId)}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
    },
    async getLiveKitToken(id, roundNumber) {
      return request(`/interviews/${encodeURIComponent(id)}/livekit/token`, {
        method: 'POST',
        body: JSON.stringify({ roundNumber }),
      });
    },
    async startRound(id, roundIndex) {
      return request(`/interviews/${encodeURIComponent(id)}/start`, { method: 'POST', body: JSON.stringify({ roundIndex }) });
    },
    async endRound(id, data = {}) {
      return request(`/interviews/${encodeURIComponent(id)}/end`, { method: 'POST', body: JSON.stringify(data) });
    },
    async getMessages(id) {
      const r = await request(`/interviews/${encodeURIComponent(id)}/messages`);
      return r.messages || [];
    },
    async sendMessage(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}/messages`, { method: 'POST', body: JSON.stringify(data) });
    },
    async getNotes(id) {
      const r = await request(`/interviews/${encodeURIComponent(id)}/notes`);
      return r.notes || [];
    },
    async addNote(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}/notes`, { method: 'POST', body: JSON.stringify(data) });
    },
    async runRoomCode(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}/code/run`, { method: 'POST', body: JSON.stringify(data) });
    },
    async setRecordingConsent(id, consented) {
      return request(`/interviews/${encodeURIComponent(id)}/recording-consent`, {
        method: 'POST',
        body: JSON.stringify({ consented }),
      });
    },
    async submitEvaluation(id, data) {
      return request(`/interviews/${encodeURIComponent(id)}/evaluations`, { method: 'POST', body: JSON.stringify(data) });
    },
  },

  // Resume Extras: Real DOCX Export, AI Enhancement Modes, Saved Analysis History, Field Verification
  resumeExtras: {
    async exportDocx(resumeData, filename = 'Resume') {
      const token = localStorage.getItem(TOKEN_KEY);
      const response = await fetch(`${API_BASE_URL}/resume-extras/export-docx`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ resumeData, filename }),
      });
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err.message || 'Unable to generate DOCX file.');
      }
      const blob = await response.blob();
      const safeName = String(filename || 'Resume').trim().replace(/[^a-z0-9_-]+/gi, '_') || 'Resume';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      return true;
    },
    async aiEnhance(payload) {
      return request('/resume-extras/ai-enhance', { method: 'POST', body: JSON.stringify(payload) });
    },
    async listAnalyses() {
      const r = await request('/resume-extras/analyses');
      return r.analyses || [];
    },
    async saveAnalysis(payload) {
      return request('/resume-extras/analyses', { method: 'POST', body: JSON.stringify(payload) });
    },
    async deleteAnalysis(id) {
      return request(`/resume-extras/analyses/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async getVerifications() {
      return request('/resume-extras/verifications');
    },
    async updateVerification(studentId, payload) {
      return request(`/resume-extras/verifications/${encodeURIComponent(studentId)}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
  },

  // Online Coding Lab
  coding: {
    async getConfig() {
      return request('/coding/config');
    },
    async listProblems(filters = {}) {
      const qs = new URLSearchParams(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      ).toString();
      const r = await request(`/coding/problems${qs ? `?${qs}` : ''}`);
      return r.problems || [];
    },
    async getProblem(id) {
      return request(`/coding/problems/${encodeURIComponent(id)}`);
    },
    async createProblem(data) {
      return request('/coding/problems', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateProblem(id, data) {
      return request(`/coding/problems/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteProblem(id) {
      return request(`/coding/problems/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
    async run(payload) {
      return request('/coding/run', { method: 'POST', body: JSON.stringify(payload) });
    },
    async submit(payload) {
      return request('/coding/submit', { method: 'POST', body: JSON.stringify(payload) });
    },
    async analyse(payload) {
      return request('/coding/analyse', { method: 'POST', body: JSON.stringify(payload) });
    },
    async listSubmissions(filters = {}) {
      const qs = new URLSearchParams(
        Object.entries(filters).filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '')
      ).toString();
      const r = await request(`/coding/submissions${qs ? `?${qs}` : ''}`);
      return r.submissions || [];
    },
    async getSubmission(id) {
      return request(`/coding/submissions/${encodeURIComponent(id)}`);
    },
    async getAnalytics(scope = '') {
      const r = await request(`/coding/analytics${scope ? `?scope=${encodeURIComponent(scope)}` : ''}`);
      return r.analytics || null;
    },
    async listAssessments() {
      const r = await request('/coding/assessments');
      return r.assessments || [];
    },
    async createAssessment(data) {
      return request('/coding/assessments', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateAssessment(id, data) {
      return request(`/coding/assessments/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async startAssessment(id, consentAccepted) {
      return request(`/coding/assessments/${encodeURIComponent(id)}/start`, {
        method: 'POST',
        body: JSON.stringify({ consentAccepted }),
      });
    },
    async logActivity(id, eventType, detail = '') {
      return request(`/coding/assessments/${encodeURIComponent(id)}/log-activity`, {
        method: 'POST',
        body: JSON.stringify({ eventType, detail }),
      });
    },
    async submitAssessment(id) {
      return request(`/coding/assessments/${encodeURIComponent(id)}/submit`, { method: 'POST' });
    },
    async getAssessmentResults(id) {
      return request(`/coding/assessments/${encodeURIComponent(id)}/results`);
    },
    async listSnippets() {
      const r = await request('/coding/snippets');
      return r.snippets || [];
    },
    async saveSnippet(data) {
      return request('/coding/snippets', { method: 'POST', body: JSON.stringify(data) });
    },
    async updateSnippet(id, data) {
      return request(`/coding/snippets/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
    },
    async deleteSnippet(id) {
      return request(`/coding/snippets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  },
};

export default api;


