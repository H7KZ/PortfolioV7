<script setup lang="ts">
import type { TocItem } from '#shared/types/content'

const {
	label,
	items,
	lang,
	rail = false
} = defineProps<{
	label: string | null | undefined
	items: TocItem[]
	/** Language of the headings when the page has another one. */
	lang?: string
	/** The box beside the text on a wide screen, which marks the section being read. Smaller screens get the folded one above the text. */
	rail?: boolean
}>()

const labelId = useId()
const active = ref<string>()
const mounted = ref(false)

/** The last heading that reached the top is being read. The end of the page belongs to the last section, which may be too short to get there. */
function mark(): void {
	const headings = items.flatMap(({ id }) => document.getElementById(id) ?? [])
	if (!headings[0]) return
	// Twice the distance at which a link to the heading stops, so the section just opened counts and the next one does not.
	const { scrollHeight, clientHeight } = document.documentElement
	const stop = Number.parseFloat(getComputedStyle(headings[0]).scrollMarginTop)
	const passed = headings.filter(heading => heading.getBoundingClientRect().top <= 2 * stop)
	const atEnd = window.scrollY > 0 && window.scrollY + clientHeight >= scrollHeight - 2
	active.value = (atEnd ? headings : passed).at(-1)?.id
}

onMounted(() => {
	mounted.value = true
	if (!rail) return
	mark()
	window.addEventListener('scroll', mark, { passive: true })
	window.addEventListener('resize', mark)
})
onBeforeUnmount(() => {
	window.removeEventListener('scroll', mark)
	window.removeEventListener('resize', mark)
})
</script>

<template>
	<nav
		v-if="rail && label && items.length"
		:aria-labelledby="labelId"
		class="sticky top-24 order-last hidden w-[280px] shrink-0 flex-col items-start gap-3 rounded-md border border-line bg-surface p-5 print:hidden! roomy:flex"
	>
		<p :id="labelId" class="type-mono-label text-mute">{{ label }}</p>
		<a
			v-for="item in items"
			:key="item.id"
			:href="`#${item.id}`"
			:lang="lang"
			:aria-current="active === item.id ? 'location' : undefined"
			class="flex w-full items-center gap-2.5 type-body-s no-underline transition-colors duration-150 ease-(--ease) before:h-4 before:w-0.5 before:shrink-0 before:content-['']"
			:class="active === item.id ? 'text-ink before:bg-accent forced-colors:before:bg-[CanvasText]' : 'text-mute before:bg-line-strong hover:text-ink'"
			>{{ item.text }}</a
		>
	</nav>
	<nav v-else-if="label && items.length" :aria-labelledby="labelId" class="rounded-md border border-line bg-surface print:hidden roomy:hidden">
		<!-- Sent open for visitors without JavaScript. With it, the list is hidden before the first paint, so nothing jumps when the box folds. -->
		<details :open="!mounted" class="group">
			<summary
				:id="labelId"
				class="flex min-h-target cursor-pointer list-none items-center gap-2 rounded-md px-[18px] type-mono-label text-mute [&::-webkit-details-marker]:hidden"
			>
				<span aria-hidden="true" class="text-accent before:content-['+'] group-open:before:content-['\2212']"></span>{{ label }}
			</summary>
			<div class="px-[18px] pb-2.5" :class="mounted ? '' : 'nojs-only'">
				<a
					v-for="item in items"
					:key="item.id"
					:href="`#${item.id}`"
					:lang="lang"
					class="flex min-h-9 items-center py-1 type-body-s text-ink-soft no-underline transition-colors duration-150 ease-(--ease) hover:text-ink"
					>{{ item.text }}</a
				>
			</div>
		</details>
	</nav>
</template>
