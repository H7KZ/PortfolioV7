import path from 'node:path'
import { defineConfig } from 'vitest/config'

const root = import.meta.dirname
const alias = { '#shared': path.join(root, 'apps/web/shared') }

export default defineConfig({
	test: {
		environment: 'node',
		restoreMocks: true,
		unstubEnvs: true,
		projects: [
			{
				resolve: { alias },
				test: { name: 'web', include: ['apps/web/tests/unit/**/*.test.ts'], setupFiles: ['apps/web/tests/unit/setup.ts'] }
			},
			{ test: { name: 'cms', include: ['apps/cms/tests/unit/**/*.test.ts'] } },
			{ test: { name: 'content', include: ['packages/content/tests/**/*.test.ts'] } },
			// Needs a Postgres server, see the top of the test file. Whole databases are made, migrated and dropped, which takes its time.
			...(process.env.TEST_DATABASE_SERVER
				? [{ test: { name: 'cms-database', include: ['apps/cms/tests/database/**/*.test.ts'], testTimeout: 60_000, hookTimeout: 60_000 } }]
				: [])
		]
	}
})
