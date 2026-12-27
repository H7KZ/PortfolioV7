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
	meta: string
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
		class="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-line py-5 md:gap-x-8 md:py-6 lg:grid-cols-[240px_minmax(0,1fr)_auto]"
		:class="
			target
				? 'group transition-colors duration-150 ease-(--ease) has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus'
				: ''
		"
	>
		<p class="col-start-1 row-start-1 type-mono-label text-mute">{{ meta }}</p>
		<div class="col-start-1 row-start-2 flex flex-col gap-1.5 lg:col-start-2 lg:row-start-1 lg:gap-1">
			<component :is="level" class="type-h3 text-ink md:type-h4">{{ title }}</component>
			<p v-if="description" class="type-body text-ink-soft">{{ description }}</p>
		</div>
		<!-- On a phone the arrow alone shows that the row is a link; the label would add a third line to each. -->
		<NuxtLink
			v-if="target"
			:to="target"
			:external="external || undefined"
			:target="external ? '_blank' : undefined"
			:rel="external ? 'noopener' : undefined"
			class="col-start-2 row-span-2 row-start-1 flex items-center gap-2 type-mono-s whitespace-nowrap text-accent no-underline group-hover:underline group-hover:underline-offset-4 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none max-md:text-lg lg:col-start-3 lg:row-span-1"
			@click="trackLink(href ?? '')"
		>
			<span class="sr-only">{{ title }}: </span><span class="max-md:sr-only">{{ splitGlyphs(linkLabel).text }}</span>
			<template v-if="external">
				<span aria-hidden="true">↗</span>
				<span v-if="newTabLabel" class="sr-only">{{ newTabLabel }}</span>
			</template>
			<ArrowGlyph v-else />
		</NuxtLink>
		<p v-else-if="linkLabel" class="col-start-1 type-mono-s text-mute md:col-start-2 md:row-span-2 md:row-start-1 md:text-right lg:col-start-3 lg:row-span-1">
			{{ linkLabel }}
		</p>
	</li>
</template>
