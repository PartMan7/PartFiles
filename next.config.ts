import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
	output: 'standalone',
	serverExternalPackages: ['better-sqlite3'],
	env: {
		NEXT_PUBLIC_BASE_URL: process.env.BASE_URL || '',
		NEXT_PUBLIC_CONTENT_URL: process.env.CONTENT_URL || '',
	},
	experimental: {
		serverActions: {
			bodySizeLimit: '1gb',
		},
	},
	async headers() {
		const baseSecurityHeaders = [
			{
				key: 'Strict-Transport-Security',
				value: 'max-age=63072000; includeSubDomains; preload',
			},
			{
				key: 'Referrer-Policy',
				value: 'strict-origin-when-cross-origin',
			},
			{
				key: 'X-Content-Type-Options',
				value: 'nosniff',
			},
		] as const;
		const tokenPageHeaders = [
			{ key: 'Referrer-Policy', value: 'no-referrer' },
			{ key: 'Cache-Control', value: 'no-store' },
		];
		return [
			{
				source: '/sw.js',
				headers: [{ key: 'Cache-Control', value: 'no-cache' }],
			},
			{
				source: '/:path*',
				headers: [...baseSecurityHeaders],
			},
			{
				// Raw + embed URLs must be frameable cross-origin (iframes / external embeds).
				source: '/((?!r/|e/).*)',
				headers: [{ key: 'X-Frame-Options', value: 'DENY' }],
			},
			{
				source: '/tokens',
				headers: tokenPageHeaders,
			},
			{
				source: '/generate-token',
				headers: tokenPageHeaders,
			},
			{
				source: '/api/tokens/:path*',
				headers: tokenPageHeaders,
			},
			{
				source: '/api/tokens',
				headers: tokenPageHeaders,
			},
		];
	},
};

export default nextConfig;
