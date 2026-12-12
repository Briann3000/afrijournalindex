import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import dns from "dns/promises";
import { prisma } from "../../../lib/db";
import { verifySessionToken } from "../../../lib/auth";

export const dynamic = "force-dynamic";

const OPENALEX_KEY = process.env.OPENALEX_API_KEY || "eP5PAl4g8tOWuRjhyo7hMY";

const AFRICAN_COUNTRY_CODES = new Set([
  "DZ","AO","BJ","BW","BF","BI","CV","CM","CF","TD","KM","CD","CG","CI","DJ","EG","GQ","ER",
  "SZ","ET","GA","GM","GH","GN","GW","KE","LS","LR","LY","MG","MW","ML","MR","MU","MA","MZ",
  "NA","NE","NG","RW","ST","SN","SC","SL","SO","ZA","SS","SD","TZ","TG","TN","UG","ZM","ZW"
]);

const COUNTRY_CODE_TO_NAME: Record<string, string> = {
  KE: "Kenya", NG: "Nigeria", ZA: "South Africa", GH: "Ghana", UG: "Uganda",
  TZ: "Tanzania", ET: "Ethiopia", EG: "Egypt", RW: "Rwanda", ZW: "Zimbabwe",
  MW: "Malawi", ZM: "Zambia", CM: "Cameroon", SN: "Senegal", CI: "Côte d'Ivoire",
  MA: "Morocco", TN: "Tunisia", DZ: "Algeria", SD: "Sudan", MZ: "Mozambique",
  BW: "Botswana", NA: "Namibia", SL: "Sierra Leone", LR: "Liberia", GM: "Gambia",
  MU: "Mauritius", SZ: "Eswatini", LS: "Lesotho", BJ: "Benin", BF: "Burkina Faso",
  TG: "Togo", NE: "Niger", ML: "Mali", CD: "DR Congo", CG: "Congo"
};

const STOP_WORDS = new Set([
  "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are",
  "aren't", "as", "at", "be", "because", "been", "before", "being", "below", "between", "both",
  "but", "by", "can't", "cannot", "could", "couldn't", "did", "didn't", "do", "does", "doesn't",
  "doing", "don't", "down", "during", "each", "few", "for", "from", "further", "had", "hadn't",
  "has", "hasn't", "have", "haven't", "having", "he", "he'd", "he'll", "he's", "her", "here",
  "here's", "hers", "herself", "him", "himself", "his", "how", "how's", "i", "i'd", "i'll",
  "i'm", "i've", "if", "in", "into", "is", "isn't", "it", "it's", "its", "itself", "let's",
  "me", "more", "most", "mustn't", "my", "myself", "no", "nor", "not", "of", "off", "on",
  "once", "only", "or", "other", "ought", "our", "ours", "ourselves", "out", "over", "own",
  "same", "shan't", "she", "she'd", "she'll", "she's", "should", "shouldn't", "so", "some",
  "such", "than", "that", "that's", "the", "their", "theirs", "them", "themselves", "then",
  "there", "there's", "these", "they", "they'd", "they'll", "they're", "they've", "this",
  "those", "through", "to", "too", "under", "until", "up", "very", "was", "wasn't", "we",
  "we'd", "we'll", "we're", "we've", "were", "weren't", "what", "what's", "when", "when's",
  "where", "where's", "which", "while", "who", "who's", "whom", "why", "why's", "with",
  "won't", "would", "wouldn't", "you", "you'd", "you'll", "you're", "you've", "your", "yours",
  "study", "paper", "research", "results", "analysis", "method", "using", "based", "approach",
  "findings", "article", "investigates", "investigated", "examine", "examined", "concludes",
  "objective", "background", "aim", "aims", "significance", "implications"
]);

function extractKeywords(title: string, abstract: string): string[] {
  const combined = `${title} ${title} ${abstract}`.toLowerCase();
  const words = combined.replace(/[^\w\s-]/g, " ").split(/\s+/);

  const frequency: Record<string, number> = {};
  for (const w of words) {
    const clean = w.trim();
    if (clean.length > 2 && !STOP_WORDS.has(clean) && !/^\d+$/.test(clean)) {
      frequency[clean] = (frequency[clean] || 0) + 1;
    }
  }

  return Object.entries(frequency)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term]) => term);
}

