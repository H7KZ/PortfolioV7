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
	<!-- On phones the form comes before the other ways to write. On desktop it stands beside both. -->
	<div
		class="site-container pb-(--section-gap) lg:grid lg:grid-cols-[minmax(min-content,1fr)_minmax(0,560px)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12 lg:gap-y-6 lg:pt-18 lg:pb-36"
	>
		<div class="flex flex-col gap-4 pt-9 pb-6 md:gap-5 md:pt-14 md:pb-8 lg:gap-6 lg:pt-0 lg:pb-0">
			<h1 class="type-display-l wrap-break-word">
				<span class="whitespace-pre-line max-lg:hidden">{{ headingPlain }}</span><span class="lg:hidden">{{ headingFlat }}</span
				><span v-if="headingPeriod" class="text-accent">.</span>
			</h1>
			<p class="type-body-l text-ink-soft">{{ page.intro }}</p>
		</div>

		<ContactForm :page="page" :config="data.form as ContactFormConfig" class="lg:col-start-2 lg:row-span-2 lg:row-start-1" />

		<ul class="flex list-none flex-col gap-2.5 p-0 max-lg:mt-6 lg:gap-3">
			<li v-if="site">
				<ChannelRow icon="@" :label="page.emailLabel" :sub="page.emailSub ?? site.email" :href="`mailto:${site.email}`" @click="trackLink('mailto:')" />
			</li>
			<li v-if="site">
				<ChannelRow
					icon="in"
					:label="page.linkedinLabel"
					:sub="page.linkedinSub"
					:href="site.linkedinUrl"
					external
					@click="trackLink(site.linkedinUrl)"
				/>
			</li>
			<li v-if="calUrl">
				<ChannelRow
					icon="cal"
					:label="page.bookCallLabel"
					:sub="page.bookCallSub"
					:href="calUrl"
					external
					@click="track('book-call', { from: 'contact-channels' })"
				/>
			</li>
		</ul>
	</div>
</template>
