<script setup lang="ts">
import type { ContactFormConfig } from '@portfolio/content/contact-form'

import type { ContactData } from '#shared/types/content'

definePageMeta({ contactCta: false })

const data = await useContent<ContactData>('contact')
const { data: layout } = useLayoutContent()
const { calUrl } = useSiteText()
const { track, trackLink } = useAnalytics()

const page = computed(() => data.value.page)
const site = computed(() => layout.value?.site)
const headingPeriod = computed(() => page.value.heading.endsWith('.'))
const headingPlain = computed(() => (headingPeriod.value ? page.value.heading.slice(0, -1) : page.value.heading))

useSeo(() => ({
	title: page.value.meta?.title ?? page.value.heading.replace(/\n/g, ' '),
	description: page.value.meta?.description ?? page.value.intro,
	image: page.value.meta?.image,
	type: 'website'
}))
const headingFlat = computed(() => headingPlain.value.replace(/\s*\n\s*/g, ' '))
</script>

<template>
	<div class="site-container flex flex-col pb-(--section-gap) lg:flex-row lg:items-start lg:gap-12 lg:pt-18 lg:pb-36">
		<div class="flex flex-col pb-6 lg:min-w-0 lg:flex-1 lg:gap-6 lg:pb-0">
			<div class="flex flex-col gap-4 pt-9 pb-6 md:gap-5 md:pt-14 md:pb-8 lg:gap-6 lg:pt-0 lg:pb-0">
				<p class="type-mono-label text-mute">{{ page.label }}</p>
				<h1 class="type-display-l">
					<span class="whitespace-pre-line max-lg:hidden">{{ headingPlain }}</span><span class="lg:hidden">{{ headingFlat }}</span
					><span v-if="headingPeriod" class="text-accent">.</span>
				</h1>
				<p class="type-body-l text-ink-soft">{{ page.intro }}</p>
			</div>

			<ul class="flex list-none flex-col gap-2.5 p-0 lg:gap-3">
				<li v-if="site">
					<ChannelRow
						icon="@"
						:label="page.emailLabel"
						:sub="page.emailSub ?? site.email"
						:href="`mailto:${site.email}`"
						@select="trackLink('mailto:')"
					/>
				</li>
				<li v-if="site">
					<ChannelRow
						icon="in"
						:label="page.linkedinLabel"
						:sub="page.linkedinSub"
						:href="site.linkedinUrl"
						external
						@select="trackLink(site.linkedinUrl)"
					/>
				</li>
				<li v-if="calUrl">
					<ChannelRow
						:label="page.bookCallLabel"
						:sub="page.bookCallSub"
						:href="calUrl"
						external
						@select="track('book-call', { from: 'contact-channels' })"
					>
						<template #icon>cal</template>
					</ChannelRow>
				</li>
			</ul>
		</div>

		<div class="flex flex-col gap-4 lg:w-[560px] lg:shrink-0">
			<ContactForm :config="data.form as ContactFormConfig" :title="page.briefTitle" :step="page.briefStep" :sent-label="page.briefSentLabel" />
		</div>
	</div>
</template>