function normalizeAuthorName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(dr|prof|professor|mr|ms|mrs|assoc|associate)\.?\s+/i, "")
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const DISPOSABLE_DOMAINS = new Set([
  "example.com",
  "example.org",
  "test.com",
  "mailinator.com",
  "tempmail.com",
  "guerrillamail.com",
  "yopmail.com",
  "afrijournalindex.org"
]);

function isContactableEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const lower = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lower)) return false;
  const domain = lower.split("@")[1] || "";
  if (DISPOSABLE_DOMAINS.has(domain)) return false;
  if (lower === "arjessjournal@gmail.com" || domain === "arjess.org") return false;
  if (lower.includes("diaspora.afrijournal")) return false;
  if (lower.startsWith("reviewer_") || lower.startsWith("unclaimed_")) return false;
  // Reject synthetic OpenAlex-harvested emails (e.g. name.a5035108578@domain)
  if (/\.[a-z]\d{6,}@/.test(lower)) return false;
  return true;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasWordMatch(text: string, term: string): { exact: boolean; prefix: boolean } {
  if (!text || !term) return { exact: false, prefix: false };
  const escaped = escapeRegExp(term.trim());
  const exactRe = new RegExp(`\\b${escaped}\\b`, "i");
  if (exactRe.test(text)) return { exact: true, prefix: true };
  const prefixRe = new RegExp(`\\b${escaped}[a-z]*\\b`, "i");
  return { exact: false, prefix: prefixRe.test(text) };
}

async function filterValidMxDomains(domains: string[]): Promise<Set<string>> {
  const valid = new Set<string>();
  await Promise.all(
    domains.map(async domain => {
      try {
        const mx = await dns.resolveMx(domain);
        if (Array.isArray(mx) && mx.length > 0) {
          valid.add(domain);
        }
      } catch {
        // Domain has no MX records
      }
    })
  );
  return valid;
}

async function getAuthenticatedUserId(): Promise<string | null> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("afriJournalSession");
    if (sessionCookie?.value) {
      return verifySessionToken(sessionCookie.value);
    }
  } catch {
    // Guest visitor
  }
  return null;
}

