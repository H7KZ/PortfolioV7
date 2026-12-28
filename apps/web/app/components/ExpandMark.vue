<template>
	<!-- Hidden only where a mouse can reveal it by hovering. -->
	<span
		class="absolute right-3 bottom-3 grid size-9 place-items-center rounded-sm border border-line-strong bg-bg text-ink transition-opacity duration-150 ease-(--ease) md:[@media(hover:hover)]:opacity-0 md:[@media(hover:hover)]:group-hover/zoom:opacity-100 md:[@media(hover:hover)]:group-focus-visible/zoom:opacity-100"
		aria-hidden="true"
	>
		<svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
			<path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9 7M2 14l5-5" />
		</svg>
	</span>
</template>
