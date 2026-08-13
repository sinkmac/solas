/**
 * Solas cached regions — the 20 fixed Scottish points.
 *
 * The brief fixes this exact set of 20 regions. Every build fetches ONE
 * Global Spot call per region. No per-user coordinates — this list is the
 * entire fetch surface.
 *
 * Geomagnetic latitude is computed ONCE (a deterministic dipole transform
 * of geographic coords, see scripts/verify-logic.ts) and hardcoded here, per
 * the brief: "compute once, hardcode, do not recompute per build". The verify
 * script re-derives it and asserts the hardcoded values still match, so the
 * numbers are on record, not trusted from memory.
 *
 * Geomagnetic model: IGRF 2020 centered-dipole north pole at
 * 80.65N, 72.68W (the pole used in NOAA/omniweb dipole magnetic-latitude
 * transforms). maglat = asin( sin(glat)sin(plat) + cos(glat)cos(plat)cos(glon−plon) ).
 */

export interface Region {
	slug: string;
	name: string;
	lat: number; // geographic
	lon: number;
	/** geomagnetic latitude, degrees — hardcoded (computed once), verified by scripts/verify-logic.ts */
	magLat: number;
}

export const REGIONS: Region[] = [
	{ slug: 'thurso', name: 'Thurso', lat: 58.59, lon: -3.52, magLat: 60.72 },
	{ slug: 'wick', name: 'Wick', lat: 58.44, lon: -3.09, magLat: 60.51 },
	{ slug: 'inverness', name: 'Inverness', lat: 57.48, lon: -4.22, magLat: 59.78 },
	{ slug: 'fort-william', name: 'Fort William', lat: 56.82, lon: -5.11, magLat: 59.29 },
	{ slug: 'aviemore', name: 'Aviemore', lat: 57.2, lon: -3.83, magLat: 59.45 },
	{ slug: 'aberdeen', name: 'Aberdeen', lat: 57.15, lon: -2.09, magLat: 59.12 },
	{ slug: 'dundee', name: 'Dundee', lat: 56.47, lon: -2.97, magLat: 58.61 },
	{ slug: 'perth', name: 'Perth', lat: 56.4, lon: -3.43, magLat: 58.62 },
	{ slug: 'stirling', name: 'Stirling', lat: 56.12, lon: -3.94, magLat: 58.43 },
	{ slug: 'glasgow', name: 'Glasgow', lat: 55.86, lon: -4.25, magLat: 58.23 },
	{ slug: 'edinburgh', name: 'Edinburgh', lat: 55.95, lon: -3.19, magLat: 58.15 },
	{ slug: 'dumfries', name: 'Dumfries', lat: 55.07, lon: -3.61, magLat: 57.37 },
	{ slug: 'stranraer', name: 'Stranraer', lat: 54.9, lon: -5.03, magLat: 57.44 },
	{ slug: 'oban', name: 'Oban', lat: 56.42, lon: -5.47, magLat: 58.97 },
	{ slug: 'portree', name: 'Portree (Skye)', lat: 57.41, lon: -6.2, magLat: 60.03 },
	{ slug: 'stornoway', name: 'Stornoway', lat: 58.21, lon: -6.39, magLat: 60.82 },
	{ slug: 'lerwick', name: 'Lerwick (Shetland)', lat: 60.15, lon: -1.15, magLat: 61.81 },
	{ slug: 'kirkwall', name: 'Kirkwall (Orkney)', lat: 58.98, lon: -2.96, magLat: 61.0 },
	{ slug: 'ullapool', name: 'Ullapool', lat: 57.9, lon: -5.16, magLat: 60.33 },
	{ slug: 'campbeltown', name: 'Campbeltown', lat: 55.43, lon: -5.6, magLat: 58.04 }
];

/** The full list, in the brief's order. */
export const ALL_REGIONS: Region[] = REGIONS;

/**
 * Viewing window: 22:00–02:00 UK LOCAL time (the brief's "tonight's viewing
 * window"). The copy refers to this. NOAA/Met data is UTC, so the build
 * converts per season (see logic.ts). Stored here as a named constant so the
 * copy, the DST conversion and the acceptance test all reference one source.
 */
export const VIEWING_WINDOW = {
	startLocalH: 22,
	endLocalH: 26 // 02:00 the following day, in hours-from-local-midnight (24h clock wrap)
} as const;

/**
 * Fixed geomagnetic boundary table from NOAA SWPC's published Kp→geomagnetic
 * latitude relationship: 66° at Kp0, ~2°/level, 48° at Kp9.
 * boundary(geomag) = 66 − 2 × windowKp. Source in copy:
 * "NOAA SWPC geomagnetic latitude thresholds".
 */
export function kpThresholdBoundary(windowKp: number): number {
	return 66 - 2 * windowKp;
}