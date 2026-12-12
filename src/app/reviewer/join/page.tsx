"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Header from "../../Header";
import Footer from "../../Footer";

function JoinReviewerContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const [verifying, setVerifying] = useState(Boolean(token));
  const [verifiedData, setVerifiedData] = useState<any | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [institution, setInstitution] = useState("");
  const [department, setDepartment] = useState("");
  const [fieldsOfStudy, setFieldsOfStudy] = useState("");
  const [orcid, setOrcid] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then(r => r.json())
      .then(d => {
        if (d.authenticated && d.user) {
          setName(prev => prev || d.user.name || "");
          setEmail(prev => prev || d.user.email || "");
          setInstitution(prev => prev || d.user.institution || "");
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    setVerifying(true);
    fetch(`/api/reviewer/join?token=${encodeURIComponent(token)}`)
      .then(r => r.json())
      .then(data => {
        if (data.success) {
          setVerifiedData(data.reviewer);
        } else {
          setVerifyError(data.error || "Verification link is invalid or expired.");
        }
      })
      .catch(() => setVerifyError("Network error verifying your email."))
      .finally(() => setVerifying(false));
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    setSubmitMessage(null);

    try {
      const res = await fetch("/api/reviewer/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          institution: institution.trim(),
          department: department.trim(),
          fieldsOfStudy: fieldsOfStudy.trim(),
          orcid: orcid.trim()
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to submit reviewer registration.");
      }
      setSubmitMessage(data.message);
    } catch (err: any) {
      setSubmitError(err.message || "Could not submit registration.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="page-wrapper" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--color-bg-base)", color: "var(--color-text-main)" }}>
      <Header activePage="reviewer" />

      <main style={{ flex: 1, maxWidth: "740px", margin: "0 auto", padding: "2.5rem 1.25rem 5rem", width: "100%", boxSizing: "border-box" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--color-text-muted)", marginBottom: "1.25rem" }}>
          <Link href="/" style={{ color: "var(--color-primary)", textDecoration: "none" }}>Home</Link>
          <span>/</span>
          <Link href="/reviewer" style={{ color: "var(--color-text-muted)", textDecoration: "none" }}>Peer Review</Link>
          <span>/</span>
          <span style={{ color: "var(--color-text-main)", fontWeight: 600 }}>Join as Peer Reviewer</span>
        </div>

        {token ? (
          <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "2rem", textAlign: "center" }}>
            {verifying ? (
              <>
                <i className="fa-solid fa-spinner fa-spin" style={{ fontSize: "2rem", color: "var(--color-primary)", marginBottom: "0.85rem" }}></i>
                <h2 style={{ margin: "0 0 0.4rem" }}>Verifying your email...</h2>
              </>
            ) : verifiedData ? (
              <>
                <i className="fa-solid fa-circle-check" style={{ fontSize: "2.4rem", color: "#16a34a", marginBottom: "0.85rem" }}></i>
                <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: "0 0 0.5rem" }}>Email Verified</h1>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.94rem", lineHeight: 1.6, marginBottom: "1.25rem" }}>
                  Thank you, <strong>{verifiedData.name}</strong>. Your verified email ({verifiedData.email}) and subject expertise (<strong>{verifiedData.fields}</strong>) are now active in the Peer Reviewer Registry.
                </p>
                <Link href="/reviewer" className="btn btn-primary btn-sm" style={{ textDecoration: "none", fontWeight: 700 }}>
                  Go to Peer Review Portal
                </Link>
              </>
            ) : (
              <>
                <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: "2.2rem", color: "#dc2626", marginBottom: "0.85rem" }}></i>
                <h2 style={{ margin: "0 0 0.4rem" }}>Verification Failed</h2>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem" }}>{verifyError}</p>
              </>
            )}
          </div>
        ) : (
          <div className="card-surface" style={{ borderRadius: "14px", border: "1px solid var(--color-border)", padding: "2rem" }}>
            <h1 style={{ fontSize: "1.65rem", fontWeight: 800, margin: "0 0 0.45rem" }}>
              Join the AfriJournal Peer Reviewer Registry
            </h1>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.92rem", lineHeight: 1.55, margin: "0 0 1.5rem" }}>
              Verify your email and list your open fields of study so journal editors can invite you to review manuscripts in your exact area of expertise.
            </p>

            {submitMessage && (
              <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", padding: "0.9rem 1.1rem", borderRadius: "8px", fontSize: "0.88rem", marginBottom: "1.25rem" }}>
                <i className="fa-solid fa-envelope-circle-check" style={{ marginRight: "8px" }}></i>
                {submitMessage}
              </div>
            )}

            {submitError && (
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", padding: "0.9rem 1.1rem", borderRadius: "8px", fontSize: "0.88rem", marginBottom: "1.25rem" }}>
                <i className="fa-solid fa-triangle-exclamation" style={{ marginRight: "8px" }}></i>
                {submitError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.9rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                    Full Name <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="Your full name and title"
                    className="form-control"
                    style={{ width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                    Email Address <span style={{ color: "#ef4444" }}>*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder="Institutional or active email"
                    className="form-control"
                    style={{ width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.85rem", marginBottom: "0.9rem" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                    Institution / Affiliation
                  </label>
                  <input
                    type="text"
                    value={institution}
                    onChange={e => setInstitution(e.target.value)}
                    placeholder="University or research organization"
                    className="form-control"
                    style={{ width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                    Department / Faculty
                  </label>
                  <input
                    type="text"
                    value={department}
                    onChange={e => setDepartment(e.target.value)}
                    placeholder="Your department or school"
                    className="form-control"
                    style={{ width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "0.9rem" }}>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                  Fields of Study / Subject Expertise <span style={{ color: "#ef4444" }}>*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={fieldsOfStudy}
                  onChange={e => setFieldsOfStudy(e.target.value)}
                  placeholder="Enter your open research areas, disciplines, or topics (comma-separated)"
                  className="form-control"
                  style={{ width: "100%", padding: "0.6rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", resize: "vertical", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ marginBottom: "1.25rem" }}>
                <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 700, marginBottom: "0.3rem" }}>
                  ORCID iD (Optional)
                </label>
                <input
                  type="text"
                  value={orcid}
                  onChange={e => setOrcid(e.target.value)}
                  placeholder="0000-0000-0000-0000"
                  className="form-control"
                  style={{ width: "100%", padding: "0.55rem 0.75rem", borderRadius: "8px", fontSize: "0.88rem", boxSizing: "border-box" }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
                style={{ width: "100%", padding: "0.7rem", fontSize: "0.92rem", fontWeight: 700, borderRadius: "8px" }}
              >
                {submitting ? "Sending Verification Email..." : "Verify Email & Join Reviewer Registry"}
              </button>
            </form>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}

export default function JoinReviewerPage() {
  return (
    <Suspense fallback={<div className="page-wrapper" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center" }}>Loading...</div>}>
      <JoinReviewerContent />
    </Suspense>
  );
}
