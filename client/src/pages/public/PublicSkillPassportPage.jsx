import React, { useEffect, useState } from 'react';
import { ShieldCheck, ArrowLeft, AlertTriangle } from 'lucide-react';
import { api } from '../../services/api';
import { SkillPassportView } from '../../components/skillproof/SkillPassportView';

export const PublicSkillPassportPage = ({ token, onExit }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await api.skillProof.getPublicPassport(token);
        if (active) setData(res.passport);
      } catch (err) {
        if (active) setError(err.message || 'Shared SkillProof passport could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen bg-[#F4F5FC] text-[#20245B]">
      <header className="border-b border-[#E1E5F2] bg-white px-6 py-4">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="text-[#3154B8]" size={20} />
            <span className="text-sm font-extrabold tracking-wide">
              Placement Management System · SkillProof
            </span>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
          >
            <ArrowLeft size={14} /> Portal Home
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        {loading ? (
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center text-xs text-[#66739A]">
            Verifying public SkillProof passport...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-white p-10 text-center space-y-3">
            <AlertTriangle className="mx-auto h-8 w-8 text-rose-600" />
            <h2 className="text-base font-bold text-[#20245B]">Passport Unavailable</h2>
            <p className="text-xs text-[#66739A]">{error}</p>
          </div>
        ) : (
          <SkillPassportView
            isPublic
            student={{
              name: data.studentName,
              college: data.college,
              course: data.course,
              specialization: data.specialization,
              graduationYear: data.graduationYear,
              cgpa: data.cgpa,
              email: data.email,
            }}
            passport={data}
            skills={data.skills || []}
          />
        )}
      </main>
    </div>
  );
};

export default PublicSkillPassportPage;
