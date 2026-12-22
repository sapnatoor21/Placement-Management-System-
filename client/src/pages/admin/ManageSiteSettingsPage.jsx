import React, { useEffect, useState } from 'react';
import { Save, RefreshCw, MapPin, Phone, Mail, Globe, LocateFixed } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { CampusMap } from '../../components/common/CampusMap';
import { KMV_VERIFIED_LOCATION } from '../../utils/kmvLocation';

const defaults = {
  institutionName: KMV_VERIFIED_LOCATION.institutionName,
  address: KMV_VERIFIED_LOCATION.address,
  phonePrimary: '+91 181 2296605',
  phoneSecondary: '+91 181 2296606',
  email: 'placement@kmv.ac.in',
  latitude: KMV_VERIFIED_LOCATION.latitude,
  longitude: KMV_VERIFIED_LOCATION.longitude,
  officialWebsite: 'https://www.kmvjalandhar.ac.in/',
  placementGallery: 'https://www.kmvjalandhar.ac.in/photo_galleries/placement-cell/',
};

export default function ManageSiteSettingsPage() {
  const { showToast } = useAuth();
  const [form, setForm] = useState(defaults);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setForm({ ...defaults, ...(await api.admin.getSiteSettings()) });
    } catch (e) {
      showToast(e.message || 'Unable to load website settings.', 'error');
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (e) => setForm((current) => ({ ...current, [e.target.name]: e.target.value }));
  const applyVerifiedCampus = () => {
    setForm((current) => ({
      ...current,
      address: KMV_VERIFIED_LOCATION.address,
      latitude: KMV_VERIFIED_LOCATION.latitude,
      longitude: KMV_VERIFIED_LOCATION.longitude,
    }));
    showToast('Loaded verified KMV campus coordinates. Click Save to persist.', 'info');
  };
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.admin.updateSiteSettings({
        ...form,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      setForm({ ...defaults, ...(r.settings || {}) });
      showToast(r.message || 'Website settings saved.', 'success');
    } catch (error) {
      showToast(error.message || 'Unable to save website settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const field = (name, label, icon = null, type = 'text') => (
    <label className="block text-xs font-semibold text-[#16345C]">
      {label}
      <span className="mt-1 flex items-center gap-2 rounded-xl border border-[#DCE8F7] bg-white px-3">
        {icon}
        <input
          name={name}
          type={type}
          step={type === 'number' ? 'any' : undefined}
          value={form[name] ?? ''}
          onChange={update}
          className="min-w-0 w-full border-0 bg-transparent px-0 py-3 text-sm outline-none"
        />
      </span>
    </label>
  );

  return (
    <form onSubmit={save} className="space-y-5 rounded-2xl border border-[#DCE8F7] bg-white p-5 sm:p-7">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0D6EFD]">Public Website</p>
          <h2 className="mt-1 text-xl font-bold text-[#16345C]">Footer &amp; Contact Settings</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B85A8]">
            Update the public website contact details and campus map coordinates from one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={applyVerifiedCampus}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DCE8F7] px-3 py-2 text-xs font-semibold text-[#102B50] hover:bg-[#F3F7FC]"
          >
            <LocateFixed size={14} /> Use Verified KMV Campus
          </button>
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-lg border border-[#DCE8F7] px-3 py-2 text-sm font-semibold text-[#2563EB]"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </div>
      {loading ? (
        <p className="py-8 text-center text-sm text-slate-500">Loading settings…</p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            {field('institutionName', 'Institution name', <Globe size={15} />)}
            {field('email', 'Placement email', <Mail size={15} />, 'email')}
            {field('phonePrimary', 'Primary phone', <Phone size={15} />)}
            {field('phoneSecondary', 'Secondary phone', <Phone size={15} />)}
            <div className="sm:col-span-2">{field('address', 'Campus address', <MapPin size={15} />)}</div>
            {field('latitude', 'Map latitude', null, 'number')}
            {field('longitude', 'Map longitude', null, 'number')}
            <div className="sm:col-span-2">{field('officialWebsite', 'Official KMV website URL', <Globe size={15} />)}</div>
            <div className="sm:col-span-2">{field('placementGallery', 'Official Placement Cell gallery URL', <Globe size={15} />)}</div>
          </div>
          <div className="space-y-2 rounded-xl border border-[#DCE8F7] bg-[#F8FAFF] p-4">
            <p className="text-xs font-bold text-[#16345C]">Live Map Preview (Leaflet + OpenStreetMap)</p>
            <p className="text-[11px] text-[#6B85A8]">Source: {KMV_VERIFIED_LOCATION.source}</p>
            <CampusMap
              latitude={Number(form.latitude) || KMV_VERIFIED_LOCATION.latitude}
              longitude={Number(form.longitude) || KMV_VERIFIED_LOCATION.longitude}
              institutionName={form.institutionName || KMV_VERIFIED_LOCATION.institutionName}
              address={form.address || KMV_VERIFIED_LOCATION.address}
              heightClass="h-60"
              showSearch={false}
              showRecruiterChips={false}
            />
          </div>
          <div className="flex justify-end">
            <button
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#102B50] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              <Save size={16} />
              {saving ? 'Saving…' : 'Save Website Settings'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}
