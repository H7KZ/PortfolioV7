<script setup lang="ts">
const { data: layout } = useLayoutContent()
const href = useHref()
const { calUrl } = useSiteText()
const { track, trackLink } = useAnalytics()

const cta = computed(() => layout.value?.footer.cta)
/** Rows without a link only repeat the text beside them. */
const rows = computed(() =>
	(cta.value?.terminalRows ?? [])
		.filter(row => row.href)
		.map(row => {
			const external = isExternal(row.href)
			return { ...row, external, value: external ? splitGlyphs(row.value).text : row.value }
		})
)

/** The accent words are the end of the title, so the title splits into a plain part and a tinted part. */
const title = computed(() => {
	const text = cta.value?.title ?? ''
	const accent = cta.value?.titleAccent ?? ''
	return accent && text.endsWith(accent) ? { plain: text.slice(0, -accent.length), accent } : { plain: text, accent: '' }
})
</script>

<template>
	<section v-if="cta?.title" class="site-container pb-12 md:pb-16 lg:pb-(--section-gap) print:hidden" aria-labelledby="contact-cta-title">
		<div
			class="flex flex-col gap-8 rounded-lg border border-line bg-surface px-6 pt-8 pb-7 md:px-10 md:py-12 lg:flex-row lg:items-center lg:gap-16 lg:px-16 lg:py-[72px]"
		>
			<div class="flex flex-col gap-6 lg:min-w-0 lg:flex-1">
				<h2 id="contact-cta-title" class="type-display-l-lg whitespace-pre-line">
					{{ title.plain }}<span class="text-accent">{{ title.accent }}</span>
				</h2>
				<p v-if="cta.body" class="type-body-l-lg text-ink-soft lg:max-w-[560px]">{{ cta.body }}</p>
				<div class="flex flex-col gap-3 lg:flex-row">
					<UiButton v-if="cta.primaryCta?.href" :to="href(cta.primaryCta.href)" class="max-lg:w-full">{{ cta.primaryCta.label }}</UiButton>
					<UiButton
						v-if="calUrl && cta.secondaryCtaLabel"
						kind="secondary"
						:href="calUrl"
						external
						class="max-lg:w-full"
						@click="track('book-call', { from: 'contact-cta' })"
					>
						<GlyphLabel :text="cta.secondaryCtaLabel" new-tab />
					</UiButton>
				</div>
			</div>

			<dl v-if="rows.length" class="m-0 w-full border-t border-line pt-5 type-mono-s lg:w-[400px] lg:shrink-0 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
				<div v-for="row in rows" :key="row.id ?? row.key" class="flex min-h-target items-center">
					<dt class="w-20 shrink-0 text-faint lg:w-22">{{ row.key }}</dt>
					<dd class="m-0 min-w-0 [overflow-wrap:anywhere]">
						<a
							:href="row.href!"
							:target="row.external ? '_blank' : undefined"
							:rel="row.external ? 'noopener' : undefined"
							class="flex min-h-target items-center text-accent no-underline hover:text-accent-hover"
							@click="trackLink(row.href!)"
							><!-- A narrow phone breaks an address after the @, not in the middle of the domain. --><span
								class="underline underline-offset-[3px]"
								><template v-for="(part, index) in row.value.split('@')" :key="index"
									><template v-if="index">@<wbr /></template>{{ part }}</template
								></span
							><span v-if="row.external" class="ml-[0.6em]" aria-hidden="true">↗</span
							><span v-if="row.external && layout?.site.newTabLabel" class="sr-only">{{ layout.site.newTabLabel }}</span></a
						>
					</dd>
				</div>
			</dl>
		</div>
	</section>
</template>
