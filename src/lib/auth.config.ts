import type { NextAuthConfig } from 'next-auth';
import { isKnownRole, type Role } from './config';
import { canUpload, isAdmin } from './permissions';

/**
 * Resolve the public-facing origin from headers (X-Forwarded-Host/Proto)
 * or fallback to the request's default origin.
 */
function getRequestOrigin(nextUrl: URL, headers: Headers): string {
	const forwardedHost = headers.get('x-forwarded-host');
	const forwardedProto = headers.get('x-forwarded-proto') || 'https';
	return forwardedHost ? `${forwardedProto}://${forwardedHost}` : nextUrl.origin;
}

export const authConfig: NextAuthConfig = {
	pages: {
		signIn: '/login',
	},
	callbacks: {
		async jwt({ token, user }) {
			if (user) {
				token.id = user.id;
				token.role = user.role ?? 'guest';
			}
			return token;
		},
		async session({ session, token }) {
			if (session.user) {
				session.user.id = token.id as string;
				const role = token.role;
				session.user.role = isKnownRole(String(role)) ? (role as Role) : 'guest';
			}
			return session;
		},
		authorized({ auth, request: { nextUrl, headers } }) {
			const role = auth?.user?.role as string | undefined;
			const isLoggedIn = !!auth?.user && !!role;
			const pathname = nextUrl.pathname;

			// Public paths (cron is protected by its own secret header check)
			if (
				pathname === '/offline' ||
				pathname === '/sw.js' ||
				pathname === '/manifest.webmanifest' ||
				pathname.startsWith('/icons/') ||
				pathname.startsWith('/login') ||
				pathname.startsWith('/signup') ||
				pathname.startsWith('/invite') ||
				pathname.startsWith('/api/auth') ||
				pathname.startsWith('/api/invite') ||
				pathname.startsWith('/api/register') ||
				pathname.startsWith('/api/preview') ||
				/^(\/api\/content\/[^/]+(\/(raw|report))?)$/.test(pathname) ||
				/^(\/(c|r|s|e|l)\/[^/]+)$/.test(pathname) ||
				pathname.startsWith('/api/cron')
			) {
				return true;
			}

			// Bearer requests are validated (token, scope, role) inside each route. Token management stays session-only.
			if (
				pathname.startsWith('/api/') &&
				!pathname.startsWith('/api/tokens') &&
				/^Bearer /i.test(headers.get('authorization') ?? '')
			) {
				return true;
			}

			const origin = getRequestOrigin(nextUrl, headers);

			if (!isLoggedIn) {
				// Fix callbackUrl using localhost when hosted behind a proxy.
				if (headers.get('x-forwarded-host')) {
					const loginUrl = new URL('/login', origin);
					loginUrl.searchParams.set('callbackUrl', nextUrl.pathname + nextUrl.search);
					return Response.redirect(loginUrl);
				}
				return false; // Redirect to login (default behavior)
			}

			// Admin-only routes (list content is GET /api/content, outside /api/admin)
			if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin')) {
				if (!isAdmin(role)) {
					return Response.redirect(new URL('/dashboard', origin));
				}
			}

			// Upload routes: roles with canUpload in ROLE_CONFIG
			if (pathname === '/upload' || pathname === '/clip' || pathname.startsWith('/api/upload')) {
				if (!canUpload(role)) {
					return Response.redirect(new URL('/dashboard', origin));
				}
			}

			return true;
		},
	},
	providers: [], // Providers are added in auth.ts
	session: {
		strategy: 'jwt',
	},
};
