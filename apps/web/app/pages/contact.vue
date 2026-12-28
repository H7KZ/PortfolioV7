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
		class="site-container pb-(--section-gap) roomy:grid roomy:grid-cols-[minmax(min-content,1fr)_minmax(0,560px)] roomy:grid-rows-[auto_1fr] roomy:items-start roomy:gap-x-12 roomy:gap-y-6 roomy:pt-18 roomy:pb-36"
	>
		<div class="flex flex-col gap-4 pt-9 pb-6 md:gap-5 md:pt-14 md:pb-8 lg:gap-6 roomy:pt-0 roomy:pb-0">
			<h1 class="type-display-l wrap-break-word">
				<span class="hidden whitespace-pre-line roomy:inline">{{ headingPlain }}</span><span class="roomy:hidden">{{ headingFlat }}</span
				><span v-if="headingPeriod" class="text-accent">.</span>
			</h1>
			<p class="type-body-l text-ink-soft">{{ page.intro }}</p>
		</div>

		<ContactForm :page="page" :config="data.form as ContactFormConfig" class="roomy:col-start-2 roomy:row-span-2 roomy:row-start-1" />

		<ul role="list" class="mt-6 flex list-none flex-col gap-2.5 p-0 lg:gap-3 roomy:mt-0">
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
