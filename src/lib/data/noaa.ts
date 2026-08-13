/**
 * NOAA SWPC data layer — Phase 0.1 endpoints verified live 13 Aug 2026.
 *
 * Fact 1 / Fact 2 source endpoints:
 *   - 1-minute estimated Kp (current + history):
 *     https://services.swpc.noaa.gov/json/planetary_k_index_1m.json
 *   - 3-day Kp forecast (observed + predicted):
 *     https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json
 *
 * Auth: none (public NOAA SWPC).
 */

export const NOAA = {
	planetaryK1m: 'https://services.swpc.noaa.gov/json/planetary_k_index_1m.json',
	forecast: 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json'
} as const;

export interface KpReading {
	time_tag: string;
	estimated_kp?: number; // 1-min series
	kp?: number; // 3-hourly series
	observed?: string;
	noaa_scale?: string | null;
}

/** Latest estimated Kp from the 1-minute series. */
export function parseCurrentKp(data: KpReading[]): number | null {
	const latest = data[data.length - 1];
	if (!latest) return null;
	const v = latest.estimated_kp ?? latest.kp;
	return typeof v === 'number' ? v : null;
}

/**
 * Duration-at-level: rolling 8-hour history — how long has Kp been at or
 * above the current level? The 1-min series is ~358 entries (~6h). We count
 * trailing entries at/above the current reading's band, capped at 8h.
 */
export function durationAtLevel1m(series: KpReading[], current: number): number {
	let durations = 0;
	const band = (k: number) => (k < 1.67 ? 0 : Math.min(Math.trunc(k), 9));
	const curBand = band(current);
	for (let i = series.length - 1; i >= 0; i--) {
		const v = series[i].estimated_kp ?? series[i].kp;
		if (typeof v !== 'number') break;
		if (band(v) >= curBand) durations += 1; // 1 minute per entry
		else break;
	}
	return Math.min(durations, 480); // cap at 8h = 480 min
}

export interface ForecastEntry {
	time_tag: string;
	kp: number;
	observed: boolean;
	noaa_scale: string | null;
}

export function parseForecast(data: KpReading[]): ForecastEntry[] {
	return data.map((d) => ({
		time_tag: d.time_tag,
		kp: d.kp ?? 0,
		observed: d.observed === 'observed',
		noaa_scale: d.noaa_scale ?? null
	}));
}

/**
 * The viewing-window forecast Kp: the MOST ACTIVE 3-hour slot inside the
 * local window (per the line-by-line CR: this is max, not "worst-case" —
 * the viewer's question is whether the threshold clears at ANY point,
 * and quiet slots must not hide a clear slot). Slot selection converts the
 * UK-local window to UTC per season (see dst.ts).
 */
export function windowForecastKp(predicted: ForecastEntry[], inWindow: (ts: string) => boolean): number | null {
	const inWindowSlots = predicted.filter((e) => !e.observed && inWindow(e.time_tag));
	if (inWindowSlots.length === 0) return null;
	return Math.max(...inWindowSlots.map((e) => e.kp));
}

/** Fetch wrapper — used by the build; throws on non-200 so the build fails loudly. */
export async function fetchNoaaKpAll(): Promise<{
	series1m: KpReading[];
	forecast: ForecastEntry[];
	buildUtc: string;
}> {
	const [oneMinRes, fcRes] = await Promise.all([
		fetch(NOAA.planetaryK1m, { cache: 'no-store' }),
		fetch(NOAA.forecast, { cache: 'no-store' })
	]);
	if (!oneMinRes.ok) throw new Error(`NOAA 1m Kp ${oneMinRes.status}`);
	if (!fcRes.ok) throw new Error(`NOAA forecast ${fcRes.status}`);
	const series1m = (await oneMinRes.json()) as KpReading[];
	const fc = (await fcRes.json()) as KpReading[];
	return {
		series1m,
		forecast: parseForecast(fc),
		buildUtc: new Date().toISOString()
	};
}