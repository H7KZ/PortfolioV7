<script setup lang="ts">
const {
	quote,
	name,
	initials,
	role,
	quoteLanguage,
	large = false
} = defineProps<{
	quote: string
	name?: string | null
	initials?: string | null
	role?: string | null
	quoteLanguage?: string | null
	/** The one quote a page leads with. */
	large?: boolean
}>()

const locale = useLocaleCode()
const lang = computed(() => (quoteLanguage && quoteLanguage !== locale.value ? quoteLanguage : undefined))
</script>

<template>
	<figure class="m-0 flex flex-col border-l-2 border-accent pl-5 md:pl-7" :class="large ? 'gap-6 lg:gap-8 lg:pl-10' : 'gap-5'">
		<blockquote class="m-0" :class="large ? 'max-w-[1000px] type-quote-l text-ink' : 'type-quote text-ink-soft'" :lang="lang">
			<p>{{ quote }}</p>
		</blockquote>
		<!-- The name moves under the initials only when its longest word has no room beside them. -->
		<figcaption v-if="name || role" class="flex flex-wrap items-center gap-3">
			<span
				v-if="initials"
				class="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line-strong bg-surface-2 type-mono-s text-ink"
				aria-hidden="true"
				>{{ initials }}</span
			>
			<span class="flex flex-1 basis-[min-content] flex-col gap-0.5">
				<span v-if="name" class="type-body-medium text-ink">{{ name }}</span>
				<span v-if="role" class="type-mono-s text-mute">{{ role }}</span>
			</span>
		</figcaption>
	</figure>
</template>
