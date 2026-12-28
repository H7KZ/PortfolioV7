<script setup lang="ts">
const {
	meta,
	title,
	description,
	linkLabel,
	href,
	external = false,
	level = 'h3'
} = defineProps<{
	meta?: string | null
	title: string
	description?: string | null
	linkLabel?: string | null
	href?: string | null
	external?: boolean | null
	level?: 'h3' | 'h4'
}>()

const localize = useHref()
const { trackLink } = useAnalytics()
const { newTabLabel } = useSiteText()
const target = computed(() => (href ? (external ? href : localize(href)) : null))
</script>

<template>
	<li
		class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-line py-5 wrap-anywhere md:gap-x-8 md:py-6 roomy:grid-cols-[240px_minmax(0,1fr)_auto]"
		:class="
			target
				? 'group transition-colors duration-150 ease-(--ease) has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus'
				: ''
		"
	>
		<p v-if="meta" class="col-start-1 row-start-1 type-mono-label text-mute">{{ meta }}</p>
		<div class="col-start-1 row-start-2 flex flex-col gap-1.5 lg:gap-1 roomy:col-start-2 roomy:row-start-1">
			<component :is="level" class="type-h3 text-ink md:type-h4">{{ title }}</component>
			<p v-if="description" class="type-body text-ink-soft">{{ description }}</p>
		</div>
		<!-- Where room is short the arrow alone shows that the row is a link; the label would add a third line to each. -->
		<NuxtLink
			v-if="target"
			:to="target"
			:external="external || undefined"
			:target="external ? '_blank' : undefined"
			:rel="external ? 'noopener' : undefined"
			class="col-start-2 row-span-2 row-start-1 flex items-center gap-2 type-mono-s whitespace-nowrap text-accent no-underline group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none narrow:text-lg roomy:col-start-3 roomy:row-span-1"
			@click="trackLink(href ?? '')"
		>
			<span class="sr-only">{{ title }}: </span><span class="narrow:sr-only">{{ splitGlyphs(linkLabel).text }}</span>
			<template v-if="external">
				<span aria-hidden="true">↗</span>
				<span v-if="newTabLabel" class="sr-only">{{ newTabLabel }}</span>
			</template>
			<ArrowGlyph v-else />
		</NuxtLink>
		<p
			v-else-if="linkLabel"
			class="col-start-1 type-mono-s text-mute wide:col-start-2 wide:row-span-2 wide:row-start-1 wide:text-right roomy:col-start-3 roomy:row-span-1"
		>
			{{ linkLabel }}
		</p>
	</li>
</template>
