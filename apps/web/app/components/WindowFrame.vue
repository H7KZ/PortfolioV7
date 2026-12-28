<script setup lang="ts">
import type { MediaView } from '#shared/types/content'

const {
	path,
	image,
	priority = false,
	ratio,
	zoomLabel,
	closeLabel,
	video,
	videoLabel,
	playLabel,
	pauseLabel,
	videoErrorLabel,
	sizes = '(min-width: 1024px) 840px, 100vw'
} = defineProps<{
	path?: string | null
	image: MediaView
	priority?: boolean
	/** Tailwind aspect-ratio classes that crop the image area. Without them the window takes the image's own shape. */
	ratio?: string
	/** Makes the image and the running video open full size; the text is the accessible name of that control. */
	zoomLabel?: string | null
	closeLabel?: string | null
	/** A silent clip that replaces the image once the visitor starts it. */
	video?: MediaView | null
	videoLabel?: string | null
	playLabel?: string | null
	pauseLabel?: string | null
	videoErrorLabel?: string | null
	sizes?: string
}>()

/** Figma drops the projects/ segment from the path on a phone. */
const compactPath = computed(() => path?.replace(/^~\/projects\//, '~/'))
const player = useTemplateRef<HTMLVideoElement & { webkitEnterFullscreen?: () => void }>('player')
const started = ref(false)
const playing = ref(false)
const failed = ref(false)

async function togglePlay(): Promise<void> {
	failed.value = false
	started.value = true
	await nextTick()
	if (!player.value) return
	if (player.value.paused) await player.value.play().catch(() => {})
	else player.value.pause()
}

function onVideoError(): void {
	started.value = false
	playing.value = false
	failed.value = true
}

function enlargeVideo(): void {
	// An iPhone lets only the video itself fill the screen, through its own method.
	if (player.value?.requestFullscreen) player.value.requestFullscreen().catch(() => {})
	else player.value?.webkitEnterFullscreen?.()
}

/** The page has its own buttons; the full screen has none, so the browser's appear there. */
function onFullscreenChange(): void {
	if (player.value) player.value.controls = document.fullscreenElement === player.value
}

const zoomable = computed(() => Boolean(zoomLabel && closeLabel) && !started.value)
const imageShape = computed(() => (!ratio && image.width && image.height ? `${image.width} / ${image.height}` : undefined))
</script>

<template>
	<div class="overflow-hidden rounded-lg border border-line bg-surface">
		<!-- The path takes only the room that is left, so the button moves to a line of its own when large text fills the bar. -->
		<div class="flex flex-wrap items-center gap-[7px] border-b border-line px-3 py-2.5 lg:gap-2 lg:px-4 lg:py-3">
			<span v-for="dot in 3" aria-hidden="true" :key="dot" class="h-2 w-2 shrink-0 rounded-full bg-line-strong lg:h-2.5 lg:w-2.5"></span>
			<span class="hidden h-px w-2 shrink-0 lg:block" aria-hidden="true"></span>
			<template v-if="path">
				<span v-if="compactPath !== path" aria-hidden="true" class="flex-1 truncate type-mono-s text-faint md:hidden">{{ compactPath }}</span>
				<span aria-hidden="true" class="flex-1 truncate type-mono-s text-faint" :class="{ 'hidden md:inline': compactPath !== path }">{{ path }}</span>
			</template>
			<button
				v-if="video && playLabel && pauseLabel"
				type="button"
				class="js-only tap-target -my-1 ml-auto inline-flex max-w-full shrink-0 items-center gap-2 rounded-sm border border-transparent bg-accent px-[9px] py-[3px] type-mono-s text-accent-ink transition-colors duration-150 ease-(--ease) hover:bg-accent-hover"
				@click="togglePlay"
			>
				<svg class="size-2.5 shrink-0" viewBox="0 0 12 12" fill="currentColor" aria-hidden="true">
					<path v-if="playing" d="M2 1h3v10H2zM7 1h3v10H7z" />
					<path v-else d="M2 .8 11 6 2 11.2z" />
				</svg>
				{{ playing ? pauseLabel : (failed && videoErrorLabel) || playLabel }}
			</button>
			<span v-if="video" class="sr-only" role="status">{{ failed ? videoErrorLabel : '' }}</span>
		</div>
		<div class="relative bg-surface-2" :class="ratio ?? (imageShape ? undefined : 'aspect-16/10')" :style="{ aspectRatio: imageShape }">
			<!-- The link over the picture already carries its description. -->
			<ResponsiveImage :image="image" :alt="zoomable ? '' : undefined" :priority="priority" :sizes="sizes" />
			<template v-if="video && started">
				<video
					ref="player"
					class="absolute inset-0 h-full w-full object-cover [&:fullscreen]:object-contain"
					:src="video.url"
					:aria-label="videoLabel ?? undefined"
					muted
					loop
					playsinline
					@play="playing = true"
					@pause="playing = false"
					@error="onVideoError"
					@fullscreenchange="onFullscreenChange"
				></video>
				<button
					v-if="zoomLabel"
					type="button"
					class="group/zoom absolute inset-0 cursor-zoom-in -outline-offset-4 focus-visible:shadow-[inset_0_0_0_6px_var(--color-bg)]"
					:aria-label="[zoomLabel, videoLabel].filter(Boolean).join(': ')"
					@click="enlargeVideo"
				>
					<ExpandMark />
				</button>
			</template>
			<ImageZoom v-if="zoomLabel && zoomable" :image="image" :open-label="zoomLabel" :close-label="closeLabel" />
		</div>
	</div>
</template>
