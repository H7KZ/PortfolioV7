<script setup lang="ts">
/** Everything else, such as `name`, `type`, `required` or `@blur`, goes to the control itself. */
defineOptions({ inheritAttrs: false })

const model = defineModel<string>({ required: true })
const {
	id,
	label,
	error,
	hint,
	multiline = false
} = defineProps<{
	id: string
	label?: string | null
	error?: string | null
	/** Help shown under the field and read together with it. */
	hint?: string | null
	multiline?: boolean
}>()

const errorId = computed(() => `${id}-error`)
const hintId = computed(() => `${id}-hint`)
const describedBy = computed(() => [error ? errorId.value : '', hint ? hintId.value : ''].filter(Boolean).join(' ') || undefined)
/** A broken field is marked even when the CMS has no words for what is wrong. */
const invalid = computed(() => typeof error === 'string')
const control = computed(() => [
	'type-body block w-full rounded-sm border bg-bg px-3.5 py-[13px] text-ink lg:py-3 transition-[border-color,box-shadow] duration-150 ease-(--ease) placeholder:text-faint',
	invalid.value
		? 'border-danger shadow-[inset_0_0_0_1px_var(--color-danger)]'
		: 'border-control hover:border-ink-soft focus:border-accent focus:shadow-[0_0_0_1px_var(--color-accent)]',
	multiline ? 'field-sizing-content max-h-[50svh] min-h-[140px] resize-none lg:min-h-[150px] lg:resize-y' : 'min-h-13'
])
</script>

<template>
	<div class="flex flex-col gap-2">
		<label v-if="label" :for="id" class="type-body-s text-ink-soft">{{ label }}</label>
		<textarea
			v-if="multiline"
			v-bind="$attrs"
			:id="id"
			v-model="model"
			:aria-invalid="invalid ? 'true' : undefined"
			:aria-describedby="describedBy"
			:class="control"
		></textarea>
		<input v-else v-bind="$attrs" :id="id" v-model="model" :aria-invalid="invalid ? 'true' : undefined" :aria-describedby="describedBy" :class="control" />
		<p v-if="hint" :id="hintId" class="type-body-s text-mute">{{ hint }}</p>
		<FieldError v-if="error" :id="errorId" :text="error" />
	</div>
</template>
