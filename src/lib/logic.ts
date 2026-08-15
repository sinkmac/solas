/**
 * Solas core logic — the four facts, ranked comparison, and copy state.
 *
 * The FOUR FACTS are never combined into a single predictive claim. Each is
 * computed and rendered separately, each labelled by its source. The ranked
 * comparison is structurally SECONDARY — it appears below the four-fact
 * readout, never as a headline.
 *
 * Floor gate (hard rule): a region only enters the ranking if it clears its
 * own darkness gate AND forecast Kp >= 3 at its geomagnetic latitude.
 * "No strong options tonight" is a valid shown state — never force a top-3.
 *
 * Ranking formula (as specified):
 *   score = (forecastKpScore × 0.6) + (cloudClearanceScore × 0.4)
 *   forecastKpScore = windowKp / 9
 *   cloudClearanceScore = (100 − cloud%) / 100
 */

import type { Region } from './data/regions.ts';
import { kpThresholdBoundary } from './data/regions.ts';
import { solarRegime, darkWindow, DARKNESS, type SolarRegime } from './ephemeris/solar.ts';
import { lunarState, type LunarState } from './ephemeris/lunar.ts';

// === Fact 2: geomagnetic latitude threshold clearance ===

export function regionClearsThreshold(region: Region, windowKp: number): boolean {
	return region.magLat >= kpThresholdBoundary(windowKp);
}

// === Fact 3: darkness ===

/**
 * Darkness regime required for the window. EDITORIAL call anchored to the
 * Kp5/G1 threshold: astronomical darkness below Kp5, nautical at Kp5+.
 * Label this as an editorial choice in copy — it is NOT a cited figure.
 */
export function requiredDarkness(windowKp: number): SolarRegime {
	return windowKp >= 5 ? 'nautical' : 'astronomical';
}

export interface Fact3 {
	regime: SolarRegime;
	label: string;
	darkForMin: number;
	startDark: Date | null;
	endDark: Date | null;
	darkEnough: boolean;
}

export function computeFact3(
	region: Region,
	windowKp: number,
	windowStartUtc: Date,
	windowEndUtc: Date
): Fact3 {
	const regime = requiredDarkness(windowKp);
	const win = darkWindow(windowStartUtc, windowEndUtc, region.lat, region.lon, regime);
	const darkEnough = win.darkFor >= 30; // at least 30 min dark in the window
	const label = regime === 'astronomical' ? 'astronomical darkness' : 'nautical twilight';
	return { regime, label, darkForMin: win.darkFor, startDark: win.startDark, endDark: win.endDark, darkEnough };
}

// === The four-fact state per region ===

export interface FourFacts {
	f1: {
		currentKp: number | null;
		durationAtLevelMin: number | null;
		windowKp: number | null;
		source: string;
	};
	f2: {
		magLat: number;
		boundary: number;
		cleared: boolean;
		source: string;
		machol: string;
	};
	f3: Fact3 & { moon: LunarState; moonClause: string; moonAltitudeAtWindow: number | null };
	f4: {
		percent: number | null;
		source: string;
		caveat: string;
	};
}

export interface RegionState {
	region: Region;
	facts: FourFacts;
	allPositive: boolean;
	recommendation: 'worth-checking' | 'not-tonight' | 'unavailable';
}

function moonAltitudeDuringWindow(
	region: Region,
	windowStartUtc: Date,
	windowEndUtc: Date
): number | null {
	// Sample the moon altitude at the window midpoint as a representative figure.
	const mid = new Date((windowStartUtc.getTime() + windowEndUtc.getTime()) / 2);
	return lunarState(mid, region.lat, region.lon).altitude;
}

/**
 * Build the four-fact state for one region.
 * windowStart/EndUtc are the LOCAL viewing window expressed in UTC (already
 * DST-converted). cloud is the CloudReading (may be unavailable).
 */
