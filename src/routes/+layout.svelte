<script lang="ts">
	// App layout — delegates theming to the page's night-sky treatment.
	let { children } = $props();
</script>

<svelte:head>
	<title>Solas — aurora tonight in Scotland</title>
	<meta
		name="description"
		content="Tonight's aurora conditions at 20 Scottish locations. Naked-eye calibrated, honest. Data from NOAA Space Weather Prediction Center and the Met Office."
	/>
</svelte:head>

{@render children()}

<style>
	:global(html),
	:global(body) {
		margin: 0;
	}
	:global(a) {
		color: #8fd0a8;
	}
	:global(*) {
		box-sizing: border-box;
	}
</style>