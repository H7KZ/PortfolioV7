<script setup lang="ts">
import type { PostData } from '#shared/types/content'

const RESET_AFTER_MS = 1800

const route = useRoute()
const slug = computed(() => ([] as string[]).concat(route.params.slug ?? []).join('/'))
const data = await useContent<PostData>(`posts/${slug.value}`)
const { data: layout } = useLayoutContent()
const absoluteUrl = useAbsoluteUrl()
const locale = useLocaleCode()
const href = useHref()

const post = computed(() => data.value.post)
const page = computed(() => data.value.page)
const site = computed(() => layout.value?.site)

const body = computed(() => {
	const html = articleHtml(post.value.contentHtml, data.value.zoomLabel)
	const lead = /^[\s\S]*?<\/p>/.exec(html)?.[0] ?? html
	return { lead, rest: html.slice(lead.length) }
})
/** A post without Czech text shows the English one, which has its home at the English address and must not be read out as Czech. */
const postLang = usePostLang()
const contentLang = computed(() => (post.value.untranslated ? 'en' : undefined))
const address = computed(() => {
	const path = `/blog/${post.value.slug}`
	return absoluteUrl(post.value.untranslated ? path : href(path))
})
const author = computed(() => [site.value?.name, site.value?.jobTitle].filter(Boolean).join(' · '))
const tags = computed(() => (post.value.tags ?? []).filter(Boolean))
const description = computed(() => post.value.meta?.description ?? post.value.description ?? tags.value.join(', '))
const publishedIso = computed(() => new Date(post.value.date).toISOString())
const updatedIso = computed(() => (post.value.updatedOn ? new Date(post.value.updatedOn).toISOString() : undefined))

