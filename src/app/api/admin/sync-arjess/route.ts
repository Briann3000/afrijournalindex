import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "crypto";
import dns from "dns/promises";
import { prisma } from "../../../../lib/db";
import { hashPassword, verifySessionToken } from "../../../../lib/auth";
import { generateAfriScholarId } from "../../../../lib/afrischolar-id";

export const dynamic = "force-dynamic";

async function isAuthorizedAdmin(request: Request): Promise<boolean> {
  const headerKey = request.headers.get("x-arjess-sync-key") || "";
  const envKey = process.env.ARJESS_SYNC_KEY || "";
  if (envKey && headerKey && headerKey === envKey) {
    return true;
  }

  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("afriJournalSession")?.value;
    if (!token) return false;
    const userId = verifySessionToken(token);
    if (!userId) return false;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true }
    });
    return user?.role === "ADMIN";
  } catch {
    return false;
  }
}

async function hasValidMx(domain: string, cache: Map<string, boolean>): Promise<boolean> {
  if (cache.has(domain)) return cache.get(domain)!;
  try {
    const mx = await dns.resolveMx(domain);
    const ok = Array.isArray(mx) && mx.length > 0;
    cache.set(domain, ok);
    return ok;
  } catch {
    cache.set(domain, false);
    return false;
  }
}

