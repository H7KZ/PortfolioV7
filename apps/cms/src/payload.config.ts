import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { seoPlugin } from '@payloadcms/plugin-seo'
import { buildConfig, defaultLoggerOptions } from 'payload'
import { isAdmin } from './access'
import { ContactSubmissions } from './collections/contact-submissions'
import { Experience } from './collections/experience'
import { Media } from './collections/media'
import { Pages } from './collections/pages'
import { Posts } from './collections/posts'
import { Projects } from './collections/projects'
import { Redirects } from './collections/redirects'
import { Services } from './collections/services'
import { Testimonials } from './collections/testimonials'
import { Users } from './collections/users'
import { config } from './config'
import { Blog } from './globals/blog'
import { Contact } from './globals/contact'
import { ContactForm } from './globals/contact-form'
import { Errors } from './globals/errors'
import { Footer } from './globals/footer'
import { Home } from './globals/home'
import { Privacy, Terms } from './globals/legal'
import { Navigation } from './globals/navigation'
import { ProjectPage } from './globals/project-page'
import { Resume } from './globals/resume'
import { Site } from './globals/site'
import { healthEndpoint } from './health'
import { notifyContact } from './jobs/notify-contact'
import { purgeContactSubmissions } from './jobs/purge-contact-submissions'
import { loggerOptions } from './log-errors'
import { mcp } from './mcp'
import { sharpInTurn } from './media/picture'
import { migrations } from './migrations'
import { editor } from './rich-text/fields'
import { seoTitle } from './seo-title'
import { onInit } from './startup'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
	serverURL: config.cmsUrl,
	secret: config.payloadSecret,
	admin: {
		user: Users.slug,
		meta: { titleSuffix: ' · Portfolio CMS' },
		importMap: { baseDir: path.resolve(dirname) },
		// With the time, because several versions of one day would look the same.
		dateFormat: 'd. M. yyyy H:mm',
		components: { beforeDashboard: ['/components/Dashboard#Dashboard'], afterLogin: ['/components/LoginHelp#LoginHelp'] }
	},
	localization: {
		locales: [
			{ code: 'en', label: 'English' },
			{ code: 'cs', label: 'Čeština' }
		],
		defaultLocale: 'en',
		// The main button publishes the language on screen, so an unfinished draft of the other one stays a draft.
		defaultLocalePublishOption: 'active',
		fallback: true
	},
	collections: [Projects, Posts, Pages, Experience, Testimonials, Services, Media, ContactSubmissions, Redirects, Users],
	globals: [Home, Resume, Blog, Contact, ProjectPage, Privacy, Terms, Errors, Navigation, Footer, Site, ContactForm],
	editor,
	graphQL: { disable: true },
	endpoints: [healthEndpoint],
	onInit,
	logger: { options: loggerOptions, destination: defaultLoggerOptions },
	db: postgresAdapter({
		pool: {
			connectionString: config.databaseUri,
			// As long as the web waits for an answer. Without it a request waits for a lost database without end.
			connectionTimeoutMillis: 10_000,
			// Connections stay open, so the first requests after a quiet time do not wait for ten new ones.
			idleTimeoutMillis: 0,
			keepAlive: true
		},
		migrationDir: path.resolve(dirname, 'migrations'),
		prodMigrations: migrations,
		push: false
	}),
	sharp: sharpInTurn,
	upload: {
		limits: { fileSize: 20 * 1024 * 1024 },
		responseOnLimit: 'This file is larger than 20 MB. Make it smaller and upload it again.'
	},
	typescript: {
		outputFile: path.resolve(dirname, '../../../packages/content/src/payload-types.ts'),
		declare: false
	},
	telemetry: false,
	jobs: {
		tasks: [purgeContactSubmissions, notifyContact],
		autoRun: [
			{ cron: '*/30 * * * *', queue: 'nightly', limit: 10 },
			{ cron: '* * * * *', queue: 'contact', limit: 1, silent: { info: true } }
		],
		access: { run: args => isAdmin(args) === true },
		shouldAutoRun: () => process.env.PAYLOAD_DISABLE_JOBS !== '1',
		jobsCollectionOverrides: ({ defaultJobsCollection }) => ({
			...defaultJobsCollection,
			admin: { ...defaultJobsCollection.admin, hidden: true }
		})
	},
	plugins: [
		mcp,
		seoPlugin({
			collections: ['projects', 'posts', 'pages'],
			globals: ['home', 'resume', 'blog', 'contact', 'privacy', 'terms'],
			uploadsCollection: 'media',
			tabbedUI: false,
			generateTitle: ({ doc }) => seoTitle(doc?.title),
			generateDescription: ({ doc }) => (doc?.lede as string | undefined) ?? (doc?.description as string | undefined) ?? ''
		})
	]
})
