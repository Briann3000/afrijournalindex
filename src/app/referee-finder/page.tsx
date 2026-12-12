"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Header from "../Header";
import Footer from "../Footer";
import { ALL_COUNTRY_NAMES } from "../data/african-countries";

const BENEFIT_PRESETS: Array<{ label: string; text: string }> = [
  {
    label: "Standard Recognition",
    text: "• Official verifiable AfriJournal Peer Review Certificate for academic promotion and appraisal records\n• Verified peer review service recognition on your asid scholar profile\n• Opportunity for Editorial Board consideration and acknowledgment in the journal (with consent)"
  },
  {
    label: "Recognition + APC Waiver",
    text: "• Official verifiable AfriJournal Peer Review Certificate for academic promotion and appraisal records\n• Verified peer review service recognition on your asid scholar profile\n• APC discount / waiver consideration on your next submission to our journal\n• Priority editorial handling on future manuscripts"
  },
  {
    label: "Editorial Board Track",
    text: "• Official verifiable AfriJournal Peer Review Certificate for academic promotion and appraisal records\n• Verified peer review service recognition on your asid scholar profile\n• Consideration for appointment to the Journal Editorial Advisory Board\n• Annual public acknowledgment in our reviewer appreciation list (with consent)"
  }
];

interface ScholarReviewer {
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
  isVerifiedReviewer?: boolean;
  totalCitations: number;
  hIndex: number;
  recentWorks: Array<{
    title: string;
    venue: string;
    year: number | null;
    doi: string | null;
  }>;
}

