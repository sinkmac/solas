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
		// Surface the UK zone on the human-readable clock line.
		const off = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'short' })
			.formatToParts(d)
			.find((p) => p.type === 'timeZoneName')?.value;
		return off ?? '';
	}

	function darkRangeLabel(min: number, startIso: string | null, endIso: string | null): string {
		// Bug 2: a zero-length (or absent) darkness window gets real copy, not
		// a placeholder artefact like "0 min (—–—)".
		if (min <= 0 || !startIso || !endIso) return 'No darkness window tonight';
		// Bug 3: with the boundary refinement, start < end whenever duration>0;
		// the two can no longer collapse to the same displayed minute. Format
		// each end in UK local with its own zone label (honest at transitions).
		return `${min} min (${ukLocalHhmmWithZone(startIso)}–${ukLocalHhmmWithZone(endIso)})`;
	}

	const macholSource = $derived(`${b.machol.source}, verified ${b.machol.checkDate}`);
	const burstLine = 'Aurora comes in bursts and can stay quiet even under good conditions. These numbers say the stage is set — not that the curtain will rise.';
	const eyeLine = 'A camera will always show more than the naked eye — these conditions are rated for what you can see without one.';
</script>

<svelte:head>
	<title>Solas — aurora tonight in Scotland</title>
</svelte:head>

<header>
	<h1>Solas</h1>
	<p class="lede">Tonight's aurora, at a Scottish location near you. Four plain facts, each from its source. Naked-eye calibrated.</p>
	<p class="asof">As of {clock(b.buildUtc)}</p>
</header>

<section class="facts-intro">
	<p><strong>Geomagnetic activity</strong> — the engine. <strong>Threshold</strong> — is your latitude clear? <strong>Darkness + moon</strong> — are you dark enough? <strong>Cloud</strong> — what's between you and the sky?</p>
</section>

{#each b.regions as st (st.region.slug)}
	<article class="region" aria-label={st.region.name}>
		<h2>{st.region.name}</h2>
		<p class="rec {st.recommendation}">{recLabel(st.recommendation)}</p>

		<div class="facts">
			<div class="fact">
				<h3>1. Geomagnetic activity</h3>
				<p>Current estimated Kp: <strong>{st.facts.f1.currentKp === null ? '—' : st.facts.f1.currentKp.toFixed(1)}</strong> (roughly {st.facts.f1.durationAtLevelMin ?? '—'} mins sitting at or near this level in the recent record)</p>
				<p>Tonight's window forecast Kp: <strong>{st.facts.f1.windowKp === null ? '—' : st.facts.f1.windowKp.toFixed(1)}</strong></p>
				<small>{st.facts.f1.source}</small>
			</div>

			<div class="fact">
				<h3>2. Threshold clearance</h3>
				<p>GeoMagnetic latitude {st.facts.f2.magLat.toFixed(0)}° (boundary {st.facts.f2.boundary.toFixed(0)}° at this Kp) — {st.facts.f2.cleared ? 'clear' : 'not clear'}.</p>
				<p class="machol">{b.machol.line}</p>
				<small>{st.facts.f2.source}. {macholSource}.</small>
			</div>

			<div class="fact">
				<h3>3. Darkness + moon</h3>
				<p>Requires {st.facts.f3.label}. {darkRangeLabel(st.facts.f3.darkForMin, st.facts.f3.startDark?.toISOString() ?? null, st.facts.f3.endDark?.toISOString() ?? null)}.</p>
				<p>{st.facts.f3.moonClause}</p>
				<small>Editorial darkness pivot anchored to NOAA's G1 (Kp5) threshold. Lunar phase/altitude from Meeus.</small>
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

		{#if st.allPositive}
			<p class="burst">{burstLine}</p>
		{/if}
	</article>
{/each}

<section class="ranking">
	<h2>Tonight's best options</h2>
	{#if b.noTieTautology}
		<p><strong>No strong options tonight.</strong> On tonight's forecast every region clears the same gates — a tied field, and cloud data is unavailable, so nothing ranks above anything else. The cards above are the honest read.</p>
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

<p class="eye">{eyeLine}</p>

<footer>
	<p>{b.attribution[0]} · {b.attribution[1]}</p>
	<p class="asof-sm">Data fetched {clock(b.buildUtc)}. Scheduled updates: 14:00 / 19:00 / 22:00 UTC.</p>
</footer>

<style>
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
		color: #dbe6f2;
		padding: 0.75rem 0;
		border-bottom: 1px solid #1c2a40;
		margin: 1rem 0 1.5rem;
	}
	.region {
		padding: 1.1rem 0;
		border-bottom: 1px solid #14202f;
	}
	.region h2 {
		margin: 0 0 0.25rem;
		font-size: 1.3rem;
		color: #f2f7fc;
	}
	.rec {
		margin: 0 0 0.75rem;
		font-weight: 600;
	}
	.rec.worth-checking {
		color: #7ad99a;
	}
	.rec.not-tonight {
		color: #d98a7a;
	}
	.rec.unavailable {
		color: #8fa3bd;
	}
	.facts {
		display: grid;
		gap: 0.6rem;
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
	.facts .fact small {
		color: #7f93ad;
		font-size: 0.8rem;
	}
	.machol {
		font-style: italic;
		color: #c8d6e8;
	}
	.caveat {
		font-size: 0.85rem;
		color: #a9bdd6;
	}
	.burst {
		margin-top: 0.75rem;
		padding: 0.6rem 0.8rem;
		border-left: 3px solid #5fa8d3;
		background: rgba(95, 168, 211, 0.08);
	}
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
		margin-top: 2rem;
		padding-top: 1rem;
		border-top: 1px solid #14202f;
		font-size: 0.85rem;
		color: #8fa3bd;
	}
</style>