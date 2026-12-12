import { NextResponse } from "next/server";
import { prisma } from "../../../lib/db";
import { cookies } from "next/headers";
import { verifySessionToken } from "../../../lib/auth";

export const dynamic = "force-dynamic";

// GET /api/posts - List posts with dynamic trending tags and pagination
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const tag = searchParams.get("tag")?.trim();
    const authorId = searchParams.get("authorId");
    const likedBy = searchParams.get("likedBy");
    const filter = searchParams.get("filter"); // "drafts" | "following" | "feed"
    const sort = searchParams.get("sort"); // "recent" | "top"
    const draftId = searchParams.get("draftId");
    const shareToken = searchParams.get("token");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "15", 10)));
    const skip = (page - 1) * limit;

    // Optional user session to check like/follow status
    let currentUserId: string | null = null;
    try {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get("afriJournalSession");
      if (sessionCookie?.value) {
        currentUserId = verifySessionToken(sessionCookie.value);
      }
    } catch {
      // Guest visitor
    }

    let followingIdsSet = new Set<string>();
    if (currentUserId) {
      try {
        const follows = await (prisma as any).scholarFollow.findMany({
          where: { followerId: currentUserId },
          select: { followingId: true }
        });
        followingIdsSet = new Set(follows.map((f: any) => f.followingId));
      } catch {
        // Ignore if table not yet migrated
      }
    }

    const where: any = {};

    // 1. Single draft view with private reviewer token or author check
    if (draftId) {
      where.id = draftId;
      const targetDraft = await (prisma as any).post.findUnique({
        where: { id: draftId },
        include: {
          author: {
            select: { id: true, name: true, role: true, institution: true, totalCitations: true, hIndex: true }
          }
        }
      });

      if (!targetDraft) {
        return NextResponse.json({ success: false, error: "Draft manuscript not found." }, { status: 404 });
      }

      const isPrivateDraft = targetDraft.postType === "MANUSCRIPT_DRAFT" || targetDraft.postType === "PRIVATE";
      if (isPrivateDraft) {
        const isAuthor = currentUserId && targetDraft.authorId === currentUserId;
        const isValidToken = shareToken && targetDraft.attachmentUrl && targetDraft.attachmentUrl.includes(shareToken);
        if (!isAuthor && !isValidToken) {
          return NextResponse.json({
            success: false,
            error: "This manuscript draft is private. Only the author or designated reviewers with a valid review link can view it."
          }, { status: 403 });
        }
      }

      return NextResponse.json({
        success: true,
        post: targetDraft,
        isReviewerMode: Boolean(currentUserId !== targetDraft.authorId)
      });
    }

    // 2. Author's private drafts list or Following feed
    if (filter === "drafts") {
      if (!currentUserId) {
        return NextResponse.json({ success: true, posts: [], total: 0, trendingTags: [] });
      }
      where.authorId = currentUserId;
      where.postType = { in: ["MANUSCRIPT_DRAFT", "PRIVATE"] };
    } else if (filter === "following") {
      if (!currentUserId || followingIdsSet.size === 0) {
        return NextResponse.json({
          success: true,
          posts: [],
          trendingTags: [],
          pagination: { page, limit, total: 0, totalPages: 0 }
        });
      }
      where.authorId = { in: Array.from(followingIdsSet) };
      where.postType = { notIn: ["MANUSCRIPT_DRAFT", "PRIVATE"] };
    } else {
      // 3. Public community feed - strictly exclude private manuscript drafts to protect IP
      if (authorId) {
        where.authorId = authorId;
        if (authorId !== currentUserId) {
          where.postType = { notIn: ["MANUSCRIPT_DRAFT", "PRIVATE"] };
        }
      } else {
        where.postType = { notIn: ["MANUSCRIPT_DRAFT", "PRIVATE"] };
      }
    }

    if (tag) {
      where.tags = { contains: tag };
    }
    if (likedBy) {
      where.likes = { some: { userId: likedBy } };
    }

    const orderBy = sort === "top"
      ? [{ likesCount: "desc" }, { commentsCount: "desc" }, { createdAt: "desc" }]
      : { createdAt: "desc" };

    const [total, postsRaw, allPostsWithTags] = await Promise.all([
      (prisma as any).post.count({ where }),
      (prisma as any).post.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              role: true,
              afriScholarId: true,
              institution: true,
              totalCitations: true,
              hIndex: true,
              institutionRelation: {
                select: { country: true }
              }
            }
          },
          repostOf: {
            select: {
              id: true,
              postType: true,
              title: true,
              content: true,
              attachmentUrl: true,
              attachmentName: true,
              attachmentType: true,
              createdAt: true,
              author: {
                select: {
                  id: true,
                  name: true,
                  afriScholarId: true,
                  institution: true
                }
              }
            }
          },
          likes: currentUserId ? {
            where: { userId: currentUserId },
            select: { id: true }
          } : false,
          comments: {
            take: 25,
            orderBy: { createdAt: "asc" },
            include: {
              author: {
                select: {
                  id: true,
                  name: true,
                  afriScholarId: true,
                  institution: true
                }
              }
            }
          }
        }
      }),
      // Query tags directly from database for dynamic trending topics
      (prisma as any).post.findMany({
        where: { tags: { not: null } },
        select: { tags: true },
        take: 100
      })
    ]);

    // Calculate dynamic trending tags directly from active posts in the database
    const tagCounts: Record<string, number> = {};
    allPostsWithTags.forEach((p: any) => {
      if (p.tags) {
        p.tags.split(/[,\s#]+/).map((t: string) => t.trim()).filter(Boolean).forEach((t: string) => {
          tagCounts[t] = (tagCounts[t] || 0) + 1;
        });
      }
    });

    const trendingTags = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    const formattedPosts = postsRaw.map((p: any) => ({
      id: p.id,
      postType: p.postType,
      title: p.title,
      content: p.content,
      attachmentUrl: p.attachmentUrl,
      attachmentName: p.attachmentName,
      attachmentType: p.attachmentType || "DOCUMENT",
      tags: p.tags ? p.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
      likesCount: p.likesCount,
      commentsCount: p.commentsCount,
      sharesCount: p.sharesCount,
      hasLiked: Boolean(p.likes && p.likes.length > 0),
      isFollowingAuthor: followingIdsSet.has(p.author.id),
      createdAt: p.createdAt,
      repostOf: p.repostOf ? {
        id: p.repostOf.id,
        title: p.repostOf.title,
        content: p.repostOf.content,
        attachmentUrl: p.repostOf.attachmentUrl,
        attachmentName: p.repostOf.attachmentName,
        attachmentType: p.repostOf.attachmentType || "DOCUMENT",
        createdAt: p.repostOf.createdAt,
        author: {
          id: p.repostOf.author.id,
          name: p.repostOf.author.name,
          afriScholarId: p.repostOf.author.afriScholarId ? p.repostOf.author.afriScholarId.toLowerCase() : null,
          institution: p.repostOf.author.institution
        }
      } : null,
      author: {
        id: p.author.id,
        name: p.author.name,
        role: p.author.role,
        afriScholarId: p.author.afriScholarId ? p.author.afriScholarId.toLowerCase() : null,
        institution: p.author.institution,
        country: p.author.institutionRelation?.country || null,
        totalCitations: p.author.totalCitations,
        hIndex: p.author.hIndex
      },
      recentComments: (p.comments || []).map((c: any) => ({
        id: c.id,
        content: c.content,
        createdAt: c.createdAt,
        author: {
          ...c.author,
          afriScholarId: c.author?.afriScholarId ? c.author.afriScholarId.toLowerCase() : null
        }
      }))
    }));

    return NextResponse.json({
      success: true,
      posts: formattedPosts,
      trendingTags,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (error: any) {
    console.error("Fetch posts API error:", error);
    return NextResponse.json({ success: false, error: "Failed to load scholarly posts." }, { status: 500 });
  }
}

function validateExternalUrl(urlString: string): { valid: boolean; error?: string } {
  try {
    const parsed = new URL(urlString.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { valid: false, error: "Only HTTP and HTTPS links are permitted." };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("192.168.") ||
      host.startsWith("10.") ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host)
    ) {
      return { valid: false, error: "External URL cannot point to internal or private addresses." };
    }
    if (!host.includes(".")) {
      return { valid: false, error: "Invalid domain address for external website link." };
    }
    return { valid: true };
  } catch {
    return { valid: false, error: "Malformed URL format. Please provide a complete URL starting with https://" };
  }
}