export function buildRegionState(
	region: Region,
	currentKp: number | null,
	durationAtLevelMin: number | null,
	windowKp: number | null,
	windowStartUtc: Date,
	windowEndUtc: Date,
	cloudPercent: number | null
): RegionState {
	const f2 = {
		magLat: region.magLat,
		boundary: kpThresholdBoundary(windowKp ?? 0),
		cleared: regionClearsThreshold(region, windowKp ?? 0),
		source: 'NOAA SWPC geomagnetic latitude thresholds',
		machol: 'Machol et al. (2012)' // source name, fully labelled at render with check-date
	};

	const f3 = computeFact3(region, windowKp ?? 0, windowStartUtc, windowEndUtc);
	const mid = new Date((windowStartUtc.getTime() + windowEndUtc.getTime()) / 2);
	const moon = lunarState(mid, region.lat, region.lon);
	const moonAlt = moonAltitudeDuringWindow(region, windowStartUtc, windowEndUtc);
	const moonClause = moonClauseText(moon, moonAlt);

	const f4 = {
		percent: cloudPercent,
		source: cloudPercent === null ? 'unavailable' : 'Met Office Global Spot (or ratified source)',
		caveat: 'Cloud forecasts get less reliable the further ahead they look — treat anything beyond 24 hours as a guide, not a guarantee'
	};

	const facts: FourFacts = {
		f1: {
			currentKp,
			durationAtLevelMin,
			windowKp,
			source: 'Data from NOAA Space Weather Prediction Center'
		},
		f2,
		f3: {
			...f3,
			moon,
			moonClause,
			moonAltitudeAtWindow: moonAlt
		},
		f4
	};

	// Recommendation — composed, not substituted.
	let recommendation: RegionState['recommendation'];
	const factsKnown = f1Known(facts) && f2.cleared !== undefined && f3.darkEnough !== undefined;
	if (!factsKnown || windowKp === null || currentKp === null) {
		recommendation = 'unavailable';
	} else if (f2.cleared && f3.darkEnough && (cloudPercent === null || cloudPercent < 50)) {
		recommendation = 'worth-checking';
	} else {
		recommendation = 'not-tonight';
	}

	const allPositive =
		recommendation === 'worth-checking' &&
		(windowKp ?? 0) >= (f2.cleared ? 3 : 0);

	return { region, facts, allPositive, recommendation };
}

function f1Known(facts: FourFacts): boolean {
	return facts.f1.currentKp !== null && facts.f1.windowKp !== null;
}

function moonClauseText(moon: LunarState, altitudeAtWindow: number | null): string {
	if (altitudeAtWindow === null || altitudeAtWindow <= 0) {
		return `Moon is ${moon.illuminationLabel} below the horizon through the window`;
	}
	const light = moon.phase < 0.3 ? 'a dark sky from the moon' : moon.phase < 0.6 ? 'some moonlight' : 'a bright moon';
	return `Moon is ${moon.illuminationLabel} at ${altitudeAtWindow.toFixed(0)}° during the window — ${light}`;
}

// === Ranked comparison (secondary) ===

export interface RankedEntry {
	region: Region;
	score: number;
	windowKp: number;
	cloud: number | null;
	entered: boolean;
}

/**
 * Ranking — strictly the brief's formula. A region enters only if it clears
 * the SAME gate as its own card verdict (threshold + darkness + cloud): a
 * ranked tile must never read "Not tonight" on its own card. If cloud is
 * unavailable, the cloud term (0.4) contributes zero and the ranking is
 * labelled aurora-only. When cloud is out AND every eligible region ties on
 * the only live input (window Kp), no ranking exists — we drop the list
 * rather than manufacture a top-N from a tied, weak field (brief option a).
 */
export function buildRanking(
	states: RegionState[],
	windowStartUtc: Date,
	windowEndUtc: Date
): { ranking: RankedEntry[]; noStrong: boolean; noTieTautology: boolean } {
	const entries: RankedEntry[] = [];

	for (const st of states) {
		const f = st.facts;
		const darknessCleared = f.f3.darkEnough;
		const kpGate = (f.f1.windowKp ?? 0) >= 3;
		// Aligned to the card verdict (logic.ts buildRegionState: f2.cleared
		// AND darkEnough AND (cloud null or <50)).
		const thresholdCleared = f.f2.cleared;
		const cloudGate = f.f4.percent === null || f.f4.percent < 50;
		const entered = darknessCleared && kpGate && thresholdCleared && cloudGate;

		const kpScore = (f.f1.windowKp ?? 0) / 9;
		const cloudClear = f.f4.percent === null ? 0 : (100 - f.f4.percent) / 100;
		const score = entered ? kpScore * 0.6 + cloudClear * 0.4 : 0;

		entries.push({ region: st.region, score: round3(score), windowKp: f.f1.windowKp ?? 0, cloud: f.f4.percent, entered });
	}

	const enteredOnes = entries.filter((e) => e.entered).sort((a, b) => b.score - a.score);

	// (a) tie collapse: with cloud unavailable and every entered region on the
	// same window Kp, the ranking is a tautology — drop it, no fake top-N.
	const cloudOut = (states.length > 0 && states.every((t) => t.facts.f4.percent === null)) || states.length === 0;
	const kpTie = enteredOnes.length > 0 && enteredOnes.every((e) => e.windowKp === enteredOnes[0].windowKp);
	const noTieTautology = cloudOut && kpTie;

	return {
		ranking: noTieTautology ? [] : enteredOnes,
		noStrong: enteredOnes.length === 0,
		noTieTautology
	};
}

function round3(n: number): number {
	return Math.round(n * 1000) / 1000;
}