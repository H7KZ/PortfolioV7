<script setup lang="ts">
import type { Resolved } from '#shared/types/content'
import type { Project } from '@portfolio/content'

type Architecture = NonNullable<Resolved<Project>['architecture']>
type Edge = NonNullable<Architecture['edges']>[number]

const { architecture } = defineProps<{
	architecture: Architecture
	/** Names the button that opens the drawing on a phone. Without it the drawing is always open. */
	openLabel?: string | null
}>()

const KINDS = ['request', 'sync', 'async'] as const
const STROKE: Record<(typeof KINDS)[number], { color: string; width: number; dash?: string }> = {
	request: { color: 'var(--color-accent)', width: 2 },
	sync: { color: 'var(--color-control)', width: 1.5 },
	async: { color: 'var(--color-control)', width: 1.5, dash: '5 4' }
}

/** Keeps the separator dot at the end of a line instead of the start of the next one. */
const trailDots = (text: string) => text.replaceAll(' · ', '\u00a0· ')

/** The mono font has no arrow, so the fallback's long glyph is swapped for the drawn one. */
const observability = computed(() => architecture.observability?.split('→') ?? [])
const legend = computed(() => KINDS.filter(kind => architecture.legend?.[kind]))

const nodes = computed(() => withTexts(architecture.nodes, 'name'))
const cells = computed(() => placeNodes(nodes.value))
const outerLane = computed(() => needsOuterLane(architecture.edges ?? [], cells.value))

const open = ref(false)
const drawingId = useId()
const root = useTemplateRef<HTMLElement>('root')
const size = ref({ width: 0, height: 0 })
const drawn = ref<DrawnEdge<Edge>[]>([])

/** The lines are laid out for the normal text size of 16 px and grow with the text. */
const rem = (length: number) => `${length / 16}rem`

function measure(): void {
	if (!root.value) return
	const scale = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16
	const origin = root.value.getBoundingClientRect()
	const compact = window.matchMedia('(width < 48rem)').matches
	const boxes: Record<string, Box> = {}
	for (const element of root.value.querySelectorAll<HTMLElement>('[data-node]')) {
		const { left, top, width, height } = element.getBoundingClientRect()
		boxes[element.dataset.node!] = {
			left: (left - origin.left) / scale,
			top: (top - origin.top) / scale,
			width: width / scale,
			height: height / scale
		}
	}
	const edges = (architecture.edges ?? []).map(edge => ({ ...edge, label: (compact && edge.labelShort) || edge.label }))
	size.value = { width: origin.width / scale, height: origin.height / scale }
	drawn.value = routeEdges(edges, cells.value, boxes, size.value.width)
}

