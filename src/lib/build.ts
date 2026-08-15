/**
 * Solas build-time orchestrator — runs inside the prerender (+page.server.ts).
 *
 * Runs ONCE per Netlify build. Fetches NOAA (current Kp + 3-day forecast),
 * computes the DST-converted viewing window, fetches cloud per region, and
 * builds the per-region four-fact state + the ranked comparison. All of it is
 * baked into the static output at build time.
 *
 * Cloud economics: the brief's source (Global Spot) has NO cloud field, and
 * the cloud decision is a DELIBERATE dated deferral (15 Aug 2026, joint
 * Solas + BiteForecast): stay cloudless while pre-revenue. Do not re-open
 * until real ad revenue exists AND the paid/commercial terms of a candidate
 * source are read directly. So the orchestrator stays in CLOUD_SOURCE
 * 'unavailable' mode, making ZERO Met calls — we will not burn 20 live calls
 * per build to rediscover a field the source does not have. When (or if)
 * re-opened, set CLOUD_SOURCE=open-meteo|met-atmospheric and the seam
 * produces values.
 */

import { REGIONS } from './data/regions.ts';
import { fetchNoaaKpAll } from './data/noaa.ts';
import { durationAtLevel1m } from './data/noaa.ts';
import { CLOUD_UNAVAILABLE, type CloudReading } from './data/met-cloud.ts';
import { londonUtcOffsetMs } from './dst.ts';
import { buildRegionState, buildRanking, type RegionState, type RankedEntry } from './logic.ts';

export interface SolasBuild {
	buildUtc: string;
	window: { startUtc: string; endUtc: string; startLocalLabel: string };
	currentKp: number | null;
	durationAtLevelMin: number | null;
	forecastWindowKp: number | null;
	cloudMode: cloudMode;
	regions: RegionState[];
	ranking: RankedEntry[];
	noStrong: boolean;
	noTieTautology: boolean;
	fourFactsAlways: true;
	attribution: string[];
	machol: { line: string; source: string; checkDate: string };
}

export type cloudMode = 'unavailable' | 'open-meteo' | 'met-atmospheric' | 'met-global-spot';

/**
 * Compute the local viewing window (22:00–02:00 UK) expressed in UTC,
 * DST-converted using the real Europe/London offset at the build date.
 */
function computeWindowUtc(buildDate: Date): { start: Date; end: Date } {
	const offsetMs = londonUtcOffsetMs(buildDate);
	const startLocal = new Date(Date.UTC(buildDate.getUTCFullYear(), buildDate.getUTCMonth(), buildDate.getUTCDate(), 22, 0, 0));
	const start = new Date(startLocal.getTime() - offsetMs);
	const end = new Date(start.getTime() + 4 * 3600 * 1000); // 4h window
	return { start, end };
}

/**
 * Build the full site state. `buildDate` injected for testability.
 */
export async function buildSolas(buildDate: Date = new Date()): Promise<SolasBuild> {
	const { series1m, forecast, buildUtc } = await fetchNoaaKpAll();

	const currentKp = series1m.length ? series1m[series1m.length - 1].estimated_kp ?? null : null;
	const durationAtLevelMin = currentKp === null ? null : durationAtLevel1m(series1m, currentKp);

	// DST-converted local viewing window in UTC.
	const { start, end } = computeWindowUtc(buildDate);
	const startLocalLabel = '22:00–02:00 UK local';

	// Forecast Kp for the window: the most active predicted 3-hour slot whose
	// UTC falls inside the local window (plus a 3h lookback margin so a slot
	// that straddles the local 22:00 start counts). `forecast` is already
	// parsed ForecastEntry[] by fetchNoaaKpAll.
	const predictedFc = forecast.filter((e) => !e.observed);
	const inWindow = (ts: string) => {
		const t = new Date(ts).getTime();
		return t >= start.getTime() - 3 * 3600 * 1000 && t <= end.getTime();
	};
	const forecastWindowKp = predictedFc.length ? Math.max(...predictedFc.filter((e) => inWindow(e.time_tag)).map((e) => e.kp)) : null;

	// Cloud mode from env; default unavailable (see header).
	const mode: cloudMode = (process.env.CLOUD_SOURCE as cloudMode) ?? 'unavailable';
	const cloudReadings = await fetchCloudsForRegions(mode, start, end);

	const regions: RegionState[] = REGIONS.map((region, i) =>
		buildRegionState(region, currentKp, durationAtLevelMin, forecastWindowKp, start, end, cloudReadings[i]?.percent ?? null)
	);

	const { ranking, noStrong, noTieTautology } = buildRanking(regions, start, end);

	const macholLine = 'Under these conditions, aurora has been visible at this latitude roughly four times in five — clear skies and darkness permitting.';
	const checkDate = buildDate.toISOString().slice(0, 10);

	return {
		buildUtc,
		window: { startUtc: start.toISOString(), endUtc: end.toISOString(), startLocalLabel },
		currentKp,
		durationAtLevelMin,
		forecastWindowKp,
		cloudMode: mode,
		regions,
		ranking,
		noStrong,
		noTieTautology,
		fourFactsAlways: true,
		attribution: ['Data from NOAA Space Weather Prediction Center', 'Powered by Met Office data'],
		machol: { line: macholLine, source: 'Machol et al. (2012)', checkDate }
	};
}

async function fetchCloudsForRegions(mode: cloudMode, start: Date, end: Date): Promise<(CloudReading | null)[]> {
	if (mode === 'unavailable') {
		// Zero Met calls (see header). Honest unavailable, no budget burn.
		const u: CloudReading = { percent: null, source: 'unavailable', asOf: new Date().toISOString() };
		return REGIONS.map(() => u);
	}
	// Seam for a ratified source. Global Spot has no cloud field (still a
	// possible probe), Open-Meteo / Atmospheric drop in here. Deliberately
	// NOT wired live until the source is decided — see Phase 0 note.
	const { fetchRegionalCloud } = await import('./data/met-cloud');
	return await Promise.all(
		REGIONS.map((r) => fetchRegionalCloud(r.slug, r.lat, r.lon, start.toISOString(), end.toISOString()))
	);
}

// Keep CLOUD_UNAVAILABLE import referenced so the type surface is stable even
// though unavailable-mode short-circuits before producing one.
void CLOUD_UNAVAILABLE;