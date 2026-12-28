<script setup lang="ts">
import type { NuxtError } from '#app'

import type { ErrorsData, LayoutData } from '#shared/types/content'

const { error } = defineProps<{ error: NuxtError }>()

const locale = useLocaleCode()
const href = useHref()
/** `useRoute` still names the last page that opened, not the one that failed. */
const router = useRouter()
const { contactEmail } = useRuntimeConfig().public
const nuxtApp = useNuxtApp()
/** Follows the language: this page stays while a visitor switches it, also when nothing can be fetched any more. */
const layout = computed(() => nuxtApp.payload.data[`content:layout:${locale.value}`] as LayoutData | undefined)
const offlineTexts = useOfflineTexts()
const { data: content, error: contentError } = await useFetch<ErrorsData>('/api/content/errors', {
	key: computed(() => `content:errors:${locale.value}`),
	query: { locale }
})

const status = computed(() => error.statusCode ?? 500)
/** A request that got no answer at all has a cause without a response. */
const unanswered = computed(() => Boolean(contentError.value && !(contentError.value.cause as { response?: Response } | undefined)?.response))
const offline = computed(() => {
	const texts = offlineTexts.value?.[locale.value]
	return import.meta.client && status.value >= 500 && (unanswered.value || !navigator.onLine) && texts?.offlineTitle ? texts : null
})
const entry = computed(() => content.value?.messages?.find(message => message.status === status.value))
const title = computed(() => offline.value?.offlineTitle ?? entry.value?.title ?? content.value?.fallbackTitle ?? String(status.value))
const message = computed(() => (offline.value ? offline.value.offlineMessage : (entry.value?.message ?? content.value?.fallbackMessage)))
const suggestions = computed(() => (status.value === 404 ? withTexts(content.value?.suggestions, 'label') : []))
const codeLabel = computed(() => !offline.value && content.value?.codeLabel?.replace('{status}', String(status.value)))
const email = computed(() => layout.value?.site.email ?? contactEmail)
const domain = contactEmail.split('@')[1]!

const heading = useTemplateRef<HTMLHeadingElement>('heading')

/** An error after the first load takes the page away with its focus and the announcer of page changes. */
onMounted(() => {
	if (!nuxtApp.isHydrating) heading.value?.focus()
})
// The switch goes with the header when the texts of the other language never came.
watch(title, () => heading.value?.focus(), { flush: 'post' })

/** The error replaces the page without a route change, so leaving it has to clear it. */
function leave(target: string): void {
	clearError({ redirect: target })
}

useHead(() => ({ title: pageTitle(title.value, layout.value?.site.name ?? domain) }))
</script>

<template>
	<NuxtLayout :contact-cta="false">
		<div class="site-container flex flex-col items-start gap-6 pt-16 pb-(--section-gap) md:pt-24 lg:pt-30">
			<!-- The header, which has the logo, needs the CMS. -->
			<SiteLogo v-if="!layout" :name="domain" />
			<h1 ref="heading" tabindex="-1" class="type-display-l-lg outline-none">{{ title }}</h1>
			<p v-if="message" class="max-w-[640px] type-body-l-lg text-ink-soft">{{ message }}</p>

			<ul v-if="suggestions.length" role="list" class="flex w-full max-w-[592px] list-none flex-col gap-2.5 p-0 lg:gap-3">
				<li v-for="suggestion in suggestions" :key="suggestion.id ?? suggestion.href">
					<ChannelRow
						:icon="suggestion.icon"
						:label="suggestion.label"
						:sub="suggestion.sub"
						:href="href(suggestion.href)"
						@click.prevent="leave(href(suggestion.href))"
					/>
				</li>
			</ul>
			<UiButton v-else-if="offline?.retryLabel" @click="leave(router.currentRoute.value.fullPath)">{{ offline.retryLabel }}</UiButton>
			<template v-else>
				<a
					:href="`mailto:${email}`"
					class="inline-flex min-h-target items-center type-mono-m text-accent underline underline-offset-[3px] hover:text-accent-hover"
					><span><MailAddress :address="email" /></span
				></a>
				<UiButton v-if="content?.backLabel" kind="secondary" :to="href('/')">{{ content.backLabel }}</UiButton>
			</template>

			<p v-if="codeLabel" class="type-mono-s text-faint">{{ codeLabel }}</p>
		</div>
	</NuxtLayout>
</template>
