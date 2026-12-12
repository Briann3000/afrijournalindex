import React from "react";
import { prisma } from "../../lib/db";
import PostsClient, { type PostItem, type TrendingTag } from "./PostsClient";

export const dynamic = "force-dynamic";

async function getInitialPostsData(): Promise<{
  initialPosts: PostItem[];
  initialTrendingTags: TrendingTag[];
}> {
  try {
    const where = {
      postType: { notIn: ["MANUSCRIPT_DRAFT", "PRIVATE"] },
    };

    const [postsRaw, allPostsWithTags] = await Promise.all([
      (prisma as any).post.findMany({
        where,
        take: 30,
        orderBy: { createdAt: "desc" },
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
                select: { country: true },
              },
            },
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
                  institution: true,
                },
              },
            },
          },
          comments: {
            take: 25,
            orderBy: { createdAt: "asc" },
            include: {
              author: {
                select: {
                  id: true,
                  name: true,
                  afriScholarId: true,
                  institution: true,
                },
              },
            },
          },
        },
      }),
      (prisma as any).post.findMany({
        where: {
          postType: { notIn: ["MANUSCRIPT_DRAFT", "PRIVATE"] },
          tags: { not: null },
        },
        select: { tags: true },
        take: 100,
      }),
    ]);

    const tagCounts: Record<string, number> = {};
    allPostsWithTags.forEach((p: any) => {
      if (p.tags) {
        p.tags
          .split(/[,\s#]+/)
          .map((t: string) => t.trim())
          .filter(Boolean)
          .forEach((t: string) => {
            tagCounts[t] = (tagCounts[t] || 0) + 1;
          });
      }
    });

    const initialTrendingTags: TrendingTag[] = Object.entries(tagCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    const initialPosts: PostItem[] = postsRaw.map((p: any) => ({
      id: p.id,
      postType: p.postType,
      title: p.title,
      content: p.content,
      attachmentUrl: p.attachmentUrl,
      attachmentName: p.attachmentName,
      attachmentType: (p.attachmentType || "DOCUMENT") as PostItem["attachmentType"],
      tags: p.tags ? p.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [],
      likesCount: p.likesCount,
      commentsCount: p.commentsCount,
      sharesCount: p.sharesCount,
      hasLiked: false,
      isFollowingAuthor: false,
      createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : String(p.createdAt),
      repostOf: p.repostOf
        ? {
            id: p.repostOf.id,
            title: p.repostOf.title,
            content: p.repostOf.content,
            attachmentUrl: p.repostOf.attachmentUrl,
            attachmentName: p.repostOf.attachmentName,
            attachmentType: (p.repostOf.attachmentType || "DOCUMENT") as PostItem["attachmentType"],
            createdAt:
              p.repostOf.createdAt instanceof Date
                ? p.repostOf.createdAt.toISOString()
                : String(p.repostOf.createdAt),
            author: {
              id: p.repostOf.author.id,
              name: p.repostOf.author.name,
              afriScholarId: p.repostOf.author.afriScholarId
                ? p.repostOf.author.afriScholarId.toLowerCase()
                : null,
              institution: p.repostOf.author.institution,
            },
          }
        : null,
      author: {
        id: p.author.id,
        name: p.author.name,
        role: p.author.role,
        afriScholarId: p.author.afriScholarId ? p.author.afriScholarId.toLowerCase() : null,
        institution: p.author.institution,
        country: p.author.institutionRelation?.country || null,
        totalCitations: p.author.totalCitations,
        hIndex: p.author.hIndex,
      },
      recentComments: (p.comments || []).map((c: any) => ({
        id: c.id,
        content: c.content,
        createdAt: c.createdAt instanceof Date ? c.createdAt.toISOString() : String(c.createdAt),
        author: {
          id: c.author.id,
          name: c.author.name,
          afriScholarId: c.author.afriScholarId ? c.author.afriScholarId.toLowerCase() : null,
          institution: c.author.institution,
        },
      })),
    }));

    return { initialPosts, initialTrendingTags };
  } catch {
    return { initialPosts: [], initialTrendingTags: [] };
  }
}

export default async function PostsPage() {
  const { initialPosts, initialTrendingTags } = await getInitialPostsData();
  return <PostsClient initialPosts={initialPosts} initialTrendingTags={initialTrendingTags} />;
}
