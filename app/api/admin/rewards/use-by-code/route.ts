import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import type { ApiResponse } from '@/lib/types';

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    if (!(currentUser.role === 'ADMIN' || currentUser.role === 'KASIR')) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const { reward_id } = body;
    if (!reward_id) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'reward_id required' }, { status: 400 });
    }

    const reward = await prisma.rewards.findUnique({ where: { id: reward_id }, include: { reward_item: true } });
    if (!reward) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Voucher not found' }, { status: 404 });
    }

    if (reward.status === 'USED') {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Voucher already used' }, { status: 400 });
    }

    if (reward.status === 'EXPIRED' || new Date(reward.expires_at) < new Date()) {
      return NextResponse.json<ApiResponse>({ success: false, error: 'Voucher expired' }, { status: 400 });
    }

    // Mark as used
    const updated = await prisma.rewards.update({ where: { id: reward_id }, data: { status: 'USED' }, include: { reward_item: true } });

    // Create redemption history
    await prisma.redemption_history.create({ data: { rewards_id: reward_id, users_id: updated.users_id, redeemed_at: new Date() } });

    return NextResponse.json<ApiResponse>({ success: true, data: updated, message: 'Voucher marked as used' }, { status: 200 });
  } catch (err) {
    console.error('Use by code error', err);
    return NextResponse.json<ApiResponse>({ success: false, error: 'Server error' }, { status: 500 });
  }
}
