const KMV_VERIFIED_LOCATION = {
  institutionName: "Kanya Maha Vidyalaya (Autonomous)",
  shortName: "Kanya Maha Vidyalaya (KMV), Jalandhar",
  address: "Vidyalaya Marg, Near Pathankot Chowk, Tanda Road, Jalandhar, Punjab 144004, India",
  pinCode: "144004",
  latitude: 31.350694,
  longitude: 75.591216,
  source: "OpenStreetMap Way #293072016 (KMV College), cross-verified with Wikimapia #3219504 and kmvjalandhar.ac.in",
};

const LEGACY_WRONG_COORDS = [
  { lat: 31.325986, lng: 75.576262 },
  { lat: 31.3259857, lng: 75.5762619 },
];

function isLegacyWrongKmvCoords(lat, lng) {
  const nLat = Number(lat);
  const nLng = Number(lng);
  if (!Number.isFinite(nLat) || !Number.isFinite(nLng)) return true;
  return LEGACY_WRONG_COORDS.some(
    (c) => Math.abs(nLat - c.lat) < 0.0005 && Math.abs(nLng - c.lng) < 0.0005
  );
}

function normalizeSiteSettingsLocation(settings) {
  if (!settings) {
    return {
      institutionName: KMV_VERIFIED_LOCATION.institutionName,
      address: KMV_VERIFIED_LOCATION.address,
      phonePrimary: "+91 181 2296605",
      phoneSecondary: "+91 181 2296606",
      email: "placement@kmv.ac.in",
      latitude: KMV_VERIFIED_LOCATION.latitude,
      longitude: KMV_VERIFIED_LOCATION.longitude,
      officialWebsite: "https://www.kmvjalandhar.ac.in/",
      placementGallery: "https://www.kmvjalandhar.ac.in/photo_galleries/placement-cell/",
      locationSource: KMV_VERIFIED_LOCATION.source,
    };
  }
  const plain = typeof settings.toObject === "function" ? settings.toObject() : { ...settings };
  const hasWrongDefault = isLegacyWrongKmvCoords(plain.latitude, plain.longitude);
  const addr = String(plain.address || "").trim();
  const normalizedAddr =
    !addr || (hasWrongDefault && /^Vidyalaya Marg,\s*Jalandhar\s*-\s*144004/i.test(addr))
      ? KMV_VERIFIED_LOCATION.address
      : addr;
  return {
    ...plain,
    address: normalizedAddr,
    latitude: hasWrongDefault ? KMV_VERIFIED_LOCATION.latitude : Number(plain.latitude),
    longitude: hasWrongDefault ? KMV_VERIFIED_LOCATION.longitude : Number(plain.longitude),
    locationSource: hasWrongDefault ? KMV_VERIFIED_LOCATION.source : plain.locationSource || "Configured by Admin",
    legacyCoordsAutoCorrected: hasWrongDefault,
  };
}

module.exports = {
  KMV_VERIFIED_LOCATION,
  isLegacyWrongKmvCoords,
  normalizeSiteSettingsLocation,
};