// POST /api/posts - Create a new unified scholarly post / draft
export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("afriJournalSession");
    if (!sessionCookie?.value) {
      return NextResponse.json(
        { success: false, error: "Authentication required to publish a post." },
        { status: 401 }
      );
    }

    const userId = verifySessionToken(sessionCookie.value);
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Session expired. Please sign in again." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { action, draftId, postId, repostOfId, title, content, attachmentUrl, attachmentName, attachmentType, tags, audience, isDraft } = body;

    const cleanTitle = title ? title.trim() : null;
    const cleanContent = content ? content.trim() : "";
    const cleanTags = Array.isArray(tags) ? tags.join(", ") : (tags ? tags.trim() : null);

    // Word limit check: Maximum 500 words for scholarly community posts
    if (cleanContent) {
      const words = cleanContent.split(/\s+/).filter(Boolean);
      if (words.length > 500) {
        return NextResponse.json(
          { success: false, error: `Post exceeds the 500-word limit (${words.length} words detected). Please shorten your post content.` },
          { status: 400 }
        );
      }
    }

    // Normalize attachmentType & security check external URLs
    let normAttachmentType = null;
    if (attachmentUrl) {
      const typeUpper = (attachmentType || "").toUpperCase();
      if (typeUpper.includes("LINK") || typeUpper.includes("URL") || typeUpper.includes("ARTICLE") || attachmentUrl.startsWith("http://") || attachmentUrl.startsWith("https://")) {
        normAttachmentType = "LINK";
        const urlValidation = validateExternalUrl(attachmentUrl);
        if (!urlValidation.valid) {
          return NextResponse.json(
            { success: false, error: urlValidation.error },
            { status: 400 }
          );
        }
      } else if (typeUpper.includes("IMAGE") || typeUpper.includes("PHOTO")) {
        normAttachmentType = "IMAGE";
      } else if (typeUpper.includes("AUDIO") || typeUpper.includes("SOUND") || typeUpper.includes("VOICE")) {
        normAttachmentType = "AUDIO";
      } else {
        normAttachmentType = "DOCUMENT";
      }
    }

    // Action: Update existing draft or published post
    const targetEditId = postId || draftId;
    if ((action === "updateDraft" || action === "updatePost") && targetEditId) {
      const existing = await (prisma as any).post.findUnique({
        where: { id: targetEditId }
      });

      if (!existing || existing.authorId !== userId) {
        return NextResponse.json({ success: false, error: "Post not found or unauthorized." }, { status: 403 });
      }

      const updated = await (prisma as any).post.update({
        where: { id: targetEditId },
        data: {
          title: cleanTitle,
          content: cleanContent,
          attachmentUrl: attachmentUrl ? attachmentUrl.trim() : null,
          attachmentName: attachmentName ? attachmentName.trim() : null,
          attachmentType: normAttachmentType,
          tags: cleanTags,
          updatedAt: new Date()
        },
        include: {
          author: {
            select: {
              id: true,
              name: true,
              role: true,
              afriScholarId: true,
              institution: true,
              totalCitations: true,
              hIndex: true
            }
          }
        }
      });

      return NextResponse.json({
        success: true,
        message: action === "updatePost" ? "Post updated successfully." : "Draft updated successfully.",
        post: {
          ...updated,
          tags: updated.tags ? updated.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
          author: {
            ...updated.author,
            afriScholarId: updated.author.afriScholarId ? updated.author.afriScholarId.toLowerCase() : null
          }
        }
      });
    }

    // Action: Publish existing draft manuscript to public feed
    if (action === "publishDraft" && draftId) {
      const existing = await (prisma as any).post.findUnique({
        where: { id: draftId }
      });

      if (!existing || existing.authorId !== userId) {
        return NextResponse.json({ success: false, error: "Draft not found or unauthorized." }, { status: 403 });
      }

      const published = await (prisma as any).post.update({
        where: { id: draftId },
        data: {
          postType: "SCHOLARLY_POST",
          updatedAt: new Date()
        }
      });

      return NextResponse.json({
        success: true,
        message: "Manuscript successfully published to the public AfriJournal feed!",
        post: published
      });
    }

    // Action: Repost / Quote-repost an existing public post (LinkedIn-style)
    if (repostOfId) {
      const original = await (prisma as any).post.findUnique({
        where: { id: repostOfId },
        select: { id: true, postType: true }
      });

      if (!original || original.postType === "MANUSCRIPT_DRAFT" || original.postType === "PRIVATE") {
        return NextResponse.json({ success: false, error: "Original post cannot be reposted." }, { status: 404 });
      }

      const [repost] = await (prisma as any).$transaction([
        (prisma as any).post.create({
          data: {
            authorId: userId,
            postType: "REPOST",
            repostOfId: original.id,
            title: cleanTitle,
            content: cleanContent,
            tags: cleanTags
          },
          include: {
            author: {
              select: {
                id: true,
                name: true,
                role: true,
                afriScholarId: true,
                institution: true,
                totalCitations: true,
                hIndex: true
              }
            },
            repostOf: {
              select: {
                id: true,
                title: true,
                content: true,
                attachmentUrl: true,
                attachmentName: true,
                attachmentType: true,
                createdAt: true,
                author: {
                  select: {
                    id: true,
                    name: true,
                    afriScholarId: true,
                    institution: true
                  }
                }
              }
            }
          }
        }),
        (prisma as any).post.update({
          where: { id: original.id },
          data: { sharesCount: { increment: 1 } }
        })
      ]);

      return NextResponse.json({
        success: true,
        post: {
          ...repost,
          tags: repost.tags ? repost.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
          hasLiked: false,
          isFollowingAuthor: false,
          recentComments: [],
          author: {
            ...repost.author,
            afriScholarId: repost.author.afriScholarId ? repost.author.afriScholarId.toLowerCase() : null
          },
          repostOf: repost.repostOf ? {
            ...repost.repostOf,
            author: {
              ...repost.repostOf.author,
              afriScholarId: repost.repostOf.author.afriScholarId ? repost.repostOf.author.afriScholarId.toLowerCase() : null
            }
          } : null
        }
      }, { status: 201 });
    }

    if (!content || !content.trim()) {
      return NextResponse.json(
        { success: false, error: "Post content or draft text is required." },
        { status: 400 }
      );
    }

    // Identify if this is a private manuscript draft
    const isManuscriptDraft = Boolean(isDraft || audience === "PRIVATE" || body.postType === "MANUSCRIPT_DRAFT");
    const postType = isManuscriptDraft
      ? "MANUSCRIPT_DRAFT"
      : audience === "FOLLOWERS"
      ? "FOLLOWERS"
      : "SCHOLARLY_POST";

    const post = await (prisma as any).post.create({
      data: {
        authorId: userId,
        postType,
        title: cleanTitle,
        content: cleanContent,
        attachmentUrl: attachmentUrl ? attachmentUrl.trim() : null,
        attachmentName: attachmentName ? attachmentName.trim() : null,
        attachmentType: normAttachmentType,
        tags: cleanTags
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            role: true,
            afriScholarId: true,
            institution: true,
            totalCitations: true,
            hIndex: true
          }
        }
      }
    });

    return NextResponse.json({
      success: true,
      post: {
        ...post,
        tags: post.tags ? post.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
        hasLiked: false,
        isFollowingAuthor: false,
        recentComments: [],
        author: {
          ...post.author,
          afriScholarId: post.author.afriScholarId ? post.author.afriScholarId.toLowerCase() : null
        }
      }
    }, { status: 201 });
  } catch (error: any) {
    console.error("Create post error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to publish scholarly post." },
      { status: 500 }
    );
  }
}
