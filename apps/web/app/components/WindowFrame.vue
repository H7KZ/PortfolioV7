<script setup lang="ts">
import type { MediaView } from '#shared/types/content'

const {
	path,
	image,
	placeholderKicker,
	placeholderLabel,
	placeholderSpec,
	placeholderSuffix,
	priority = false,
	ratio,
	zoomLabel,
	closeLabel,
	video,
	videoLabel,
	playLabel,
	pauseLabel,
	sizes = '(min-width: 1024px) 840px, 100vw'
} = defineProps<{
	path?: string | null
	image?: MediaView | null
	placeholderKicker?: string | null
	placeholderLabel?: string | null
	placeholderSpec?: string | null
	/** Appended to the path while the window shows a placeholder, e.g. "placeholder". */
	placeholderSuffix?: string | null
	priority?: boolean
	/** Tailwind aspect-ratio classes that crop the image area. Without them the window takes the image's own shape. */
	ratio?: string
	/** Makes the image open full size; the text is the accessible name of that link. */
	zoomLabel?: string | null
	closeLabel?: string | null
	/** A silent clip that replaces the image once the visitor starts it. */
	video?: MediaView | null
	videoLabel?: string | null
	playLabel?: string | null
	pauseLabel?: string | null
	sizes?: string
}>()

/** Figma drops the projects/ segment from the path on a phone. */
const compactPath = computed(() => path?.replace(/^~\/projects\//, '~/'))
/** Figma shows the suffix from tablet up; on a phone the path stays short. */
const suffix = computed(() => (!image && placeholderSuffix ? ` · ${placeholderSuffix}` : ''))
const player = useTemplateRef<HTMLVideoElement>('player')
const started = ref(false)
const playing = ref(false)

async function togglePlay(): Promise<void> {
	started.value = true
	await nextTick()
	if (!player.value) return
	if (player.value.paused) await player.value.play().catch(() => {})
	else player.value.pause()
}

const imageShape = computed(() => (!ratio && image?.width && image.height ? `${image.width} / ${image.height}` : undefined))
</script>

<template>
	<div class="overflow-hidden rounded-lg border border-line bg-surface">
		<div class="flex items-center gap-[7px] border-b border-line px-3 py-2.5 lg:gap-2 lg:px-4 lg:py-3">
			<span v-for="dot in 3" aria-hidden="true" :key="dot" class="h-2 w-2 shrink-0 rounded-full bg-line-strong lg:h-2.5 lg:w-2.5"></span>
			<span class="hidden h-px w-2 shrink-0 lg:block" aria-hidden="true"></span>
			<template v-if="path">
				<span v-if="compactPath !== path" aria-hidden="true" class="truncate type-mono-s text-faint md:hidden">{{ compactPath }}</span>
				<span aria-hidden="true" class="truncate type-mono-s text-faint" :class="{ 'hidden md:inline': compactPath !== path }"
					>{{ path }}<span v-if="suffix" class="max-md:hidden">{{ suffix }}</span></span
				>
			</template>
			<button
				v-if="video && playLabel && pauseLabel"
				type="button"
				class="js-only tap-target -my-1 ml-auto inline-flex shrink-0 items-center gap-2 rounded-sm bg-accent px-2.5 py-1 type-mono-s text-accent-ink transition-colors duration-150 ease-(--ease) hover:bg-accent-hover"
				@click="togglePlay"
			>
				<svg class="size-2.5" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
					<path v-if="playing" d="M2 1h3v10H2zM7 1h3v10H7z" />
					<path v-else d="M2 .8 11 6 2 11.2z" />
				</svg>
				{{ playing ? pauseLabel : playLabel }}
			</button>
		</div>
		<div class="relative bg-surface-2" :class="ratio ?? (imageShape ? undefined : 'aspect-16/10')" :style="{ aspectRatio: imageShape }">
			<ResponsiveImage v-if="image" :image="image" :priority="priority" :sizes="sizes" />
			<ScreenshotPlaceholder v-else fill :kicker="placeholderKicker" :label="placeholderLabel" :spec="placeholderSpec" />
			<video
				v-if="video && started"
				ref="player"
				class="absolute inset-0 h-full w-full object-cover"
				:src="video.url"
				:aria-label="videoLabel ?? undefined"
				muted
				loop
				playsinline
				@play="playing = true"
				@pause="playing = false"
			></video>
			<ImageZoom v-if="image && zoomLabel && !started" :image="image" :open-label="zoomLabel" :close-label="closeLabel" />
		</div>
	</div>
</template>