async function searchDatabaseReviewers(fieldQuery: string, countryFilter: string, isAuthenticated: boolean) {
  const cleanPhrase = fieldQuery.trim().toLowerCase();
  const tokens = cleanPhrase
    .replace(/[^\w\s-]/g, " ")
    .split(/\s+/)
    .map(t => t.trim())
    .filter(t => t.length >= 3 && !STOP_WORDS.has(t));

  const searchTerms = tokens.length > 0 ? tokens : [cleanPhrase];
  const tokenOrClauses = searchTerms.flatMap(term => [
    { reviewerFields: { contains: term } },
    { department: { contains: term } },
    { bio: { contains: term } },
    { publications: { some: { title: { contains: term } } } },
    { claims: { some: { status: "VERIFIED", article: { title: { contains: term } } } } }
  ]);

  const users = await (prisma as any).user.findMany({
    where: {
      AND: [
        {
          OR: [
            { isClaimed: true },
            { isPeerReviewer: true, reviewerEmailVerified: true }
          ]
        },
        { NOT: { email: { contains: "@afrijournalindex.org" } } },
        { OR: tokenOrClauses }
      ]
    },
    select: {
      id: true,
      name: true,
      email: true,
      afriScholarId: true,
      orcid: true,
      institution: true,
      department: true,
      bio: true,
      isClaimed: true,
      isPeerReviewer: true,
      reviewerFields: true,
      reviewerEmailVerified: true,
      totalCitations: true,
      hIndex: true,
      institutionRelation: {
        select: {
          name: true,
          country: true
        }
      },
      publications: {
        take: 10,
        orderBy: { citationCount: "desc" },
        select: {
          title: true,
          venue: true,
          publicationYear: true,
          doi: true
        }
      },
      claims: {
        where: { status: "VERIFIED" },
        take: 5,
        select: {
          article: {
            select: {
              title: true,
              publishDate: true,
              doi: true,
              journal: { select: { name: true } }
            }
          }
        }
      }
    },
    take: 250
  });

  // Validate MX records for unique email domains
  const candidateDomains = Array.from(
    new Set<string>(
      users
        .map((u: any) => u.email)
        .filter((e: string) => isContactableEmail(e))
        .map((e: string) => e.split("@")[1].toLowerCase())
    )
  );
  const validDomains = await filterValidMxDomains(candidateDomains);

  const matched: Array<{
    id: string;
    name: string;
    asid: string | null;
    orcid: string | null;
    institution: string;
    country: string;
    department: string | null;
    expertise: string[];
    email: string | null;
    hasEmail: boolean;
    isVerifiedReviewer: boolean;
    totalCitations: number;
    hIndex: number;
    relevanceScore: number;
    recentWorks: Array<{
      title: string;
      venue: string;
      year: number | null;
      doi: string | null;
    }>;
  }> = [];

  for (const u of users) {
    if (!isContactableEmail(u.email)) continue;
    const domain = u.email.split("@")[1].toLowerCase();
    if (!validDomains.has(domain)) continue;

    const instName = u.institutionRelation?.name || u.institution || "African Academic Institution";
    const country = u.institutionRelation?.country || "";
    if (countryFilter && !country.toLowerCase().includes(countryFilter.toLowerCase())) {
      continue;
    }

    // Parse clean expertise tags from reviewerFields, bio, and department
    const bioText = u.bio || "";
    const interests: string[] = [];
    if (u.reviewerFields) {
      String(u.reviewerFields)
        .split(",")
        .map(s => s.trim())
        .filter(Boolean)
        .forEach(s => interests.push(s));
    }
    const discMatch = bioText.match(/\[Discipline:\s*(.*?)\]/i);
    if (discMatch?.[1]) interests.push(discMatch[1].trim());
    const intMatch = bioText.match(/\[Interests:\s*(.*?)\]/i);
    if (intMatch?.[1]) {
      intMatch[1].split(",").forEach((s: string) => {
        const cleaned = s.trim();
        if (cleaned) interests.push(cleaned);
      });
    }
    if (u.department) interests.push(u.department);

    const works = [
      ...u.publications.map((p: any) => ({
        title: p.title,
        venue: p.venue || "Peer-Reviewed Venue",
        year: p.publicationYear || null,
        doi: p.doi || null
      })),
      ...u.claims.map((c: any) => ({
        title: c.article.title,
        venue: c.article.journal?.name || "AfriJournal Indexed Venue",
        year: c.article.publishDate ? new Date(c.article.publishDate).getFullYear() : null,
        doi: c.article.doi || null
      }))
    ];

    const subjectText = [
      u.reviewerFields || "",
      u.department || "",
      bioText,
      ...interests,
      ...works.map(w => w.title)
    ]
      .join(" ")
      .toLowerCase();

    const hasExactPhrase = Boolean(cleanPhrase && hasWordMatch(subjectText, cleanPhrase).exact);
    const tokenMatches = searchTerms.map(t => hasWordMatch(subjectText, t));
    const matchedTokenCount = tokenMatches.filter(m => m.prefix).length;

    // Require exact phrase OR all meaningful tokens with word-boundary starts (prevents "remediation" matching "mediation")
    if (!hasExactPhrase && matchedTokenCount < searchTerms.length) {
      continue;
    }

    let score = hasExactPhrase ? 50 : 0;
    for (const token of searchTerms) {
      const rfMatch = hasWordMatch(u.reviewerFields || "", token);
      const deptMatch = hasWordMatch(u.department || "", token);
      const intMatchScore = interests.some(i => hasWordMatch(i, token).exact)
        ? 14
        : interests.some(i => hasWordMatch(i, token).prefix)
        ? 8
        : 0;
      const workMatch = works.some(w => hasWordMatch(w.title, token).exact)
        ? 14
        : works.some(w => hasWordMatch(w.title, token).prefix)
        ? 8
        : 0;
      const bioMatch = hasWordMatch(bioText, token);

      score += (rfMatch.exact ? 24 : rfMatch.prefix ? 14 : 0);
      score += (deptMatch.exact ? 18 : deptMatch.prefix ? 10 : 0);
      score += intMatchScore;
      score += workMatch;
      score += (bioMatch.exact ? 8 : bioMatch.prefix ? 4 : 0);
    }

    const isVerifiedReviewer = Boolean(u.isPeerReviewer && u.reviewerEmailVerified);
    if (isVerifiedReviewer) score += 25;
    if (u.isClaimed) score += 5;

    matched.push({
      id: u.id,
      name: u.name,
      asid: u.afriScholarId ? u.afriScholarId.toLowerCase() : null,
      orcid: u.orcid || null,
      institution: instName,
      country: country || "Africa",
      department: u.department || null,
      expertise: Array.from(new Set(interests)).slice(0, 5),
      email: isAuthenticated ? u.email : null,
      hasEmail: true,
      isVerifiedReviewer,
      totalCitations: u.totalCitations || 0,
      hIndex: u.hIndex || 0,
      relevanceScore: score,
      recentWorks: works.slice(0, 3)
    });
  }

  matched.sort(
    (a, b) =>
      Number(b.isVerifiedReviewer) - Number(a.isVerifiedReviewer) ||
      b.relevanceScore - a.relevanceScore ||
      b.totalCitations - a.totalCitations
  );
  return {
    keywords: searchTerms,
    scholars: matched.slice(0, 24)
  };
}

