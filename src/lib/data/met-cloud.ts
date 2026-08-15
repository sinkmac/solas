/**
 * Met Office cloud-cover provider — CLEAN SEAM, honest unavailable default.
 *
 * Phase 0 finding (13 Aug 2026, three recorded sources): Met Office Global
 * Spot — the brief's named Fact 4 source — exposes NO cloud-cover field. The
 * 03 Aug live-verify report, biteforecast/lib/providers/met-office-forecast.ts
 * and met-office-snapshot.ts all confirm this. Global Spot returns
 * maxScreenAirTemp / windSpeed10m / screenRelativeHumidity / uvIndex but no
 * cloud parameter in any timestep.
 *
 * So Fact 4 (cloud) is rendered HONESTLY UNAVAILABLE — and this is a
 * DELIBERATE, dated deferral, not an open decision. DECISION (15 Aug 2026,
 * Solas + BiteForecast joint): stay cloudless while both properties are
 * pre-revenue. The Met Office Global Spot source has no cloud field, and the
 * commercial-cleared alternatives (Open-Meteo paid at $29/mo, or a new
 * source requiring fresh licence work) are not worth spending against revenue
 * that doesn't yet exist. The Kp-tie tautology fallback (ranking) staying
 * live is a feature of this state, not a bug. RE-OPEN ONLY WHEN: real
 * advertising revenue exists to weigh the spend against, AND the paid
 * commercial terms have been read directly from the primary source (the same
 * discipline applied to Global Spot). Until then, do not re-open this in a
 * future brief.
 *
 * This module is the single seam where a cloud source drops in — swap the
 * fetch inside fetchRegionalCloud and the rest of the site (logic, ranking,
 * render) needs no change. Candidate on re-open: Open-Meteo (JSON,
 * cloud_cover, paid/commercial) or a commercial-cleared source decided then.
 *
 *
 * Auth: apikey header — sourced at build from process.env.METOFFICE_DATAHUB_KEY
 * (never client-exposed, never printed).
 */

export interface CloudReading {
	/** mean % cloud cover across the viewing window, 0..100, or null if unavailable */
	percent: number | null;
	source: 'met-global-spot' | 'open-meteo' | 'unavailable';
	asOf: string; // ISO UTC
}

export const CLOUD_UNAVAILABLE: CloudReading = {
	percent: null,
	source: 'unavailable',
	asOf: new Date().toISOString()
};

const MET_OFFICE_BASE = 'https://data.hub.api.metoffice.gov.uk/sitespecific/v0/point/three-hourly';

/**
 * Fetch cloud cover for a region via Met Office Global Spot.
 * Returns { percent: null } because the product has no cloud field — kept as
 * a live, honest probe so the clamp (below) is real: if the API ever does
 * expose cloud, this picks it up; if it errors, we render unavailable, never
 * a fabricated number.
 */
export async function fetchRegionalCloud(
	slug: string,
	lat: number,
	lon: number,
	windowStartUtc: string,
	windowEndUtc: string
): Promise<CloudReading> {
	const apikey = process.env.METOFFICE_DATAHUB_KEY;
	if (!apikey) return CLOUD_UNAVAILABLE;

	try {
		const url = new URL(MET_OFFICE_BASE);
		url.searchParams.set('latitude', String(lat));
		url.searchParams.set('longitude', String(lon));
		url.searchParams.set('excludeParameterMetadata', 'true');
		url.searchParams.set('includeLocationName', 'true');

		const res = await fetch(url, { headers: { apikey, accept: 'application/json' }, cache: 'no-store' });
		if (res.status === 429) return CLOUD_UNAVAILABLE; // throttled — honest unavailable
		if (!res.ok) return CLOUD_UNAVAILABLE;

		const body = (await res.json()) as {
			features?: Array<{ properties?: { timeSeries?: Array<{ time: string; [k: string]: unknown }> } }>;
		};
		const series = body.features?.[0]?.properties?.timeSeries ?? [];

		// Look for ANY cloud-cover parameter across the window's entries.
		const windowStart = new Date(windowStartUtc).getTime();
		const windowEnd = new Date(windowEndUtc).getTime();
		const cloudVals: number[] = [];
		for (const entry of series) {
			const t = new Date(entry.time).getTime();
			if (t < windowStart || t > windowEnd) continue;
			const data = (entry.data ?? entry) as Record<string, unknown>;
			for (const [k, v] of Object.entries(data)) {
				if (/cloud|totalCloud|cloudCover/i.test(k) && typeof v === 'number' && Number.isFinite(v)) {
					cloudVals.push(v);
				}
			}
		}

		if (cloudVals.length === 0) return CLOUD_UNAVAILABLE; // no cloud field — the honest state
		const mean = cloudVals.reduce((a, b) => a + b, 0) / cloudVals.length;
		return { percent: Math.max(0, Math.min(100, mean)), source: 'met-global-spot', asOf: new Date().toISOString() };
	} catch {
		return CLOUD_UNAVAILABLE;
	}
}