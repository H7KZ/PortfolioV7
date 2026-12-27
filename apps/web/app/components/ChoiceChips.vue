<script setup lang="ts">
const model = defineModel<string>({ required: true })
const { name, options } = defineProps<{ name: string; options: { key: string; label: string }[] }>()

/** The field is optional: choosing the selected chip again clears it. Arrow keys also fire click, with the new key. */
function select(key: string): void {
	model.value = model.value === key ? '' : key
}
</script>

<template>
	<!-- The look follows the native radio state, so a choice also shows before the app starts and without JavaScript. -->
	<div role="radiogroup" class="flex flex-wrap gap-2">
		<label
			v-for="option in options"
			:key="option.key"
			class="inline-flex min-h-target max-w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-control px-4 text-center type-body-s text-ink-soft transition-colors duration-150 ease-(--ease) not-has-checked:hover:border-ink-soft has-checked:border-accent has-checked:bg-accent-soft has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-focus"
		>
			<input
				type="radio"
				class="peer sr-only"
				:name="name"
				:value="option.key"
				.checked="model === option.key"
				@click="select(option.key)"
				@keyup.space.prevent="select(option.key)"
				@keydown.delete="model = ''"
			/>
			<span aria-hidden="true" class="hidden type-mono-s text-accent peer-checked:inline">✓</span>
			{{ option.label }}
		</label>
	</div>
</template>