async function fetchOpenAlexCandidates(searchQuery: string, excludedAuthors: any[], region: string, yearWindow: number) {
  const currentYear = new Date().getFullYear();
  const startYear = currentYear - (yearWindow === 5 ? 5 : 3);
  const yearsFilter = Array.from({ length: currentYear - startYear + 1 }, (_, i) => startYear + i).join("|");

  const worksUrl = `https://api.openalex.org/works?search=${encodeURIComponent(searchQuery)}&filter=publication_year:${yearsFilter}&per_page=25&api_key=${OPENALEX_KEY}&mailto=admin@afrijournalindex.org`;

  const res = await fetch(worksUrl, {
    headers: {
      "User-Agent": "AfriJournalIndexRefereeFinder/1.0 (mailto:indexing@afrijournal.org)"
    }
  });

  if (!res.ok) return [];

  const data = await res.json();
  const works = data.results || [];

  const excludedList: string[] = Array.isArray(excludedAuthors)
    ? excludedAuthors.map((a: any) => normalizeAuthorName(String(a || ""))).filter((a: string) => a.length > 2)
    : [];
  const excludedSet = new Set<string>(excludedList);

  const candidatesMap = new Map<string, any>();

  for (const work of works) {
    const authorships = work.authorships || [];
    const workAuthorNames = authorships.map((a: any) => normalizeAuthorName(a.author?.display_name || ""));
    const hasExcludedAuthor = workAuthorNames.some((name: string) => {
      for (const excluded of Array.from(excludedSet)) {
        if (name.includes(excluded) || excluded.includes(name)) return true;
      }
      return false;
    });

    for (const authorship of authorships) {
      const authorObj = authorship.author;
      if (!authorObj?.display_name) continue;

      const rawName = authorObj.display_name.trim();
      const normName = normalizeAuthorName(rawName);

      let isDirectMatch = false;
      for (const excluded of Array.from(excludedSet)) {
        if (normName.includes(excluded) || excluded.includes(normName)) {
          isDirectMatch = true;
          break;
        }
      }
      if (isDirectMatch || hasExcludedAuthor) continue;

      const authorKey = authorObj.id || normName;
      const institution = authorship.institutions?.[0]?.display_name || "Academic Institution";
      const countryCode = authorship.countries?.[0] || authorship.institutions?.[0]?.country_code || "";
      const isAfrican = AFRICAN_COUNTRY_CODES.has(countryCode?.toUpperCase());
      const countryName = COUNTRY_CODE_TO_NAME[countryCode?.toUpperCase()] || countryCode || "International";
      const cleanOrcid = authorObj.orcid ? authorObj.orcid.replace(/^https?:\/\/orcid\.org\//i, "").trim() : null;

      if (!candidatesMap.has(authorKey)) {
        candidatesMap.set(authorKey, {
          id: authorKey,
          name: rawName,
          institution,
          country: countryName,
          countryCode,
          isAfrican,
          orcid: cleanOrcid,
          publicationCount: 0,
          recentWorks: []
        });
      }

      const candidate = candidatesMap.get(authorKey)!;
      candidate.publicationCount += 1;

      if (candidate.recentWorks.length < 3) {
        const cleanDoi = work.doi ? work.doi.replace(/^https?:\/\/doi\.org\//i, "").trim() : null;
        candidate.recentWorks.push({
          title: work.title || "Scholarly Publication",
          venue: work.primary_location?.source?.display_name || "Peer-Reviewed Journal",
          year: work.publication_year || currentYear,
          doi: cleanDoi,
          url: work.primary_location?.landing_page_url || (cleanDoi ? `https://doi.org/${cleanDoi}` : null)
        });
      }
    }
  }

  const candidateList = Array.from(candidatesMap.values());
  if (region === "african") {
    candidateList.sort((a, b) => {
      if (a.isAfrican && !b.isAfrican) return -1;
      if (!a.isAfrican && b.isAfrican) return 1;
      return b.publicationCount - a.publicationCount;
    });
  } else {
    candidateList.sort((a, b) => b.publicationCount - a.publicationCount);
  }

  return candidateList.slice(0, 12);
}

// GET /api/referee-finder?field=...&country=... - Simple editor search by field of study
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const field = (searchParams.get("field") || searchParams.get("q") || "").trim();
    const country = (searchParams.get("country") || "").trim();
    const includeExternal = searchParams.get("external") === "true";

    if (!field) {
      return NextResponse.json(
        { success: false, error: "Please enter a field of study or subject matter." },
        { status: 400 }
      );
    }

    const userId = await getAuthenticatedUserId();
    if (!userId) {
      return NextResponse.json(
        { success: false, error: "Please sign in to search for peer reviewers." },
        { status: 401 }
      );
    }

    const { keywords, scholars } = await searchDatabaseReviewers(field, country, true);

    let externalCandidates: any[] = [];
    if (includeExternal || scholars.length < 3) {
      externalCandidates = await fetchOpenAlexCandidates(field, [], "african", 3).catch(() => []);
    }

    return NextResponse.json({
      success: true,
      authenticated: true,
      field,
      keywords,
      scholars,
      externalCandidates
    });
  } catch (error: any) {
    console.error("Referee finder GET error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to scan peer reviewers." },
      { status: 500 }
    );
  }
}

