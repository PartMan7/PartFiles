import { NextRequest, NextResponse } from 'next/server';
import { authenticate } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { getContentUrl, getRawFilePublicUrl } from '@/lib/url';

const NO_STORE = { 'Cache-Control': 'no-store' };

/** Newest unexpired upload owned by the caller. */
export async function GET(req: NextRequest) {
	const session = await authenticate(req, 'me');
	if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: NO_STORE });

	const content = await prisma.content.findFirst({
		where: {
			uploadedById: session.user.id,
			OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
		},
		orderBy: { createdAt: 'desc' },
		select: { id: true, filename: true, createdAt: true },
	});
	if (!content) return NextResponse.json({ error: 'No uploads' }, { status: 404, headers: NO_STORE });

	return NextResponse.json(
		{
			id: content.id,
			filename: content.filename,
			url: `${getContentUrl()}/c/${content.id}`,
			rawUrl: getRawFilePublicUrl(content.id),
			createdAt: content.createdAt.toISOString(),
		},
		{ headers: NO_STORE }
	);
}
