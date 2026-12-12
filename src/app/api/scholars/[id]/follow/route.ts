import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "../../../../../lib/db";
import { verifySessionToken } from "../../../../../lib/auth";

export const dynamic = "force-dynamic";

// GET /api/scholars/[id]/follow - Check follow status and follower count
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: targetId } = await params;
    let currentUserId: string | null = null;
    try {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get("afriJournalSession");
      if (sessionCookie?.value) {
        currentUserId = verifySessionToken(sessionCookie.value);
      }
    } catch {
      // Guest
    }

    const [followersCount, existing] = await Promise.all([
      (prisma as any).scholarFollow.count({ where: { followingId: targetId } }),
      currentUserId
        ? (prisma as any).scholarFollow.findUnique({
            where: {
              followerId_followingId: {
                followerId: currentUserId,
                followingId: targetId
              }
            }
          })
        : null
    ]);

    return NextResponse.json({
      success: true,
      following: Boolean(existing),
      followersCount
    });
  } catch (error: any) {
    console.error("Follow status error:", error);
    return NextResponse.json({ success: false, error: "Failed to check follow status." }, { status: 500 });
  }
}

// POST /api/scholars/[id]/follow - Toggle following a scholar
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: targetId } = await params;
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("afriJournalSession");
    if (!sessionCookie?.value) {
      return NextResponse.json({ success: false, error: "Please sign in to follow scholars." }, { status: 401 });
    }

    const currentUserId = verifySessionToken(sessionCookie.value);
    if (!currentUserId) {
      return NextResponse.json({ success: false, error: "Session expired. Please sign in again." }, { status: 401 });
    }

    if (currentUserId === targetId) {
      return NextResponse.json({ success: false, error: "You cannot follow your own profile." }, { status: 400 });
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true, name: true }
    });
    if (!targetUser) {
      return NextResponse.json({ success: false, error: "Scholar not found." }, { status: 404 });
    }

    const existing = await (prisma as any).scholarFollow.findUnique({
      where: {
        followerId_followingId: {
          followerId: currentUserId,
          followingId: targetId
        }
      }
    });

    let following = false;
    if (existing) {
      await (prisma as any).scholarFollow.delete({ where: { id: existing.id } });
      following = false;
    } else {
      await (prisma as any).scholarFollow.create({
        data: {
          followerId: currentUserId,
          followingId: targetId
        }
      });
      following = true;
    }

    const followersCount = await (prisma as any).scholarFollow.count({
      where: { followingId: targetId }
    });

    return NextResponse.json({
      success: true,
      following,
      followersCount
    });
  } catch (error: any) {
    console.error("Toggle follow error:", error);
    return NextResponse.json({ success: false, error: "Failed to update follow status." }, { status: 500 });
  }
}
