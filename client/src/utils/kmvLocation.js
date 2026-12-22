export const KMV_VERIFIED_LOCATION = {
  institutionName: 'Kanya Maha Vidyalaya (Autonomous)',
  shortName: 'Kanya Maha Vidyalaya (KMV), Jalandhar',
  address: 'Vidyalaya Marg, Near Pathankot Chowk, Tanda Road, Jalandhar, Punjab 144004, India',
  pinCode: '144004',
  latitude: 31.350694,
  longitude: 75.591216,
  source: 'OpenStreetMap Way #293072016 (KMV College), cross-verified with Wikimapia #3219504 and kmvjalandhar.ac.in',
};

export function isLegacyWrongKmvCoords(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return true;
  return Math.abs(nLat - 31.325986) < 0.0005 && Math.abs(nLng - 75.576262) < 0.0005;
}

export function buildGoogleMapsDirectionsUrl({ latitude, longitude, label = '' }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`;
  }
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(label || KMV_VERIFIED_LOCATION.address)}`;
}

export function buildOpenStreetMapUrl({ latitude, longitude, zoom = 17 }) {
  const lat = Number(latitude);
  const lng = Number(longitude);
  const safeLat = Number.isFinite(lat) ? lat : KMV_VERIFIED_LOCATION.latitude;
  const safeLng = Number.isFinite(lng) ? lng : KMV_VERIFIED_LOCATION.longitude;
  return `https://www.openstreetmap.org/?mlat=${safeLat}&mlon=${safeLng}#map=${zoom}/${safeLat}/${safeLng}`;
}

// Known Indian placement hub coordinates for instant, rate-limit-safe recruiter marker plotting
const KNOWN_HUB_COORDS = [
  { match: /\b(kmv|kanya maha vidyalaya|tanda road|vidyalaya marg)\b/i, lat: KMV_VERIFIED_LOCATION.latitude, lng: KMV_VERIFIED_LOCATION.longitude, label: 'KMV Campus, Jalandhar' },
  { match: /\bjalandhar\b/i, lat: 31.326015, lng: 75.576183, label: 'Jalandhar, Punjab' },
  { match: /\bchandigarh\b/i, lat: 30.733315, lng: 76.779418, label: 'Chandigarh' },
  { match: /\bmohali|sahibzada ajit singh nagar|sas nagar\b/i, lat: 30.704649, lng: 76.717873, label: 'Mohali, Punjab' },
  { match: /\bpanchkula\b/i, lat: 30.694209, lng: 76.860565, label: 'Panchkula, Haryana' },
  { match: /\bludhiana\b/i, lat: 30.900965, lng: 75.857276, label: 'Ludhiana, Punjab' },
  { match: /\bamritsar\b/i, lat: 31.633979, lng: 74.872264, label: 'Amritsar, Punjab' },
  { match: /\bpatiala\b/i, lat: 30.339781, lng: 76.38688, label: 'Patiala, Punjab' },
  { match: /\bphagwara\b/i, lat: 31.22402, lng: 75.770798, label: 'Phagwara, Punjab' },
  { match: /\bhoshiarpur\b/i, lat: 31.514318, lng: 75.911483, label: 'Hoshiarpur, Punjab' },
  { match: /\bkapurthala\b/i, lat: 31.379953, lng: 75.380112, label: 'Kapurthala, Punjab' },
  { match: /\bbathinda\b/i, lat: 30.210994, lng: 74.945475, label: 'Bathinda, Punjab' },
  { match: /\bgurugram|gurgaon\b/i, lat: 28.459497, lng: 77.026638, label: 'Gurugram, Haryana' },
  { match: /\bnoida\b/i, lat: 28.535516, lng: 77.391026, label: 'Noida, Uttar Pradesh' },
  { match: /\bnew delhi|delhi|ncr\b/i, lat: 28.613939, lng: 77.209021, label: 'New Delhi' },
  { match: /\bfaridabad\b/i, lat: 28.408912, lng: 77.317789, label: 'Faridabad, Haryana' },
  { match: /\bbengaluru|bangalore\b/i, lat: 12.971599, lng: 77.594563, label: 'Bengaluru, Karnataka' },
  { match: /\bhyderabad\b/i, lat: 17.385044, lng: 78.486671, label: 'Hyderabad, Telangana' },
  { match: /\bpune\b/i, lat: 18.52043, lng: 73.856744, label: 'Pune, Maharashtra' },
  { match: /\bmumbai|navi mumbai|thane\b/i, lat: 19.075984, lng: 72.877656, label: 'Mumbai, Maharashtra' },
  { match: /\bchennai\b/i, lat: 13.08268, lng: 80.270718, label: 'Chennai, Tamil Nadu' },
  { match: /\bkolkata\b/i, lat: 22.572646, lng: 88.363895, label: 'Kolkata, West Bengal' },
  { match: /\bahmedabad\b/i, lat: 23.022505, lng: 72.571362, label: 'Ahmedabad, Gujarat' },
  { match: /\bjaipur\b/i, lat: 26.912434, lng: 75.787271, label: 'Jaipur, Rajasthan' },
  { match: /\bindore\b/i, lat: 22.719569, lng: 75.857726, label: 'Indore, Madhya Pradesh' },
  { match: /\bkochi|cochin\b/i, lat: 9.931233, lng: 76.267304, label: 'Kochi, Kerala' },
  { match: /\bthiruvananthapuram|trivandrum\b/i, lat: 8.524139, lng: 76.936638, label: 'Thiruvananthapuram, Kerala' },
  { match: /\bshimla\b/i, lat: 31.104815, lng: 77.173403, label: 'Shimla, Himachal Pradesh' },
  { match: /\bdehradun\b/i, lat: 30.316495, lng: 78.032192, label: 'Dehradun, Uttarakhand' },
  { match: /\blucknow\b/i, lat: 26.846694, lng: 80.946166, label: 'Lucknow, Uttar Pradesh' },
];

export function resolveRecruiterHubLocation(rawLocation) {
  const text = String(rawLocation || '').trim();
  if (!text) return null;
  if (/\b(remote|work from home|wfh|pan india|anywhere|virtual)\b/i.test(text)) {
    return null; // Skip non-geographic locations on map pins
  }
  const hit = KNOWN_HUB_COORDS.find((h) => h.match.test(text));
  if (!hit) return null;
  return {
    name: text,
    label: hit.label,
    latitude: hit.lat,
    longitude: hit.lng,
  };
}
