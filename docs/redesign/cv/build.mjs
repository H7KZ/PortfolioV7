// Prints cv.html and cv.cs.html to the PDFs the seed uploads. Usage, from the repository root: node docs/redesign/cv/build.mjs
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const { chromium } = createRequire(`${here}../../../apps/web/package.json`)('@playwright/test')

// A new version needs a new name: the seed keeps a file it already has. Change it in seed-v7.ts (CV_FILE, CV_FILE_CS) too.
const OUTPUTS = { 'cv.html': 'jan-kominek-cv-2026-12.pdf', 'cv.cs.html': 'jan-kominek-cv-2026-12-cs.pdf' }

const browser = await chromium.launch()
const page = await browser.newPage()
for (const [source, output] of Object.entries(OUTPUTS)) {
	await page.goto(pathToFileURL(`${here}${source}`).href, { waitUntil: 'networkidle' })
	await page.emulateMedia({ media: 'print' })
	const overflow = await page.$$eval('.page', pages =>
		pages.flatMap((sheet, index) =>
			[...sheet.children]
				.filter(column => {
					const limit = column.querySelector('footer')?.getBoundingClientRect().top ?? sheet.getBoundingClientRect().bottom
					return [...column.children].some(child => child.tagName !== 'FOOTER' && child.getBoundingClientRect().bottom > limit)
				})
				.map(column => `page ${index + 1} ${column.tagName.toLowerCase()}`)
		)
	)
	if (overflow.length) throw new Error(`${source}: text runs past the page: ${overflow.join(', ')}`)
	await page.pdf({ path: `${here}../assets/${output}`, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
	console.log(output)
}
await browser.close()