const shareTitle = computed(() => (page.value.shareLabel ?? '').replace(/^◆\s*/, ''))
const shares = computed(() => {
	const url = encodeURIComponent(address.value)
	const text = encodeURIComponent([splitDot(post.value.title).text, site.value?.twitterHandle].filter(Boolean).join(' · '))
	return [
		{ label: splitGlyphs(page.value.shareOnLinkedInLabel).text, href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
		{ label: splitGlyphs(page.value.shareOnXLabel).text, href: `https://x.com/intent/post?text=${text}&url=${url}` }
	].filter(share => share.label)
})

const linkCopied = ref(false)
const announcement = ref('')

let endCopy = () => {}
onBeforeUnmount(() => endCopy())

/** Says it to screen readers, and empties the region again so that the next copy is said too. */
async function confirmCopy(text: string, reset: () => void): Promise<void> {
	await nextTick()
	announcement.value = text
	const timer = window.setTimeout(() => endCopy(), RESET_AFTER_MS)
	endCopy = () => {
		window.clearTimeout(timer)
		endCopy = () => {}
		announcement.value = ''
		reset()
	}
}

async function copyLink(): Promise<void> {
	try {
		await navigator.clipboard.writeText(address.value)
	} catch {
		// The browser refused, so its own dialog offers the address for copying by hand.
		window.prompt(page.value.copyLinkLabel ?? '', address.value)
		return
	}
	endCopy()
	linkCopied.value = true
	void confirmCopy(page.value.copiedLinkLabel ?? '', () => (linkCopied.value = false))
}

/** The copy buttons are part of the stored HTML, so one listener on the text serves them all. */
async function copyCode({ target }: MouseEvent): Promise<void> {
	const button = (target as Element).closest('.code-copy')
	const code = button?.closest('.code-block')?.querySelector('pre')
	if (!button || !code) return
	try {
		await navigator.clipboard.writeText((code.textContent ?? '').replace(/\n$/, ''))
	} catch {
		window.getSelection()?.selectAllChildren(code)
		return
	}
	const file = button.previousElementSibling?.textContent ?? ''
	const show = (label: string) => {
		button.textContent = label
		button.setAttribute('aria-label', `${label} ${file}`)
	}
	const copyLabel = page.value.copyLabel ?? ''
	const copiedLabel = page.value.copiedLabel || copyLabel
	endCopy()
	show(copiedLabel)
	void confirmCopy(copiedLabel, () => show(copyLabel))
}

useSeo(() => ({
	title: post.value.meta?.title ?? post.value.title,
	description: description.value,
	image: post.value.meta?.image ?? post.value.thumbnail,
	type: 'article',
	extra: [
		{
			'@context': 'https://schema.org',
			'@type': 'BlogPosting',
			headline: post.value.title,
			description: description.value,
			url: address.value,
			inLanguage: contentLang.value ?? locale.value,
			datePublished: publishedIso.value,
			dateModified: updatedIso.value,
			author: { '@type': 'Person', name: post.value.author ?? site.value?.name, url: site.value?.siteUrl },
			publisher: { '@type': 'Person', name: site.value?.name, url: site.value?.siteUrl },
			image: mediaUrl(post.value.thumbnail) ? absoluteUrl(mediaUrl(post.value.thumbnail)!) : undefined,
			keywords: tags.value.join(', '),
			...(post.value.readingTime ? { timeRequired: `PT${post.value.readingTime}M` } : {})
		}
	]
}))
// After useSeo, because the last canonical address wins.
useHead(() => ({
	meta: [
		{ key: 'author', name: 'author', content: post.value.author ?? site.value?.name ?? undefined },
		{ key: 'og:url', property: 'og:url', content: address.value },
		{ key: 'article:published_time', property: 'article:published_time', content: publishedIso.value },
		{ key: 'article:modified_time', property: 'article:modified_time', content: updatedIso.value },
		{ key: 'article:author', property: 'article:author', content: site.value?.linkedinUrl },
		...tags.value.map(tag => ({ key: `article:tag:${tag}`, property: 'article:tag', content: tag }))
	],
	link: [
		{ key: 'canonical', rel: 'canonical', href: address.value },
		{ key: 'rss', rel: 'alternate', type: 'application/rss+xml', title: page.value.feedTitle ?? undefined, href: '/feed.xml' }
	]
}))
</script>

<template>
	<article class="site-container pt-9 pb-[72px] md:pt-14 md:pb-24 lg:pt-16 lg:pb-36">
		<div class="roomy:flex roomy:items-start roomy:gap-[120px]">
			<TocBox rail :label="page.tocLabel" :items="data.toc" :lang="contentLang" />
			<div class="flex max-w-[800px] min-w-0 flex-1 flex-col gap-[18px] lg:gap-[22px]">
				<NuxtLink
					v-if="page.backLabel"
					:to="href('/blog')"
					class="-my-3 inline-flex min-h-target items-center gap-[0.6em] self-start type-mono-s text-ink-soft no-underline transition-colors duration-150 ease-(--ease) hover:text-ink"
					><ArrowGlyph class="-scale-x-100 text-accent" />{{ splitGlyphs(page.backLabel).text }}</NuxtLink
				>
				<div class="flex flex-wrap items-center gap-x-2 gap-y-2.5 [&_ul]:contents">
					<p class="type-mono-s text-mute">
						<time :datetime="publishedIso">{{ formatDay(post.date, locale) }}</time><template
							v-for="fact in postFacts(post, page, locale)"
							:key="fact"
						>
							· {{ fact }}</template
						><template v-if="author">
							·
							<NuxtLink
								:to="href('/')"
								class="py-3 text-ink-soft underline decoration-control underline-offset-4 transition-colors duration-150 ease-(--ease) hover:text-ink hover:decoration-ink"
								>{{ author }}</NuxtLink
							></template
						>
					</p>
					<UiTags :tags="tags" />
				</div>
				<p v-if="post.untranslated && page.untranslatedNote" class="type-body text-mute">{{ page.untranslatedNote }}</p>
				<h1 v-if="post.title" class="type-display-l" :lang="contentLang">{{ post.title }}</h1>

				<template v-if="body.lead">
					<!-- eslint-disable-next-line vue/no-v-html -->
					<div class="post-body prose-site [--measure:42.5rem] [&>p]:type-body-l" :lang="contentLang" @click="copyCode" v-html="body.lead"></div>
				</template>
				<TocBox :label="page.tocLabel" :items="data.toc" :lang="contentLang" />
				<!-- eslint-disable-next-line vue/no-v-html -->
				<div v-if="body.rest" class="post-body prose-site [--measure:42.5rem]" :lang="contentLang" @click="copyCode" v-html="body.rest"></div>

				<aside
					v-if="shareTitle || shares.length || page.copyLinkLabel"
					class="flex flex-wrap items-center gap-4 rounded-md border border-line bg-surface p-[21px] sm:p-6 print:hidden"
				>
					<div class="flex min-w-0 flex-[1_1_13.75rem] flex-col gap-1">
						<h2 v-if="shareTitle" class="type-h4 text-ink">{{ shareTitle }}</h2>
						<p v-if="page.shareText" class="type-body-s text-mute">{{ page.shareText }}</p>
					</div>
					<div class="flex flex-wrap gap-2.5">
						<UiButton v-for="share in shares" :key="share.href" kind="secondary" :href="share.href" external>
							{{ share.label }}<span v-if="site?.newTabLabel" class="sr-only"> {{ site.newTabLabel }}</span>
						</UiButton>
						<UiButton v-if="page.copyLinkLabel" kind="secondary" class="js-only" @click="copyLink">{{
							(linkCopied && page.copiedLinkLabel) || page.copyLinkLabel
						}}</UiButton>
					</div>
				</aside>
				<p class="sr-only" aria-live="polite">{{ announcement }}</p>

				<NextRow
					v-if="data.project?.title && page.relatedProjectLabel"
					:label="page.relatedProjectLabel"
					:title="data.project.title"
					:to="href(`/projects/${data.project.slug}`)"
					class="[&>span:first-child]:text-mute"
				/>
				<NextRow
					v-if="data.next?.title && page.nextPostLabel"
					:label="page.nextPostLabel"
					:title="data.next.title"
					:title-lang="postLang(data.next.slug)"
					:to="href(`/blog/${data.next.slug}`)"
					class="[&>span:first-child]:text-mute"
				/>
			</div>
		</div>
	</article>
</template>

<style scoped>
.post-body :deep(.code-block) {
	overflow: hidden;
	border: 1px solid var(--color-line);
	border-radius: var(--radius-md);
	background: var(--color-surface);
	font-family: var(--font-mono);
	font-size: 0.8125rem;
	line-height: 1.25rem;
}

.post-body :deep(.code-bar) {
	display: flex;
	align-items: center;
	gap: 8px;
	padding: 10px 14px;
	border-bottom: 1px solid var(--color-line);
}

.post-body :deep(.code-dots) {
	display: flex;
	gap: 8px;
}

.post-body :deep(.code-dots i) {
	width: 9px;
	height: 9px;
	border-radius: 50%;
	background: var(--color-line-strong);
}

.post-body :deep(.code-file) {
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	color: var(--color-mute);
}

.post-body :deep(.code-copy) {
	position: relative;
	flex-shrink: 0;
	color: var(--color-faint);
	cursor: pointer;
	transition: color 150ms var(--ease);
}

/* The bar is 41 px tall in the design; the hit area grows past it to reach 44 px. */
.post-body :deep(.code-copy::after) {
	content: '';
	position: absolute;
	inset: -12px -8px;
}

.post-body :deep(.code-copy:hover) {
	color: var(--color-ink);
}

.post-body :deep(.code-copy:focus-visible) {
	outline-offset: 4px;
	border-radius: 4px;
}

:global(html:not(.js) .code-copy) {
	display: none;
}

.post-body :deep(pre) {
	overflow-x: auto;
	padding: 16px 18px 18px;
	border-radius: 0 0 9px 9px;
	font: inherit;
	tab-size: 4;
}

/* The window cuts off everything outside it, so the ring runs along the inside. */
.post-body :deep(pre:focus-visible) {
	outline-offset: -2px;
}

.post-body :deep(pre code) {
	font: inherit;
}
</style>
