<script setup lang="ts">
import type { MediaView } from '#shared/types/content'

const { image, openLabel, closeLabel } = defineProps<{ image: MediaView; openLabel: string; closeLabel?: string | null }>()

const router = useRouter()
const link = useTemplateRef<HTMLAnchorElement>('link')
const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const scroller = useTemplateRef<HTMLElement>('scroller')
const picture = useTemplateRef<HTMLImageElement>('picture')
const open = ref(false)
/** Set when fitting the window would not make the picture larger than it is on the page. */
const ownWidth = ref<number>()
let hasHistoryEntry = false
/** Place of the page in the history, which the router counts. */
let pagePosition: number | undefined

async function show(): Promise<void> {
	open.value = true
	ownWidth.value = undefined
	await nextTick()
	if (!dialog.value || !link.value || !picture.value || !scroller.value) return
	// The dialog gives the focus back to where it was, and Safari does not focus a link that is clicked.
	link.value.focus({ preventScroll: true })
	dialog.value.showModal()
	document.documentElement.style.overflow = 'hidden'
	// An entry of its own, so Back closes the picture instead of leaving the page.
	pagePosition = history.state?.position
	history.pushState(history.state, '')
	hasHistoryEntry = true
	// The router takes a return to the same address for a link to it and would scroll to the top, so it skips the way back.
	router.listening = false
	window.addEventListener('popstate', onBack, { once: true })

	const pageWidth = link.value.clientWidth
	if (picture.value.offsetWidth < pageWidth * 1.1) {
		ownWidth.value = Math.min(image.width ?? Infinity, pageWidth * 2)
		await nextTick()
	}
	const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = picture.value
	scroller.value.scrollTo(
		offsetLeft + (offsetWidth * (image.focalX ?? 50)) / 100 - scroller.value.clientWidth / 2,
		offsetTop + (offsetHeight * (image.focalY ?? 50)) / 100 - scroller.value.clientHeight / 2
	)
}

function onBack({ state }: PopStateEvent): void {
	router.listening = true
	hasHistoryEntry = false
	dialog.value?.close()
	// A jump further back leads to another page, which the router has skipped too.
	if (state?.position !== pagePosition) router.replace(location.pathname + location.search + location.hash)
}

function release(): void {
	open.value = false
	document.documentElement.style.overflow = ''
}

function onClose(): void {
	release()
	if (hasHistoryEntry) history.back()
}

onBeforeUnmount(() => {
	if (open.value) release()
	window.removeEventListener('popstate', onBack)
	router.listening = true
})
</script>

<template>
	<!-- A real link, so the image also opens without JavaScript and in a new tab. -->
	<a
		ref="link"
		:href="image.url"
		class="group/zoom absolute inset-0 cursor-zoom-in -outline-offset-4"
		:aria-label="[openLabel, image.alt].filter(Boolean).join(': ')"
		@click.exact.prevent="show"
	>
		<ExpandMark />
	</a>
	<dialog
		v-if="open"
		ref="dialog"
		class="m-0 h-dvh max-h-none w-screen max-w-none bg-bg p-0 backdrop:bg-bg"
		:aria-label="image.alt || openLabel"
		@close="onClose"
	>
		<button
			type="button"
			class="fixed top-3.5 right-5 z-[1] grid size-target place-items-center rounded-md border border-line-strong bg-bg text-ink hover:bg-surface-2"
			:aria-label="closeLabel ?? undefined"
			@click="dialog?.close()"
		>
			<svg class="size-[22px]" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
				<path d="M5 5L17 17M17 5L5 17" />
			</svg>
		</button>
		<div ref="scroller" class="h-full overflow-auto overscroll-contain -outline-offset-2" tabindex="0">
			<div class="grid min-h-full w-max min-w-full place-items-center px-5 pt-18 pb-5 md:p-10" @click.self="dialog?.close()">
				<!-- On a phone the image stays wider than the screen and scrolls, because a desktop page squeezed to 350 px cannot be read. No transition: with reduced motion every element has a very short one, and the new width could not be measured at once. -->
				<img
					ref="picture"
					:src="image.url"
					:srcset="avifSrcset(image) ?? webpSrcset(image)"
					:sizes="ownWidth ? `${ownWidth}px` : '(min-width: 768px) 100vw, 1100px'"
					:alt="image.alt"
					:width="image.width ?? undefined"
					:height="image.height ?? undefined"
					class="block h-auto w-[1100px] max-w-none transition-none md:w-[min(100vw-5rem,(100dvh-5rem)*var(--ratio),var(--own-width))]"
					:style="{
						width: ownWidth && `${ownWidth}px`,
						'--ratio': (image.width ?? 16) / (image.height ?? 10),
						'--own-width': `${image.width ?? 2400}px`
					}"
				/>
			</div>
		</div>
	</dialog>
</template>
