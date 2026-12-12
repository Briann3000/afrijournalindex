import React from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import Header from "../../Header";
import Footer from "../../Footer";
import { prisma } from "../../../lib/db";
import {
  getPostHeadline,
  getPostSlug,
  getPostUrl,
  parsePostRouteParam,
} from "../../../lib/post-utils";

export const dynamic = "force-dynamic";

const SITE_URL = "https://afrijournalindexing.org";

interface Props {
  params: Promise<{ id: string }>;
}

async function findPublicPostByParam(param: string, includeRelations = false) {
  const { exactId, idPrefix } = parsePostRouteParam(param);

  const where = exactId
    ? { id: exactId }
    : idPrefix
      ? { id: { startsWith: idPrefix } }
      : { id: param };

  if (!includeRelations) {
    const post = await (prisma as any).post.findFirst({
      where,
      select: {
        id: true,
        postType: true,
        title: true,
        content: true,
        tags: true,
        attachmentUrl: true,
        attachmentType: true,
        createdAt: true,
        updatedAt: true,
        author: {
          select: { name: true, institution: true },
        },
      },
    });
    if (!post || post.postType === "MANUSCRIPT_DRAFT" || post.postType === "PRIVATE") {
      return null;
    }
    return post;
  }

  const post = await (prisma as any).post.findFirst({
    where,
    include: {
      author: {
        select: {
          id: true,
          name: true,
          afriScholarId: true,
          institution: true,
          institutionRelation: { select: { country: true } },
        },
      },
      repostOf: {
        select: {
          id: true,
          title: true,
          content: true,
          createdAt: true,
          author: {
            select: { id: true, name: true, afriScholarId: true, institution: true },
          },
        },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        include: {
          author: {
            select: { id: true, name: true, afriScholarId: true, institution: true },
          },
        },
      },
    },
  });

  if (!post || post.postType === "MANUSCRIPT_DRAFT" || post.postType === "PRIVATE") {
    return null;
  }
  return post;
}

