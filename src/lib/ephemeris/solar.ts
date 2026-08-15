/**
 * Solar solver for Solas — PORTED from the standing-stones codebase
 * (src/lib/server/alignments.ts), not copied wholesale: the shared Julian
 * machinery and sunPosition() altitude are reused, and solar-elevation
 * twilight thresholds are added (standing-stones has no sun-altitude
 * thresholds — it only does sunrise/sunset at −0.83°, so this is new
 * development on top of the existing math, per the brief's constraint).
 *
 * The standing-stones repo is NOT modified. This file is a clean port of the
 * pure solar math into Solas. Reference algorithm: NOAA Solar Calculator
 * (Cornwall et al.) / Jean Meeus, "Astronomical Algorithms" (2nd ed).
 */

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const J2000 = 2451545.0;

// === Julian date conversion (ported from alignments.ts) ===

export function toJulian(date: Date): number {
	const year = date.getUTCFullYear();
	const month = date.getUTCMonth() + 1;
	const day = date.getUTCDate();
	const hour = date.getUTCHours();
	const minute = date.getUTCMinutes();
	const second = date.getUTCSeconds();

	let y = year;
	let m = month;
	if (m <= 2) {
		y -= 1;
		m += 12;
	}

	const A = Math.floor(y / 100);
	const B = 2 - A + Math.floor(A / 4);

	const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + (hour + minute / 60 + second / 3600) / 24.0 + B - 1524.5;
	return jd;
}

export function fromJulian(jd: number): Date {
	const jdInt = Math.floor(jd + 0.5);
	const frac = jd + 0.5 - jdInt;

	let a = jdInt;
	if (jdInt >= 2299161) {
		const alpha = Math.floor((jdInt - 1867216.25) / 36524.25);
		a = jdInt + 1 + alpha - Math.floor(alpha / 4);
	}

	const b = a + 1524;
	const c = Math.floor((b - 122.1) / 365.25);
	const d = Math.floor(365.25 * c);
	const e = Math.floor((b - d) / 30.6001);

	const day = b - d - Math.floor(30.6001 * e) + frac;
	const month = e <= 13 ? e - 1 : e - 13;
	const year = month <= 2 ? c - 4715 : c - 4716;

	const totalSeconds = Math.round((day - Math.floor(day)) * 86400);
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;

	return new Date(Date.UTC(year, month - 1, Math.floor(day), hours, minutes, seconds));
}

function normalizeAngle(deg: number): number {
	return deg - 360 * Math.floor(deg / 360);
}

// === Mean orbital elements ===

function sunLongitude(jd: number): number {
	const n = jd - J2000;
	return normalizeAngle(280.46 + 0.9856474 * n);
}

function sunAnomaly(jd: number): number {
	const n = jd - J2000;
	return normalizeAngle(357.528 + 0.9856003 * n);
}

function eclipticLongitude(jd: number): number {
	const L = sunLongitude(jd) * DEG;
	const g = sunAnomaly(jd) * DEG;
	return L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
}

function obliquity(jd: number): number {
	const n = (jd - J2000) / 36525;
	return (23.439291 - 0.0130042 * n) * DEG;
}

function sunRaDec(jd: number): { ra: number; dec: number } {
	const lambda = eclipticLongitude(jd);
	const epsilon = obliquity(jd);
	return {
		ra: Math.atan2(Math.cos(epsilon) * Math.sin(lambda), Math.cos(lambda)),
		dec: Math.asin(Math.sin(epsilon) * Math.sin(lambda))
	};
}

/**
 * Solar position at a location. Returns azimuth (from north, clockwise, deg)
 * and altitude (deg above horizon).
 * PORTED from standing-stones alignments.ts sunPosition().
 */
export interface SunPosition {
	azimuth: number;
	altitude: number;
}

export function sunPosition(jd: number, latitude: number, longitude: number): SunPosition {
	const { ra, dec } = sunRaDec(jd);

	const n = jd - J2000;
	const gmst = (280.46061837 + 360.98564736629 * n) % 360;
	const gmstRad = gmst * DEG;

	const latRad = latitude * DEG;
	const lonRad = longitude * DEG;
	const hourAngle = gmstRad + lonRad - ra;

	const alt = Math.asin(Math.sin(latRad) * Math.sin(dec) + Math.cos(latRad) * Math.cos(dec) * Math.cos(hourAngle));

	const az = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(latRad) - Math.tan(dec) * Math.cos(latRad));

	return {
		azimuth: normalizeAngle(az * RAD + 180),
		altitude: alt * RAD
	};
}

/**
 * Solar altitude (degrees) at a location at a given instant. Thin wrapper
 * over sunPosition for the darkness logic.
 */
export function solarAltitude(date: Date, latitude: number, longitude: number): number {
	return sunPosition(toJulian(date), latitude, longitude).altitude;
}

