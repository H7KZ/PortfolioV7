<script setup lang="ts">
import type { Resolved } from '#shared/types/content'
import type { Experience } from '@portfolio/content'

const { entry, moreLabel, lessLabel } = defineProps<{
	entry: Resolved<Experience>
	moreLabel?: string | null
	lessLabel?: string | null
}>()

const localize = useHref()
const { newTabLabel } = useSiteText()
const detailsId = useId()
const open = ref(false)

const highlights = computed(() => withTexts(entry.highlights, 'text').slice(0, 3))
const chips = computed(() => (entry.kind === 'education' ? [] : withTexts(entry.chips, 'label').map(chip => chip.label)))
const hasDetails = computed(() => Boolean(entry.description || highlights.value.length || chips.value.length))
/** Several roles share one title, so a list of headings or buttons needs the company, the first part of the line. */
const company = computed(() => entry.organization?.split(' · ')[0])
const fullName = computed(() => [entry.role, company.value].filter(Boolean).join(', '))
/** On a phone a finished role or a school shows its dates, title and company; the rest opens on tap. */
const collapsible = computed(() => hasDetails.value && (!entry.current || entry.kind === 'education') && Boolean(moreLabel && lessLabel))
</script>

<template>
	<li class="group flex gap-3.5 md:gap-6">
		<div class="flex w-[22px] shrink-0 flex-col items-center gap-1.5 self-stretch" aria-hidden="true">
			<span class="grid h-[22px] w-[22px] shrink-0 place-items-center">
				<span v-if="entry.current" class="h-3.5 w-3.5 rounded-full bg-accent forced-colors:bg-[CanvasText]"></span>
				<span v-else class="h-2.5 w-2.5 rounded-full border-2 border-faint bg-bg"></span>
			</span>
			<span class="w-0.5 flex-1 bg-line-strong group-last:hidden"></span>
		</div>
		<div class="flex min-w-0 flex-1 flex-col items-start gap-2.5 pb-12 wrap-anywhere group-last:pb-0">
			<p v-if="entry.dates || entry.duration" class="type-mono-s text-mute">
				{{ entry.dates }}<template v-if="entry.dates && entry.duration"><span aria-hidden="true"> · </span><span class="sr-only">, </span></template
				>{{ entry.duration }}
			</p>
			<h3 class="type-h3 text-ink">
				{{ entry.role }}<span v-if="company" class="sr-only">, {{ company }}</span>
			</h3>
			<p v-if="entry.organization" class="type-mono-label text-ink-soft">
				<NuxtLink
					v-if="entry.href"
					:to="localize(entry.href)"
					:target="isExternal(entry.href) ? '_blank' : undefined"
					:rel="isExternal(entry.href) ? 'noopener' : undefined"
					class="tap-target text-ink-soft underline decoration-control underline-offset-4 transition-colors duration-150 ease-(--ease) hover:text-ink hover:decoration-accent"
					>{{ entry.organization }}<span v-if="isExternal(entry.href) && newTabLabel" class="sr-only"> {{ newTabLabel }}</span></NuxtLink
				>
				<template v-else>{{ entry.organization }}</template>
			</p>
			<button
				v-if="collapsible"
				type="button"
				class="js-only -my-1.5 inline-flex min-h-target items-center gap-2 type-mono-s text-accent md:hidden"
				:aria-expanded="open"
				:aria-controls="detailsId"
				@click="open = !open"
			>
				<span aria-hidden="true">{{ open ? '−' : '+' }}</span>{{ open ? lessLabel : moreLabel }}<span class="sr-only">: {{ fullName }}</span>
			</button>
			<div v-if="hasDetails" :id="detailsId" class="flex w-full flex-col items-start gap-2.5" :class="collapsible && !open ? 'phone-collapsed' : ''">
				<p v-if="entry.description" class="max-w-[680px] type-body text-ink-soft">{{ entry.description }}</p>
				<ul v-if="highlights.length" role="list" class="m-0 flex w-full list-none flex-col gap-1.5 p-0">
					<li v-for="highlight in highlights" :key="highlight.id ?? highlight.text" class="max-w-[680px] type-body text-ink-soft">
						<span aria-hidden="true">– </span>{{ highlight.text }}
					</li>
				</ul>
				<UiTags :tags="chips" />
			</div>
		</div>
	</li>
</template>
