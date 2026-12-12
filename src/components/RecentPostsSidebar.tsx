"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { getPostUrl } from "../lib/post-utils";

export interface RecentPostSummary {
  id: string;
  title: string | null;
  content: string;
  postType: string;
  likesCount: number;
  commentsCount: number;
  sharesCount: number;
  createdAt: string;
  author: {
    id: string;
    name: string;
    afriScholarId?: string | null;
    institution: string | null;
  };
}

interface RecentPostsSidebarProps {
  posts?: RecentPostSummary[];
  onSelectPost?: (postId: string) => void;
  isAuthenticated?: boolean | null;
  limit?: number;
}

function formatRelativeDate(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

/**
 * Reusable right-hand "Recent Posts" sidebar card used on both the Homepage and /posts feed.
 */
export default function RecentPostsSidebar({
  posts: externalPosts,
  onSelectPost,
  isAuthenticated,
  limit = 5
}: RecentPostsSidebarProps) {
  const [internalPosts, setInternalPosts] = useState<RecentPostSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(!externalPosts);
  const [loggedIn, setLoggedIn] = useState<boolean>(Boolean(isAuthenticated));

  useEffect(() => {
    if (isAuthenticated !== undefined && isAuthenticated !== null) {
      setLoggedIn(isAuthenticated);
      return;
    }
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => setLoggedIn(Boolean(d.authenticated && d.user)))
      .catch(() => {});
  }, [isAuthenticated]);

  useEffect(() => {
    if (externalPosts) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(`/api/posts?limit=${limit}&sort=recent`)
      .then(r => r.json())
      .then(data => {
        if (!cancelled && data.success) {
          setInternalPosts(data.posts || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [externalPosts, limit]);

  const items = (externalPosts || internalPosts).slice(0, limit);

  return (
    <aside className="card-surface" style={{ borderRadius: "12px", border: "1px solid var(--color-border)", padding: "1.15rem" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.9rem", borderBottom: "1px solid var(--color-border)", paddingBottom: "0.65rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <i className="fa-solid fa-newspaper" style={{ color: "var(--color-primary)", fontSize: "0.95rem" }}></i>
          <h3 style={{ fontSize: "0.95rem", fontWeight: 800, margin: 0, color: "var(--color-text-main)" }}>
            Recent Posts
          </h3>
        </div>
        <Link href="/posts" style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--color-primary)", textDecoration: "none" }}>
          View all &rarr;
        </Link>
      </div>

      {loading ? (
        <div style={{ padding: "1.5rem 0", textAlign: "center", color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
          <i className="fa-solid fa-circle-notch fa-spin" style={{ color: "var(--color-primary)", marginRight: "6px" }}></i>
          Loading recent posts...
        </div>
      ) : items.length === 0 ? (
        <div style={{ padding: "1rem 0", textAlign: "center", color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
          No scholarly posts published yet.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {items.map(post => {
            const headline = post.title || post.content.slice(0, 72) + (post.content.length > 72 ? "..." : "");
            const cardInner = (
              <div
                style={{
                  padding: "0.6rem 0.7rem",
                  borderRadius: "8px",
                  background: "var(--color-bg-card-subtle)",
                  border: "1px solid var(--color-border)",
                  transition: "border-color 0.15s ease"
                }}
              >
                <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--color-text-main)", lineHeight: 1.35, marginBottom: "0.3rem" }}>
                  {headline}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.72rem", color: "var(--color-text-muted)", gap: "6px" }}>
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 600 }}>
                    {post.author.name}
                  </span>
                  <span style={{ flexShrink: 0 }}>{formatRelativeDate(post.createdAt)}</span>
                </div>
                <div style={{ display: "flex", gap: "10px", marginTop: "0.3rem", fontSize: "0.7rem", color: "var(--color-text-muted)" }}>
                  <span><i className="fa-regular fa-heart" style={{ marginRight: "3px" }}></i>{post.likesCount}</span>
                  <span><i className="fa-regular fa-comment" style={{ marginRight: "3px" }}></i>{post.commentsCount}</span>
                  <span><i className="fa-solid fa-repeat" style={{ marginRight: "3px" }}></i>{post.sharesCount}</span>
                </div>
              </div>
            );

            const postHref = getPostUrl(post);
            return (
              <Link
                key={post.id}
                href={postHref}
                onClick={
                  onSelectPost
                    ? (e) => {
                        e.preventDefault();
                        onSelectPost(post.id);
                      }
                    : undefined
                }
                style={{ textDecoration: "none", display: "block" }}
              >
                {cardInner}
              </Link>
            );
          })}
        </div>
      )}

      <div style={{ marginTop: "0.95rem", paddingTop: "0.75rem", borderTop: "1px solid var(--color-border)" }}>
        {loggedIn ? (
          <Link
            href="/posts"
            className="btn btn-primary btn-sm"
            style={{ width: "100%", padding: "0.45rem", fontSize: "0.8rem", fontWeight: 700, textDecoration: "none", display: "flex", justifyContent: "center", alignItems: "center", gap: "6px" }}
          >
            <i className="fa-solid fa-pen-to-square"></i>
            <span>Share a Post</span>
          </Link>
        ) : (
          <Link
            href="/login?redirect=/posts"
            className="btn btn-secondary btn-sm"
            style={{ width: "100%", padding: "0.45rem", fontSize: "0.8rem", fontWeight: 700, textDecoration: "none", display: "flex", justifyContent: "center", alignItems: "center", gap: "6px" }}
          >
            <i className="fa-solid fa-right-to-bracket"></i>
            <span>Sign in to Post</span>
          </Link>
        )}
      </div>
    </aside>
  );
}
