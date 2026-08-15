/**
 * verify-dst.ts — acceptance test: the viewing-window timezone conversion
 * works in BOTH directions, GMT and BST.
 * Run via `npm run verify:dst`.
 *
 * The window is 22:00–02:00 UK LOCAL. NOAA/Met forecast data is UTC.
 *   GMT (Oct–Mar): 22:00 local = 22:00 UTC   → window UTC 22:00–02:00
 *   BST (Mar–Oct): 22:00 local = 21:00 UTC   → window UTC 21:00–01:00
 *
 * We verify a known GMT date and a known BST date produce the expected UTC
 * window, and that a fixture forecast slot inside each window is selected.
 */

import { londonUtcOffsetMs, windowSlotIsos, ukLocalHhmm, ukZoneLabel, ukLocalHhmmWithZone } from '../src/lib/dst.ts';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ': ' + detail : ''}`);
	if (!ok) failures++;
}

// === 1. Offset in GMT (winter) and BST (summer) ===
const winter = new Date('2026-01-15T12:00:00Z'); // GMT
const summer = new Date('2026-07-15T12:00:00Z'); // BST
check('Jan GMT offset = 0h', londonUtcOffsetMs(winter) === 0, `${londonUtcOffsetMs(winter) / 3600000}h`);
check('Jul BST offset = +1h', londonUtcOffsetMs(summer) === 3600000, `${londonUtcOffsetMs(summer) / 3600000}h`);

// Edge: late March (post-BST-start). Last Sunday of March 2026 = 29 Mar.
const postSwitch = new Date('2026-03-30T12:00:00Z');
check('30 Mar (after BST start) = +1h', londonUtcOffsetMs(postSwitch) === 3600000, `${londonUtcOffsetMs(postSwitch) / 3600000}h`);
// Late October (before GMT). Last Sunday Oct 2026 = 25 Oct.
const preSwitch = new Date('2026-10-20T12:00:00Z');
check('20 Oct (before GMT) = +1h', londonUtcOffsetMs(preSwitch) === 3600000, `${londonUtcOffsetMs(preSwitch) / 3600000}h`);
const afterSwitch = new Date('2026-10-27T12:00:00Z');
check('27 Oct (after GMT switch) = 0h', londonUtcOffsetMs(afterSwitch) === 0, `${londonUtcOffsetMs(afterSwitch) / 3600000}h`);

// === 2. Window slot selection in GMT ===
// GMT: local 22:00–02:00 = UTC 22:00–02:00. Slots in window: 22:00, 01:00.
const gmtSlots = ['2026-01-15T16:00:00Z', '2026-01-15T19:00:00Z', '2026-01-15T22:00:00Z', '2026-01-16T01:00:00Z', '2026-01-16T04:00:00Z'];
const gmtIn = windowSlotIsos(gmtSlots, winter);
check('GMT window selects 22:00Z + 01:00Z', gmtIn.length === 2 && gmtIn.includes('2026-01-15T22:00:00Z') && gmtIn.includes('2026-01-16T01:00:00Z'), JSON.stringify(gmtIn));
check('GMT window excludes 16/19/04', !gmtIn.includes('2026-01-15T16:00:00Z') && !gmtIn.includes('2026-01-15T19:00:00Z') && !gmtIn.includes('2026-01-16T04:00:00Z'), JSON.stringify(gmtIn));

// === 3. Window slot selection in BST ===
// BST: local 22:00 = UTC 21:00. Window UTC 21:00–01:00 → slots 21:00, 00:00, 01:00 does 01:00 count? 01:00 UK = 00:00 UTC, which is inside 21:00–01:00 UTC. Yes.
const bstSlots = ['2026-07-15T15:00:00Z', '2026-07-15T18:00:00Z', '2026-07-15T21:00:00Z', '2026-07-16T00:00:00Z', '2026-07-16T03:00:00Z'];
const bstIn = windowSlotIsos(bstSlots, summer);
check('BST window selects 21:00Z + 00:00Z', bstIn.length === 2 && bstIn.includes('2026-07-15T21:00:00Z') && bstIn.includes('2026-07-16T00:00:00Z'), JSON.stringify(bstIn));
check('BST window excludes 15/18/03', !bstIn.includes('2026-07-15T15:00:00Z') && !bstIn.includes('2026-07-15T18:00:00Z') && !bstIn.includes('2026-07-16T03:00:00Z'), JSON.stringify(bstIn));

// === 4. Directional inversion: a given UK-local slot maps to different UTC in each regime ===
// 22:00 UK local = 22:00Z (GMT) vs 21:00Z (BST). windowSlotIsos(ts) uses the
// ts's own date to determine regime, so a fixed UTC time changes which local
// hour it represents across seasons. We already asserted this above; surface
// it as one explicit check:
check('same local window = different UTC slots across seasons', JSON.stringify(gmtIn) !== JSON.stringify(bstIn), `GMT ${JSON.stringify(gmtIn)} vs BST ${JSON.stringify(bstIn)}`);

// === 5. DISPLAY LAYER: user-facing times are UK LOCAL, DST-aware ===
// These are the acceptance tests the display-layer fix adds: the darkness
// window and any other user-facing copy must render Europe/London, NOT the
// build machine's tz (Netlify = UTC) and NOT raw UTC.
// A fixed UTC instant is an hour LATER on the clock in BST (UTC+1):
check('BST: 23:35Z renders as 00:35 UK local (build-machine-tz independent: Netlify runs UTC, must still be BST)', ukLocalHhmm('2026-08-15T23:35:00Z') === '00:35', `got ${ukLocalHhmm('2026-08-15T23:35:00Z')}`);
check('BST: zone label is BST in summer', ukZoneLabel('2026-08-15T23:35:00Z') === 'BST', `got ${ukZoneLabel('2026-08-15T23:35:00Z')}`);
check('UK-local dark window copy carries zone', ukLocalHhmmWithZone('2026-08-15T23:35:00Z') === '00:35 BST', `got ${ukLocalHhmmWithZone('2026-08-15T23:35:00Z')}`);

// GMT (winter) is aligned — 22:30Z stays 22:30.
check('GMT: 22:30Z renders as 22:30 UK local (no shift)', ukLocalHhmm('2026-01-15T22:30:00Z') === '22:30', `got ${ukLocalHhmm('2026-01-15T22:30:00Z')}`);
check('GMT: zone label is GMT', ukZoneLabel('2026-01-15T22:30:00Z') === 'GMT', `got ${ukZoneLabel('2026-01-15T22:30:00Z')}`);

// Transition honesty: the "as of" clock must reflect BST on a BST date even
// when the instant is in UTC clock terms close to midnight.
check('transition-dir: not the machine tz (fixed BST instant everywhere)', ukLocalHhmm('2026-08-15T02:00:00Z') === '03:00', `got ${ukLocalHhmm('2026-08-15T02:00:00Z')}`);

console.log(failures === 0 ? '\nALL PASS' : `\n${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);