function FindPeerReviewerContent() {
  const searchParams = useSearchParams();
  const initialField = searchParams.get("field") || searchParams.get("q") || "";

  const [user, setUser] = useState<any | null>(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  const [fieldQuery, setFieldQuery] = useState(initialField);
  const [countryFilter, setCountryFilter] = useState("");
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scholars, setScholars] = useState<ScholarReviewer[]>([]);
  const [externalCandidates, setExternalCandidates] = useState<any[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Email Request Modal State
  const [selectedReviewer, setSelectedReviewer] = useState<ScholarReviewer | null>(null);
  const [editorEmail, setEditorEmail] = useState("");
  const [journalName, setJournalName] = useState("");
  const [manuscriptTitle, setManuscriptTitle] = useState("");
  const [abstractText, setAbstractText] = useState("");
  const [timeline, setTimeline] = useState("Within 14 days from acceptance");
  const [benefits, setBenefits] = useState(BENEFIT_PRESETS[0].text);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(data => {
        if (data.authenticated && data.user) {
          setUser(data.user);
          setEditorEmail(data.user.email || "");
        }
      })
      .catch(() => {})
      .finally(() => setLoadingAuth(false));
  }, []);

  const runSearch = async (queryOverride?: string) => {
    if (!user) {
      setError("Please sign in to search for peer reviewers.");
      return;
    }
    const q = (queryOverride !== undefined ? queryOverride : fieldQuery).trim();
    if (!q) {
      setError("Please enter a field of study or subject matter.");
      return;
    }

    setSearching(true);
    setError(null);
    setHasSearched(true);

    try {
      const params = new URLSearchParams({ field: q });
      if (countryFilter.trim()) params.set("country", countryFilter.trim());
      const res = await fetch(`/api/referee-finder?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to find reviewers.");
      }

      setScholars(data.scholars || []);
      setExternalCandidates(data.externalCandidates || []);
    } catch (err: any) {
      setError(err.message || "Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (user && initialField && !hasSearched) {
      runSearch(initialField);
    }
  }, [user]);

  const openRequestModal = (reviewer: ScholarReviewer) => {
    if (!user) {
      showToast("Please sign in to contact reviewers via email.");
      return;
    }
    setSelectedReviewer(reviewer);
    setSendError(null);
    if (!editorEmail && user?.email) {
      setEditorEmail(user.email);
    }
  };

  const buildPlainEmailBody = () => {
    if (!selectedReviewer) return "";
    const titleStr = manuscriptTitle.trim() || `${fieldQuery.trim()} Manuscript`;
    return [
      `Dear ${selectedReviewer.name},`,
      "",
      `Given your expertise in ${fieldQuery.trim() || "this subject area"}, we kindly invite you to review the following manuscript${journalName.trim() ? ` for ${journalName.trim()}` : ""}.`,
      "",
      `Manuscript Title: ${titleStr}`,
      "",
      "Abstract:",
      abstractText.trim() || "[Paste manuscript abstract here]",
      "",
      `Stipulated Timeline: ${timeline.trim()}`,
      "",
      "Review Benefits:",
      benefits.trim(),
      "",
      `Please reply to this email (${editorEmail || user?.email || ""}) to confirm your availability.`,
      "",
      "Warm regards,",
      user?.name || "Editorial Office"
    ].join("\n");
  };

  const handleSendRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedReviewer || !selectedReviewer.email) return;

    if (!abstractText.trim()) {
      setSendError("Please include the manuscript abstract.");
      return;
    }
    if (!timeline.trim()) {
      setSendError("Please stipulate the review timeline.");
      return;
    }
    if (!benefits.trim()) {
      setSendError("Please stipulate the review benefits.");
      return;
    }

    setSending(true);
    setSendError(null);

    try {
      const res = await fetch("/api/referee-finder/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewerId: selectedReviewer.id,
          reviewerName: selectedReviewer.name,
          reviewerEmail: selectedReviewer.email,
          fieldOfStudy: fieldQuery.trim(),
          journalName: journalName.trim(),
          manuscriptTitle: manuscriptTitle.trim(),
          abstract: abstractText.trim(),
          timeline: timeline.trim(),
          benefits: benefits.trim(),
          editorEmail: editorEmail.trim()
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to send review request.");
      }

      setSelectedReviewer(null);
      showToast(`Review request sent to ${selectedReviewer.name}!`);
    } catch (err: any) {
      setSendError(err.message || "Could not send email request.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="page-wrapper" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--color-bg-base)", color: "var(--color-text-main)" }}>
      <Header activePage="referee-finder" />

      {toast && (
        <div style={{
          position: "fixed",
          bottom: "24px",
          left: "50%",
          transform: "translateX(-50%)",
          background: "#0f172a",
          color: "#ffffff",
          padding: "10px 20px",
          borderRadius: "30px",
          fontSize: "0.88rem",
          fontWeight: 600,
          zIndex: 100000,
          boxShadow: "0 10px 25px rgba(0,0,0,0.3)",
          display: "flex",
          alignItems: "center",
          gap: "8px"
        }}>
          <i className="fa-solid fa-circle-check" style={{ color: "#22c55e" }}></i>
          <span>{toast}</span>
        </div>
      )}

      <main style={{ flex: 1, maxWidth: "1100px", margin: "0 auto", padding: "2.25rem 1.25rem 5rem", width: "100%", boxSizing: "border-box" }}>
        {/* Breadcrumb */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px", fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "1.25rem" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Link href="/" style={{ color: "var(--color-primary)", textDecoration: "none" }}>Home</Link>
            <span>/</span>
            <span style={{ color: "var(--color-text-main)", fontWeight: 600 }}>Find a Peer Reviewer</span>
          </div>
          <Link href="/review/submit" style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--color-text-muted)", textDecoration: "none" }}>
            Need full blinded manuscript hosting? Open Peer Review Portal &rarr;
          </Link>
        </div>

        {/* Hero Header */}
        <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "1.75rem 2rem", marginBottom: "1.5rem", display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
          <div>
            <h1 style={{ fontSize: "1.8rem", fontWeight: 800, margin: "0 0 0.4rem", color: "var(--color-text-main)" }}>
              Find a Peer Reviewer
            </h1>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.94rem", margin: 0, maxWidth: "700px", lineHeight: 1.55 }}>
              Enter any field of study or subject matter to scan scholars with verified email contacts. Reach out directly with your manuscript abstract, stipulated review timeline, and review benefits.
            </p>
          </div>
          <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => {
                const inviteUrl = `${window.location.origin}/reviewer/join`;
                navigator.clipboard.writeText(inviteUrl);
                showToast("Reviewer invite link copied to clipboard!");
              }}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              <i className="fa-solid fa-user-plus" style={{ color: "var(--color-primary)" }}></i>
              <span>Copy Reviewer Invite Link</span>
            </button>
          </div>
        </div>

        {/* Login Required Gate */}
        {loadingAuth ? (
          <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "3rem", textAlign: "center" }}>
            <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: "1.8rem", color: "var(--color-primary)", marginBottom: "0.75rem" }}></i>
            <div style={{ color: "var(--color-text-muted)", fontSize: "0.9rem" }}>Checking account session...</div>
          </div>
        ) : !user ? (
          <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "2.5rem 1.75rem", textAlign: "center" }}>
            <div style={{ width: "52px", height: "52px", borderRadius: "50%", background: "rgba(212, 160, 74, 0.14)", color: "var(--color-primary)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: "1.35rem", marginBottom: "0.9rem" }}>
              <i className="fa-solid fa-lock"></i>
            </div>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: "0 0 0.45rem" }}>
              Sign In Required to Find Peer Reviewers
            </h2>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", maxWidth: "520px", margin: "0 auto 1.35rem", lineHeight: 1.55 }}>
              To protect scholar email contacts and prevent automated scraping, please sign in to search reviewers by field of study and send review requests.
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <Link href="/login?redirect=/referee-finder" className="btn btn-primary btn-sm" style={{ textDecoration: "none", fontWeight: 700, padding: "0.55rem 1.25rem" }}>
                Sign In to Continue
              </Link>
              <Link href="/reviewer/join" className="btn btn-secondary btn-sm" style={{ textDecoration: "none", fontWeight: 600, padding: "0.55rem 1.15rem" }}>
                Join as a Peer Reviewer
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* Simple Field of Study Search Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runSearch();
              }}
              className="card-surface"
              style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "1.5rem", marginBottom: "1.75rem" }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 210px auto", gap: "0.75rem", alignItems: "end" }} className="finder-search-grid">
                <div>
                  <label style={{ display: "block", fontSize: "0.84rem", fontWeight: 700, marginBottom: "0.35rem", color: "var(--color-text-main)" }}>
                    Field of Study / Subject Matter
                  </label>
                  <input
                    type="text"
                    value={fieldQuery}
                    onChange={(e) => setFieldQuery(e.target.value)}
                    placeholder="Enter any field of study or research topic..."
                    className="form-control"
                    style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", fontSize: "0.92rem", boxSizing: "border-box" }}
                  />
                </div>

                <div>
                  <label style={{ display: "block", fontSize: "0.84rem", fontWeight: 700, marginBottom: "0.35rem", color: "var(--color-text-main)" }}>
                    Country (Optional)
                  </label>
                  <select
                    value={countryFilter}
                    onChange={(e) => setCountryFilter(e.target.value)}
                    className="form-control"
                    style={{ width: "100%", padding: "0.65rem 0.85rem", borderRadius: "8px", fontSize: "0.9rem", boxSizing: "border-box", background: "var(--color-bg-card)" }}
                  >
                    <option value="">All Countries</option>
                    {ALL_COUNTRY_NAMES.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={searching}
                  className="btn btn-primary"
                  style={{ padding: "0.65rem 1.4rem", fontSize: "0.9rem", fontWeight: 700, borderRadius: "8px", whiteSpace: "nowrap" }}
                >
                  {searching ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin" style={{ marginRight: "6px" }}></i>
                      Scanning...
                    </>
                  ) : (
                    <>
                      <i className="fa-solid fa-magnifying-glass" style={{ marginRight: "6px" }}></i>
                      Find Reviewer
                    </>
                  )}
                </button>
              </div>
            </form>

        {error && (
          <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "10px", padding: "0.9rem 1.2rem", color: "#b91c1c", fontSize: "0.88rem", marginBottom: "1.5rem" }}>
            <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: "8px" }}></i>
            {error}
          </div>
        )}

        {/* Search Results */}
        {searching ? (
          <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "3rem", textAlign: "center" }}>
            <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: "1.8rem", color: "var(--color-primary)", marginBottom: "0.75rem" }}></i>
            <div style={{ fontWeight: 700, fontSize: "0.95rem" }}>Scanning scholars in &quot;{fieldQuery}&quot;...</div>
          </div>
        ) : hasSearched && (
          <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.9rem" }}>
                <h2 style={{ fontSize: "1.1rem", fontWeight: 800, margin: 0 }}>
                  Matched Reviewers with Contact Profiles ({scholars.length})
                </h2>
              </div>

              {scholars.length === 0 ? (
                <div className="card-surface" style={{ borderRadius: "12px", border: "1px dashed var(--color-border)", padding: "2rem", textAlign: "center", color: "var(--color-text-muted)" }}>
                  No local registry scholars matched &quot;{fieldQuery}&quot; directly. Try broader keywords (e.g. &quot;environment&quot;, &quot;education&quot;, &quot;conflict&quot;).
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
                  {scholars.map(scholar => (
                    <div
                      key={scholar.id}
                      className="card-surface"
                      style={{ borderRadius: "12px", border: "1px solid var(--color-border)", padding: "1.25rem 1.4rem" }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                        <div style={{ flex: 1, minWidth: "240px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", marginBottom: "0.25rem" }}>
                            {scholar.asid ? (
                              <Link href={`/scholar/${scholar.asid}`} style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--color-text-main)", textDecoration: "none" }}>
                                {scholar.name}
                              </Link>
                            ) : (
                              <span style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--color-text-main)" }}>
                                {scholar.name}
                              </span>
                            )}
                            {scholar.asid && (
                              <span style={{ fontSize: "0.7rem", fontFamily: "monospace", background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", padding: "1px 6px", borderRadius: "4px", color: "var(--color-primary)", fontWeight: 700 }}>
                                {scholar.asid}
                              </span>
                            )}
                            {scholar.isVerifiedReviewer && (
                              <span style={{ fontSize: "0.7rem", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "1px 7px", borderRadius: "10px", fontWeight: 700 }}>
                                Verified Reviewer
                              </span>
                            )}
                            {scholar.orcid && (
                              <a
                                href={`https://orcid.org/${scholar.orcid}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ fontSize: "0.72rem", color: "#059669", fontWeight: 600, textDecoration: "none" }}
                              >
                                <i className="fa-brands fa-orcid"></i> {scholar.orcid}
                              </a>
                            )}
                          </div>

                          <div style={{ fontSize: "0.84rem", color: "var(--color-text-muted)", marginBottom: "0.5rem" }}>
                            <strong style={{ color: "var(--color-text-body)" }}>{scholar.institution}</strong> ({scholar.country})
                            {" • "}
                            <span>{scholar.totalCitations} citations • h-{scholar.hIndex}</span>
                          </div>

                          {scholar.expertise.length > 0 && (
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "0.6rem" }}>
                              {scholar.expertise.map((exp, i) => (
                                <span key={i} style={{ fontSize: "0.72rem", background: "rgba(2, 132, 199, 0.08)", border: "1px solid rgba(2, 132, 199, 0.2)", color: "#0369a1", padding: "2px 8px", borderRadius: "12px", fontWeight: 600 }}>
                                  {exp}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Email Contact Row */}
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", fontSize: "0.84rem", marginTop: "0.4rem" }}>
                            <i className="fa-solid fa-envelope" style={{ color: "var(--color-primary)" }}></i>
                            {user && scholar.email ? (
                              <>
                                <a href={`mailto:${scholar.email}`} style={{ fontWeight: 700, color: "var(--color-text-main)", textDecoration: "none" }}>
                                  {scholar.email}
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(scholar.email!);
                                    showToast(`Copied ${scholar.email}`);
                                  }}
                                  style={{ background: "none", border: "1px solid var(--color-border)", borderRadius: "4px", padding: "1px 6px", fontSize: "0.72rem", cursor: "pointer", color: "var(--color-text-muted)" }}
                                >
                                  Copy
                                </button>
                              </>
                            ) : (
                              <Link href="/login?redirect=/referee-finder" style={{ color: "var(--color-primary)", fontWeight: 700, textDecoration: "none" }}>
                                Sign in to view email contact
                              </Link>
                            )}
                          </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: "6px", alignItems: "flex-end" }}>
                          {user && scholar.email ? (
                            <button
                              type="button"
                              onClick={() => openRequestModal(scholar)}
                              className="btn btn-primary btn-sm"
                              style={{ padding: "0.5rem 1.05rem", fontSize: "0.84rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "6px", whiteSpace: "nowrap" }}
                            >
                              <i className="fa-solid fa-paper-plane"></i>
                              <span>Request Review</span>
                            </button>
                          ) : (
                            <Link
                              href="/login?redirect=/referee-finder"
                              className="btn btn-secondary btn-sm"
                              style={{ padding: "0.5rem 1rem", fontSize: "0.82rem", fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" }}
                            >
                              Sign In to Request
                            </Link>
                          )}
                        </div>
                      </div>

                      {scholar.recentWorks.length > 0 && (
                        <div style={{ marginTop: "0.75rem", paddingTop: "0.65rem", borderTop: "1px solid var(--color-border)", fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                          <strong style={{ color: "var(--color-text-body)", display: "block", marginBottom: "0.25rem" }}>Recent Subject Publications:</strong>
                          {scholar.recentWorks.map((w, idx) => (
                            <div key={idx} style={{ marginBottom: "2px" }}>
                              • {w.title} {w.year ? `(${w.year})` : ""}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* External OpenAlex Subject Matches (when local results are limited) */}
            {externalCandidates.length > 0 && (
              <div>
                <h3 style={{ fontSize: "0.98rem", fontWeight: 800, color: "var(--color-text-muted)", marginBottom: "0.75rem" }}>
                  Additional Researchers in &quot;{fieldQuery}&quot; (External Registry — No Email on File)
                </h3>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "0.85rem" }}>
                  {externalCandidates.slice(0, 6).map((c: any) => (
                    <div key={c.id} className="card-surface" style={{ borderRadius: "10px", border: "1px solid var(--color-border)", padding: "1rem" }}>
                      <div style={{ fontWeight: 800, fontSize: "0.94rem", color: "var(--color-text-main)" }}>{c.name}</div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginBottom: "0.4rem" }}>
                        {c.institution} ({c.country})
                      </div>
                      {c.orcid && (
                        <a href={`https://orcid.org/${c.orcid}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: "0.74rem", color: "#059669", fontWeight: 600, textDecoration: "none" }}>
                          ORCID: {c.orcid}
                        </a>
                      )}
                      {c.recentWorks?.[0] && (
                        <div style={{ fontSize: "0.76rem", color: "var(--color-text-body)", marginTop: "0.45rem" }}>
                          • {c.recentWorks[0].title} ({c.recentWorks[0].year})
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
          </>
        )}
      </main>

      {/* Direct Review Request Email Modal */}
      {selectedReviewer && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.75)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 99999,
            padding: "1rem"
          }}
          onClick={() => setSelectedReviewer(null)}
        >
          <div
            style={{
              background: "var(--color-bg-card)",
              borderRadius: "16px",
              border: "1px solid var(--color-border)",
              width: "100%",
              maxWidth: "660px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "1.5rem",
              boxShadow: "0 25px 50px rgba(0,0,0,0.35)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", borderBottom: "1px solid var(--color-border)", paddingBottom: "0.75rem" }}>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 800 }}>
                  Request Peer Review via Email
                </h3>
                <div style={{ fontSize: "0.8rem", color: "var(--color-text-muted)", marginTop: "2px" }}>
                  To: <strong>{selectedReviewer.name}</strong> ({selectedReviewer.email})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedReviewer(null)}
                style={{ background: "none", border: "none", fontSize: "1.2rem", color: "var(--color-text-muted)", cursor: "pointer" }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {sendError && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "0.65rem 0.9rem", borderRadius: "8px", fontSize: "0.84rem", marginBottom: "1rem" }}>
                {sendError}
              </div>
            )}

            <form onSubmit={handleSendRequest}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem", marginBottom: "0.85rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                    Your Reply-To Email <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={editorEmail}
                    onChange={(e) => setEditorEmail(e.target.value)}
                    className="form-control"
                    style={{ width: "100%", padding: "0.5rem 0.75rem", borderRadius: "8px", fontSize: "0.85rem", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                    Journal Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={journalName}
                    onChange={(e) => setJournalName(e.target.value)}
                    placeholder="e.g. African Journal of Education"
                    className="form-control"
                    style={{ width: "100%", padding: "0.5rem 0.75rem", borderRadius: "8px", fontSize: "0.85rem", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "0.85rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                  Manuscript Title <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={manuscriptTitle}
                  onChange={(e) => setManuscriptTitle(e.target.value)}
                  placeholder="Enter manuscript title..."
                  className="form-control"
                  style={{ width: "100%", padding: "0.5rem 0.75rem", borderRadius: "8px", fontSize: "0.86rem", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ marginBottom: "0.85rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                  Manuscript Abstract <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={abstractText}
                  onChange={(e) => setAbstractText(e.target.value)}
                  placeholder="Paste the manuscript abstract so the reviewer can assess relevance..."
                  className="form-control"
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "8px", fontSize: "0.85rem", resize: "vertical", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ marginBottom: "0.85rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, marginBottom: "0.25rem" }}>
                  Stipulated Review Timeline <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  placeholder="e.g. Within 14 days from acceptance (by Dec 20, 2026)"
                  className="form-control"
                  style={{ width: "100%", padding: "0.5rem 0.75rem", borderRadius: "8px", fontSize: "0.85rem", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ marginBottom: "1rem" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "6px", marginBottom: "0.35rem" }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 700 }}>
                    Stipulated Review Benefits <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <div style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
                    {BENEFIT_PRESETS.map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setBenefits(preset.text)}
                        style={{
                          background: "var(--color-bg-card-subtle)",
                          border: "1px solid var(--color-border)",
                          borderRadius: "12px",
                          padding: "2px 8px",
                          fontSize: "0.7rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          color: "var(--color-primary)"
                        }}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                <textarea
                  rows={4}
                  required
                  value={benefits}
                  onChange={(e) => setBenefits(e.target.value)}
                  className="form-control"
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "8px", fontSize: "0.84rem", resize: "vertical", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem", borderTop: "1px solid var(--color-border)", paddingTop: "0.9rem" }}>
                <div style={{ display: "flex", gap: "0.45rem" }}>
                  <a
                    href={`mailto:${encodeURIComponent(selectedReviewer.email || "")}?subject=${encodeURIComponent(`Peer Review Request: ${manuscriptTitle.trim() || fieldQuery.trim()}`)}&body=${encodeURIComponent(buildPlainEmailBody())}`}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: "0.78rem", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "5px" }}
                  >
                    <i className="fa-solid fa-envelope-open-text"></i>
                    <span>Open Email App</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(buildPlainEmailBody());
                      showToast("Email message copied to clipboard!");
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: "0.78rem" }}
                  >
                    Copy Text
                  </button>
                </div>

                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <button type="button" onClick={() => setSelectedReviewer(null)} className="btn btn-secondary btn-sm">
                    Cancel
                  </button>
                  <button type="submit" disabled={sending} className="btn btn-primary btn-sm" style={{ fontWeight: 700, padding: "0.5rem 1.2rem" }}>
                    {sending ? "Sending..." : "Send Review Request"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx>{`
        @media (max-width: 768px) {
          .finder-search-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      <Footer />
    </div>
  );
}

export default function FindPeerReviewerPage() {
  return (
    <Suspense fallback={<div className="page-wrapper" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading Reviewer Finder...</div>}>
      <FindPeerReviewerContent />
    </Suspense>
  );
}