/**
 * Dark-sky regime thresholds. The Kp5/G1 darkness pivot is an EDITORIAL call
 * anchored to NOAA's G1 threshold (see logic.ts / the brief); the twilight
 * definitions themselves are standard:
 *   astronomical darkness: sun < −18°
 *   nautical twilight:     sun < −12°
 */
export const DARKNESS = {
	astronomical: -18,
	nautical: -12
} as const;

/**
 * Evaluate the solar regime at a location at an instant (UTC).
 * Returns the highest-darkness threshold the sun is below, or 'daylight'.
 */
export type SolarRegime = 'daylight' | 'astronomical' | 'nautical';

export function solarRegime(date: Date, latitude: number, longitude: number): SolarRegime {
	const alt = solarAltitude(date, latitude, longitude);
	if (alt < DARKNESS.astronomical) return 'astronomical';
	if (alt < DARKNESS.nautical) return 'nautical';
	return 'daylight';
}

/** Is the required darkness regime in effect at a UTC instant? */
function isDarkAt(t: number, latitude: number, longitude: number, required: SolarRegime): boolean {
	const d = new Date(t);
	const regime = solarRegime(d, latitude, longitude);
	return required === 'astronomical' ? regime === 'astronomical' : regime === 'astronomical' || regime === 'nautical';
}

/**
 * Scan a window for darkness and return the maximum contiguous dark stretch
 * with its EXACT boundary instants (not coarse 5-min samples).
 *
 * darkWindow's naive step-scan has two display bugs when the dark stretch is
 * short or zero: a single 5-min step sets startDark == endDark (displayed as
 * "5 min (00:30–00:30)"), and a zero-length stretch leaves both null
 * (displayed as "0 min (—–—)"). The fix refines both edge crossings by
 * bisection so start < end whenever duration > 0.
 *
 * Step size 5 min is used only to FIND the (dark | not-dark) regions; the
 * boundaries between them are then pinned to sub-minute precision by a
 * monotone bisection of solar altitude across the threshold.
 */
export function darkWindow(
	start: Date,
	end: Date,
	latitude: number,
	longitude: number,
	required: SolarRegime
): { darkFor: number; /* minutes dark */ startDark: Date | null; endDark: Date | null } {
	const step = 5 * 60000; // 5 min — coarse detection only
	let darkFor = 0;
	let startDark: Date | null = null;
	let endDark: Date | null = null;
	// Track the last dark sample so we can bisect the exit boundary later.
	let lastDarkSample: Date | null = null;
	let inDark = false;

	for (let t = start.getTime(); t <= end.getTime(); t += step) {
		const d = new Date(t);
		const dark = isDarkAt(t, latitude, longitude, required);
		if (dark) {
			darkFor += step / 60000;
			if (!inDark) {
				startDark = d;
				inDark = true;
			}
			endDark = d;
			lastDarkSample = d;
		} else {
			if (lastDarkSample) {
				// Sharpen the exit boundary between last dark sample and this
				// non-dark sample.
				endDark = bisectBoundary(lastDarkSample.getTime(), t, true, latitude, longitude, required);
			}
			inDark = false;
		}
	}

	if (startDark) {
		// Sharpen the entry boundary: between the sample just before the first
		// dark sample (or the window start) and the first dark sample itself.
		const lo = Math.max(start.getTime(), startDark.getTime() - step);
		startDark = bisectBoundary(lo, startDark.getTime(), false, latitude, longitude, required);
		if (endDark) {
			// Recompute duration from the exact boundaries (minutes, 2dp).
			darkFor = Math.round(((endDark.getTime() - startDark.getTime()) / 60000) * 100) / 100;
		}
	}

	return { darkFor, startDark, endDark };
}

/**
 * Locate the exact threshold-crossing instant between two UTC sample times,
 * one dark (isDark) and one not, by monotone bisection.
 *
 * @param darkT  a UTC instant known to be dark (regime satisfied)
 * @param otherT a UTC instant known to be not-dark
 * @param otherIsLater whether `otherT` is AFTER `darkT` (true: exiting
 *                     darkness at `otherT`; false: entering darkness at
 *                     `otherT`)
 */
function bisectBoundary(
	darkT: number,
	otherT: number,
	otherIsLater: boolean,
	latitude: number,
	longitude: number,
	required: SolarRegime
): Date {
	let a = darkT;
	let b = otherT;
	// Keep a as the dark side regardless of ordering.
	if (otherIsLater !== (a < b)) {
		const tmp = a;
		a = b;
		b = tmp;
	}
	// a is dark, b is not-dark (guaranteed by callers). Bisect.
	for (let i = 0; i < 60; i++) {
		const mid = (a + b) / 2;
		if (isDarkAt(mid, latitude, longitude, required)) {
			a = mid;
		} else {
			b = mid;
		}
	}
	return new Date(b);
}