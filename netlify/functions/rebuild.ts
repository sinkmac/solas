import type { Config } from '@netlify/functions';

/**
 * Solas scheduled rebuild trigger — Netlify Functions v2 syntax.
 *
 * The brief is explicit: use `export const config = { schedule: ... }` (v2),
 * NOT the legacy `export const schedule = "..."` form, which is silently
 * ignored and results in `function_schedules: []` on deploy. Verify after
 * deploy that `function_schedules` shows the registered cron.
 *
 * This function's job is to TRIGGER a fresh build. Solas is a static site:
 * data is fetched and baked at BUILD time (see +page.server.ts prerender).
 * A scheduled build re-runs the fetch, re-bakes the four facts, and ships
 * fresh static output. Invoking this on schedule is what keeps the data
 * fresh — it hits the configured build hook so Netlify runs a new build.
 *
 * Schedule: 3 builds/day at 14:00, 19:00, 22:00 UTC (fixed-UTC cron;
 * UK local shifts by season — the page's "as of" timestamp is the honesty
 * layer, per the brief's staleness transparency rule).
 */

export const config: Config = {
	schedule: '0 14,19,22 * * *'
};

export default async (_req: Request): Promise<Response> => {
	const hookUrl = process.env.REBUILD_HOOK_URL;
	if (!hookUrl) {
		// No hook configured (draft / local) — log and no-op. A real deploy
		// sets REBUILD_HOOK_URL to a Netlify build hook for this site.
		return new Response(`No REBUILD_HOOK_URL configured; scheduled build not triggered`, { status: 200 });
	}

	try {
		const res = await fetch(hookUrl, { method: 'POST' });
		if (!res.ok) {
			return new Response(`Build hook trigger failed: ${res.status}`, { status: 502 });
		}
		return new Response('Scheduled build triggered', { status: 200 });
	} catch (err) {
		return new Response(`Build hook error: ${(err as Error).message}`, { status: 502 });
	}
};