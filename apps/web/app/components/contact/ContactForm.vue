<script lang="ts">
interface Answer {
	ok: boolean
	code?: string
	errors?: ContactFormErrors
}

/** The message on its way. It outlives the form, because the visitor can switch the language or leave before the answer comes. */
let pending: { form: ReturnType<typeof initialContactValues>; answer: Promise<Answer | null> } | null = null
</script>

<script setup lang="ts">
import {
	buildContactSchema,
	contactFieldErrors,
	initialContactValues,
	MESSAGE_MAX_LENGTH,
	MESSAGE_MIN_LENGTH,
	type ContactFormConfig,
	type ContactFormErrors
} from '@portfolio/content/contact-form'

import type { ContactData } from '#shared/types/content'

const { page, config } = defineProps<{ page: ContactData['page']; config: ContactFormConfig }>()

/** In the order they appear. The last two sit in the closed part. */
const FIELDS = ['fullName', 'email', 'message', 'budget', 'company', 'deadline'] as const
type Field = (typeof FIELDS)[number]

const locale = useLocaleCode()
const localePath = useLocalePath()
const { calUrl } = useSiteText()
const { track } = useAnalytics()
const router = useRouter()
const { query, path: ownPath } = useRoute()

const topics = computed(() => withTexts(config.projectType.options, 'label'))
const budgets = computed(() => withTexts(config.budget.options, 'label'))
/** `?topic=` from a service card, as long as the form still offers it. */
const topic = topics.value.find(option => option.key === query.topic)?.key ?? ''

const { restored, keep } = useContactDraft()
const restoredFields = () => Object.fromEntries(FIELDS.map(field => [field, restored[field] ?? '']))
const saysSent = query.sent === '1'
const form = ref({ ...initialContactValues(), ...(saysSent ? {} : restoredFields()), projectType: topic })
const website = ref('')

/** Names one message, so the server stores it once however often it is sent. Old browsers go without. */
const newId = (): string => globalThis.crypto.randomUUID?.() ?? ''
const submissionId = useState('contact-submission', newId)
if (restored.submissionId) submissionId.value = restored.submissionId

const errors = ref<ContactFormErrors>({})
const failure = ref<string | null>(null)
const submitted = ref(false)
const sending = ref(false)
let isGone = false
onBeforeUnmount(() => (isGone = true))
const hydrated = ref(false)
/** The first name of the sender once the message is in. Empty when the page only knows that it was sent. */
const sentName = ref<string | null>(saysSent ? '' : null)

const summary = useTemplateRef<HTMLElement>('summary')
const successTitle = useTemplateRef<HTMLElement>('successTitle')
const advanced = useTemplateRef<HTMLDetailsElement>('advanced')

const saveDraft = keep(() => {
	const { fullName, email, message, budget, company, deadline, projectType } = form.value
	if (sentName.value !== null || !(fullName || email || message || budget || company || deadline)) return null
	return { fullName, email, message, budget, company, deadline, projectType, submissionId: submissionId.value }
})

const schema = computed(() => buildContactSchema(config))
const broken = computed(() => FIELDS.filter(field => errors.value[field] !== undefined))
const topicLine = computed(() => {
	const chosen = topics.value.find(option => option.key === form.value.projectType)
	return chosen && config.topicLine ? config.topicLine.replace('{topic}', () => chosen.label) : ''
})

function fieldId(field: Field): string {
	return `contact-${field}`
}

function plainLabel(field: Field): string {
	return (config[field].label ?? '').replace(/\s*\*$/, '')
}

function inlineLabel(field: Field): string {
	const label = plainLabel(field)
	return label.charAt(0).toLocaleLowerCase(locale.value) + label.slice(1)
}