// POST /api/referee-finder - Supports both simple editor scan (mode: "simple") and /review/submit concept matchmaker
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      mode,
      field = "",
      country = "",
      title = "",
      abstract = "",
      excludedAuthors = [],
      region = "african",
      yearWindow = 3
    } = body;

    if (mode === "simple" || (field && !title && !abstract)) {
      const cleanField = String(field || "").trim();
      if (!cleanField) {
        return NextResponse.json(
          { success: false, error: "Please enter a field of study or subject matter." },
          { status: 400 }
        );
      }
      const userId = await getAuthenticatedUserId();
      if (!userId) {
        return NextResponse.json(
          { success: false, error: "Please sign in to search for peer reviewers." },
          { status: 401 }
        );
      }
      const { keywords, scholars } = await searchDatabaseReviewers(cleanField, String(country || ""), true);
      const externalCandidates = scholars.length < 3
        ? await fetchOpenAlexCandidates(cleanField, excludedAuthors, region, yearWindow).catch(() => [])
        : [];

      return NextResponse.json({
        success: true,
        authenticated: true,
        field: cleanField,
        keywords,
        scholars,
        externalCandidates
      });
    }

    if (!title.trim() && !abstract.trim()) {
      return NextResponse.json(
        { success: false, error: "Please provide a manuscript title or abstract." },
        { status: 400 }
      );
    }

    const keywords = extractKeywords(title, abstract);
    const searchQuery = keywords.length > 0 ? keywords.slice(0, 4).join(" ") : title.trim().slice(0, 60);
    const topCandidates = await fetchOpenAlexCandidates(searchQuery, excludedAuthors, region, yearWindow);

    return NextResponse.json({
      success: true,
      queryKeywords: keywords,
      totalCandidatesFound: topCandidates.length,
      candidates: topCandidates
    });
  } catch (error: any) {
    console.error("Referee finder error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to search for referees." },
      { status: 500 }
    );
  }
}
