
import { useEffect, useState } from 'react';

import { AuthProvider, useAuth } from './context/AuthContext';
import { Toast } from './components/common/Toast';
import { AuthModals } from './components/auth/AuthModals';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { DashboardLayout } from './components/layout/DashboardLayout';

// Public pages
import { HomePage } from './pages/public/HomePage';
import { AboutPage } from './pages/public/AboutPage';
import { OpportunitiesPage } from './pages/public/OpportunitiesPage';
import { SuccessStoriesPage } from './pages/public/SuccessStoriesPage';
import { CareerPrepPage } from './pages/public/CareerPrepPage';
import { ResourcesPage } from './pages/public/ResourcesPage';
import { ContactPage } from './pages/public/ContactPage';
import NoticesPage from './pages/public/NoticesPage';
import SharedResumePage from './pages/public/SharedResumePage';
import PublicSkillPassportPage from './pages/public/PublicSkillPassportPage';

// Student pages
import { StudentDashboard } from './pages/student/StudentDashboard';
import { StudentProfilePage } from './pages/student/StudentProfilePage';
import { StudentApplicationsPage } from './pages/student/StudentApplicationsPage';
import StudentHistoryPage from './pages/student/StudentHistoryPage';
import { AptitudeTestPage } from './pages/student/AptitudeTestPage';
import { MockInterviewPage } from './pages/student/MockInterviewPage';
import { ResumeBuilderPage } from './pages/student/ResumeBuilderPage';
import { CodingArenaPage } from './pages/student/CodingArenaPage';
import { CareerGuidancePage } from './pages/student/CareerGuidancePage';
import { NotificationsPage } from './pages/student/NotificationsPage';
import PrivateCloudPage from './pages/student/PrivateCloudPage';
import RemindersPage from './pages/student/RemindersPage';
import SkillProofPage from './pages/student/SkillProofPage';
import StudentInterviewsPage from './pages/student/StudentInterviewsPage';

// Recruiter pages
import { RecruiterDashboard } from './pages/recruiter/RecruiterDashboard';
import { MyDrivesPage } from './pages/recruiter/MyDrivesPage';
import { CreateDrivePage } from './pages/recruiter/CreateDrivePage';
import { ApplicantsPage } from './pages/recruiter/ApplicantsPage';
import { CompanyProfilePage } from './pages/recruiter/CompanyProfilePage';
import SkillProofStudioPage from './pages/recruiter/SkillProofStudioPage';
import DigitalInterviewsPage from './pages/recruiter/DigitalInterviewsPage';

// Admin pages
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ManageStudentsPage } from './pages/admin/ManageStudentsPage';
import { ManageRecruitersPage } from './pages/admin/ManageRecruitersPage';
import { ManageAnnouncementsPage } from './pages/admin/ManageAnnouncementsPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { ManageResourcesPage } from './pages/admin/ManageResourcesPage';
import { ManageSuccessStoriesPage } from './pages/admin/ManageSuccessStoriesPage';
import { ManagePlacementDrivesPage } from './pages/admin/ManagePlacementDrivesPage';
import { ManageAptitudeQuestionsPage } from './pages/admin/ManageAptitudeQuestionsPage';
import { ManageEnquiriesPage } from './pages/admin/ManageEnquiriesPage';
import { ResumeIntelligencePage } from './pages/admin/ResumeIntelligencePage';
import AdminSettingsPage from './pages/admin/AdminSettingsPage';
import { IntegrationHealthPage } from './pages/admin/IntegrationHealthPage';
import ManageSkillProofPage from './pages/admin/ManageSkillProofPage';
import { ManageCodingLabPage } from './pages/shared/ManageCodingLabPage';
import ManageInterviewsPage from './pages/admin/ManageInterviewsPage';
import StaffEmailPage from './pages/shared/StaffEmailPage';
import ManageRemindersPage from './pages/shared/ManageRemindersPage';

