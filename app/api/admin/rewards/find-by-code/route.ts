import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import type { ApiResponse } from '@/lib/types';

export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (!(currentUser.role === 'ADMIN' || currentUser.role === 'KASIR')) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const userId = searchParams.get('userId');
    if (!code || !userId) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'code and userId required' }, { status: 400 });
    }

    const reward = await prisma.rewards.findFirst({
      where: { code: code.toUpperCase(), users_id: parseInt(userId) },
      include: { reward_item: true },
    });

    if (!reward) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Voucher not found' }, { status: 404 });
    }

    return NextResponse.json<ApiResponse>({ success: true, data: {
      id: reward.id,
      code: reward.code,
      status: reward.status,
      exchanged_at: reward.exchanged_at,
      expires_at: reward.expires_at,
      reward_item: reward.reward_item,
    } }, { status: 200 });
  } catch (err) {
    console.error('Find reward by code error', err);
    return NextResponse.json<ApiResponse>({ success: false, error: 'Server error' }, { status: 500 });
  }
}
