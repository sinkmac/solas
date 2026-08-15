/**
 * DST handling for the viewing window.
 *
 * NOAA forecast entries are UTC at 00/03/06/09/12/15/18/21. The viewing
 * window copy ("tonight's viewing window") refers to UK LOCAL time
 * (~22:00–02:00). The build must convert seasonally:
 *   GMT (Oct–Mar):  22:00–02:00 local = 22:00–02:00 UTC
 *   BST (Mar–Oct):  22:00–02:00 local = 21:00–01:00 UTC
 *
 * The right way to do this is not a hard-coded season rule but the real
 * Europe/London offset at the build date — that also covers the few days at
 * the transition where intuition fails. We expose BOTH: a canonical UTC→
 * local window function used at build, and a pure helper the acceptance test
 * can drive with a known date.
 */

/** Offset (hours) of Europe/London from UTC at a given date. +1 = BST. */
export function londonUtcOffsetMs(date: Date): number {
	const utcMonth = date.getUTCMonth();
	// March-October BST as a quick default; exact via Intl where available.
	// Use Intl to get the real offset (handles transition edge days).
	try {
		const parts = new Intl.DateTimeFormat('en-GB', {
			timeZone: 'Europe/London',
			timeZoneName: 'longOffset'
		}).formatToParts(date);
		const off = parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
		const m = off.match(/([+-])(\d{2}):(\d{2})/);
		if (m) {
			const sign = m[1] === '+' ? 1 : -1;
			const h = parseInt(m[2], 10);
			const min = parseInt(m[3], 10);
			const total = sign * (h * 3600 + min * 60) * 1000;
			if (total === 0) return 0;
			return total;
		}
	} catch {
		/* fall through to the seasonal rule */
	}
	// Fallback: BST last Sunday of March → last Sunday of October.
	return isBst(date) ? 3600 * 1000 : 0;
}

function isBst(date: Date): boolean {
	const y = date.getUTCFullYear();
	const marchEnd = lastSunday(y, 2); // March = month 2
	const octEnd = lastSunday(y, 9); // October = month 9
	const t = date.getTime();
	return t >= marchEnd && t < octEnd;
}

function lastSunday(year: number, month: number): number {
	// month is 0-indexed; return ms epoch of the last Sunday.
	const last = new Date(Date.UTC(year, month + 1, 0));
	let d = last;
	while (d.getUTCDay() !== 0) {
		d = new Date(d.getTime() - 86400000);
	}
	return d.getTime();
}

/**
 * Convert a UTC date to the UK local wall-clock hour (0..23). Used to pick
 * the forecast slots that fall inside the local viewing window.
 */
export function utcToLocalHour(date: Date): number {
	const offsetMs = londonUtcOffsetMs(date);
	return (date.getUTCHours() * 3600 + date.getUTCMinutes() * 60 + offsetMs / 1000) / 3600; // may be e.g. 1.5 or 23.5
}

/**
 * Given a set of UTC timestamps, return the subset that fall within the local
 * viewing window [startLocalH, endLocalH). Handles the wrap past midnight.
 */
export function timestampsInLocalWindow(
	timestamps: string[],
	startLocalH = 22,
	endLocalH = 26
): string[] {
	return timestamps.filter((ts) => {
		const d = new Date(ts);
		const h = utcToLocalHour(d);
		if (h >= startLocalH) return true; // 22:00–23:59
		// wrapped: 00:00–02:00 local = h in [0, 2); but 02:00 local could be
		// h=2.0 exactly — treat < endLocalH−24 = 2.
		return endLocalH > 24 && h < endLocalH - 24;
	});
}

/**
 * Window slot selection for the forecast Kp: the forecast entries are 3-hourly
 * UTC. Return the ISO timestamps whose UK-local time falls in the window.
 * This is the function the acceptance test drives for GMT and BST.
 */
export function windowSlotIsos(forecastTimes: string[], buildDate: Date): string[] {
	// Normalize: which 3-hourly UTC slots fall inside the local window for the
	// build date's regime. Because the window crosses midnight locally, slots
	// on both the build-date's day and the next are candidates.
	const slots = forecastTimes.filter((ts, i) => {
		const d = new Date(ts);
		const h = utcToLocalHour(d);
		// Only consider slots whose local hour sits in the window. We don't
		// filter by calendar day — the forecast array is small and already
		// covers the next 72h, so include every matching slot.
		if (h >= 22 && h < 26) return true;
		// wrapped 00:00–02:00 local
		if (h >= 0 && h < 2) return true;
		return false;
	});
	return slots;
}

// === Display layer: user-facing times must be UK LOCAL (Europe/London), =====
// === DST-aware — never the build machine's tz and never raw UTC.      =====

/**
 * Render a UTC instant as UK local wall-clock "HH:MM", using the real
 * Europe/London IANA rule (BST in summer, GMT in winter, transition days
 * handled by the tz database — not a hardcoded season rule).
 */
export function ukLocalHhmm(iso: string): string {
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return '';
	const parts = new Intl.DateTimeFormat('en-GB', {
		hour: '2-digit',
		minute: '2-digit',
		hour12: false,
		timeZone: 'Europe/London'
	}).formatToParts(d);
	const h = parts.find((p) => p.type === 'hour')?.value ?? '';
	const m = parts.find((p) => p.type === 'minute')?.value ?? '';
	return `${h}:${m}`;
}

/**
 * The UK zone abbreviation at a UTC instant: "BST" (summer) or "GMT" (winter),
 * derived from the real offset rather than a hardcoded season so transition
 * days stay honest.
 */
export function ukZoneLabel(iso: string): 'BST' | 'GMT' {
	return londonUtcOffsetMs(new Date(iso)) > 0 ? 'BST' : 'GMT';
}

/**
 * "HH:MM BST/GMT" — the display form for the darkness-window copy. Recomputes
 * the UK zone label each call so whatever the reading window spans stays honest.
 */
export function ukLocalHhmmWithZone(iso: string): string {
	const t = ukLocalHhmm(iso);
	return t ? `${t} ${ukZoneLabel(iso)}` : '';
}