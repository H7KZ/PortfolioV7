<script setup lang="ts">
import type { MediaView } from '#shared/types/content'

const { image, openLabel, closeLabel } = defineProps<{ image: MediaView; openLabel: string; closeLabel?: string | null }>()

const dialog = useTemplateRef<HTMLDialogElement>('dialog')
const open = ref(false)

async function show(): Promise<void> {
	open.value = true
	await nextTick()
	dialog.value?.showModal()
	document.documentElement.style.overflow = 'hidden'
}

function onClose(): void {
	open.value = false
	document.documentElement.style.overflow = ''
}

onBeforeUnmount(() => {
	if (open.value) onClose()
})
</script>

<template>
	<!-- A real link, so the image also opens without JavaScript and in a new tab. -->
	<a
		:href="image.url"
		class="group/zoom absolute inset-0 cursor-zoom-in -outline-offset-4"
		:aria-label="`${openLabel}: ${image.alt}`"
		@click.exact.prevent="show"
	>
		<span
			class="absolute right-3 bottom-3 grid size-9 place-items-center rounded-sm border border-line-strong bg-bg text-ink transition-opacity duration-150 ease-(--ease) md:opacity-0 md:group-hover/zoom:opacity-100 md:group-focus-visible/zoom:opacity-100"
			aria-hidden="true"
		>
			<svg class="size-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
				<path d="M9.5 2H14v4.5M6.5 14H2V9.5M14 2 9 7M2 14l5-5" />
			</svg>
		</span>
	</a>
	<dialog
		v-if="open"
		ref="dialog"
		class="m-0 h-dvh max-h-none w-screen max-w-none bg-bg p-0 backdrop:bg-bg"
		:aria-label="image.alt"
		@close="onClose"
		@click.self="dialog?.close()"
	>
		<!-- On a phone the image stays wider than the screen and scrolls, because a desktop page squeezed to 350 px cannot be read. -->
		<div class="h-full overflow-auto md:grid md:place-items-center md:p-10" @click.self="dialog?.close()">
			<img
				:src="image.url"
				:srcset="avifSrcset(image) ?? webpSrcset(image)"
				sizes="(min-width: 768px) 100vw, 1100px"
				:alt="image.alt"
				:width="image.width ?? undefined"
				:height="image.height ?? undefined"
				class="block h-auto w-[1100px] max-w-none max-md:mt-18 md:max-h-[calc(100dvh-80px)] md:w-auto md:max-w-full"
			/>
		</div>
		<button
			type="button"
			class="fixed top-3.5 right-5 grid size-target place-items-center rounded-md border border-line-strong bg-bg text-ink hover:bg-surface-2"
			:aria-label="closeLabel ?? undefined"
			@click="dialog?.close()"
		>
			<svg class="size-[22px]" viewBox="0 0 22 22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
				<path d="M5 5L17 17M17 5L5 17" />
			</svg>
		</button>
	</dialog>
</template>
