<script lang="ts">
	// App layout — dark identity only. Palette is the sky itself.
	let { children } = $props();
</script>

<svelte:head>
	<title>Solas — aurora tonight in Scotland</title>
	<meta
		name="description"
		content="Tonight's aurora conditions at 20 Scottish locations. Naked-eye calibrated, honest. Data from NOAA Space Weather Prediction Center and the Met Office."
	/>
</svelte:head>

<div class="app">
	{@render children()}
</div>

<style>
	:global(html) {
		background: #05070d;
	}
	:global(body) {
		margin: 0;
		background: radial-gradient(120% 60% at 50% 0%, #0b1020 0%, #05070d 60%, #030409 100%);
		color: #dbe6f2;
		font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
		line-height: 1.5;
		-webkit-font-smoothing: antialiased;
	}
	:global(a) {
		color: #8fd0a8;
	}
	:global(*) {
		box-sizing: border-box;
	}
	.app {
		max-width: 900px;
		margin: 0 auto;
		padding: 1.5rem 1.25rem 4rem;
	}
	@media (prefers-reduced-motion: reduce) {
		:global(*) {
			transition: none !important;
		}
	}
</style>