<script setup lang="ts">
import type { ResumeData } from '#shared/types/content'

const data = await useContent<ResumeData>('resume')
const { track } = useAnalytics()
const locale = useLocaleCode()

const page = computed(() => data.value.page)
const cvHref = computed(() => (locale.value === 'cs' && page.value.cvLocal ? '/cs/cv.pdf' : '/cv.pdf'))
const portrait = computed(() => asMedia(page.value.portrait))
const name = computed(() => splitDot(page.value.name))
const impact = computed(() => withTexts(page.value.impact, 'label', 'value'))

const SECTIONS = [
	{ kind: 'work', header: 'experience', id: 'experience' },
	{ kind: 'ownProduct', header: 'ownProduct', id: 'products' },
	{ kind: 'leadership', header: 'leadership', id: 'leadership' },
	{ kind: 'education', header: 'education', id: 'education' }
] as const

function entries(kind: string) {
	return withTexts(data.value.experience, 'role').filter(entry => entry.kind === kind)
}

/** Two columns, or one where large text leaves no room for two. */
const COLUMNS = 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,max(8rem,40%)),1fr))]'

const sections = computed(() => SECTIONS.filter(({ kind }) => entries(kind).length))
/** The last group gets a row of its own when it would stand alone in it. */
const skillGroups = computed(() =>
	withTexts(page.value.skillGroups, 'title').map((group, index, all) => ({
		...group,
		skills: withTexts(group.skills, 'name'),
		wide: index % 4 === 0 && index === all.length - 1
	}))
)

function sub(header: (typeof SECTIONS)[number]['header']): string | null | undefined {
	const section = page.value[header]
	return 'sub' in section ? section.sub : undefined
}

useSeo(() => ({
	title: page.value.meta?.title ?? name.value.text,
	description: page.value.meta?.description ?? page.value.bio,
	image: page.value.meta?.image,
	type: 'profile'
}))
</script>

<template>
	<div>
		<header class="site-container flex flex-col gap-4 pt-9 pb-7 md:gap-5 md:pt-14 md:pb-10 lg:flex-row lg:items-center lg:gap-14 lg:pt-[72px] lg:pb-14">
			<div v-if="portrait" class="size-28 shrink-0 overflow-hidden rounded-lg border border-line-strong bg-surface-2 md:size-40 lg:size-[300px]">
				<ResponsiveImage :image="portrait" priority sizes="(min-width: 1024px) 300px, 160px" img-class="object-top" />
			</div>
			<div class="flex min-w-0 flex-1 flex-col items-start gap-4 md:gap-5">
				<p v-if="page.label" class="type-mono-label text-mute">{{ page.label }}</p>
				<h1 v-if="name.text" class="type-display-l text-ink">{{ name.text }}<span v-if="name.dot" class="text-accent">.</span></h1>
				<p v-if="page.subtitle" class="type-mono-s text-mute lg:type-mono-m">{{ page.subtitle }}</p>
				<p v-if="page.bio" class="max-w-[680px] type-body-l text-ink-soft">{{ page.bio }}</p>
				<UiButton v-if="page.cv && page.downloadLabel" class="max-md:w-full" :href="cvHref" download @click="track('cv-download')"
					><GlyphLabel :text="page.downloadLabel"
				/></UiButton>
			</div>
		</header>

		<div v-if="impact.length" class="site-container pb-(--section-gap)">
			<dl
				:class="COLUMNS"
				class="gap-x-3 gap-y-3.5 md:gap-y-3 lg:gap-6 roomy:grid-cols-(--cols)"
				:style="{ '--cols': `repeat(${Math.min(impact.length, 4)}, minmax(0, 1fr))` }"
			>
				<StatTile
					v-for="item in impact"
					:key="item.id ?? item.label"
					class="last:odd:col-span-full roomy:last:odd:col-auto"
					:label="item.label"
					:value="item.value"
					:sub="item.sub"
					:variant="item.style"
				/>
			</dl>
		</div>

		<section
			v-for="section in sections"
			:id="section.id"
			:key="section.kind"
			class="site-container pb-(--section-gap)"
			:aria-labelledby="`${section.id}-heading`"
		>
			<SectionHeader :id="`${section.id}-heading`" :heading="page[section.header].heading" :sub="sub(section.header)" />
			<ol role="list" class="m-0 list-none p-0 pt-7 md:pt-9 lg:pt-12 lg:pl-[30%]">
				<TimelineItem
					v-for="entry in entries(section.kind)"
					:key="entry.id"
					:entry="entry"
					:more-label="page.showMoreLabel"
					:less-label="page.showLessLabel"
				/>
			</ol>
		</section>

		<section v-if="skillGroups.length" class="site-container pb-(--section-gap)" aria-labelledby="skills-heading">
			<SectionHeader id="skills-heading" :heading="page.skills.heading" :sub="page.skills.sub" />
			<div :class="COLUMNS" class="gap-x-4 gap-y-6 pt-7 md:pt-9 lg:gap-x-6 lg:pt-12 roomy:grid-cols-4">
				<div
					v-for="group in skillGroups"
					:key="group.id ?? group.title"
					class="flex min-w-0 flex-col gap-2 lg:gap-2.5"
					:class="group.wide ? 'col-span-full' : ''"
				>
					<h3 class="m-0 type-mono-label text-mute">{{ group.title }}</h3>
					<div class="h-px w-full bg-line" aria-hidden="true"></div>
					<ul role="list" class="m-0 flex list-none gap-y-2 p-0 lg:gap-y-2.5" :class="group.wide ? 'flex-wrap gap-x-6' : 'flex-col'">
						<li
							v-for="skill in group.skills"
							:key="skill.id ?? skill.name"
							class="flex items-center gap-2 type-body"
							:class="skill.primary ? 'text-ink' : 'text-ink-soft'"
						>
							{{ skill.name }}
							<template v-if="skill.primary">
								<span class="h-1.5 w-1.5 shrink-0 rounded-full bg-accent forced-colors:bg-[CanvasText]" aria-hidden="true"></span>
								<span v-if="page.primarySkillLabel" class="sr-only">{{ page.primarySkillLabel }}</span>
							</template>
						</li>
					</ul>
				</div>
			</div>
		</section>
	</div>
</template>
