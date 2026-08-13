/**
 * Lunar phase and altitude for Solas — NEW development (the brief notes the
 * standing-stones lunar solver is standstill-only; phase and altitude are
 * implemented here from Meeus, "Astronomical Algorithms" 2nd ed, Chapter 46:
 * Position of the Moon). It reuses the Julian-date helpers from the Solar
 * port (src/lib/ephemeris/solar.ts).
 *
 * The standing-stones repo is NOT modified.
 */

import { toJulian } from './solar.ts';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const J2000 = 2451545.0;
const SYNODIC = 29.530588853; // days

const normalizeAngle = (deg: number): number => deg - 360 * Math.floor(deg / 360);

/** Geocentric ecliptic longitude and latitude of the Moon (Meeus Ch 47, abridged). */
function moonEcliptic(jd: number): { lambda: number; beta: number } {
	const T = (jd - J2000) / 36525;
	const Lp = normalizeAngle(218.3164477 + 481267.88123421 * T) * DEG;
	const D = meanElongation(jd) * DEG;
	const M = normalizeAngle(134.9634114 + 477198.8676313 * T) * DEG;
	const Mp = normalizeAngle(93.2720993 + 483202.0175273 * T) * DEG;
	const F = normalizeAngle(93.2720993 + 483202.0175273 * T) * DEG;

	const lambda =
		Lp +
		(6.288774 * Math.sin(Mp) + 1.274027 * Math.sin(2 * D - Mp) + 0.658314 * Math.sin(2 * D)) * DEG +
		(0.213618 * Math.sin(2 * Mp) - 0.185116 * Math.sin(M) - 0.114332 * Math.sin(2 * F)) * DEG +
		(0.058794 * Math.sin(2 * D - 2 * Mp) - 0.057066 * Math.sin(2 * D - M - Mp) + 0.053322 * Math.sin(2 * D + Mp)) * DEG;

	const beta =
		(5.128122 * Math.sin(F) + 0.280602 * Math.sin(Mp + F) + 0.277693 * Math.sin(Mp - F)) * DEG +
		(0.173238 * Math.sin(2 * D - F) - 0.055413 * Math.sin(2 * D - Mp - F) + 0.046272 * Math.sin(2 * D + Mp - F)) * DEG;

	return { lambda: normalizeAngle(lambda * RAD) * DEG, beta };
}

function meanElongation(jd: number): number {
	const t = (jd - J2000) / 36525;
	return normalizeAngle(297.8501921 + 445267.1114034 * t - 0.0018819 * t ** 2 + (1 / 545868) * t ** 3);
}

/** Sun's ecliptic longitude (mean elements, matching the solar solver). */
function sunEclipticLongitude(jd: number): number {
	const n = jd - J2000;
	const Ls = normalizeAngle(280.46 + 0.9856474 * n) * DEG;
	const g = normalizeAngle(357.528 + 0.9856003 * n) * DEG;
	return Ls + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
}

export interface LunarState {
	/** illuminated fraction 0..1 (0 = new, 1 = full) */
	phase: number;
	/** label from the illuminated fraction */
	illuminationLabel: string;
	/** altitude degrees above horizon at the instant */
	altitude: number;
	/** days since new moon */
	ageDays: number;
}

export function lunarState(date: Date, latitude: number, longitude: number): LunarState {
	const jd = toJulian(date);
	const moon = moonEcliptic(jd);
	const sunL = sunEclipticLongitude(jd);

	// Geocentric elongation of the moon from the sun.
	const dlon = moon.lambda - sunL;
	const elongation = Math.acos(Math.cos(moon.beta) * Math.cos(dlon));
	const elongationDeg = elongation * RAD;

	// Illuminated fraction from elongation.
	const phase = (1 - Math.cos(elongation)) / 2;

	// Age in days: linear in elongation. synodic_month × elongation/360.
	const ageDays = normalizeAngle(elongationDeg) / 360 * SYNODIC;

	// Altitude: rotate geocentric ecliptic coords to the local horizon.
	const T = (jd - J2000) / 36525;
	const eps = (23.439291 - 0.0130042 * T) * DEG;
	const dec = Math.asin(
		Math.sin(moon.beta) * Math.cos(eps) + Math.cos(moon.beta) * Math.sin(eps) * Math.sin(moon.lambda)
	);
	const ra = Math.atan2(
		Math.sin(moon.lambda) * Math.cos(eps) - Math.tan(moon.beta) * Math.sin(eps),
		Math.cos(moon.lambda)
	);
	const gmst = (280.46061837 + 360.98564736629 * (jd - J2000)) % 360;
	const latRad = latitude * DEG;
	const lonRad = longitude * DEG;
	const hourAngle = gmst * DEG + lonRad - ra;
	const alt = Math.asin(
		Math.sin(latRad) * Math.sin(dec) + Math.cos(latRad) * Math.cos(dec) * Math.cos(hourAngle)
	);

	let illuminationLabel: string;
	if (phase < 0.1) illuminationLabel = 'new moon';
	else if (phase < 0.44) illuminationLabel = 'waxing crescent';
	else if (phase < 0.56) illuminationLabel = 'full moon';
	else if (phase < 0.9) illuminationLabel = 'waning gibbous';
	else illuminationLabel = 'new moon';

	return { phase, illuminationLabel, altitude: alt * RAD, ageDays };
}

/** Compact moon clause string for a region's viewing window. */
export function moonClause(moon: LunarState, altitudeAtWindow: number): string {
	if (altitudeAtWindow <= 0) {
		return `Moon is below the horizon through the window — ${moon.illuminationLabel}`;
	}
	const light = moon.phase < 0.3 ? 'a dark sky from the moon' : moon.phase < 0.6 ? 'some moonlight' : 'a bright moon';
	return `Moon is ${moon.illuminationLabel} at ${altitudeAtWindow.toFixed(0)}° during the window — ${light}`;
}