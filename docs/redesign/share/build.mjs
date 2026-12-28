// Draws the 1200x630 share image of the site, every case study and every post. Usage, from the repository root: node docs/redesign/share/build.mjs
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const { chromium } = createRequire(`${here}../../../apps/web/package.json`)('@playwright/test')
const assets = `${here}../assets/`

// The seed keeps a file it already has, so changed images need a new version. seed-v7.ts (SHARE_VERSION) names them the same way.
const VERSION = 'v2'
const LOCALES = ['en', 'cs']
const GREEN = '#5be38f'

const copy = Object.fromEntries(
	await Promise.all(LOCALES.map(async locale => [locale, JSON.parse(await fs.readFile(`${here}../content/copy.${locale}.json`, 'utf8'))]))
)
const dataUrl = async (path, type) => `data:${type};base64,${(await fs.readFile(path)).toString('base64')}`
const font = name => dataUrl(`${here}../../../apps/web/public/fonts/${name}.woff2`, 'font/woff2')
const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
// A word of one letter, such as a Czech preposition, stays with the next word.
const heading = title => `<h1>${escape(title.replace(/\.$/, '')).replace(/(?<= )(\p{L}) /gu, '$1&nbsp;')}<i>.</i></h1>`

const faces = [
	['Space Grotesk', await font('space-grotesk-latin-ext-wght-normal'), 'U+0100-02BA,U+1E00-1E9F'],
	['Space Grotesk', await font('space-grotesk-latin-wght-normal'), 'U+0000-00FF,U+2000-206F'],
	['JetBrains Mono', await font('jetbrains-mono-latin-ext-wght-normal'), 'U+0100-02BA,U+1E00-1E9F'],
	['JetBrains Mono', await font('jetbrains-mono-latin-wght-normal'), 'U+0000-00FF,U+2000-206F']
]
	.map(([family, src, range]) => `@font-face{font-family:'${family}';src:url(${src});font-weight:300 800;unicode-range:${range}}`)
	.join('')

// Networks show the image as small as 300 px wide, a quarter of its size, so no text is smaller than 30 px.
function html({ kicker, title, trade, accent, picture }) {
	const size = trade ? 88 : title.length > 60 ? 46 : title.length > 30 ? 54 : 76
	return `<style>${faces}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#0b0d10;color:#f1f3f5;font-family:'Space Grotesk';position:relative}
.glow{position:absolute;inset:0;background:radial-gradient(ellipse 700px 480px at 82% 55%,${accent}2e,transparent 70%)}
.text{position:absolute;left:64px;top:60px;bottom:56px;width:560px;display:flex;flex-direction:column}
.kicker{font:500 30px/1.3 'JetBrains Mono';color:${accent};letter-spacing:.5px}
h1{font-size:${size}px;line-height:1.08;letter-spacing:-.035em;font-weight:700;margin-top:auto;margin-bottom:auto;text-wrap:balance}
h1 i{font-style:normal;color:${accent}}
.mark{font:500 30px 'JetBrains Mono'}
.mark i{font-style:normal;color:${GREEN}}
.name{margin:auto 0}
.name h1{margin:0 0 28px;white-space:nowrap}
.trade{font-size:38px;line-height:1.35;color:#c5ccd3;white-space:nowrap}
.portrait{position:absolute;right:64px;top:55px;width:400px;height:520px;border:1px solid #2e3640;border-radius:14px;overflow:hidden;background:#111419;box-shadow:0 30px 80px #0009}
.portrait img{display:block;width:400px;margin-top:-60px}
.window{position:absolute;left:668px;top:104px;width:760px;border:1px solid #2e3640;border-radius:14px;overflow:hidden;background:#111419;box-shadow:0 30px 80px #0009}
.bar{height:34px;display:flex;gap:9px;align-items:center;padding:0 16px;border-bottom:1px solid #1f252c}
.bar b{width:10px;height:10px;border-radius:50%;background:#2e3640}
.window img{display:block;width:760px;height:430px;object-fit:cover;object-position:left top}
</style><div class="glow"></div>${trade ? `<div class="portrait"><img src="${picture}"></div>` : `<div class="window"><div class="bar"><b></b><b></b><b></b></div><img src="${picture}"></div>`}
<div class="text">${
		trade
			? `<div class="name">${heading(title)}<p class="trade">${trade.split(' · ').map(escape).join('<br>')}</p></div>`
			: `<p class="kicker">${escape(kicker)}</p>${heading(title)}`
	}<p class="mark">jankominek<i>.</i>com</p></div>`
}

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
const entries = []

async function draw(slug, locale, options) {
	const name = `share-${slug}-${locale}-${VERSION}`
	await page.setContent(html({ ...options, picture: await dataUrl(`${assets}${options.image}.webp`, 'image/webp') }))
	await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map(image => image.decode())]))
	await page.screenshot({ path: `${assets}${name}.jpg`, type: 'jpeg', quality: 86 })
	entries.push({ name, source: 'share/build.mjs', width: 1200, height: 630, description: `Share image, ${slug}, ${locale}`, files: [`${name}.jpg`] })
}

for (const locale of LOCALES) {
	const { projects, posts } = copy[locale].collections
	const { name, subtitle } = copy[locale].globals.resume
	await draw('site', locale, { title: name, trade: subtitle, accent: GREEN, image: 'portrait' })
	for (const project of projects) {
		await draw(project.slug, locale, {
			kicker: project.kicker,
			title: project.title,
			accent: project.accent ?? GREEN,
			image: (locale === 'cs' && project.hero.imageCs) || project.hero.image
		})
	}
	for (const [slug, post] of Object.entries(posts)) {
		await draw(slug, locale, { kicker: post.kicker, title: post.title, accent: GREEN, image: post.image })
	}
}
await browser.close()

const manifestPath = `${assets}manifest.json`
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'))
manifest.assets = [...manifest.assets.filter(asset => !asset.name.startsWith('share-')), ...entries]
await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`)
console.log(`${entries.length} share images`)
