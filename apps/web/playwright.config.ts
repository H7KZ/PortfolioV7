import { defineConfig, devices } from '@playwright/test'
import { BASE_URL } from './tests/site/_routes'

/**
 * Two suites against a site that is already up: `site` checks every page in three browsers, `redesign` holds the gates G3 to G5 of
 * docs/redesign/LOOP.md. The theme is an option of the `site` fixtures, not a project, so a spec decides whether it needs both.
 */
const site = { testDir: './tests/site', outputDir: './tests/site/out/results' }

export default defineConfig({
	snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
	fullyParallel: true,
	workers: process.env.CI ? 2 : 4,
	retries: 0,
	timeout: 60_000,
	reporter: [['list'], ['html', { outputFolder: './tests/site/out/report', open: 'never' }]],
	use: {
		baseURL: BASE_URL,
		trace: 'retain-on-failure',
		colorScheme: 'dark',
		locale: 'en-GB'
	},
	expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
	projects: [
		{ name: 'redesign', testDir: './tests/redesign', outputDir: './tests/redesign/out/results', use: { ...devices['Desktop Chrome'] } },
		{ name: 'chromium', ...site, use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', ...site, use: { ...devices['Desktop Firefox'] } },
		{ name: 'webkit', ...site, use: { ...devices['Desktop Safari'] } }
	]
})
