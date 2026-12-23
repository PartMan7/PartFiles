import { NextRequest } from 'next/server';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import { authenticate } from '@/lib/api-auth';
import { GET as getContent } from '../content/route';
import { GET as getQuota } from '../upload/quota/route';
import { POST as postUpload } from '../upload/route';

type Handler = (req: NextRequest) => Promise<Response>;

async function callRoute(handler: Handler, url: string, authorization: string | null, body?: FormData) {
	const headers = new Headers();
	if (authorization) headers.set('authorization', authorization);
	const res = await handler(new NextRequest(url, { method: body ? 'POST' : 'GET', body, headers }));
	return { content: [{ type: 'text' as const, text: await res.text() }], isError: !res.ok };
}

function createServer(req: NextRequest) {
	const authorization = req.headers.get('authorization');
	const server = new McpServer({ name: 'partfiles', version: '1.0.0' });

	server.registerTool(
		'get_quota',
		{ description: 'Storage used, limit and max file size for the token owner. Token scope: me.' },
		() => callRoute(getQuota, new URL('/api/upload/quota', req.url).href, authorization)
	);

	server.registerTool(
		'list_content',
		{
			description: 'List files uploaded by the token owner, 25 per page. Token scope: me.',
			inputSchema: {
				expired: z.enum(['active', 'expired']).optional(),
				page: z.number().int().min(1).optional(),
			},
		},
		async ({ expired, page }) => {
			const session = await authenticate(req, 'me');
			const url = new URL('/api/content', req.url);
			if (session) url.searchParams.set('uploadedBy', session.user.name);
			if (expired) url.searchParams.set('expired', expired);
			if (page) url.searchParams.set('page', String(page));
			return callRoute(getContent, url.href, authorization);
		}
	);

	server.registerTool(
		'upload_file',
		{
			description: 'Upload a file and get its share URLs. Token scope: upload.',
			inputSchema: {
				filename: z.string(),
				content: z.string(),
				encoding: z.enum(['utf8', 'base64']).default('utf8'),
				expiry: z.string().optional().describe('Expiry in hours, as accepted by POST /api/upload'),
			},
		},
		({ filename, content, encoding, expiry }) => {
			const body = new FormData();
			body.set('file', new File([Buffer.from(content, encoding)], filename));
			if (expiry) body.set('expiry', expiry);
			return callRoute(postUpload, new URL('/api/upload', req.url).href, authorization, body);
		}
	);

	return server;
}

export async function POST(req: NextRequest) {
	if (!req.headers.get('authorization')) {
		return new Response('Unauthorized', { status: 401, headers: { 'WWW-Authenticate': 'Bearer' } });
	}
	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true,
	});
	await createServer(req).connect(transport);
	return transport.handleRequest(req);
}

export async function GET() {
	return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'POST' } });
}
