<script setup lang="ts">
import type { HomeData } from '#shared/types/content'

const { services, header } = defineProps<{
	services: HomeData['services']
	/** Texts above the cards. A page that draws its own header leaves them out. */
	header?: Pick<HomeData['page']['services'], 'heading' | 'sub'>
}>()

const href = useHref()

/** A line that is the same for every service is said once, above the cards. */
const sharedPrice = computed(() => (services.every(service => service.price === services[0]?.price) ? services[0]?.price : null))

function contactLink(topic: string | null | undefined): string {
	return `${href('/contact')}${topic ? `?topic=${encodeURIComponent(topic)}` : ''}`
}
</script>

<template>
	<SectionHeader v-if="header" :heading="header.heading" :sub="header.sub">
		<p v-if="sharedPrice" class="type-body-medium text-ink">{{ sharedPrice }}</p>
	</SectionHeader>
	<p v-else-if="sharedPrice" class="mb-5 type-body-medium text-ink lg:mb-6">{{ sharedPrice }}</p>
	<ul class="grid list-none gap-3 p-0 lg:gap-6 roomy:grid-cols-3">
		<li v-for="service in services" :key="service.id" class="min-w-0">
			<EngagementCard
				:title="service.title"
				:description="service.description"
				:price="sharedPrice ? null : service.price"
				:cta-label="service.ctaLabel"
				:cta-href="contactLink(service.topic)"
			/>
		</li>
	</ul>
</template>
