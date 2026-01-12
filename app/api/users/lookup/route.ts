import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import type { ApiResponse } from '@/lib/types';

// POST /api/users/lookup - lookup user by email (allowed for ADMIN and KASIR)
export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (currentUser.role !== 'ADMIN' && currentUser.role !== 'KASIR') {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { email } = body;

    if (!email || typeof email !== 'string') {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Email is required' }, { status: 400 });
    }

    const user = await prisma.users.findUnique({
      where: { email },
      select: { id: true, name: true, email: true, points: true, status: true },
    });

    if (!user) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'User not found' }, { status: 404 });
    }

    return NextResponse.json<ApiResponse>({ success: true, data: user }, { status: 200 });
  } catch (error) {
    console.error('Lookup user error:', error);
    return NextResponse.json<ApiResponse>({ success: false, error: 'Server error' }, { status: 500 });
  }
}
