<script lang="ts">
	import type { SolasBuild } from '$lib/build';
	import type { RegionState, RankedEntry } from '$lib/logic';
	import { ukLocalHhmmWithZone } from '$lib/dst';

	let { data }: { data: { build: SolasBuild } } = $props();
	const b = $derived(data.build);

	function recLabel(r: RegionState['recommendation']): string {
		if (r === 'worth-checking') return 'Worth checking tonight';
		if (r === 'not-tonight') return 'Not tonight';
		return 'Data unavailable';
	}

	function clock(iso: string): string {
		// "as of ..." from the build timestamp, in UK LOCAL time — never the
		// build machine's tz (Netlify is UTC) and never raw UTC. The IANA rule
		// handles BST/GMT and transition days automatically.
		const d = new Date(iso);
		const s = d.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' });
		return `${s} ${ukZoneOf(d)}`;
	}

	function ukZoneOf(d: Date): string {
		const off = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' })
			.formatToParts(d)
			.find((p) => p.type === 'timeZoneName')?.value;
		return off ?? '';
	}

	function darkRangeLabel(min: number, startIso: string | null, endIso: string | null): string {
		// A zero-length (or absent) darkness window gets real copy, not a
		// placeholder artefact like "0 min (—–—)".
		if (min <= 0 || !startIso || !endIso) return 'No darkness window tonight';
		// start < end always holds (boundary-refined), per the earlier fix.
		return `${min} min (${ukLocalHhmmWithZone(startIso)}–${ukLocalHhmmWithZone(endIso)})`;
	}

	const macholSource = $derived(`${b.machol.source}, verified ${b.machol.checkDate}`);
	const burstLine = 'Aurora comes in bursts and can stay quiet even under good conditions. These numbers say the stage is set — not that the curtain will rise.';
	const eyeLine = 'A camera will always show more than the naked eye — these conditions are rated for what you can see without one.';
	const cloudLine = $derived(
		b.cloudMode === 'unavailable'
			? "Cloud cover is currently unavailable — the weather source in place does not report it; treat any night's seeing as a guide."
			: 'Cloud cover from the ratified weather source.',
	);
</script>

<svelte:head>
	<title>Solas — aurora tonight in Scotland</title>
</svelte:head>

