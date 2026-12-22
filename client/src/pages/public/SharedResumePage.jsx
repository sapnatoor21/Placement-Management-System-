import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Eye, FileText, LoaderCircle, Lock, Printer } from 'lucide-react';
import { api } from '../../services/api';
import { ResumePreview } from '../../components/resume/ResumePreview';
import { downloadResumePdf } from '../../utils/resumePdf';

export const SharedResumePage = ({ token, onExit }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resume, setResume] = useState(null);
  const [permissions, setPermissions] = useState('view');

  useEffect(() => {
    let alive = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.resumeStudio.getShared(token);
        if (!alive) return;
        setResume(res.resume || null);
        setPermissions(res.permissions === 'download' ? 'download' : 'view');
      } catch (err) {
        if (alive) setError(err.message || 'This resume share link is invalid or has expired.');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  const canDownload = permissions === 'download';

  return (
    <div className="min-h-screen bg-[#F5F6FF] py-8 px-4 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 sm:p-5 no-print">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#20245B] text-white">
              <FileText size={18} />
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
                Placement Management System · Shared Candidate Resume
              </p>
              <h1 className="text-lg font-extrabold text-[#20245B]">
                {resume?.title || 'Shared Resume'}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {resume && (
              <span className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-semibold text-[#20245B]">
                {canDownload ? <Download size={12} className="text-emerald-600" /> : <Eye size={12} className="text-[#3154B8]" />}
                {canDownload ? 'View & Download' : 'View Only'}
              </span>
            )}
            {resume && canDownload && (
              <>
                <button
                  type="button"
                  onClick={() => downloadResumePdf(resume.data, resume.title || 'Shared_Resume')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#264498]"
                >
                  <Download size={13} /> Download PDF
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                >
                  <Printer size={13} /> Print
                </button>
              </>
            )}
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
              >
                <ArrowLeft size={13} /> Placement Portal
              </button>
            )}
          </div>
        </header>

        {loading && (
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-12 text-center">
            <LoaderCircle size={26} className="mx-auto animate-spin text-[#3154B8]" />
            <p className="mt-2 text-xs font-semibold text-[#66739A]">Loading shared resume...</p>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-2xl border border-rose-200 bg-white p-10 text-center space-y-3">
            <Lock size={28} className="mx-auto text-rose-500" />
            <h2 className="text-base font-extrabold text-[#20245B]">Share Link Unavailable</h2>
            <p className="text-xs text-rose-700">{error}</p>
            {onExit && (
              <button
                type="button"
                onClick={onExit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
              >
                <ArrowLeft size={13} /> Return to Home
              </button>
            )}
          </div>
        )}

        {!loading && !error && resume?.data && (
          <div className="space-y-3">
            {!canDownload && (
              <p className="rounded-xl border border-[#DCE3F5] bg-white px-4 py-2.5 text-xs text-[#66739A] no-print">
                The candidate shared this resume with <b>View Only</b> permission. Downloads are disabled for this link.
              </p>
            )}
            <ResumePreview data={resume.data} printable={canDownload} />
          </div>
        )}
      </div>
    </div>
  );
};

export default SharedResumePage;
