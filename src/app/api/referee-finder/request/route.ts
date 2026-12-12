import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "../../../../lib/db";
import { verifySessionToken } from "../../../../lib/auth";
import { sendEmail } from "../../../../lib/email";

export const dynamic = "force-dynamic";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// POST /api/referee-finder/request - Send a direct peer review invitation email from an authenticated editor
export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get("afriJournalSession");
    if (!sessionCookie?.value) {
      return NextResponse.json(
        { success: false, error: "Please sign in to send peer review requests." },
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

    const editor = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, email: true, institution: true }
    });

    if (!editor) {
      return NextResponse.json({ success: false, error: "Account not found." }, { status: 404 });
    }

    const body = await request.json();
    const {
      reviewerName = "Scholar",
      reviewerEmail = "",
      fieldOfStudy = "",
      manuscriptTitle = "",
      journalName = "",
      abstract = "",
      timeline = "",
      benefits = "",
      editorEmail = ""
    } = body;

    const cleanReviewerEmail = String(reviewerEmail).trim();
    const cleanReplyTo = String(editorEmail || editor.email).trim();
    const cleanField = String(fieldOfStudy).trim();
    const cleanTitle = String(manuscriptTitle).trim();
    const cleanAbstract = String(abstract).trim();
    const cleanTimeline = String(timeline).trim();
    const cleanBenefits = String(benefits).trim();

    if (!cleanReviewerEmail || !cleanReviewerEmail.includes("@")) {
      return NextResponse.json({ success: false, error: "Valid reviewer email address is required." }, { status: 400 });
    }
    if (!cleanTitle && !cleanField) {
      return NextResponse.json({ success: false, error: "Manuscript title or field of study is required." }, { status: 400 });
    }
    if (!cleanAbstract) {
      return NextResponse.json({ success: false, error: "Please include the manuscript abstract in your request." }, { status: 400 });
    }
    if (!cleanTimeline) {
      return NextResponse.json({ success: false, error: "Please stipulate the review timeline." }, { status: 400 });
    }
    if (!cleanBenefits) {
      return NextResponse.json({ success: false, error: "Please stipulate the review benefits." }, { status: 400 });
    }

    const subjectTitle = cleanTitle || `${cleanField} Manuscript`;
    const subject = `Peer Review Request: "${subjectTitle.slice(0, 75)}"`;
    const benefitsHtml = escapeHtml(cleanBenefits).replace(/\n/g, "<br/>");
    const abstractHtml = escapeHtml(cleanAbstract).replace(/\n/g, "<br/>");

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto; line-height: 1.65; color: #1e293b;">
        <div style="border-bottom: 2px solid #b45309; padding-bottom: 12px; margin-bottom: 20px;">
          <h2 style="color: #0f172a; margin: 0;">Peer Review Request</h2>
          <div style="font-size: 13px; color: #64748b;">Sent via AfriJournal Peer Reviewer Directory</div>
        </div>

        <p>Dear <strong>${escapeHtml(String(reviewerName))}</strong>,</p>

        <p>
          Given your expertise in <strong>${escapeHtml(cleanField || "this subject area")}</strong>, we kindly invite you to review the following manuscript${journalName ? ` for <strong>${escapeHtml(String(journalName))}</strong>` : ""}.
        </p>

        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin: 18px 0;">
          <div style="font-size: 12px; text-transform: uppercase; color: #64748b; font-weight: bold; margin-bottom: 4px;">Manuscript Title</div>
          <div style="font-size: 15px; font-weight: bold; color: #0f172a;">${escapeHtml(subjectTitle)}</div>
          ${cleanField ? `<div style="font-size: 13px; color: #475569; margin-top: 6px;"><strong>Field of Study:</strong> ${escapeHtml(cleanField)}</div>` : ""}
        </div>

        <div style="margin: 18px 0;">
          <div style="font-size: 13px; font-weight: bold; color: #0f172a; margin-bottom: 6px;">Abstract</div>
          <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; font-size: 13.5px; color: #334155;">
            ${abstractHtml}
          </div>
        </div>

        <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 16px; margin: 18px 0;">
          <strong style="color: #92400e;">Stipulated Timeline:</strong>
          <span style="color: #78350f;"> ${escapeHtml(cleanTimeline)}</span>
        </div>

        <div style="background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 8px; padding: 14px 16px; margin: 18px 0;">
          <div style="font-weight: bold; color: #166534; margin-bottom: 6px;">Review Benefits</div>
          <div style="font-size: 13.5px; color: #14532d;">${benefitsHtml}</div>
        </div>

        <p>
          Please reply directly to this email (<a href="mailto:${escapeHtml(cleanReplyTo)}">${escapeHtml(cleanReplyTo)}</a>) to let us know whether you are available to conduct this review within the stipulated timeline.
        </p>

        <p style="margin-top: 22px; font-size: 13.5px; color: #475569;">
          Warm regards,<br/>
          <strong>${escapeHtml(editor.name)}</strong><br/>
          ${editor.institution ? `${escapeHtml(editor.institution)}<br/>` : ""}
          ${escapeHtml(cleanReplyTo)}
        </p>
      </div>
    `;

    const result = await sendEmail({
      to: cleanReviewerEmail,
      subject,
      html,
      replyTo: cleanReplyTo
    });

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error || "Failed to send email request." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Review request sent to ${reviewerName} (${cleanReviewerEmail}).`,
      messageId: result.messageId
    });
  } catch (error: any) {
    console.error("Send review request error:", error);
    return NextResponse.json(
      { success: false, error: error.message || "Failed to send review request." },
      { status: 500 }
    );
  }
}