<main class="sky">
	<header>
		<h1>Solas</h1>
		<p class="lede">Tonight's aurora, at a Scottish location near you. Plain facts, each from its source. Naked-eye calibrated.</p>
		<p class="asof">As of {clock(b.buildUtc)}</p>
	</header>

	<p class="facts-intro">The verdict is the headline. <strong>Geomagnetic activity</strong> — the engine. <strong>Threshold</strong> — is your latitude clear? <strong>Darkness + moon</strong> — are you dark enough? <strong>Cloud</strong> — what's between you and the sky? Open a tile to see the working.</p>

	<section class="grid" aria-label="Tonight's aurora verdicts by town">
		{#each b.regions as st (st.region.slug)}
			{#if st.recommendation !== 'unavailable'}
				<details class="tile {st.recommendation}" aria-label={st.region.name}>
					<summary>
						<span class="tile-name">{st.region.name}</span>
						<span class="tile-verdict {st.recommendation}">{recLabel(st.recommendation)}</span>
					</summary>

					<article class="card">
						<h2 class="card-name">{st.region.name}</h2>
						<p class="verdict {st.recommendation}">{recLabel(st.recommendation)}</p>
						{#if st.allPositive}
							<p class="voice">{burstLine}</p>
						{/if}

						<details class="working" aria-label="Show the working for {st.region.name}">
							<summary>Show the working</summary>
							<div class="facts">
								<div class="fact">
									<h3>1. Geomagnetic activity</h3>
									<p>Current estimated Kp: <strong>{st.facts.f1.currentKp === null ? '—' : st.facts.f1.currentKp.toFixed(1)}</strong> (roughly {st.facts.f1.durationAtLevelMin ?? '—'} mins sitting at or near this level in the recent record)</p>
									<p>Tonight's window forecast Kp: <strong>{st.facts.f1.windowKp === null ? '—' : st.facts.f1.windowKp.toFixed(1)}</strong></p>
								</div>

								<div class="fact">
									<h3>2. Threshold clearance</h3>
									<p>GeoMagnetic latitude {st.facts.f2.magLat.toFixed(0)}° (boundary {st.facts.f2.boundary.toFixed(0)}° at this Kp) — {st.facts.f2.cleared ? 'clear' : 'not clear'}.</p>
								</div>

								<div class="fact">
									<h3>3. Darkness + moon</h3>
									<p>Requires {st.facts.f3.label}. {darkRangeLabel(st.facts.f3.darkForMin, st.facts.f3.startDark?.toISOString() ?? null, st.facts.f3.endDark?.toISOString() ?? null)}.</p>
									<p>{st.facts.f3.moonClause}</p>
								</div>

								<div class="fact">
									<h3>4. Cloud cover</h3>
									{#if st.facts.f4.percent === null}
										<p>Cloud data is not available for this window right now — the weather source in place doesn't report it. {st.facts.f4.caveat}</p>
									{:else}
										<p>{st.facts.f4.percent.toFixed(0)}% cloud during the window.</p>
										<p class="caveat">{st.facts.f4.caveat}</p>
									{/if}
								</div>
							</div>
						</details>
					</article>
				</details>
			{/if}
		{/each}
	</section>

	{#if !b.noStrong && !b.noTieTautology}
		<section class="ranking">
			<h2>Tonight's best options</h2>
			{#if b.noTieTautology}
				<p><strong>No strong options tonight.</strong> On tonight's forecast every region clears the same gates — a tied field, and cloud data is unavailable, so nothing ranks above anything else. The floor above is the honest read.</p>
			{:else if b.noStrong}
				<p><strong>No strong options tonight.</strong> No region clears both its darkness gate and forecast Kp ≥ 3. A quiet sky — the stage is not set.</p>
			{:else}
				<p>Ranked by forecast Kp and cloud, across the 20 regions. {b.cloudMode === 'unavailable' ? 'Cloud data is unavailable, so the ranking reflects geomagnetic activity only.' : 'Cloud data included.'}</p>
				<ol>
					{#each b.ranking as entry (entry.region.slug)}
						<li>
							{entry.region.name} — score {entry.score.toFixed(3)} (window Kp {entry.windowKp.toFixed(1)})
						</li>
					{/each}
				</ol>
				<p class="relative-copy">Compared to other Scottish locations tonight, the top option has {b.ranking[0] ? 'relatively better' : ''} conditions.</p>
			{/if}
		</section>
	{/if}

	<p class="eye">{eyeLine}</p>

	<footer>
		<section class="sources-block" aria-label="Sources">
			<h2>Sources</h2>
			<ul>
				<li>Geomagnetic activity, current &amp; forecast — {b.attribution[0]}.</li>
				<li>Geomagnetic latitude thresholds — NOAA SWPC.</li>
				<li>Aurora visibility confidence — {b.machol.line} {b.machol.source}, verified {b.machol.checkDate}.</li>
				<li>Darkness regime pivot — editorial, anchored to NOAA's G1 (Kp5) threshold. Lunar phase/altitude from Meeus.</li>
				<li>{b.attribution[1]}.</li>
				<li>{cloudLine}</li>
			</ul>
		</section>
		<p class="asof-sm">Data fetched {clock(b.buildUtc)}. Scheduled updates: 14:00 / 19:00 / 22:00 UTC.</p>
	</footer>
</main>

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}

	/* === Atmospheric night-sky treatment (4b) — the background is the sky === */
	.sky {
		position: relative;
		min-height: 100vh;
		background:
			radial-gradient(140% 90% at 50% -12%, #182c4a 0%, #101a2e 42%, #070b16 68%, #030409 100%);
		padding: 1.5rem 1.25rem 4rem;
		color: #dbe6f2;
		font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
		line-height: 1.5;
		-webkit-font-smoothing: antialiased;
	}

	/* horizon glow + faint aurora band, stat-relevant, non-data */
	.sky::before {
		content: '';
		position: absolute;
		inset: 0 0 12% 0;
		background:
			linear-gradient(180deg, rgba(46, 80, 120, 0) 0%, rgba(52, 90, 138, 0.16) 78%, rgba(92, 150, 200, 0.10) 100%),
			radial-gradient(46rem 14rem at 50% 100%, rgba(120, 200, 160, 0.14), transparent 70%);
		z-index: 0;
		pointer-events: none;
	}

	.sky > * {
		position: relative;
		z-index: 1;
	}

	header h1 {
		font-size: 2.4rem;
		margin: 0 0 0.25rem;
		letter-spacing: 0.04em;
		color: #f2f7fc;
	}
	.lede {
		margin: 0 0 0.5rem;
		color: #a9bdd6;
	}
	.asof,
	.asof-sm {
		font-size: 0.85rem;
		color: #8fa3bd;
	}
	.facts-intro {
		margin: 1.1rem 0 0;
		padding: 0.7rem 0.85rem;
		border-left: 3px solid #5fa8d3;
		background: rgba(95, 168, 211, 0.06);
		font-size: 0.9rem;
		color: #dbe6f2;
	}

	/* === Tile grid (4a): small town tiles, name + verdict === */
	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
		gap: 0.85rem;
		margin: 1.5rem 0;
	}

	.tile {
		border: 1px solid #22344e;
		border-radius: 12px;
		background: rgba(10, 18, 32, 0.62);
		-webkit-backdrop-filter: blur(2px);
		backdrop-filter: blur(2px);
		transition: border-color 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease;
	}
	.tile[open] {
		border-color: #3c5a82;
	}
	/* Worth-checking tiles stand out (aurora-tinted accent, from the sky
	   gradient's green-teal). Not-tonight tiles stay as-is. */
	.tile.worth-checking {
		border-color: #4a8f6f;
		box-shadow: 0 0 0 1px rgba(120, 200, 160, 0.35), 0 0 16px rgba(120, 200, 160, 0.16);
		background: linear-gradient(180deg, rgba(120, 200, 160, 0.10), rgba(10, 18, 32, 0.62) 55%);
	}
	.tile.worth-checking[open] {
		border-color: #5fbf8f;
		box-shadow: 0 0 0 1px rgba(120, 200, 160, 0.55), 0 0 22px rgba(120, 200, 160, 0.24);
	}
	.tile.worth-checking .tile-verdict {
		color: #7ad99a;
	}
	.tile summary {
		list-style: none;
		cursor: pointer;
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.85rem 1rem;
		border-radius: 12px;
	}
	.tile summary::-webkit-details-marker {
		display: none;
	}
	.tile-name {
		font-weight: 600;
		color: #f2f7fc;
	}
	.tile-verdict {
		font-size: 0.8rem;
		font-weight: 600;
		white-space: nowrap;
	}

	/* === Verdict-first card (#1) === */
	.card {
		padding: 0 1rem 1.1rem;
	}
	.card-name {
		margin: 0 0 0.2rem;
		font-weight: 500;
		font-size: 0.95rem;
		color: #a9bdd6;
	}
	.verdict {
		margin: 0 0 0.35rem;
		font-weight: 700;
		font-size: 1.6rem;
		line-height: 1.15;
	}
	.verdict.worth-checking {
		color: #7ad99a;
	}
	.verdict.not-tonight {
		color: #d98a7a;
	}
	.voice {
		margin: 0 0 0.85rem;
		font-size: 0.9rem;
		color: #c8d6e8;
		line-height: 1.4;
	}

	.working {
		margin-top: 0.65rem;
		border-top: 1px solid #1c2a40;
		padding-top: 0.55rem;
	}
	.working summary {
		cursor: pointer;
		color: #8fd0a8;
		font-size: 0.9rem;
	}
	.facts {
		display: grid;
		gap: 0.6rem;
		margin-top: 0.6rem;
	}
	.facts .fact h3 {
		margin: 0 0 0.2rem;
		font-size: 0.95rem;
		color: #8fd0a8;
	}
	.facts .fact p {
		margin: 0.15rem 0;
		font-size: 0.95rem;
	}
	.caveat {
		font-size: 0.85rem;
		color: #a9bdd6;
	}

	/* === Ranking + footer === */
	.ranking {
		margin-top: 2rem;
		padding: 1rem 1.1rem;
		border: 1px solid #1c2a40;
		border-radius: 8px;
		background: rgba(255, 255, 255, 0.02);
	}
	.ranking ol {
		padding-left: 1.2rem;
	}
	.relative-copy {
		font-size: 0.9rem;
		color: #c8d6e8;
	}
	.eye {
		margin-top: 1.5rem;
		font-size: 0.9rem;
		color: #a9bdd6;
	}
	footer {
		margin-top: 2.5rem;
		padding-top: 1rem;
		border-top: 1px solid #14202f;
		font-size: 0.85rem;
		color: #8fa3bd;
	}
	.sources-block h2 {
		font-size: 0.95rem;
		color: #a9bdd6;
	}
	.sources-block ul {
		margin: 0.25rem 0 0.75rem;
		padding-left: 1.1rem;
	}
	.sources-block li {
		margin: 0.15rem 0;
	}

	@media (prefers-reduced-motion: reduce) {
		* {
			transition: none !important;
		}
	}
</style>