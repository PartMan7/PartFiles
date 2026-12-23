import { NextRequest, NextResponse } from 'next/server';
import { authenticate } from '@/lib/api-auth';
import { prisma } from '@/lib/prisma';
import { isAdmin } from '@/lib/permissions';
import type { Prisma } from '@prisma/client';

/** Max repeated `uploadedBy` query params (multi-tag uploader filter). */
const MAX_UPLOADER_TAGS = 20;
/** Matches `username` max length in validation. */
const MAX_UPLOADER_TAG_LEN = 50;
const PAGE_SIZE = 25;
const SORT_FIELDS = ['filename', 'fileExtension', 'fileSize', 'uploadedBy', 'expiresAt', 'createdAt'] as const;
type SortField = (typeof SORT_FIELDS)[number];

export async function GET(request: NextRequest) {
	const session = await authenticate(request, 'me');
	if (!session?.user) {
		return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
	}

	const admin = isAdmin(session.user.role);
	const username = session.user.name?.trim();
	if (!username) {
		return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
	}

	const expiredFilter = request.nextUrl.searchParams.get('expired');

	const pageParam = request.nextUrl.searchParams.get('page');
	const page = pageParam === null ? 1 : Number(pageParam);
	if (!Number.isInteger(page) || page < 1) {
		return NextResponse.json({ error: 'Invalid page' }, { status: 400 });
	}
	const search = request.nextUrl.searchParams.get('search')?.trim() ?? '';
	const typeFilter = request.nextUrl.searchParams.get('type')?.trim() ?? '';
	const directoryFilter = request.nextUrl.searchParams.get('directory')?.trim() ?? '';
	const sortParam = request.nextUrl.searchParams.get('sort') ?? 'createdAt';
	if (!(SORT_FIELDS as readonly string[]).includes(sortParam)) {
		return NextResponse.json({ error: 'Invalid sort' }, { status: 400 });
	}
	const sort = sortParam as SortField;
	const orderParam = request.nextUrl.searchParams.get('order') ?? 'desc';
	if (orderParam !== 'asc' && orderParam !== 'desc') {
		return NextResponse.json({ error: 'Invalid order' }, { status: 400 });
	}
	const dir: 'asc' | 'desc' = orderParam;

	const rawUploaderTags = request.nextUrl.searchParams
		.getAll('uploadedBy')
		.map(s => s.trim())
		.filter(Boolean);
	if (rawUploaderTags.length > MAX_UPLOADER_TAGS) {
		return NextResponse.json({ error: 'Too many uploader filters' }, { status: 400 });
	}
	for (const t of rawUploaderTags) {
		if (t.length > MAX_UPLOADER_TAG_LEN) {
			return NextResponse.json({ error: 'Uploader filter value too long' }, { status: 400 });
		}
	}

	if (!admin) {
		if (rawUploaderTags.length === 0) {
			return NextResponse.json(
				{ error: 'Uploader filter is required: pass at least one uploadedBy query matching your username.' },
				{ status: 400 }
			);
		}
		const u = username.toLowerCase();
		for (const t of rawUploaderTags) {
			if (!u.includes(t.toLowerCase())) {
				return NextResponse.json({ error: 'Invalid uploader filter: value must match your username.' }, { status: 400 });
			}
		}
	}

	const uploaderTags = [...new Map(rawUploaderTags.map(t => [t.toLowerCase(), t])).values()];

	const and: Prisma.ContentWhereInput[] = [];

	if (!admin) {
		and.push({ uploadedById: session.user.id });
	}

	if (expiredFilter === 'active') {
		and.push({ OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] });
	} else if (expiredFilter === 'expired') {
		and.push({ expiresAt: { lte: new Date() } });
	}

	// SQLite: Prisma does not support `mode: 'insensitive'` on string filters here — resolve user IDs in app code.
	if (admin && uploaderTags.length > 0) {
		const users = await prisma.user.findMany({
			select: { id: true, username: true },
		});
		const lowerTags = uploaderTags.map(t => t.toLowerCase());
		const matchingIds = users.filter(u => lowerTags.some(tag => u.username.toLowerCase().includes(tag))).map(u => u.id);
		and.push({ uploadedById: { in: matchingIds } });
	}

	// Facets (type/directory dropdown options) ignore search/type/directory/page,
	// so they only apply access, expiry and uploader filters.
	const baseWhere: Prisma.ContentWhereInput = and.length > 0 ? { AND: [...and] } : {};

	if (search) {
		and.push({ OR: [{ filename: { contains: search } }, { originalFilename: { contains: search } }] });
	}
	if (typeFilter && typeFilter !== 'all') {
		and.push({ fileExtension: typeFilter });
	}
	if (directoryFilter && directoryFilter !== 'all') {
		and.push(directoryFilter === '_none' ? { directory: null } : { directory: directoryFilter });
	}

	const where: Prisma.ContentWhereInput = and.length > 0 ? { AND: and } : {};

	const orderBy: Prisma.ContentOrderByWithRelationInput[] =
		sort === 'expiresAt'
			? [{ expiresAt: { sort: dir, nulls: dir === 'asc' ? 'last' : 'first' } }, { id: dir }]
			: sort === 'uploadedBy'
				? [{ uploadedBy: { username: dir } }, { id: dir }]
				: [{ [sort]: dir }, { id: dir }];

	const [total, content, typeRows, directoryRows] = await Promise.all([
		prisma.content.count({ where }),
		prisma.content.findMany({
			where,
			skip: (page - 1) * PAGE_SIZE,
			take: PAGE_SIZE,
			select: {
				id: true,
				filename: true,
				originalFilename: true,
				directory: true,
				fileSize: true,
				fileExtension: true,
				mimeType: true,
				expiresAt: true,
				createdAt: true,
				previewPath: true, // used only to derive hasPreview below
				uploadedBy: {
					select: { id: true, username: true, role: true },
				},
				shortSlugs: {
					select: { slug: true },
				},
			},
			orderBy,
		}),
		prisma.content.findMany({
			where: baseWhere,
			distinct: ['fileExtension'],
			select: { fileExtension: true },
			orderBy: { fileExtension: 'asc' },
		}),
		prisma.content.findMany({
			where: { ...baseWhere, directory: { not: null } },
			distinct: ['directory'],
			select: { directory: true },
			orderBy: { directory: 'asc' },
		}),
	]);

	// SECURITY: Strip internal filesystem paths; expose only a boolean preview flag
	const safeContent = content.map(({ previewPath, ...rest }) => ({
		...rest,
		hasPreview: !!previewPath,
	}));

	const types = typeRows.map(row => row.fileExtension);
	const directories = directoryRows.map(row => row.directory).filter((d): d is string => d !== null);

	return NextResponse.json({ content: safeContent, total, types, directories });
}