/** The summary sentence with {fields} replaced by in-page links, joined the way the locale joins a list. */
const summaryParts = computed(() => {
	const template = broken.value.length === 1 ? config.validation.summaryOne : config.validation.summaryMany
	const named = broken.value.filter(plainLabel)
	if (!template || !named.length) return []
	const [before = '', after = ''] = template.replace('{count}', String(broken.value.length)).split('{fields}')
	const list = new Intl.ListFormat(locale.value, { type: 'conjunction' }).formatToParts(named.map(field => `\u0000${field}`))
	return [{ text: before }, ...list.map(part => (part.type === 'element' ? { field: part.value.slice(1) as Field } : { text: part.value })), { text: after }]
})

/** The CMS stores plain ASCII addresses, so a domain such as `příklad.cz` is checked and sent as `xn--...`. */
function asciiEmail(email: string): string {
	const [, name, domain] = email.trim().match(/^(.+@)([^@\s/:?#]*[^ -~][^@\s/:?#]*)$/) ?? []
	if (!name || !domain) return email
	try {
		return name + new URL(`http://${domain}`).hostname
	} catch {
		return email
	}
}

function values() {
	return { ...form.value, email: asciiEmail(form.value.email) }
}

function findErrors(): ContactFormErrors {
	const parsed = schema.value.safeParse(values())
	const found = parsed.success ? {} : contactFieldErrors(parsed.error)
	// Figma shows the too-short text for an empty message; the shared schema reports it as required.
	if (found.message !== undefined && config.validation.tooShort && form.value.message.trim() === '') found.message = config.validation.tooShort
	return found
}

function failureText(code: unknown): string {
	if (code === 'rate_limited') return config.errorRateLimited || config.errorMessage
	if (code === 'forbidden' || code === 'invalid') return config.errorForbidden || config.errorMessage
	return config.errorMessage
}

/** Takes over the answer of the server: errors of single fields where it named them, else one text for the whole form. */
function refuse(code: unknown, found: ContactFormErrors = {}): void {
	const tooLong = code === 'too_long' || code === 'too_large'
	errors.value =
		tooLong && Object.keys(found).length === 0 ? { message: config.validation.tooLong?.replace('{max}', String(MESSAGE_MAX_LENGTH)) ?? '' } : found
	failure.value = broken.value.length ? null : failureText(code)
}

/** After a refused form without JavaScript the address names the field but not what was in it, so this is the fault the browser lets through. */
function refusedField(): ContactFormErrors {
	const field = FIELDS.find(name => name === query.field)
	if (!field || (query.error !== 'invalid' && query.error !== 'too_long')) return {}
	const { required, invalidEmail, invalidOption, invalidDate, tooShort, tooLong } = config.validation
	const limits: Partial<Record<Field, number>> = { fullName: 100, email: 254, message: MESSAGE_MAX_LENGTH, company: 100 }
	const faults: Partial<Record<Field, string | null>> = {
		email: invalidEmail,
		message: tooShort || required,
		budget: invalidOption,
		deadline: invalidDate
	}
	const isTooLong = query.error === 'too_long' || !(field in faults)
	return { [field]: (isTooLong ? tooLong?.replace('{max}', String(limits[field] ?? '')) : faults[field]) ?? '' }
}

if (query.error && sentName.value === null) refuse(query.error, refusedField())
const isOpenFromServer = errors.value.company !== undefined || errors.value.deadline !== undefined

function openAdvanced(): void {
	if (advanced.value) advanced.value.open = true
}

/** Safari moves the focus without scrolling there, which would leave the thanks or the error off the screen. */
function show(target: HTMLElement | null | undefined): void {
	target?.focus()
	target?.scrollIntoView({ block: 'center' })
}

async function showProblem(): Promise<void> {
	submitted.value = true
	if (errors.value.company !== undefined || errors.value.deadline !== undefined) openAdvanced()
	await nextTick()
	if (summary.value) show(summary.value)
	else if (broken.value[0]) focusField(broken.value[0])
}

function focusField(field: Field): void {
	if (field === 'company' || field === 'deadline') openAdvanced()
	const target = document.querySelector<HTMLElement>(field === 'budget' ? `#${fieldId(field)} input` : `#${fieldId(field)}`)
	show(target)
}

/** After a failed send, leaving a field checks it, and typing only takes errors away. */
function check(field: Field): void {
	if (submitted.value) errors.value[field] = findErrors()[field]
}
for (const field of FIELDS) {
	watch(
		() => form.value[field],
		() => {
			if (errors.value[field] !== undefined && errors.value[field] !== findErrors()[field]) errors.value[field] = undefined
		}
	)
}

/** Phone keyboards offer "next" on these fields, so Enter goes on to the next empty one and sends when none is left. */
function goOn(event: KeyboardEvent, following: Field[]): void {
	const next = following.find(field => !form.value[field].trim())
	if (!next || event.isComposing) return
	event.preventDefault()
	focusField(next)
}

async function submit(): Promise<void> {
	if (sending.value) return
	failure.value = null
	errors.value = findErrors()
	if (broken.value.length) return showProblem()

	const answer = $fetch<Answer>('/api/contact', {
		method: 'POST',
		body: { locale: locale.value, submissionId: submissionId.value, website: website.value, values: values() },
		ignoreResponseError: true,
		// The server itself gives up after about twenty seconds. Sending again is safe, it knows the id.
		timeout: 30_000
	}).catch(() => null)
	pending = { form: { ...form.value }, answer }
	return finish(pending)
}

async function finish(message: NonNullable<typeof pending>): Promise<void> {
	sending.value = true
	const response = await message.answer
	// The form of the other language, or the next one that opens, takes the answer over. The address changes a moment before this form goes.
	if (isGone || router.currentRoute.value.path !== ownPath) return
	pending = null
	sending.value = false

	if (!response?.ok) {
		refuse(response?.code, response?.errors)
		return showProblem()
	}

	track('contact-sent')
	// The thanks show what was sent, not what was typed while it was on its way.
	form.value = message.form
	sentName.value = form.value.fullName.trim().split(/\s+/)[0] ?? ''
	submissionId.value = newId()
	saveDraft()
	await nextTick()
	show(successTitle.value)
}

async function reset(): Promise<void> {
	form.value = { ...initialContactValues(), projectType: topic }
	errors.value = {}
	submitted.value = false
	sentName.value = null
	await nextTick()
	focusField('fullName')
}

const briefState = computed(() => (sentName.value !== null ? page.briefSentLabel : page.briefStep))
const successHeading = computed(() => {
	const title = sentName.value ? config.success?.title?.replace('{name}', () => sentName.value ?? '') : config.success?.titleNoName
	return title ?? ''
})

onMounted(() => {
	hydrated.value = true
	if (saysSent && Object.keys(restored).length) {
		// A bookmark or the history says "sent", but the message is still here.
		Object.assign(form.value, restoredFields())
		sentName.value = null
	}
	// Shown only now, because the page from the server cannot know them.
	form.value.projectType ||= restored.projectType ?? ''
	if (form.value.company || form.value.deadline) openAdvanced()

	if (sentName.value !== null) {
		saveDraft()
		show(successTitle.value)
	} else if (query.error) {
		// The address carries only a code. With the text still here the form can say which field it is about.
		const found = ['invalid', 'too_long', 'too_large'].includes(String(query.error)) ? findErrors() : {}
		if (Object.keys(found).length) refuse(query.error, found)
		void showProblem()
	} else if (pending) void finish(pending)
})

if (query.sent || query.error) {
	// A reload must not thank or complain again.
	onNuxtReady(() => {
		const { sent, error, field: _field, ...rest } = router.currentRoute.value.query
		if (sent || error) void router.replace({ query: rest })
	})
}
</script>

<template>
	<section id="brief" class="flex flex-col gap-4.5 rounded-lg border border-line bg-surface p-5 md:p-7 lg:gap-5" aria-labelledby="brief-title">
		<div v-if="page.briefTitle || briefState" class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
			<h2 v-if="page.briefTitle" id="brief-title" class="type-h3">{{ page.briefTitle }}</h2>
			<p v-if="briefState" class="type-mono-s" :class="sentName !== null ? 'text-accent' : 'text-mute'">{{ briefState }}</p>
		</div>

		<div v-if="sentName !== null" class="flex min-w-0 flex-col items-start gap-4.5 lg:gap-5">
			<div class="flex flex-col items-start gap-4 pt-2">
				<span class="grid h-12 w-12 place-items-center rounded-full bg-accent-soft type-mono-m text-accent" aria-hidden="true">✓</span>
				<h3 v-if="successHeading" ref="successTitle" tabindex="-1" class="type-h3 outline-none">{{ successHeading }}</h3>
				<MailText v-if="config.success?.body" :text="config.success.body" class="type-body text-ink-soft" />
			</div>
			<details v-if="form.message && plainLabel('message')" class="group w-full border-y border-line">
				<summary class="flex min-h-target cursor-pointer list-none items-center gap-2.5 type-body-s text-ink-soft [&::-webkit-details-marker]:hidden">
					<span class="type-mono-m text-accent" aria-hidden="true"
						><span class="group-open:hidden">+</span><span class="hidden group-open:inline">−</span></span
					>
					{{ plainLabel('message') }}
				</summary>
				<p class="pb-3.5 type-body-s break-words whitespace-pre-line text-ink-soft">{{ form.message.trim() }}</p>
			</details>
			<div class="flex w-full flex-col items-center gap-3 md:flex-row md:gap-6">
				<UiButton
					v-if="calUrl && page.bookCallLabel"
					kind="secondary"
					:href="calUrl"
					external
					class="max-md:w-full"
					@click="track('book-call', { from: 'contact-sent' })"
				>
					<GlyphLabel :text="page.bookCallLabel" new-tab />
				</UiButton>
				<a
					v-if="config.success?.sendAnotherLabel"
					:href="localePath('/contact')"
					class="inline-flex min-h-target items-center type-body-s text-ink-soft underline decoration-control underline-offset-4 transition-colors duration-150 ease-(--ease) hover:text-ink hover:decoration-accent"
					@click.prevent="reset"
					>{{ config.success.sendAnotherLabel }}</a
				>
			</div>
		</div>

		<!-- Until the app is ready the browser itself checks the fields and sends the form. -->
		<form
			v-else
			:id="CONTACT_FORM_ID"
			method="post"
			action="/api/contact"
			:novalidate="hydrated"
			class="flex min-w-0 flex-col gap-4.5 lg:gap-5"
			@submit.prevent="submit"
		>
			<input type="hidden" name="locale" :value="locale" />
			<input type="hidden" name="submissionId" :value="submissionId" />
			<input type="hidden" name="projectType" :value="form.projectType" />
			<input v-model="website" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="sr-only" />

			<div
				v-if="failure || summaryParts.length"
				ref="summary"
				tabindex="-1"
				role="alert"
				class="flex items-start gap-2.5 rounded-[8px] border border-danger bg-danger-soft px-4 py-3.5 type-body-s text-ink"
			>
				<span aria-hidden="true" class="type-mono-s text-danger">!</span>
				<MailText v-if="failure" :text="failure" :body="form.message" class="min-w-0 flex-1" />
				<p v-else class="min-w-0 flex-1">
					<template v-for="(part, index) in summaryParts" :key="index">
						<a
							v-if="'field' in part && part.field"
							:href="`#${fieldId(part.field)}`"
							class="whitespace-nowrap text-ink underline decoration-danger underline-offset-4"
							@click.prevent="focusField(part.field)"
							>{{ inlineLabel(part.field) }}</a><template v-else>{{ part.text }}</template>
					</template>
				</p>
			</div>

			<div class="grid items-start gap-4 wide:grid-cols-2">
				<UiField
					:id="fieldId('fullName')"
					v-model="form.fullName"
					name="fullName"
					type="text"
					:label="config.fullName.label"
					:placeholder="config.fullName.placeholder"
					autocomplete="name"
					enterkeyhint="next"
					required
					:error="errors.fullName"
					@blur="check('fullName')"
					@keydown.enter="goOn($event, ['email', 'message'])"
				/>
				<UiField
					:id="fieldId('email')"
					v-model="form.email"
					name="email"
					type="email"
					:label="config.email.label"
					:placeholder="config.email.placeholder"
					autocomplete="email"
					enterkeyhint="next"
					required
					:error="errors.email"
					@blur="check('email')"
					@keydown.enter="goOn($event, ['message'])"
				/>
			</div>
			<p v-if="topicLine" class="type-body-s text-ink-soft">{{ topicLine }}</p>
			<UiField
				:id="fieldId('message')"
				v-model="form.message"
				name="message"
				multiline
				:label="config.message.label"
				:hint="config.message.hint"
				:minlength="MESSAGE_MIN_LENGTH"
				required
				:error="errors.message"
				@blur="check('message')"
			/>

			<div v-if="budgets.length" class="flex flex-col gap-3">
				<p
					v-if="config.budget.label"
					id="contact-budget-label"
					class="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 type-body-s text-ink-soft"
				>
					{{ config.budget.label }}
					<span v-if="config.budget.hint" class="type-mono-s text-faint">{{ config.budget.hint }}</span>
				</p>
				<ChoiceChips
					:id="fieldId('budget')"
					v-model="form.budget"
					name="budget"
					:options="budgets"
					aria-labelledby="contact-budget-label"
					:aria-describedby="errors.budget ? 'contact-budget-error' : undefined"
				/>
				<FieldError v-if="errors.budget" id="contact-budget-error" :text="errors.budget" />
			</div>

			<details v-if="config.advancedLabel" ref="advanced" :open="isOpenFromServer" class="group border-y border-line">
				<summary
					class="flex min-h-target cursor-pointer list-none items-center gap-2.5 py-3.5 focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-focus [&::-webkit-details-marker]:hidden"
				>
					<span class="type-mono-m text-accent" aria-hidden="true"
						><span class="group-open:hidden">+</span><span class="hidden group-open:inline">−</span></span
					>
					<span class="type-body text-ink">{{ config.advancedLabel }}</span>
					<span v-if="config.advancedHint" class="type-mono-s text-faint max-lg:hidden">{{ config.advancedHint }}</span>
				</summary>
				<div class="grid items-start gap-4 pt-2 pb-5 wide:grid-cols-2">
					<UiField
						:id="fieldId('company')"
						v-model="form.company"
						name="company"
						type="text"
						:label="config.company.label"
						:placeholder="config.company.placeholder"
						autocomplete="organization"
						:error="errors.company"
						@blur="check('company')"
					/>
					<!-- The browser cannot point at a date it refuses while this part is closed, so the limit waits for the app. -->
					<UiField
						:id="fieldId('deadline')"
						v-model="form.deadline"
						name="deadline"
						type="date"
						:label="config.deadline.label"
						:min="hydrated ? new Date().toLocaleDateString('sv') : undefined"
						:error="errors.deadline"
						@blur="check('deadline')"
					/>
				</div>
			</details>

			<div class="flex flex-col-reverse gap-4.5 roomy:flex-row roomy:items-center roomy:justify-between roomy:gap-6">
				<p v-if="config.privacyNote" class="type-mono-s text-balance text-faint roomy:min-w-0 roomy:flex-1">{{ config.privacyNote }}</p>
				<!-- Pressing the button must not leave the field first: its error would move the button away from under the finger. -->
				<UiButton
					v-if="config.sendLabel"
					type="submit"
					:aria-disabled="sending || undefined"
					class="w-full roomy:w-auto roomy:shrink-0"
					@mousedown.prevent
					>{{ (sending && config.sendingLabel) || config.sendLabel }}</UiButton
				>
			</div>
			<p role="status" class="sr-only">{{ sending ? config.sendingLabel : '' }}</p>
		</form>
	</section>
</template>
