import { describe, it, expect } from 'vitest';
import { GET } from '@/app/api/upload/latest/route';
import { mockUploader, mockUnauthenticated, mockPrisma } from '../setup';
import { jsonRequest, parseResponse } from '../helpers';

describe('GET /api/upload/latest', () => {
	it('returns 401 when unauthenticated', async () => {
		mockUnauthenticated();
		const { status, body } = await parseResponse(await GET(jsonRequest('/api/upload/latest', 'GET')));
		expect(status).toBe(401);
		expect(body?.error).toBe('Unauthorized');
	});

	it('returns 404 when the caller has no unexpired uploads', async () => {
		mockUploader();
		mockPrisma.content.findFirst.mockResolvedValue(null);
		const { status } = await parseResponse(await GET(jsonRequest('/api/upload/latest', 'GET')));
		expect(status).toBe(404);
	});

	it('returns the newest unexpired upload owned by the caller', async () => {
		mockUploader();
		const createdAt = new Date('2026-12-01T00:00:00Z');
		mockPrisma.content.findFirst.mockResolvedValue({ id: 'ab12cd34', filename: 'photo.jpg', createdAt });
		const { status, body } = await parseResponse(await GET(jsonRequest('/api/upload/latest', 'GET')));

		expect(status).toBe(200);
		expect(body).toEqual({
			id: 'ab12cd34',
			filename: 'photo.jpg',
			url: 'http://localhost:3000/c/ab12cd34',
			rawUrl: 'http://localhost:3000/r/ab12cd34',
			createdAt: createdAt.toISOString(),
		});

		const args = mockPrisma.content.findFirst.mock.calls[0][0];
		expect(args.where.uploadedById).toBe('uploader-id');
		expect(args.where.OR).toEqual([{ expiresAt: null }, { expiresAt: { gt: expect.any(Date) } }]);
		expect(args.orderBy).toEqual({ createdAt: 'desc' });
	});
});
