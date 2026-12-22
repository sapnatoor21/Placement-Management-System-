import React, { useEffect, useState } from 'react';
import { GraduationCap, Mail, Phone, MapPin, ArrowUpRight, Navigation } from 'lucide-react';
import { api } from '../../services/api';
import { CampusMap } from '../common/CampusMap';
import { KMV_VERIFIED_LOCATION, buildGoogleMapsDirectionsUrl } from '../../utils/kmvLocation';

export const Footer = ({ onNavigate }) => {
  const [settings, setSettings] = useState({
    institutionName: KMV_VERIFIED_LOCATION.institutionName,
    address: KMV_VERIFIED_LOCATION.address,
    phonePrimary: '+91 181 2296605',
    phoneSecondary: '+91 181 2296606',
    email: 'placement@kmv.ac.in',
    latitude: KMV_VERIFIED_LOCATION.latitude,
    longitude: KMV_VERIFIED_LOCATION.longitude,
  });
  useEffect(() => {
    let active = true;
    api.public
      .getSiteSettings()
      .then((value) => {
        if (active && value) setSettings((current) => ({ ...current, ...value }));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const address = settings.address || KMV_VERIFIED_LOCATION.address;
  const primaryPhone = String(settings.phonePrimary || '+91 181 2296605');
  const secondaryPhone = String(settings.phoneSecondary || '');
  const contactEmail = String(settings.email || 'placement@kmv.ac.in');
  const institutionName = String(settings.institutionName || KMV_VERIFIED_LOCATION.institutionName);
  const latitude = Number(settings.latitude || KMV_VERIFIED_LOCATION.latitude);
  const longitude = Number(settings.longitude || KMV_VERIFIED_LOCATION.longitude);
  const directionsUrl = buildGoogleMapsDirectionsUrl({
    latitude,
    longitude,
    label: `${institutionName}, ${address}`,
  });

  return <footer className="border-t border-[#1D3D67] bg-[#102B50] pt-12 pb-7 text-white">
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="grid gap-9 border-b border-white/10 pb-10 lg:grid-cols-[1.25fr_.75fr_.9fr_1.1fr]">
        <div><div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#102B50]"><GraduationCap size={24}/></span><div><h2 className="font-extrabold tracking-wide">KANYA MAHA VIDYALAYA</h2><p className="mt-1 text-xs text-blue-200">Autonomous Heritage College · Estd. 1886</p></div></div><p className="mt-5 max-w-md text-sm leading-7 text-blue-100/80">The Training & Placement Cell supports students through career counselling, employability development, internships and campus recruitment activities.</p><div className="mt-4 flex flex-wrap gap-2 text-[11px]"><span className="rounded-lg border border-white/15 px-3 py-1.5 text-blue-100">UGC Heritage Status</span><span className="rounded-lg border border-white/15 px-3 py-1.5 text-blue-100">DBT Star Status</span><span className="rounded-lg border border-white/15 px-3 py-1.5 text-blue-100">NAAC Accredited</span></div></div>
        <div><h3 className="text-xs font-bold uppercase tracking-wider text-blue-200">Explore KMV</h3><ul className="mt-4 space-y-3 text-sm text-blue-100/85"><li><button onClick={() => onNavigate('home')} className="hover:text-white">Home</button></li><li><button onClick={() => onNavigate('about')} className="hover:text-white">About KMV</button></li><li><button onClick={() => onNavigate('stories')} className="hover:text-white">Success Stories</button></li><li><button onClick={() => onNavigate('notices')} className="hover:text-white">Latest Notices</button></li><li><button onClick={() => onNavigate('contact')} className="hover:text-white">Contact</button></li></ul></div>
        <div><h3 className="text-xs font-bold uppercase tracking-wider text-blue-200">Career Preparation</h3><ul className="mt-4 space-y-3 text-sm text-blue-100/85"><li><button onClick={() => onNavigate('career-prep')} className="hover:text-white">Aptitude Preparation</button></li><li><button onClick={() => onNavigate('career-prep')} className="hover:text-white">Technical Question Bank</button></li><li><button onClick={() => onNavigate('career-prep')} className="hover:text-white">Group Discussion Tips</button></li><li><button onClick={() => onNavigate('resources')} className="hover:text-white">Resume & Interview Resources</button></li></ul><div className="mt-6 space-y-3 text-sm text-blue-100/85"><a className="flex items-start gap-2 hover:text-white" href={directionsUrl} target="_blank" rel="noreferrer"><Navigation size={15} className="mt-0.5 shrink-0"/>Get Directions <ArrowUpRight size={13}/></a><a className="flex items-center gap-2 hover:text-white" href={`tel:${primaryPhone.replace(/[^+\d]/g, '')}`}><Phone size={15}/>{primaryPhone}{secondaryPhone ? ` / ${secondaryPhone}` : ''}</a><a className="flex items-center gap-2 break-all hover:text-white" href={`mailto:${contactEmail}`}><Mail size={15}/>{contactEmail}</a></div></div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-blue-200">Placement Cell Location</h3>
          <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-blue-100/85"><MapPin size={16} className="mt-1 shrink-0"/>{address}</p>
          <CampusMap
            className="mt-3"
            latitude={latitude}
            longitude={longitude}
            institutionName={institutionName}
            address={address}
            heightClass="h-44"
            showSearch={false}
            showRecruiterChips={false}
            compact
          />
        </div>
      </div>
      <div className="flex flex-col gap-3 pt-6 text-xs text-blue-200/75 sm:flex-row sm:items-center sm:justify-between"><p>© {new Date().getFullYear()} Kanya Maha Vidyalaya (Autonomous). All Rights Reserved.</p><p>Placement Management System · An Integrated Platform for Campus Recruitment and Career Development</p></div>
    </div>
  </footer>;
};
