// POST /api/transactions - Create new transaction and award points

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getCurrentUser } from '@/lib/auth';
import { transactionSchema } from '@/lib/validations';
import { calculatePoints, getMembershipLevel } from '@/lib/utils';
import type { ApiResponse } from '@/lib/types';

export async function POST(request: Request) {
  try {
    // Verify authentication
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const body = await request.json();

    // Validate input
    const validatedData = transactionSchema.parse(body);

    // Points ratio may be provided by the frontend (admin-configured and stored in localStorage)
    // If `points_gained` is sent in the payload, use it. Otherwise fall back to default: 1 point per 1000 rupiah.
    let pointsGained =
      typeof validatedData.points_gained === 'number'
        ? Math.max(0, Math.floor(validatedData.points_gained))
        : Math.floor(validatedData.total_transaction / 1000);

    // If no user id provided, treat as guest: map to guest account in DB and do NOT award points
    let targetUserId: number | null = validatedData.users_id ?? null;
    if (!targetUserId) {
      // find guest user by configured guest email
      const guestEmail = 'guest@poinlunak.local';
      const guest = await prisma.users.findUnique({ where: { email: guestEmail } });
      if (guest) {
        targetUserId = guest.id;
      } else {
        // fallback: create a temporary guest record (should be created by seed normally)
        const g = await prisma.users.create({
          data: {
            name: 'Guest',
            email: guestEmail,
            password: '',
            role: 'GUEST',
            points: 0,
            status: 'ACTIVE',
          },
        });
        targetUserId = g.id;
      }

      // Ensure we do not award points for guest purchases
      pointsGained = 0;
    }

    // Create transaction tied to target user (guest or real member)
    const transaction = await prisma.transactions.create({
      data: {
        users_id: targetUserId,
        total_item: validatedData.total_item,
        total_transaction: validatedData.total_transaction,
        items: validatedData.items || null,
        points_gained: pointsGained,
      },
    });

    // Update user points and membership level only if original request had a real member id
    let newTotalPoints = 0;
    if (validatedData.users_id) {
      const updatedUser = await prisma.users.update({
        where: { id: validatedData.users_id },
        data: {
          points: {
            increment: pointsGained,
          },
        },
      });

      newTotalPoints = updatedUser.points;

      // Create membership log
      await prisma.membership_logs.create({
        data: {
          users_id: validatedData.users_id,
          activity: `Transaksi ${validatedData.total_transaction} - Dapat ${pointsGained} poin`,
        },
      });
    }

    return NextResponse.json<ApiResponse>(
      {
        success: true,
        data: {
          transaction,
          pointsGained,
          newTotalPoints,
        },
        message: 'Transaksi berhasil dicatat',
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error('Transaction error:', error);

    if (error.name === 'ZodError') {
      return NextResponse.json<ApiResponse>(
        {
          success: false,
          error: error.errors[0]?.message || 'Validasi gagal',
        },
        { status: 400 }
      );
    }

    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: 'Terjadi kesalahan server',
      },
      { status: 500 }
    );
  }
}

// GET /api/transactions - Get transactions with optional user filter
export async function GET(request: Request) {
  try {
    const currentUser = await getCurrentUser();
    if (!currentUser) {
      return NextResponse.json<ApiResponse>(
        { success: false, error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const userId = searchParams.get('userId');

    const where = userId ? { users_id: parseInt(userId) } : {};

    const transactions = await prisma.transactions.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            points: true,
          },
        },
      },
      orderBy: { id: 'desc' },
    });

    return NextResponse.json<ApiResponse>(
      {
        success: true,
        data: transactions,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Get transactions error:', error);

    return NextResponse.json<ApiResponse>(
      {
        success: false,
        error: 'Terjadi kesalahan server',
      },
      { status: 500 }
    );
  }
}
