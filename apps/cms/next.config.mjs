import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { withPayload } from '@payloadcms/next/withPayload'

const dirname = path.dirname(fileURLToPath(import.meta.url))

/** @type {import('next').NextConfig} */
const nextConfig = {
	// The package is TypeScript source and has no build of its own.
	transpilePackages: ['@portfolio/content'],
	output: process.env.BUILD_STANDALONE === '1' ? 'standalone' : undefined,
	outputFileTracingRoot: path.join(dirname, '../../'),
	agentRules: false,
	poweredByHeader: false,
	// No content security policy here: the admin writes inline scripts, and Payload sets a policy of its own on SVG files.
	async headers() {
		return [
			{
				source: '/:path*',
				headers: [
					{ key: 'X-Content-Type-Options', value: 'nosniff' },
					{ key: 'X-Frame-Options', value: 'DENY' },
					{ key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
					{ key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
					{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin' }
				]
			}
		]
	},
	async redirects() {
		return [{ source: '/', destination: '/admin', permanent: false }]
	}
}

export default withPayload(nextConfig, { devBundleServerPackages: false })
