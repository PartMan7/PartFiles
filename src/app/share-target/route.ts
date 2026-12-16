import { NextRequest, NextResponse } from 'next/server';
import { POST as upload } from '@/app/api/upload/route';
import { getBaseUrl } from '@/lib/url';

export async function POST(req: NextRequest) {
	const res = await upload(req);
	return NextResponse.redirect(new URL(res.ok ? '/my-content' : '/upload', getBaseUrl()), 303);
}
