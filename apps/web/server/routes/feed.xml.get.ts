export default defineEventHandler(async event => {
	const { blog, site, posts: published } = await content().feed()
	const { siteUrl } = useRuntimeConfig().public
	const author = escapeXml(site.name)
	const email = escapeXml(site.email)

	// A post can be published with a Czech title only, and this feed is English.
	const posts = published.filter(post => post.title?.trim() && Date.parse(post.date) > 0)
	const newest = Math.max(...posts.map(post => Date.parse(post.date)))

	const items = posts
		.map(post => {
			const url = escapeXml(`${siteUrl}/blog/${post.slug}`)
			const tags = (post.tags ?? []).filter(tag => tag !== 'EN')
			const description = post.description ?? tags.join(', ')
			const categories = tags.map(tag => `    <category>${escapeXml(tag)}</category>`).join('\n')
			return `  <item>
    <title>${escapeXml(post.title)}</title>
    <link>${url}</link>
    <guid isPermaLink="true">${url}</guid>
    <description>${escapeXml(description)}</description>
    <pubDate>${new Date(post.date).toUTCString()}</pubDate>
    <author>${email} (${author})</author>
${categories}
  </item>`
		})
		.join('\n')

	const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(blog.feedTitle)}</title>
    <link>${siteUrl}/blog</link>
    <description>${escapeXml(blog.feedDescription)}</description>
    <language>en</language>
    <managingEditor>${email} (${author})</managingEditor>
    <webMaster>${email} (${author})</webMaster>
    <atom:link href="${siteUrl}/feed.xml" rel="self" type="application/rss+xml"/>
${posts.length > 0 ? `    <lastBuildDate>${new Date(newest).toUTCString()}</lastBuildDate>\n` : ''}${items}
  </channel>
</rss>`

	return sendText(event, feed, 'application/rss+xml')
})
