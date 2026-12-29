<script setup lang="ts">
const { text, body = '' } = defineProps<{
	text: string
	/** Goes into the new e-mail, so nobody has to copy it by hand. */
	body?: string
}>()
const { trackLink } = useAnalytics()

const parts = computed(() => {
	const address = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? ''
	const start = text.indexOf(address)
	return { before: text.slice(0, start), address, after: text.slice(start + address.length) }
})

/** Half a character, as a cut emoji leaves it, would throw. Windows does not open a longer link at all, and half a message would be sent as if it were whole. */
const MAX_LINK_LENGTH = 2000
const href = computed(() => {
	const plain = `mailto:${parts.value.address}`
	const full = `${plain}?body=${encodeURIComponent(body.replace(/\p{Surrogate}/gu, '\ufffd').replace(/\n/g, '\r\n'))}`
	return body && full.length <= MAX_LINK_LENGTH ? full : plain
})
</script>

<template>
	<p>
		{{ parts.before
		}}<a v-if="parts.address" :href="href" class="text-ink underline underline-offset-4" @click="trackLink('mailto:')">{{ parts.address }}</a
		>{{ parts.after }}
	</p>
</template>
