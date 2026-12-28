import tailwindcss from '@tailwindcss/vite'
import Icons from 'unplugin-icons/vite'
import { csp } from './server/utils/csp'

export default defineNuxtConfig({
	compatibilityDate: '2026-09-01',
	devtools: { enabled: false },
	telemetry: false,

	modules: ['@nuxtjs/i18n'],

	css: ['~/assets/css/app.css'],

	components: [{ path: '~/components', pathPrefix: false }],

	app: {
		head: {
			htmlAttrs: { lang: 'en' },
			bodyAttrs: { class: 'min-h-full' },
			meta: [
				{ charset: 'utf-8' },
				{ name: 'viewport', content: 'width=device-width, initial-scale=1' },
				{ name: 'theme-color', content: '#0b0d10' },
				{ name: 'apple-mobile-web-app-title', content: 'Jan Komínek' },
				{ name: 'google', content: 'notranslate' },
				{ name: 'format-detection', content: 'telephone=no' }
			],
			// The theme is set before the first paint, so a visitor who chose the light one never sees a dark flash. The colors are those of ThemeToggle.vue.
			script: [
				{
					innerHTML:
						"document.documentElement.classList.add('js');try{if(localStorage.getItem('theme')==='light'){document.documentElement.dataset.theme='light';document.querySelector('meta[name=theme-color]').content='#f7f8f9'}}catch{}",
					// Behind the meta tags (100), because it changes one of them.
					tagPriority: 101
				}
			],
			link: [
				{ rel: 'icon', href: '/favicon.png' },
				{ rel: 'icon', type: 'image/png', href: '/favicon/favicon-96x96.png', sizes: '96x96' },
				{ rel: 'icon', type: 'image/svg+xml', href: '/favicon/favicon.svg' },
				{ rel: 'shortcut icon', href: '/favicon/favicon.ico' },
				{ rel: 'apple-touch-icon', sizes: '180x180', href: '/favicon/apple-touch-icon.png' },
				// Manifest requests omit cookies by default, and on development Cloudflare Access would redirect them to its login.
				{ rel: 'manifest', href: '/favicon/site.webmanifest', crossorigin: 'use-credentials' },
				{ rel: 'author', href: '/humans.txt' },
				{ rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/space-grotesk-latin-wght-normal.woff2', crossorigin: '' }
			]
		}
	},

	// The whole stylesheet is about 10 kB gzip, so inlining it beats a render-blocking request on a phone.
	features: {
		inlineStyles: true
	},

	i18n: {
		strategy: 'prefix_except_default',
		defaultLocale: 'en',
		locales: [
			{ code: 'en', language: 'en', name: 'English' },
			{ code: 'cs', language: 'cs', name: 'Čeština' }
		],
		// app/middleware/language.global.ts does it: the module stores a language the visitor never chose and gives English to Slovak browsers.
		detectBrowserLanguage: false,
		baseUrl: process.env.NUXT_PUBLIC_SITE_URL ?? 'http://localhost:45173'
	},

	runtimeConfig: {
		cmsInternalUrl: 'http://localhost:43000',
		cmsReadApiKey: '',
		cmsContactApiKey: '',
		/** The uploads of the CMS. The site only reads them. */
		mediaDir: '../cms/media',
		/** Keeps the last content over a restart. Replicas can share it. */
		contentDir: '.data/content',
		previewSecret: 'local-preview-secret',
		revalidateSecret: 'local-revalidate-secret',
		/** security.txt counts its expiry from here. */
		builtAt: new Date().toISOString(),
		public: {
			siteUrl: 'http://localhost:45173',
			/** Shown on the error page when the CMS cannot give the address. */
			contactEmail: 'contact@jankominek.com',
			umamiWebsiteId: '',
			noindex: false
		}
	},

	nitro: {
		compressPublicAssets: true
	},

	routeRules: {
		// A rule and not a middleware, because it also covers files, redirects and errors.
		'/**': {
			headers: {
				'x-content-type-options': 'nosniff',
				'x-frame-options': 'DENY',
				'x-xss-protection': '0',
				'referrer-policy': 'strict-origin-when-cross-origin',
				'permissions-policy': 'camera=(), microphone=(), geolocation=()',
				'cross-origin-opener-policy': 'same-origin'
			}
		},
		'/fonts/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
		// These names never change, so a new icon has to reach a returning visitor by itself.
		'/favicon/**': { headers: { 'cache-control': 'public, max-age=86400' } },
		'/_nuxt/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } }
	},

	// Pages replace this policy with one that names their own scripts (server/plugins/csp.ts). The dev server needs scripts that no policy knows.
	$production: {
		// No default, because content in a folder that goes away with the container would be missed only when the CMS is down (server/plugins/secrets.ts).
		runtimeConfig: { contentDir: '' },
		routeRules: { '/**': { headers: { 'content-security-policy': csp() } } }
	},

	vite: {
		plugins: [tailwindcss(), Icons({ compiler: 'vue3' })]
	},

	typescript: {
		strict: true
	}
})
