import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "crypto";
import dns from "dns/promises";
import { prisma } from "../../../../lib/db";
import { hashPassword, verifySessionToken } from "../../../../lib/auth";
import { generateAfriScholarId } from "../../../../lib/afrischolar-id";
import { sendEmail } from "../../../../lib/email";

export const dynamic = "force-dynamic";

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

async function hasValidEmailDomain(email: string): Promise<boolean> {
  const parts = email.split("@");
  if (parts.length !== 2) return false;
  const domain = parts[1].toLowerCase().trim();
  if (!domain || !domain.includes(".") || DISPOSABLE_DOMAINS.has(domain)) {
    return false;
  }
  try {
    const mx = await dns.resolveMx(domain);
    return Array.isArray(mx) && mx.length > 0;
  } catch {
    return false;
  }
}

// GET /api/reviewer/join?token=... - Confirm reviewer email via 1-click verification link
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const token = searchParams.get("token")?.trim();

    if (!token) {
      return NextResponse.json({ success: false, error: "Verification token is required." }, { status: 400 });
    }

    const user = await (prisma as any).user.findFirst({
      where: { reviewerVerifyToken: token },
      select: { id: true, name: true, email: true, reviewerFields: true }
    });

    if (!user) {
      return NextResponse.json({ success: false, error: "Invalid or expired verification link." }, { status: 404 });
    }

    await (prisma as any).user.update({
      where: { id: user.id },
      data: {
        isPeerReviewer: true,
        reviewerEmailVerified: true,
        reviewerVerifyToken: null
      }
    });

    return NextResponse.json({
      success: true,
      message: "Your email is verified and you are now listed in the AfriJournal Peer Reviewer Registry.",
      reviewer: {
        name: user.name,
        email: user.email,
        fields: user.reviewerFields
      }
    });
  } catch (error: any) {
    console.error("Verify reviewer token error:", error);
    return NextResponse.json({ success: false, error: "Failed to verify reviewer email." }, { status: 500 });
  }
}

// POST /api/reviewer/join - Register or opt in as a verified peer reviewer
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { name, email, institution, department, fieldsOfStudy, orcid } = body;

    let currentUserId: string | null = null;
    try {
      const cookieStore = await cookies();
      const sessionCookie = cookieStore.get("afriJournalSession");
      if (sessionCookie?.value) {
        currentUserId = verifySessionToken(sessionCookie.value);
      }
    } catch {
      // Public invite link visitor
    }

    const cleanFields = String(fieldsOfStudy || "").trim();
    if (!cleanFields) {
      return NextResponse.json(
        { success: false, error: "Please enter your field(s) of study or research expertise." },
        { status: 400 }
      );
    }

    let targetEmail = String(email || "").trim().toLowerCase();
    let targetName = String(name || "").trim();

    if (currentUserId && !targetEmail) {
      const loggedInUser = await prisma.user.findUnique({
        where: { id: currentUserId },
        select: { email: true, name: true }
      });
      if (loggedInUser) {
        targetEmail = loggedInUser.email.toLowerCase();
        if (!targetName) targetName = loggedInUser.name;
      }
    }

    if (!targetName || !targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      return NextResponse.json(
        { success: false, error: "Please provide your full name and a valid email address." },
        { status: 400 }
      );
    }

    const domainValid = await hasValidEmailDomain(targetEmail);
    if (!domainValid) {
      return NextResponse.json(
        { success: false, error: "Please provide a real, deliverable institutional or personal email address (MX check failed)." },
        { status: 400 }
      );
    }

    const verifyToken = crypto.randomBytes(24).toString("hex");
    const existing = await prisma.user.findUnique({
      where: { email: targetEmail },
      select: { id: true, name: true, isClaimed: true }
    });

    if (existing) {
      await (prisma as any).user.update({
        where: { id: existing.id },
        data: {
          name: targetName || existing.name,
          institution: institution ? String(institution).trim() : undefined,
          department: department ? String(department).trim() : undefined,
          orcid: orcid ? String(orcid).trim() : undefined,
          reviewerFields: cleanFields,
          reviewerVerifyToken: verifyToken,
          isPeerReviewer: false,
          reviewerEmailVerified: false
        }
      });
    } else {
      const randomPass = `Reviewer@${crypto.randomBytes(8).toString("hex")}`;
      let afriScholarId = generateAfriScholarId();
      let collision = await prisma.user.findUnique({ where: { afriScholarId } });
      while (collision) {
        afriScholarId = generateAfriScholarId();
        collision = await prisma.user.findUnique({ where: { afriScholarId } });
      }

      await (prisma as any).user.create({
        data: {
          email: targetEmail,
          name: targetName,
          passwordHash: hashPassword(randomPass),
          afriScholarId,
          institution: institution ? String(institution).trim() : null,
          department: department ? String(department).trim() : null,
          orcid: orcid ? String(orcid).trim() : null,
          role: "RESEARCHER",
          isClaimed: false,
          isPeerReviewer: false,
          reviewerEmailVerified: false,
          reviewerFields: cleanFields,
          reviewerVerifyToken: verifyToken
        }
      });
    }

    const origin = request.headers.get("origin") || process.env.NEXTAUTH_URL || "https://afrijournalindexing.org";
    const verifyUrl = `${origin}/reviewer/join?token=${verifyToken}`;

    await sendEmail({
      to: targetEmail,
      subject: "Verify your email for the AfriJournal Peer Reviewer Registry",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; line-height: 1.6; color: #1e293b;">
          <h2 style="color: #0f172a;">Confirm Your Peer Reviewer Profile</h2>
          <p>Dear <strong>${targetName}</strong>,</p>
          <p>Thank you for volunteering to serve as a peer reviewer in the AfriJournal Peer Reviewer Registry.</p>
          <p><strong>Submitted Fields of Study:</strong> ${cleanFields}</p>
          <p>Please click the button below to verify your email address so journal editors can reach you with relevant manuscript review requests:</p>
          <div style="margin: 24px 0;">
            <a href="${verifyUrl}" style="background: #b45309; color: #ffffff; padding: 12px 22px; border-radius: 6px; text-decoration: none; font-weight: bold; display: inline-block;">
              Verify Email &amp; Join Reviewer Registry
            </a>
          </div>
          <p style="font-size: 12px; color: #64748b;">If you did not request this, you can safely ignore this email.</p>
        </div>
      `
    });

    return NextResponse.json({
      success: true,
      message: `Verification link sent to ${targetEmail}. Please check your inbox to activate your reviewer profile.`
    });
  } catch (error: any) {
    console.error("Reviewer join error:", error);
    return NextResponse.json({ success: false, error: "Failed to process reviewer registration." }, { status: 500 });
  }
}
