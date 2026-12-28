<script setup lang="ts">
interface NowItem {
	id?: string | null
	key: string
	value: string
	href?: string | null
	detail?: string | null
}

const { items, detailed = false } = defineProps<{ items: NowItem[]; detailed?: boolean }>()

const localize = useHref()
const { newTabLabel } = useSiteText()
</script>

<template>
	<dl class="m-0 flex flex-col">
		<div
			v-for="item in items"
			:key="item.id ?? item.key"
			class="grid gap-x-6 gap-y-1 border-b border-line last:border-b-0 md:grid-cols-[7.5rem_minmax(0,1fr)] md:items-baseline"
			:class="detailed ? 'py-5 lg:py-6' : 'py-2.5 first:pt-0 last:pb-0'"
		>
			<dt class="type-mono-s text-mute">{{ item.key }}</dt>
			<dd class="m-0" :class="detailed ? 'type-h4 text-ink' : 'type-body text-ink'">
				<NuxtLink
					v-if="item.href"
					:to="localize(item.href)"
					:target="isExternal(item.href) ? '_blank' : undefined"
					:rel="isExternal(item.href) ? 'noopener' : undefined"
					class="tap-target py-0.5 text-ink underline decoration-control underline-offset-4 transition-colors duration-150 ease-(--ease) hover:decoration-accent"
					>{{ item.value }}<span v-if="isExternal(item.href) && newTabLabel" class="sr-only"> {{ newTabLabel }}</span></NuxtLink
				>
				<template v-else>{{ item.value }}</template>
			</dd>
			<dd v-if="detailed && item.detail" class="m-0 max-w-[680px] type-body text-ink-soft md:col-start-2">{{ item.detail }}</dd>
		</div>
	</dl>
</template>
