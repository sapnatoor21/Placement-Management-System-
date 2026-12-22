import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Save, ShieldCheck } from 'lucide-react';

const inputCls = 'w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63] outline-none focus:border-[#3154B8]';
const labelCls = 'block text-xs font-semibold text-[#252B63] mb-1';

export const CompanyProfilePage = () => {
  const { user, showToast, refreshUser } = useAuth();
  const [companyName, setCompanyName] = useState('');
  const [companyLogo, setCompanyLogo] = useState('');
  const [industry, setIndustry] = useState('');
  const [website, setWebsite] = useState('');
  const [location, setLocation] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [companySize, setCompanySize] = useState('');
  const [linkedinProfile, setLinkedinProfile] = useState('');
  const [phone, setPhone] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [designation, setDesignation] = useState('');
  const [aboutCompany, setAboutCompany] = useState('');
  const [verificationStatus, setVerificationStatus] = useState('Pending');
  const [isDemoData, setIsDemoData] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    api.recruiter.getProfile(user.id).then((prof) => {
      if (!prof) return;
      setCompanyName(prof.companyName || '');
      setCompanyLogo(prof.companyLogo || '');
      setIndustry(prof.industry || '');
      setWebsite(prof.website || '');
      setLocation(prof.location || '');
      setAddress(prof.address || '');
      setCity(prof.city || '');
      setState(prof.state || '');
      setCompanySize(prof.companySize || '');
      setLinkedinProfile(prof.linkedinProfile || '');
      setPhone(prof.phone || '');
      setContactPerson(prof.contactPerson || '');
      setDesignation(prof.designation || '');
      setAboutCompany(prof.aboutCompany || '');
      setVerificationStatus(prof.verificationStatus || 'Pending');
      setIsDemoData(Boolean(prof.isDemoData));
    });
  }, [user]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      await api.recruiter.updateProfile(user.id, {
        companyName,
        companyLogo,
        industry,
        website,
        location,
        address,
        city,
        state,
        companySize,
        linkedinProfile,
        phone,
        contactPerson,
        designation,
        aboutCompany,
      });
      if (refreshUser) await refreshUser();
      showToast('Corporate partner profile updated successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update company profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#DCE3F5] p-6 sm:p-8 shadow-xs max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#DCE3F5]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-[#20245B]">Company &amp; Recruiter Profile</h2>
            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
              verificationStatus === 'Verified'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : verificationStatus === 'Rejected'
                ? 'bg-rose-50 text-rose-700 border-rose-200'
                : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}>
              <ShieldCheck className="w-3 h-3" /> {verificationStatus}
            </span>
            {isDemoData && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                DEMO / SAMPLE
              </span>
            )}
          </div>
          <p className="text-xs text-[#66739A] mt-0.5">
            Details visible to placement coordinators and registered students. Verification status is controlled by the Admin/TPO Cell.
          </p>
        </div>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div><label className={labelCls}>Company Name *</label><input type="text" required value={companyName} onChange={(e) => setCompanyName(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Industry Sector *</label><input type="text" required value={industry} onChange={(e) => setIndustry(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Company Logo URL</label><input type="url" value={companyLogo} onChange={(e) => setCompanyLogo(e.target.value)} placeholder="https://..." className={inputCls} /></div>
          <div><label className={labelCls}>Company Size</label><input type="text" value={companySize} onChange={(e) => setCompanySize(e.target.value)} placeholder="e.g. 51-200 employees" className={inputCls} /></div>
          <div><label className={labelCls}>Corporate Website URL</label><input type="url" value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://..." className={inputCls} /></div>
          <div><label className={labelCls}>LinkedIn Profile URL</label><input type="url" value={linkedinProfile} onChange={(e) => setLinkedinProfile(e.target.value)} placeholder="https://linkedin.com/company/..." className={inputCls} /></div>
          <div><label className={labelCls}>Primary Hiring Location</label><input type="text" value={location} onChange={(e) => setLocation(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Contact Phone</label><input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></div>
          <div className="sm:col-span-2"><label className={labelCls}>Office Address</label><input type="text" value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>City</label><input type="text" value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>State</label><input type="text" value={state} onChange={(e) => setState(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Lead Contact Person</label><input type="text" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} className={inputCls} /></div>
          <div><label className={labelCls}>Official Designation</label><input type="text" value={designation} onChange={(e) => setDesignation(e.target.value)} className={inputCls} /></div>
        </div>
        <div>
          <label className={labelCls}>Recruiter Email (Read-only)</label>
          <input type="email" disabled value={user?.email || ''} className={`${inputCls} opacity-60`} />
        </div>
        <div>
          <label className={labelCls}>About Organization &amp; Culture</label>
          <textarea rows={4} value={aboutCompany} onChange={(e) => setAboutCompany(e.target.value)} className={inputCls} />
        </div>
        <div className="pt-3 border-t border-[#DCE3F5] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#3154B8] hover:bg-[#4268D5] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Updating...' : 'Save Profile'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
