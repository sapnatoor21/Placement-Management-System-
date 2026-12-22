import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Navigation,
  Search,
  RotateCcw,
  ExternalLink,
  AlertCircle,
  Loader2,
  Building2,
  GraduationCap,
} from 'lucide-react';
import {
  KMV_VERIFIED_LOCATION,
  buildGoogleMapsDirectionsUrl,
  buildOpenStreetMapUrl,
  resolveRecruiterHubLocation,
} from '../../utils/kmvLocation';

function createPinIcon(variant = 'kmv', active = false) {
  const bg = variant === 'kmv' ? '#102B50' : variant === 'search' ? '#DC2626' : '#3154B8';
  const size = variant === 'kmv' || active ? 34 : 26;
  const ring = active ? 'box-shadow:0 0 0 4px rgba(49,84,184,0.28), 0 4px 12px rgba(16,43,80,0.35);' : 'box-shadow:0 3px 10px rgba(16,43,80,0.32);';
  const inner =
    variant === 'kmv'
      ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>'
      : variant === 'search'
        ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>'
        : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12h4"/><path d="M14 12h4"/><path d="M6 8h4"/><path d="M14 8h4"/></svg>';

  return L.divIcon({
    className: 'kmv-custom-leaflet-marker',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bg};border:2.5px solid #ffffff;display:flex;align-items:center;justify-content:center;${ring}">${inner}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function escapePopupHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const CampusMap = ({
  latitude = KMV_VERIFIED_LOCATION.latitude,
  longitude = KMV_VERIFIED_LOCATION.longitude,
  institutionName = KMV_VERIFIED_LOCATION.shortName,
  address = KMV_VERIFIED_LOCATION.address,
  recruiterLocations = [],
  heightClass = 'h-64',
  showSearch = true,
  showRecruiterChips = true,
  compact = false,
  className = '',
}) => {
  const safeLat = Number.isFinite(Number(latitude)) ? Number(latitude) : KMV_VERIFIED_LOCATION.latitude;
  const safeLng = Number.isFinite(Number(longitude)) ? Number(longitude) : KMV_VERIFIED_LOCATION.longitude;

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const tileLayerRef = useRef(null);

  const [tileError, setTileError] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [searchResult, setSearchResult] = useState(null);
  const [selected, setSelected] = useState({
    id: 'kmv',
    type: 'kmv',
    title: institutionName,
    subtitle: address,
    latitude: safeLat,
    longitude: safeLng,
  });

  // Sync primary KMV marker when props change (e.g. site settings loaded from backend)
  useEffect(() => {
    setSelected((curr) =>
      curr.id === 'kmv'
        ? { id: 'kmv', type: 'kmv', title: institutionName, subtitle: address, latitude: safeLat, longitude: safeLng }
        : curr
    );
  }, [institutionName, address, safeLat, safeLng]);

  const resolvedRecruiters = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const raw of recruiterLocations || []) {
      const name = typeof raw === 'string' ? raw : raw?.name || raw?.location || '';
      const hub = resolveRecruiterHubLocation(name);
      if (!hub) continue;
      // Avoid stacking a duplicate pin directly on top of KMV campus if text matches KMV
      const key = `${hub.latitude.toFixed(3)},${hub.longitude.toFixed(3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `hub-${key}`,
        type: 'recruiter',
        title: typeof raw === 'object' && raw?.company ? `${raw.company} — ${hub.label}` : hub.label,
        subtitle: `Placement drive location: ${name}`,
        latitude: hub.latitude,
        longitude: hub.longitude,
        rawName: name,
      });
    }
    return out;
  }, [recruiterLocations]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return undefined;

    const map = L.map(mapContainerRef.current, {
      center: [safeLat, safeLng],
      zoom: compact ? 15 : 16,
      scrollWheelZoom: !compact,
      zoomControl: true,
    });

    const attachTiles = () => {
      if (tileLayerRef.current) {
        map.removeLayer(tileLayerRef.current);
      }
      setTileError(false);
      let failedCount = 0;
      const layer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
        maxZoom: 19,
        crossOrigin: true,
      });
      layer.on('tileerror', () => {
        failedCount += 1;
        if (failedCount >= 3) setTileError(true);
      });
      layer.on('tileload', () => {
        setTileError(false);
      });
      layer.addTo(map);
      tileLayerRef.current = layer;
    };

    attachTiles();
    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(() => {
          map.invalidateSize({ animate: false });
        })
      : null;
    if (ro && mapContainerRef.current) ro.observe(mapContainerRef.current);

    setTimeout(() => map.invalidateSize({ animate: false }), 150);

    return () => {
      ro?.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      tileLayerRef.current = null;
    };
    // Intentionally initialize once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-render markers whenever KMV coords, recruiter hubs, search pin, or selection changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const kmvDirUrl = buildGoogleMapsDirectionsUrl({ latitude: safeLat, longitude: safeLng, label: `${institutionName}, ${address}` });
    const kmvMarker = L.marker([safeLat, safeLng], {
      icon: createPinIcon('kmv', selected.id === 'kmv'),
      zIndexOffset: 500,
    });
    kmvMarker.bindPopup(
      `<div style="font-family:inherit;min-width:190px;max-width:240px;">
        <div style="font-weight:700;color:#102B50;font-size:13px;margin-bottom:4px;">${escapePopupHtml(institutionName)}</div>
        <div style="color:#475569;font-size:11px;line-height:1.4;margin-bottom:6px;">${escapePopupHtml(address)}</div>
        <div style="color:#64748b;font-size:10px;margin-bottom:8px;">${safeLat.toFixed(6)}, ${safeLng.toFixed(6)}</div>
        <a href="${kmvDirUrl}" target="_blank" rel="noreferrer" style="display:inline-block;background:#102B50;color:#ffffff;font-size:11px;font-weight:600;padding:5px 10px;border-radius:6px;text-decoration:none;">Get Directions</a>
      </div>`
    );
    kmvMarker.on('click', () => {
      setSelected({ id: 'kmv', type: 'kmv', title: institutionName, subtitle: address, latitude: safeLat, longitude: safeLng });
    });
    kmvMarker.addTo(layer);

    for (const hub of resolvedRecruiters) {
      const hubDirUrl = buildGoogleMapsDirectionsUrl({ latitude: hub.latitude, longitude: hub.longitude, label: hub.title });
      const marker = L.marker([hub.latitude, hub.longitude], {
        icon: createPinIcon('recruiter', selected.id === hub.id),
      });
      marker.bindPopup(
        `<div style="font-family:inherit;min-width:170px;max-width:220px;">
          <div style="font-weight:700;color:#102B50;font-size:12px;margin-bottom:3px;">${escapePopupHtml(hub.title)}</div>
          <div style="color:#475569;font-size:11px;margin-bottom:6px;">${escapePopupHtml(hub.subtitle)}</div>
          <a href="${hubDirUrl}" target="_blank" rel="noreferrer" style="display:inline-block;background:#3154B8;color:#ffffff;font-size:11px;font-weight:600;padding:4px 9px;border-radius:6px;text-decoration:none;">Directions</a>
        </div>`
      );
      marker.on('click', () => setSelected(hub));
      marker.addTo(layer);
    }

    if (searchResult) {
      const sDirUrl = buildGoogleMapsDirectionsUrl({ latitude: searchResult.latitude, longitude: searchResult.longitude, label: searchResult.title });
      const sMarker = L.marker([searchResult.latitude, searchResult.longitude], {
        icon: createPinIcon('search', selected.id === searchResult.id),
        zIndexOffset: 400,
      });
      sMarker.bindPopup(
        `<div style="font-family:inherit;min-width:180px;max-width:230px;">
          <div style="font-weight:700;color:#991B1B;font-size:12px;margin-bottom:3px;">${escapePopupHtml(searchResult.title)}</div>
          <div style="color:#475569;font-size:11px;line-height:1.4;margin-bottom:6px;">${escapePopupHtml(searchResult.subtitle)}</div>
          <a href="${sDirUrl}" target="_blank" rel="noreferrer" style="display:inline-block;background:#DC2626;color:#ffffff;font-size:11px;font-weight:600;padding:4px 9px;border-radius:6px;text-decoration:none;">Directions</a>
        </div>`
      );
      sMarker.on('click', () => setSelected(searchResult));
      sMarker.addTo(layer);
    }
  }, [safeLat, safeLng, institutionName, address, resolvedRecruiters, searchResult, selected.id]);

  // Smoothly pan when user selects a different target
  const focusLocation = (target, zoomLevel = 15) => {
    setSelected(target);
    const map = mapRef.current;
    if (map && Number.isFinite(target.latitude) && Number.isFinite(target.longitude)) {
      map.flyTo([target.latitude, target.longitude], zoomLevel, { duration: 0.65 });
    }
  };

  // Re-center on KMV whenever coordinates prop changes
  useEffect(() => {
    const map = mapRef.current;
    if (map && selected.id === 'kmv') {
      map.setView([safeLat, safeLng], compact ? 15 : 16, { animate: false });
    }
  }, [safeLat, safeLng, compact, selected.id]);

  const handleRetryTiles = () => {
    if (!mapRef.current || !tileLayerRef.current) return;
    setTileError(false);
    tileLayerRef.current.redraw();
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchError('');

    // 1. Check local KMV campus & recruiter locations first (instant, zero external API load)
    const lower = q.toLowerCase();
    if (lower.includes('kmv') || lower.includes('kanya maha') || lower.includes('tanda') || lower.includes('144004')) {
      setSearchResult(null);
      focusLocation(
        { id: 'kmv', type: 'kmv', title: institutionName, subtitle: address, latitude: safeLat, longitude: safeLng },
        16
      );
      return;
    }

    const matchedHub = resolvedRecruiters.find(
      (h) => h.title.toLowerCase().includes(lower) || h.rawName.toLowerCase().includes(lower)
    );
    if (matchedHub) {
      setSearchResult(null);
      focusLocation(matchedHub, 12);
      return;
    }

    const quickHub = resolveRecruiterHubLocation(q);
    if (quickHub) {
      const pin = {
        id: 'search-pin',
        type: 'search',
        title: quickHub.label,
        subtitle: `Matched city hub for "${q}"`,
        latitude: quickHub.latitude,
        longitude: quickHub.longitude,
      };
      setSearchResult(pin);
      focusLocation(pin, 12);
      return;
    }

    // 2. Fallback: single user-initiated OpenStreetMap Nominatim lookup (no API key required)
    setSearching(true);
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Geocoding returned HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) {
        setSearchError(`No location found for "${q}". Try a city or landmark in India.`);
        return;
      }
      const hit = data[0];
      const pin = {
        id: 'search-pin',
        type: 'search',
        title: String(hit.name || q),
        subtitle: String(hit.display_name || ''),
        latitude: Number(hit.lat),
        longitude: Number(hit.lon),
      };
      setSearchResult(pin);
      focusLocation(pin, 14);
    } catch {
      setSearchError('Location search service is temporarily unavailable. Use the city buttons or try again shortly.');
    } finally {
      setSearching(false);
    }
  };

  const directionsUrl = buildGoogleMapsDirectionsUrl({
    latitude: selected.latitude,
    longitude: selected.longitude,
    label: `${selected.title}, ${selected.subtitle}`,
  });
  const osmUrl = buildOpenStreetMapUrl({
    latitude: selected.latitude,
    longitude: selected.longitude,
    zoom: selected.id === 'kmv' ? 17 : 13,
  });

  return (
    <div className={`space-y-3 ${className}`}>
      {showSearch && (
        <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search KMV campus, Jalandhar, Chandigarh, Mohali, or any place..."
              aria-label="Search map location"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] py-2 pl-9 pr-3 text-xs text-[#20245B] outline-none focus:border-[#3154B8] focus:ring-2 focus:ring-[#3154B8]/10"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#102B50] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#193b6b] disabled:opacity-60"
          >
            {searching ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
            Search
          </button>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSearchError('');
              setSearchResult(null);
              focusLocation(
                { id: 'kmv', type: 'kmv', title: institutionName, subtitle: address, latitude: safeLat, longitude: safeLng },
                16
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F4F6FC]"
          >
            <RotateCcw size={13} /> KMV Campus
          </button>
        </form>
      )}

      {searchError && (
        <p className="flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
          <AlertCircle size={13} className="shrink-0" /> {searchError}
        </p>
      )}

      <div className="relative overflow-hidden rounded-xl border border-[#DCE3F5] bg-slate-100">
        <div ref={mapContainerRef} className={`w-full ${heightClass} z-0`} aria-label={`Interactive map centered on ${selected.title}`} />
        {tileError && (
          <div className="absolute inset-x-3 bottom-3 z-[400] flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50/95 px-3 py-2 text-[11px] text-amber-950 shadow">
            <span className="flex items-center gap-1.5">
              <AlertCircle size={13} className="shrink-0" /> Map tiles had trouble loading from OpenStreetMap.
            </span>
            <button type="button" onClick={handleRetryTiles} className="font-bold underline hover:text-amber-900">
              Retry
            </button>
          </div>
        )}
      </div>

      {showRecruiterChips && resolvedRecruiters.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() =>
              focusLocation(
                { id: 'kmv', type: 'kmv', title: institutionName, subtitle: address, latitude: safeLat, longitude: safeLng },
                16
              )
            }
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              selected.id === 'kmv'
                ? 'bg-[#102B50] text-white'
                : 'border border-[#DCE3F5] bg-white text-[#102B50] hover:bg-[#F4F6FC]'
            }`}
          >
            <GraduationCap size={12} /> KMV Campus
          </button>
          {resolvedRecruiters.map((hub) => (
            <button
              key={hub.id}
              type="button"
              onClick={() => focusLocation(hub, 12)}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                selected.id === hub.id
                  ? 'bg-[#3154B8] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#20245B] hover:bg-[#F4F6FC]'
              }`}
            >
              <Building2 size={12} /> {hub.title}
            </button>
          ))}
        </div>
      )}

      <div className={`flex flex-wrap items-center justify-between gap-2 text-xs ${compact ? 'text-blue-100' : 'rounded-xl border border-[#EDF0F7] bg-[#F8FAFF] px-3.5 py-2.5 text-[#475569]'}`}>
        <div className="flex min-w-0 items-start gap-2">
          <MapPin size={14} className={`mt-0.5 shrink-0 ${compact ? 'text-blue-200' : 'text-[#3154B8]'}`} />
          <div className="min-w-0">
            <p className={`truncate font-bold ${compact ? 'text-white' : 'text-[#102B50]'}`}>{selected.title}</p>
            <p className={`text-[11px] tabular-nums ${compact ? 'text-blue-200/90' : 'text-[#66739A]'}`}>
              {selected.latitude.toFixed(6)}, {selected.longitude.toFixed(6)} · OpenStreetMap (No API key)
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
              compact
                ? 'bg-white/15 text-white hover:bg-white/25'
                : 'bg-[#3154B8] text-white hover:bg-[#25469e]'
            }`}
          >
            <Navigation size={12} /> Directions <ExternalLink size={11} />
          </a>
          <a
            href={osmUrl}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex items-center gap-1 text-[11px] font-semibold transition ${
              compact ? 'text-blue-200 hover:text-white' : 'text-[#3154B8] hover:underline'
            }`}
          >
            OpenStreetMap <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </div>
  );
};