function cleanText(html: string): string {
  return (html || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>|<\/div>|<\/li>/gi, "\n")
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#8217;|&#039;/g, "'")
    .replace(/&#8220;|&#8221;/g, '"')
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

function extractAuthorInfoFromPost(htmlContent: string): { name: string | null; email: string | null; institution: string | null } {
  const rawHtml = htmlContent || "";
  const text = cleanText(rawHtml);
  const abstractIdx = text.search(/\bAbstract\b/i);
  const headerBlock = (abstractIdx > 0 ? text.slice(0, abstractIdx) : text.slice(0, 1200)).trim();

  // Extract email from mailto or header text
  let email: string | null = null;
  const mailtoMatch = rawHtml.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
  if (mailtoMatch?.[1]) {
    email = mailtoMatch[1].toLowerCase().trim();
  } else {
    const emailMatch = headerBlock.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    if (emailMatch?.[0]) {
      email = emailMatch[0].toLowerCase().trim();
    }
  }

  if (!email || email === "arjessjournal@gmail.com" || email.endsWith("@arjess.org")) {
    return { name: null, email: null, institution: null };
  }

  // Remove email line/label from headerBlock to isolate author + institution
  const beforeEmail = headerBlock
    .replace(/(?:e-?mail|corresponding\s*author)\s*[:\-]?\s*[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/gi, "")
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, "")
    .trim();

  let name: string | null = null;
  let institution: string | null = null;

  const byMatch = beforeEmail.match(/^(?:By|Authors?)\s*[:\-]?\s*([^\n|]+)/i);
  if (byMatch?.[1]) {
    const line = byMatch[1].replace(/[*†‡\d]+/g, " ").replace(/\s+/g, " ").trim();
    // Split on comma or common university keywords if name and institution are on the same line
    const commaParts = line.split(",").map(s => s.trim()).filter(Boolean);
    if (commaParts.length >= 2) {
      name = commaParts[0];
      institution = commaParts.slice(1).join(", ").slice(0, 200);
    } else {
      const instSplit = line.match(/^(.+?)\s+((?:University|Institute|College|School|Department|Kenpro|Centre|Center|Faculty)\b.+)$/i);
      if (instSplit) {
        name = instSplit[1].trim();
        institution = instSplit[2].trim().slice(0, 200);
      } else {
        name = line.slice(0, 100);
      }
    }
  }

  if (!name || name.length < 3 || name.length > 90) {
    // Fallback: derive readable name from email local-part if author line was unstructured
    const local = email.split("@")[0].replace(/[._-]+/g, " ").trim();
    if (local.length >= 3) {
      name = local.replace(/\b\w/g, c => c.toUpperCase());
    }
  }

  return { name, email, institution };
}

// POST /api/admin/sync-arjess - Extract real published authors & emails from arjess.org articles
export async function POST(request: Request) {
  try {
    const authorized = await isAuthorizedAdmin(request);
    if (!authorized) {
      return NextResponse.json(
        { success: false, error: "Unauthorized. Admin privileges required." },
        { status: 403 }
      );
    }

    // Ensure the ARJESS journal admin account itself is NOT listed as an individual reviewer
    await (prisma as any).user.updateMany({
      where: {
        OR: [
          { email: "arjessjournal@gmail.com" },
          { email: { endsWith: "@arjess.org" } }
        ]
      },
      data: {
        isPeerReviewer: false,
        reviewerEmailVerified: false
      }
    });

    // Fetch all published articles from arjess.org WordPress REST API (with categories/tags embedded)
    const allPosts: any[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= 15) {
      const wpRes = await fetch(`https://arjess.org/wp-json/wp/v2/posts?per_page=100&_embed=1&page=${page}`, {
        headers: { "Accept": "application/json" },
        cache: "no-store"
      });

      if (!wpRes.ok) {
        if (page === 1) {
          return NextResponse.json(
            { success: false, error: `arjess.org posts API returned HTTP ${wpRes.status}` },
            { status: 502 }
          );
        }
        break;
      }

      if (page === 1) {
        totalPages = parseInt(wpRes.headers.get("x-wp-totalpages") || "1", 10);
      }
      const batch = await wpRes.json();
      if (!Array.isArray(batch) || batch.length === 0) break;
      allPosts.push(...batch);
      page++;
    }

    // Group extracted authors by email so each author keeps only their own papers & subjects
    const authorsMap = new Map<string, {
      name: string;
      email: string;
      institution: string | null;
      fields: Set<string>;
      titles: Set<string>;
    }>();

    let postsWithoutEmail = 0;

    for (const p of allPosts) {
      const title = cleanText(p.title?.rendered || "");
      const { name, email, institution } = extractAuthorInfoFromPost(p.content?.rendered || "");

      if (!email || !name) {
        postsWithoutEmail++;
        continue;
      }

      const terms: string[] = [];
      const embeddedTerms = p._embedded?.["wp:term"];
      if (Array.isArray(embeddedTerms)) {
        for (const group of embeddedTerms) {
          if (Array.isArray(group)) {
            for (const term of group) {
              if (term?.name && String(term.name).toLowerCase() !== "uncategorized") {
                terms.push(cleanText(String(term.name)));
              }
            }
          }
        }
      }

      if (!authorsMap.has(email)) {
        authorsMap.set(email, {
          name,
          email,
          institution,
          fields: new Set<string>(),
          titles: new Set<string>()
        });
      }

      const entry = authorsMap.get(email)!;
      if (!entry.institution && institution) entry.institution = institution;
      terms.forEach(t => entry.fields.add(t));
      if (title) entry.titles.add(title);
    }

    const mxCache = new Map<string, boolean>();
    let created = 0;
    let updated = 0;
    let skipped = 0;

    for (const author of Array.from(authorsMap.values())) {
      const domain = author.email.split("@")[1];
      const mxOk = await hasValidMx(domain, mxCache);
      if (!mxOk) {
        skipped++;
        continue;
      }

      const fieldsList = Array.from(author.fields);
      const titlesList = Array.from(author.titles);

      const existing = await (prisma as any).user.findUnique({
        where: { email: author.email },
        select: { id: true, reviewerFields: true, institution: true }
      });

      if (existing) {
        const mergedFields = Array.from(
          new Set([
            ...(existing.reviewerFields ? String(existing.reviewerFields).split(",").map((s: string) => s.trim()).filter(Boolean) : []),
            ...fieldsList
          ])
        ).join(", ");

        await (prisma as any).user.update({
          where: { id: existing.id },
          data: {
            isPeerReviewer: true,
            reviewerEmailVerified: true,
            reviewerFields: mergedFields || existing.reviewerFields || null,
            institution: existing.institution || author.institution || null
          }
        });

        for (const title of titlesList.slice(0, 5)) {
          await prisma.scholarPublication.create({
            data: {
              userId: existing.id,
              title,
              venue: "African Research Journal of Education and Social Sciences (ARJESS)",
              isLocalJournal: true
            }
          }).catch(() => {});
        }
        updated++;
      } else {
        let afriScholarId = generateAfriScholarId();
        let collision = await prisma.user.findUnique({ where: { afriScholarId } });
        while (collision) {
          afriScholarId = generateAfriScholarId();
          collision = await prisma.user.findUnique({ where: { afriScholarId } });
        }

        const newUser = await (prisma as any).user.create({
          data: {
            email: author.email,
            name: author.name,
            passwordHash: hashPassword(`Arjess@${crypto.randomBytes(8).toString("hex")}`),
            afriScholarId,
            institution: author.institution || null,
            role: "RESEARCHER",
            isClaimed: false,
            isPeerReviewer: true,
            reviewerEmailVerified: true,
            reviewerFields: fieldsList.join(", ") || null
          }
        });

        for (const title of titlesList.slice(0, 5)) {
          await prisma.scholarPublication.create({
            data: {
              userId: newUser.id,
              title,
              venue: "African Research Journal of Education and Social Sciences (ARJESS)",
              isLocalJournal: true
            }
          }).catch(() => {});
        }
        created++;
      }
    }

    return NextResponse.json({
      success: true,
      postsScanned: allPosts.length,
      postsWithoutEmail,
      uniqueAuthorsFound: authorsMap.size,
      created,
      updated,
      skipped
    });
  } catch (error: any) {
    console.error("Sync arjess.org authors error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to sync authors from arjess.org." },
      { status: 500 }
    );
  }
}
