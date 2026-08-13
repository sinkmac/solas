import type { PageServerLoad } from './$types';
import { buildSolas } from '$lib/build';

// Static generation: the whole page is baked at build time. Every scheduled
// build re-runs this load, re-fetches NOAA, and ships fresh static HTML.
export const prerender = true;
export const ssr = true;

export const load: PageServerLoad = async () => {
	const build = await buildSolas();
	return { build };
};