function getInitialSharedToken() {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('sharedResume');
  if (queryToken) return queryToken.trim();
  const match = window.location.pathname.match(/\/shared-resume\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

function getInitialPassportToken() {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const queryToken = params.get('skillPassport');
  if (queryToken) return queryToken.trim();
  const match = window.location.pathname.match(/\/skill-passport\/([^/?#]+)/i);
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

function AppContent() {
  const {
    currentRoute,
    navigate,
    user,
    isLoading,
  } = useAuth();

  const [sharedResumeToken, setSharedResumeToken] = useState(getInitialSharedToken);
  const [skillPassportToken, setSkillPassportToken] = useState(getInitialPassportToken);

  // Redirect to the correct dashboard when a user is logged in
  useEffect(() => {
    if (isLoading || !user) return;

    const role = user.role?.toLowerCase();

    const dashboardRoutes = {
      student: 'student/dashboard',
      recruiter: 'recruiter/dashboard',
      admin: 'admin/dashboard',
    };

    const requiredRole = currentRoute.startsWith('student/')
      ? 'student'
      : currentRoute.startsWith('recruiter/')
        ? 'recruiter'
        : currentRoute.startsWith('admin/')
          ? 'admin'
          : null;

    // Prevent users from opening another role's dashboard
    if (requiredRole && requiredRole !== role) {
      navigate(dashboardRoutes[role] || 'home');
      return;
    }

    // If logged-in user opens home or login-related public page,
    // take them directly to their dashboard.
    if (
      !requiredRole &&
      ['home', 'login', 'signin', 'sign-in'].includes(currentRoute)
    ) {
      navigate(dashboardRoutes[role] || 'home');
    }
  }, [currentRoute, user, isLoading, navigate]);

  // Consistent Enter-key behavior: submit the nearest form, while preserving multiline textareas.
  useEffect(() => {
    const onEnter = (event) => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || target.tagName === 'TEXTAREA' || target.isContentEditable) return;
      if (target.tagName === 'BUTTON' || target.tagName === 'SELECT') return;
      const form = target.closest('form');
      if (!form) return;
      const submitter = form.querySelector('button[type="submit"],input[type="submit"]');
      if (submitter && !submitter.disabled) { event.preventDefault(); form.requestSubmit(submitter); }
    };
    document.addEventListener('keydown', onEnter);
    return () => document.removeEventListener('keydown', onEnter);
  }, []);

  // Public Shared Resume viewer (works without login)
  if (sharedResumeToken) {
    return (
      <SharedResumePage
        token={sharedResumeToken}
        onExit={() => {
          setSharedResumeToken('');
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState({}, document.title, '/');
          }
          navigate('home');
        }}
      />
    );
  }

  // Public SkillProof Passport viewer (works without login)
  if (skillPassportToken) {
    return (
      <PublicSkillPassportPage
        token={skillPassportToken}
        onExit={() => {
          setSkillPassportToken('');
          if (typeof window !== 'undefined' && window.history?.replaceState) {
            window.history.replaceState({}, document.title, '/');
          }
          navigate('home');
        }}
      />
    );
  }

  // Wait until saved login session is restored
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6FF]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mx-auto mb-3"></div>
          <p className="text-sm text-gray-600">
            Loading your Placement Management System Portal...
          </p>
        </div>
      </div>
    );
  }

  const protectedRoute =
    currentRoute.startsWith('student/') ||
    currentRoute.startsWith('recruiter/') ||
    currentRoute.startsWith('admin/');

  // Protect dashboards from users who are not logged in
  if (protectedRoute && !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F6FF]">
        <p className="text-gray-600">
          Please sign in to access your dashboard.
        </p>
      </div>
    );
  }

  // Student portal
  if (currentRoute.startsWith('student/')) {
    const tab = currentRoute.replace('student/', '');

    const handleSelectTab = (newTab) => {
      navigate(`student/${newTab}`);
    };

    let title = 'Student Placement Dashboard';
    let subtitle = 'Welcome to your verified career portal';
    let content = <StudentDashboard onSelectTab={handleSelectTab} />;

    if (tab === 'profile') {
      title = 'Student Profile & Transcripts';
      subtitle = 'Manage academic details, CGPA, skills, certifications, and projects';
      content = <StudentProfilePage />;
    } else if (tab === 'applications') {
      title = 'My Placement Applications';
      subtitle = 'Track round progress, reviews, and scheduled interview meetings';
      content = <StudentApplicationsPage onSelectTab={handleSelectTab} />;
    } else if (tab === 'history') {
      title = 'My Placement & Academic History';
      subtitle = 'Review previous profile details, applied companies, resumes, and test records';
      content = <StudentHistoryPage onSelectTab={handleSelectTab} />;
    } else if (tab === 'skillproof') {
      title = 'SkillProof – Verified Skills & Assessments';
      subtitle = 'Verify coding, SQL, and practical skills through standardized and company assessments';
      content = <SkillProofPage />;
    } else if (tab === 'interviews') {
      title = 'Digital Placement Experience – Live Interviews';
      subtitle = 'Join built-in LiveKit video rooms, shared code editors, whiteboards, and track round evaluations';
      content = <StudentInterviewsPage />;
    } else if (tab === 'drives') {
      title = 'Active Placement Drives';
      subtitle = 'Verified on-campus and virtual hiring drives for your batch';
      content = <OpportunitiesPage />;
    } else if (tab === 'aptitude') {
      title = 'Aptitude Practice Diagnostic';
      subtitle = 'Timed quantitative and logical reasoning simulation with real scoring';
      content = <AptitudeTestPage />;
    } else if (tab === 'mock-interview') {
      title = 'Simulated Mock Interviews';
      subtitle = 'Practice HR and technical questions with structured AI evaluation';
      content = <MockInterviewPage />;
    } else if (tab === 'resume-builder') {
      title = 'AI CareerCraft – Intelligent Resume Studio';
      subtitle = 'Your Profile. Your Potential. Your Perfect Resume.';
      content = <ResumeBuilderPage />;
    } else if (tab === 'coding-arena') {
      title = 'Coding & DSA Arena';
      subtitle = 'Practice DSA problems with OnlineCompiler.io execution, custom input, and Gemini AI mentoring';
      content = <CodingArenaPage />;
    } else if (tab === 'resources') {
      title = 'Placement Resource Library';
      subtitle = 'Download formula sheets, company syllabi, and technical handbooks';
      content = <ResourcesPage />;
    } else if (tab === 'career-guidance') {
      title = 'Placement Guidance & Strategy';
      subtitle = '4-phase preparation roadmap for competitive campus placements';
      content = <CareerGuidancePage />;
    } else if (tab === 'private-cloud') {
      title = 'Personal Private Cloud';
      subtitle = 'Your private files, secure sharing and complete file history';
      content = <PrivateCloudPage />;
    } else if (tab === 'reminders') {
      title = 'Placement & Drive Reminders';
      subtitle = 'Important deadlines and reminders shared by Admin and Recruiters';
      content = <RemindersPage />;
    } else if (tab === 'notifications') {
      title = 'Notifications & Alerts';
      subtitle = 'Official updates regarding your applications and interview calls';
      content = <NotificationsPage />;
    } else if (tab === 'settings') {
      title = 'Account Security & Settings';
      subtitle = 'Manage your password and security credentials';
      content = <StudentProfilePage />;
    }

    return (
      <DashboardLayout
        currentTab={tab}
        onSelectTab={handleSelectTab}
        title={title}
        subtitle={subtitle}
      >
        {content}
      </DashboardLayout>
    );
  }

  // Recruiter portal
  if (currentRoute.startsWith('recruiter/')) {
    const tab = currentRoute.replace('recruiter/', '');

    const handleSelectTab = (newTab) => {
      navigate(`recruiter/${newTab}`);
    };

    let title = 'Recruiter Dashboard';
    let subtitle = 'Corporate placement console and campus hiring workspace';
    let content = <RecruiterDashboard onSelectTab={handleSelectTab} />;

    if (tab === 'my-drives') {
      title = 'My Placement Drives';
      subtitle = 'Manage, edit, or close corporate recruitment drives';
      content = <MyDrivesPage onSelectTab={handleSelectTab} />;
    } else if (tab === 'create-drive') {
      title = 'Create Placement Drive';
      subtitle = 'Define role, package, eligibility criteria, and interview rounds';
      content = <CreateDrivePage onSelectTab={handleSelectTab} />;
    } else if (
      tab === 'applicants' ||
      tab === 'shortlisted' ||
      tab === 'all-applications'
    ) {
      title = tab === 'shortlisted' ? 'Shortlisted Candidates' : 'Candidate Screening & Shortlisting';
      subtitle = 'Review student academic transcripts, projects, and schedule interviews';
      content = <ApplicantsPage key={tab} initialStatus={tab === 'shortlisted' ? 'shortlisted' : 'All'} />;
    } else if (tab === 'skillproof-studio') {
      title = 'SkillProof Assessment Studio';
      subtitle = 'Design company skill assessments, SQL & coding tests, review evidence, and grade submissions';
      content = <SkillProofStudioPage />;
    } else if (tab === 'coding-lab') {
      title = 'Online Coding Lab';
      subtitle = 'Manage coding problems, hidden test cases, timed assessments, and candidate results';
      content = <ManageCodingLabPage />;
    } else if (tab === 'interviews') {
      title = 'Digital Placement Experience';
      subtitle = 'Schedule multi-round interviews, launch live video rooms, collaborate in code/whiteboard, and submit rubrics';
      content = <DigitalInterviewsPage />;
    } else if (tab === 'email-center') {
      title = 'Email Students';
      subtitle = 'Send official recruitment communication to students who applied to your company drives';
      content = <StaffEmailPage />;
    } else if (tab === 'reminders') {
      title = 'Student Reminders';
      subtitle = 'Send drive deadlines and interview reminders to students';
      content = <ManageRemindersPage />;
    } else if (tab === 'company-profile' || tab === 'settings') {
      title = 'Corporate Profile';
      subtitle = 'Update company details, logo, and hiring coordinator contact';
      content = <CompanyProfilePage />;
    }

    return (
      <DashboardLayout
        currentTab={tab}
        onSelectTab={handleSelectTab}
        title={title}
        subtitle={subtitle}
      >
        {content}
      </DashboardLayout>
    );
  }

  // Admin portal
  if (currentRoute.startsWith('admin/')) {
    const tab = currentRoute.replace('admin/', '');

    const handleSelectTab = (newTab) => {
      navigate(`admin/${newTab}`);
    };

    let title = 'Placement Cell Administration';
    let subtitle = 'Institutional management console for Placement Management System';
    let content = <AdminDashboard onSelectTab={handleSelectTab} />;

    if (tab === 'students') {
      title = 'Student Records & Eligibility';
      subtitle = 'Manage student accounts, verify CGPA transcripts, and provision logins';
      content = <ManageStudentsPage />;
    } else if (tab === 'recruiters') {
      title = 'Recruiter Partner Accounts';
      subtitle = 'Manage corporate partner credentials and drive privileges';
      content = <ManageRecruitersPage />;
    } else if (tab === 'placement-drives') {
      title = 'Institutional Placement Drives';
      subtitle = 'Create and manage campus recruitment drives';
      content = <ManagePlacementDrivesPage />;
    } else if (tab === 'resume-intelligence') {
      title = 'Resume Intelligence & Screening';
      subtitle = 'Bulk ZIP ingestion, JD-based AI screening, candidate rankings, shortlist export & batch analytics';
      content = <ResumeIntelligencePage />;
    } else if (tab === 'skillproof-admin') {
      title = 'SkillProof Platform Governance';
      subtitle = 'Manage skill categories, Platform Standard assessments, templates, and practical verifications';
      content = <ManageSkillProofPage />;
    } else if (tab === 'coding-lab') {
      title = 'Online Coding Lab Administration';
      subtitle = 'Manage DSA problem bank, timed coding assessments, activity logs, and cohort analytics';
      content = <ManageCodingLabPage />;
    } else if (tab === 'interviews-admin') {
      title = 'Digital Placement Interviews Oversight';
      subtitle = 'Monitor live interview schedules, infrastructure readiness, and round evaluations';
      content = <ManageInterviewsPage />;
    } else if (tab === 'applications') {
      title = 'Universal Applications Monitor';
      subtitle = 'All student applications across all active drives';
      content = <ApplicantsPage key="admin-apps" initialStatus="All" />;
    } else if (tab === 'email-center') {
      title = 'Official Email Center';
      subtitle = 'Send messages to students and review the communication history';
      content = <StaffEmailPage />;
    } else if (tab === 'reminders') {
      title = 'Student Reminders';
      subtitle = 'Create and manage placement reminders shown on the Student Dashboard';
      content = <ManageRemindersPage />;
    } else if (tab === 'enquiries') {
      title = 'Official Enquiries';
      subtitle = 'Review and manage messages submitted through the public website';
      content = <ManageEnquiriesPage />;
    } else if (tab === 'announcements') {
      title = 'Circulars & Announcements';
      subtitle = 'Publish official circulars, drive dates, and policy notices';
      content = <ManageAnnouncementsPage />;
    } else if (tab === 'resources') {
      title = 'Placement Resources Management';
      subtitle = 'Upload, publish and manage downloadable study materials';
      content = <ManageResourcesPage />;
    } else if (tab === 'aptitude-questions') {
      title = 'Aptitude Question Bank';
      subtitle = 'Manage published practice questions and answer explanations';
      content = <ManageAptitudeQuestionsPage />;
    } else if (tab === 'success-stories') {
      title = 'Success Stories Verification';
      subtitle = 'Review placement evidence before public verification';
      content = <ManageSuccessStoriesPage />;
    } else if (tab === 'analytics') {
      title = 'Comprehensive Placement Analytics';
      subtitle = 'Real database metrics, NAAC reports, and cohort placement rates';
      content = <AdminAnalyticsPage />;
    } else if (tab === 'integrations') {
      title = 'Integration & AI Provider Health';
      subtitle = 'Real-time status for Gemini, OpenRouter, Groq, OpenAI, MongoDB, Cloudinary, OnlineCompiler.io, Judge0, and LiveKit';
      content = <IntegrationHealthPage />;
    } else if (tab === 'settings' || tab === 'profile') {
      title = 'Admin Account & Portal Settings';
      subtitle = 'Manage administrator security credentials and email configuration status';
      content = <AdminSettingsPage />;
    }

    return (
      <DashboardLayout
        currentTab={tab}
        onSelectTab={handleSelectTab}
        title={title}
        subtitle={subtitle}
      >
        {content}
      </DashboardLayout>
    );
  }

  // Public website routing
  const renderPublicPage = () => {
    switch (currentRoute) {
      case 'about':
        return <AboutPage onNavigate={navigate} />;

      case 'opportunities':
      case 'drives':
        return <OpportunitiesPage />;

      case 'stories':
        return <SuccessStoriesPage />;

      case 'career-prep':
        return <CareerPrepPage onNavigate={navigate} />;

      case 'resources':
        return <ResourcesPage />;

      case 'contact':
        return <ContactPage />;

      case 'notices':
        return <NoticesPage />;

      case 'home':
      default:
        return <HomePage onNavigate={navigate} />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F6FF] text-[#252B63]">
      <Navbar activePage={currentRoute} onNavigate={navigate} />
      <main className="flex-1">
        {renderPublicPage()}
      </main>
      <Footer onNavigate={navigate} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <Toast />
      <AuthModals />
    </AuthProvider>
  );
}
