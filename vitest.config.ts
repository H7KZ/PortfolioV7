import path from 'node:path'
import { defineConfig } from 'vitest/config'

const root = import.meta.dirname
const alias = {
	'#shared': path.join(root, 'apps/web/shared'),
	'@portfolio/content/contact-form': path.join(root, 'packages/content/src/contact-form.ts')
}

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
			{ resolve: { alias }, test: { name: 'cms', include: ['apps/cms/tests/unit/**/*.test.ts'] } },
			{ test: { name: 'content', include: ['packages/content/tests/**/*.test.ts'] } }
		]
	}
})
