/**
 * Post URL standardization & slug resolution utility.
 * Generates clean, keyword-rich, canonical URLs for scholarly posts
 * without requiring a database schema migration:
 *   /posts/<keyword-slug>--<shortId>
 * Legacy /posts/<uuid> URLs remain resolvable and 301-redirect to canonical.
 */

export interface PostUrlInput {
  id: string;
  title?: string | null;
  content?: string | null;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function slugifyPostText(text: string, maxLength = 72): string {
  const cleaned = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (cleaned.length <= maxLength) return cleaned;
  const trimmed = cleaned.slice(0, maxLength);
  const lastDash = trimmed.lastIndexOf("-");
  return (lastDash > 20 ? trimmed.slice(0, lastDash) : trimmed).replace(/-+$/, "");
}

export function getPostHeadline(post: Pick<PostUrlInput, "title" | "content">, maxLength = 90): string {
  const rawTitle = post.title?.trim();
  if (rawTitle) return rawTitle;

  const normalized = (post.content || "").replace(/\s+/g, " ").trim();
  if (!normalized) return "Scholarly Post";

  // Prefer first sentence if reasonably concise
  const sentenceMatch = normalized.match(/^[^.!?\n]+[.!?]?/);
  const firstSentence = sentenceMatch ? sentenceMatch[0].trim() : normalized;
  const source = firstSentence.length >= 20 && firstSentence.length <= maxLength ? firstSentence : normalized;

  if (source.length <= maxLength) return source;
  const clipped = source.slice(0, maxLength);
  const lastSpace = clipped.lastIndexOf(" ");
  return `${(lastSpace > 20 ? clipped.slice(0, lastSpace) : clipped).trim()}…`;
}

export function getPostShortId(id: string): string {
  return id.replace(/-/g, "").slice(0, 8).toLowerCase();
}

export function getPostSlug(post: PostUrlInput): string {
  const sourceText = post.title?.trim() || (post.content || "").replace(/\s+/g, " ").trim().slice(0, 90);
  const slug = slugifyPostText(sourceText, 72);
  const shortId = getPostShortId(post.id);

  if (slug.length >= 3) {
    return `${slug}--${shortId}`;
  }
  return post.id;
}

export function getPostUrl(post: PostUrlInput): string {
  return `/posts/${getPostSlug(post)}`;
}

/**
 * Extracts lookup strategy from the route param `/posts/[id]`:
 * - Exact UUID: legacy URL (should 301 redirect to canonical slug URL)
 * - `<slug>--<8-hex-chars>`: canonical slug URL (lookup by UUID prefix)
 */
export function parsePostRouteParam(param: string): {
  exactId?: string;
  idPrefix?: string;
} {
  const decoded = decodeURIComponent(param).trim();
  if (UUID_REGEX.test(decoded)) {
    return { exactId: decoded };
  }

  const markerIdx = decoded.lastIndexOf("--");
  if (markerIdx !== -1) {
    const suffix = decoded.slice(markerIdx + 2).toLowerCase();
    if (/^[0-9a-f]{8}$/.test(suffix)) {
      return { idPrefix: suffix };
    }
    if (UUID_REGEX.test(suffix)) {
      return { exactId: suffix };
    }
  }

  return { exactId: decoded };
}