function buildMetaDescription(content: string, maxLen = 158): string {
  const clean = (content || "").replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(" ");
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function toAbsoluteUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  return `${SITE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = await findPublicPostByParam(id, false);

  if (!post) {
    return {
      title: "Post Not Found",
      description: "The requested scholarly post could not be found.",
      robots: { index: false, follow: false },
    };
  }

  const titleText = getPostHeadline(post, 75);
  const descText = buildMetaDescription(post.content);
  const canonicalPath = getPostUrl(post);
  const canonicalUrl = `${SITE_URL}${canonicalPath}`;
  const keywords = post.tags
    ? post.tags.split(",").map((t: string) => t.trim()).filter(Boolean)
    : undefined;

  const isImageAttachment =
    post.attachmentUrl &&
    (post.attachmentType === "IMAGE" ||
      /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(post.attachmentUrl));
  const ogImageUrl = isImageAttachment
    ? toAbsoluteUrl(post.attachmentUrl)!
    : `${SITE_URL}/og-preview.png`;

  const isScholarlyPaper =
    post.postType === "PAPER" || post.postType === "PREPRINT";
  const isPdfAttachment =
    post.attachmentUrl &&
    (post.attachmentType === "PDF" ||
      post.attachmentType === "DOCUMENT" ||
      /\.pdf(\?.*)?$/i.test(post.attachmentUrl));

  const otherMeta: Record<string, string> = {};
  if (isScholarlyPaper || isPdfAttachment) {
    const pubDate = new Date(post.createdAt);
    const scholarDate = `${pubDate.getUTCFullYear()}/${String(pubDate.getUTCMonth() + 1).padStart(2, "0")}/${String(pubDate.getUTCDate()).padStart(2, "0")}`;
    otherMeta["citation_title"] = titleText;
    otherMeta["citation_author"] = post.author.name;
    otherMeta["citation_publication_date"] = scholarDate;
    otherMeta["citation_public_url"] = canonicalUrl;
    if (post.author.institution) {
      otherMeta["citation_author_institution"] = post.author.institution;
    }
    if (isPdfAttachment) {
      const pdfAbs = toAbsoluteUrl(post.attachmentUrl);
      if (pdfAbs) otherMeta["citation_pdf_url"] = pdfAbs;
    }
  }

  return {
    // Root layout applies "%s | AfriJournal Indexing" — keep title concise and un-duplicated
    title: titleText,
    description: descText,
    keywords,
    authors: [{ name: post.author.name }],
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: titleText,
      description: descText,
      type: "article",
      url: canonicalUrl,
      publishedTime: post.createdAt.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: [post.author.name],
      tags: keywords,
      siteName: "AfriJournal Indexing",
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: titleText,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: titleText,
      description: descText,
      images: [ogImageUrl],
    },
    ...(Object.keys(otherMeta).length > 0 ? { other: otherMeta } : {}),
  };
}

export default async function SinglePostPage({ params }: Props) {
  const { id } = await params;
  const post = await findPublicPostByParam(id, true);

  if (!post) {
    notFound();
  }

  // Enforce canonical keyword-rich slug URL (308 permanent redirect from legacy UUID or outdated slug)
  const expectedSlug = getPostSlug(post);
  const decodedParam = decodeURIComponent(id).trim();
  if (decodedParam !== expectedSlug) {
    permanentRedirect(getPostUrl(post));
  }

  const authorAsid = post.author.afriScholarId ? post.author.afriScholarId.toLowerCase() : null;
  const headline = getPostHeadline(post, 90);
  const canonicalUrl = `${SITE_URL}${getPostUrl(post)}`;
  const tags = post.tags ? post.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : [];
  const wordCount = (post.content || "").trim().split(/\s+/).filter(Boolean).length;
  const isImageAttachment =
    post.attachmentUrl &&
    (post.attachmentType === "IMAGE" ||
      /\.(png|jpe?g|webp|gif)(\?.*)?$/i.test(post.attachmentUrl));
  const imageUrl = isImageAttachment
    ? toAbsoluteUrl(post.attachmentUrl)!
    : `${SITE_URL}/og-preview.png`;

  const articleType =
    post.postType === "PAPER" || post.postType === "PREPRINT"
      ? "ScholarlyArticle"
      : "Article";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": articleType,
        "@id": `${canonicalUrl}#article`,
        headline,
        description: buildMetaDescription(post.content, 200),
        articleBody: post.content,
        wordCount,
        image: imageUrl,
        datePublished: post.createdAt.toISOString(),
        dateModified: post.updatedAt.toISOString(),
        url: canonicalUrl,
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": canonicalUrl,
        },
        ...(tags.length > 0 ? { keywords: tags.join(", "), articleSection: tags[0] } : {}),
        commentCount: post.commentsCount || (post.comments?.length ?? 0),
        author: {
          "@type": "Person",
          name: post.author.name,
          ...(authorAsid ? { url: `${SITE_URL}/scholar/${authorAsid}` } : {}),
          ...(post.author.institution
            ? { affiliation: { "@type": "Organization", name: post.author.institution } }
            : {}),
        },
        publisher: {
          "@type": "Organization",
          name: "AfriJournal Indexing",
          url: SITE_URL,
          logo: {
            "@type": "ImageObject",
            url: `${SITE_URL}/logo.png`,
          },
        },
      },
      {
        "@type": "BreadcrumbList",
        "@id": `${canonicalUrl}#breadcrumb`,
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "Home",
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Posts",
            item: `${SITE_URL}/posts`,
          },
          {
            "@type": "ListItem",
            position: 3,
            name: headline,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <div className="page-wrapper" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--color-bg-body)" }}>
      <Header activePage="posts" />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <main style={{ flex: 1, maxWidth: "820px", margin: "0 auto", padding: "2rem 1.25rem 4.5rem", width: "100%", boxSizing: "border-box" }}>
        <div style={{ marginBottom: "1.25rem", fontSize: "0.85rem", color: "var(--color-text-muted)", display: "flex", alignItems: "center", gap: "8px" }}>
          <Link href="/posts" style={{ color: "var(--color-primary)", fontWeight: 700, textDecoration: "none" }}>
            &larr; Back to All Posts
          </Link>
        </div>

        <article className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "1.75rem 2rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "1.1rem" }}>
            <div style={{ width: "44px", height: "44px", borderRadius: "50%", background: "var(--color-primary)", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>
              {post.author.name.split(" ").map((n: string) => n[0]).slice(0, 2).join("").toUpperCase()}
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                {authorAsid ? (
                  <Link href={`/scholar/${authorAsid}`} style={{ fontWeight: 800, fontSize: "1rem", color: "var(--color-text-main)", textDecoration: "none" }}>
                    {post.author.name}
                  </Link>
                ) : (
                  <span style={{ fontWeight: 800, fontSize: "1rem", color: "var(--color-text-main)" }}>
                    {post.author.name}
                  </span>
                )}
                {authorAsid && (
                  <span style={{ fontSize: "0.7rem", fontFamily: "monospace", color: "var(--color-primary)", background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", padding: "1px 6px", borderRadius: "4px" }}>
                    {authorAsid}
                  </span>
                )}
              </div>
              <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)" }}>
                {post.author.institution || "African Scholar"}
                {post.author.institutionRelation?.country ? ` • ${post.author.institutionRelation.country}` : ""}
                {" • "}
                <time dateTime={post.createdAt.toISOString()}>
                  {new Date(post.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                </time>
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: "1.55rem", fontWeight: 800, color: "var(--color-navy)", margin: "0 0 0.85rem", lineHeight: 1.35 }}>
            {post.title || headline}
          </h1>

          <div style={{ fontSize: "0.98rem", color: "var(--color-text-body)", lineHeight: 1.75, whiteSpace: "pre-line", marginBottom: "1.25rem" }}>
            {post.content}
          </div>

          {post.repostOf && (
            <div style={{ border: "1px solid var(--color-border)", borderRadius: "10px", padding: "1rem", background: "var(--color-bg-card-subtle)", marginBottom: "1.25rem" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 800, marginBottom: "0.3rem" }}>
                {post.repostOf.author.name}
              </div>
              {post.repostOf.title && (
                <Link href={getPostUrl(post.repostOf)} style={{ fontWeight: 700, color: "var(--color-navy)", textDecoration: "none", display: "block", marginBottom: "0.25rem" }}>
                  {post.repostOf.title}
                </Link>
              )}
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--color-text-body)" }}>
                {post.repostOf.content}
              </p>
            </div>
          )}

          {post.attachmentUrl && (
            <div style={{ padding: "0.85rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "10px", border: "1px solid var(--color-border)", marginBottom: "1.25rem", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
              <span style={{ fontSize: "0.86rem", fontWeight: 600 }}>
                {post.attachmentName || "Attached Resource"}
              </span>
              <a href={post.attachmentUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm" style={{ textDecoration: "none" }}>
                Open Attachment &rarr;
              </a>
            </div>
          )}

          {tags.length > 0 && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "1.25rem" }}>
              {tags.map((tag: string) => (
                <Link
                  key={tag}
                  href={`/posts?tag=${encodeURIComponent(tag)}`}
                  style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--color-primary)", textDecoration: "none" }}
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          <div style={{ borderTop: "1px solid var(--color-border)", paddingTop: "1rem", display: "flex", gap: "1.5rem", fontSize: "0.84rem", color: "var(--color-text-muted)" }}>
            <span>{post.likesCount} likes</span>
            <span>{post.commentsCount} comments</span>
            <span>{post.sharesCount} reposts</span>
          </div>
        </article>

        {post.comments && post.comments.length > 0 && (
          <section className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "1.5rem", marginTop: "1.25rem" }}>
            <h2 style={{ fontSize: "1.05rem", fontWeight: 800, margin: "0 0 1rem" }}>
              Comments ({post.comments.length})
            </h2>
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              {post.comments.map((c: any) => (
                <div key={c.id} style={{ background: "var(--color-bg-card-subtle)", borderRadius: "10px", padding: "0.75rem 1rem" }}>
                  <div style={{ fontSize: "0.84rem", fontWeight: 700, marginBottom: "0.2rem" }}>
                    {c.author.name}
                    {c.author.institution ? <span style={{ fontWeight: 400, color: "var(--color-text-muted)", marginLeft: "6px" }}>• {c.author.institution}</span> : null}
                  </div>
                  <div style={{ fontSize: "0.88rem", color: "var(--color-text-body)", lineHeight: 1.5 }}>
                    {c.content}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      <Footer />
    </div>
  );
}