let observer: ResizeObserver | null = null
onMounted(() => {
	measure()
	observer = new ResizeObserver(() => measure())
	if (root.value) observer.observe(root.value)
	document.fonts?.ready.then(measure)
})
onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
	<figure class="m-0 flex flex-col gap-5">
		<p v-if="architecture.textAlternative" class="sr-only">{{ architecture.textAlternative }}</p>
		<button
			v-if="openLabel"
			type="button"
			class="js-only -my-1.5 inline-flex min-h-target items-center gap-2 self-start type-mono-s text-accent md:hidden"
			:aria-expanded="open"
			:aria-controls="drawingId"
			@click="open = !open"
		>
			<span aria-hidden="true">{{ open ? '−' : '+' }}</span>{{ openLabel }}
		</button>
		<div :id="drawingId" class="rounded-[12px] border border-line bg-surface p-4 md:p-6 lg:p-7" :class="openLabel && !open ? 'phone-collapsed' : ''">
			<!-- Figma draws the diagram 2px wider than the padded box, so the grid is widened to the same size. A phone with large text has no room for two columns of words, so there the drawing keeps a width and scrolls. -->
			<div class="-mr-0.5 overflow-x-auto">
				<!-- Clipped so a drawing measured at the previous width never widens the page while it is redrawn. -->
				<div ref="root" class="relative overflow-hidden max-[20rem]:min-w-75" aria-hidden="true">
					<ol
						role="list"
						class="relative z-[1] grid list-none grid-cols-2 gap-x-6 gap-y-14 p-0 md:gap-x-12 lg:gap-x-14"
						:style="outerLane ? { paddingLeft: rem(OUTER_LANE) } : undefined"
					>
						<li
							v-for="node in nodes"
							:key="node.key"
							:data-node="node.key"
							:style="{
								gridRow: cells[node.key]?.row,
								gridColumn: { left: '1', right: '2', full: '1 / -1' }[cells[node.key]?.column ?? 'full']
							}"
							class="flex min-w-0 flex-col gap-1 rounded-[8px] border py-3 pr-[13px] pl-3.5 wrap-anywhere max-[374px]:px-2.5"
							:class="node.external ? 'border-dashed border-control' : 'border-line-strong bg-surface-2'"
						>
							<span class="type-body-medium text-ink">{{ node.name }}</span>
							<span v-if="node.tech" class="type-mono-s text-mute">{{ trailDots(node.tech) }}</span>
						</li>
					</ol>
					<svg
						v-if="size.width"
						class="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
						preserveAspectRatio="none"
						:viewBox="`0 0 ${size.width} ${size.height}`"
					>
						<defs>
							<marker
								v-for="(stroke, kind) in STROKE"
								:id="`arrow-${kind}`"
								:key="kind"
								viewBox="0 0 10 10"
								refX="9"
								refY="5"
								markerWidth="10"
								markerHeight="10"
								markerUnits="userSpaceOnUse"
								orient="auto-start-reverse"
							>
								<path
									d="M 1 1 L 9 5 L 1 9"
									fill="none"
									:stroke="stroke.color"
									:stroke-width="stroke.width"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</marker>
						</defs>
						<polyline
							v-for="({ edge, points }, index) in drawn"
							:key="index"
							:data-edge="`${edge.from}>${edge.to}`"
							:points="points.join(' ')"
							fill="none"
							:stroke="STROKE[edge.kind].color"
							:stroke-width="STROKE[edge.kind].width"
							:stroke-dasharray="STROKE[edge.kind].dash"
							:marker-end="`url(#arrow-${edge.kind})`"
							:marker-start="edge.bidirectional ? `url(#arrow-${edge.kind})` : undefined"
						/>
					</svg>
					<template v-for="({ label }, index) in drawn" :key="index">
						<span
							v-if="label"
							class="pointer-events-none absolute z-[2] -translate-y-1/2 type-mono-label text-faint"
							:class="label.right === undefined ? '' : 'text-right'"
							:style="{
								top: rem(label.top),
								left: label.left === undefined ? undefined : rem(label.left),
								right: label.right === undefined ? undefined : rem(label.right)
							}"
							data-edge-label
							>{{ label.text }}</span
						>
					</template>
				</div>
			</div>

			<div v-if="legend.length || architecture.observability" class="mt-6 flex flex-col gap-3 border-t border-line pt-5">
				<ul v-if="legend.length" class="js-only m-0 flex list-none flex-wrap gap-x-6 gap-y-2.5 p-0 type-mono-label text-mute" aria-hidden="true">
					<li v-for="kind in legend" :key="kind" class="flex items-center gap-2">
						<svg width="24" height="8" viewBox="0 0 24 8">
							<line
								x1="0"
								y1="4"
								x2="24"
								y2="4"
								:stroke="STROKE[kind].color"
								:stroke-width="STROKE[kind].width"
								:stroke-dasharray="STROKE[kind].dash"
							/>
						</svg>
						{{ architecture.legend?.[kind] }}
					</li>
				</ul>
				<p v-if="architecture.observability" class="m-0 type-mono-label text-mute">
					<template v-for="(part, index) in observability" :key="index"
						><template v-if="index"><span class="sr-only">,</span><ArrowGlyph /></template>{{ part }}</template
					>
				</p>
			</div>
		</div>
		<figcaption v-if="architecture.caption" class="max-w-[680px] type-body text-ink-soft">{{ architecture.caption }}</figcaption>
	</figure>
</template>
