<script setup lang="ts">
import type { HomeData } from '#shared/types/content'

const { services } = defineProps<{ services: HomeData['services'] }>()

const href = useHref()

function contactLink(topic: string | null | undefined): string {
	return `${href('/contact')}${topic ? `?topic=${encodeURIComponent(topic)}` : ''}`
}
</script>

<template>
	<ul class="grid list-none gap-3 p-0 lg:grid-cols-3 lg:gap-6">
		<li v-for="service in services" :key="service.id" class="min-w-0">
			<EngagementCard
				:label="service.label"
				:title="service.title"
				:description="service.description"
				:tags="service.chips"
				:price="service.price"
				:cta-label="service.ctaLabel"
				:cta-href="contactLink(service.topic)"
			/>
		</li>
	</ul>
</template>
