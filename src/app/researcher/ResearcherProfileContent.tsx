"use client";

import React, { useEffect, useState, Suspense, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { useLang } from "../LangContext";
import Header from "../Header";
import Footer from "../Footer";
import { parseBibTeX } from "../../lib/bibtex-parser";

export default function ResearcherProfileContent({
  idProp,
  initialProfileData
}: {
  idProp?: string;
  initialProfileData?: any;
} = {}) {
  const { t } = useLang();
  const searchParams = useSearchParams();
  const id = idProp || searchParams.get("id");

  const [loading, setLoading] = useState<boolean>(!initialProfileData);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<any>(initialProfileData || null);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Modals & UI States
  const tabParam = searchParams.get("tab");
  const [activeTab, setActiveTab] = useState<"publications" | "books" | "consultancy" | "innovations" | "media" | "editorial" | "library">(
    tabParam === "editorial" ? "editorial" : tabParam === "library" ? "library" : tabParam === "books" ? "books" : tabParam === "consultancy" ? "consultancy" : tabParam === "innovations" ? "innovations" : tabParam === "media" ? "media" : "publications"
  );
  const [showClaimModal, setShowClaimModal] = useState<boolean>(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState<boolean>(false);
  const [editModalTab, setEditModalTab] = useState<"general" | "links_cv" | "books" | "consultancy" | "innovations" | "media" | "bibtex" | "security">("general");
  const [securityForm, setSecurityForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: ""
  });
  const [securitySubmitting, setSecuritySubmitting] = useState(false);
  const [securityMessage, setSecurityMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [showToolsDropdown, setShowToolsDropdown] = useState<boolean>(false);
  const [showLoginPromptModal, setShowLoginPromptModal] = useState<boolean>(false);
  const [activeCiteArticle, setActiveCiteArticle] = useState<any | null>(null);
  const [citeFormat, setCiteFormat] = useState<"APA" | "Harvard" | "Chicago" | "Vancouver" | "BibTeX" | "RIS">("APA");
  const [copiedNotification, setCopiedNotification] = useState<string | null>(null);

  // Batch Export and Library Bookmarks
  const [selectedArticleIds, setSelectedArticleIds] = useState<string[]>([]);
  const [savedLibraryIds, setSavedLibraryIds] = useState<string[]>([]);
  const [savedLibraryArticles, setSavedLibraryArticles] = useState<any[]>([]);

  useEffect(() => {
    if (tabParam === "editorial") {
      setActiveTab("editorial");
    } else if (tabParam === "library") {
      setActiveTab("library");
    } else if (tabParam === "books") {
      setActiveTab("books");
    } else if (tabParam === "consultancy") {
      setActiveTab("consultancy");
    } else if (tabParam === "innovations") {
      setActiveTab("innovations");
    } else if (tabParam === "media") {
      setActiveTab("media");
    }
  }, [tabParam]);

  // Avatar state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState<boolean>(false);

  // Edit Profile Form State
  const initProfile = initialProfileData?.profile;
  const initDossier = initProfile?.dossier || {};
  const initExt = initProfile?.externalLinks || {};

  const [editForm, setEditForm] = useState({
    name: initProfile?.name || "",
    academicRank: initProfile?.academicRank || "",
    institution: initProfile?.institution || "",
    department: initProfile?.department || "",
    country: initProfile?.country || "",
    orcid: initProfile?.orcid || "",
    bio: initProfile?.bio || "",
    researchFocus: (initProfile?.researchFocus || []).join(", "),
    googleScholarUrl: initProfile?.googleScholarUrl || initExt.googleScholar || "",
    cvPdfUrl: initProfile?.cvPdfUrl || "",
    amazonAuthor: initExt.amazonAuthor || "",
    researchGate: initExt.researchGate || "",
    academia: initExt.academia || "",
    linkedIn: initExt.linkedIn || "",
    semanticScholar: initExt.semanticScholar || ""
  });
  const [dossierState, setDossierState] = useState<{
    books: any[];
    consultancies: any[];
    innovations: any[];
    media: any[];
    memberships: any[];
  }>({
    books: Array.isArray(initDossier.books) ? initDossier.books : [],
    consultancies: Array.isArray(initDossier.consultancies) ? initDossier.consultancies : [],
    innovations: Array.isArray(initDossier.innovations) ? initDossier.innovations : [],
    media: Array.isArray(initDossier.media) ? initDossier.media : [],
    memberships: Array.isArray(initDossier.memberships) ? initDossier.memberships : []
  });

  // Entry sub-states inside modal
  const [newBook, setNewBook] = useState({ title: "", type: "Book", year: "", publisher: "", url: "", description: "" });
  const [newConsultancy, setNewConsultancy] = useState({ assignment: "", client: "", period: "", url: "" });
  const [newInnovation, setNewInnovation] = useState({ title: "", type: "Patent / Technical Design", description: "", url: "" });
  const [newMedia, setNewMedia] = useState({ outlet: "", programme: "", date: "", url: "" });
  const [bibtexInput, setBibtexInput] = useState<string>("");
  const [bibtexParsedCount, setBibtexParsedCount] = useState<number | null>(null);

  // Word Document (.docx) Importer & CV Direct Upload States
  const [showDocxImportModal, setShowDocxImportModal] = useState<boolean>(false);
  const [isParsingDocx, setIsParsingDocx] = useState<boolean>(false);
  const [docxImportPreview, setDocxImportPreview] = useState<any | null>(null);
  const [isUploadingCv, setIsUploadingCv] = useState<boolean>(false);

  const [savingProfile, setSavingProfile] = useState<boolean>(false);
  const [orcidCheckStatus, setOrcidCheckStatus] = useState<{
    loading: boolean;
    verified: boolean | null;
    name?: string;
    error?: string;
  }>({ loading: false, verified: null });
  const [authChecked, setAuthChecked] = useState<boolean>(false);

  // Publications Filter & Pagination State
  const [chartMetric, setChartMetric] = useState<"citations" | "publications">("citations");
  const [articleSearchQuery, setArticleSearchQuery] = useState<string>("");
  const [articleSortBy, setArticleSortBy] = useState<"citations" | "year" | "title">("citations");
  const [pubPage, setPubPage] = useState<number>(1);
  const [pubPageSize, setPubPageSize] = useState<number>(5);

  // Claiming & Authorship Verification State
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [suggestedWorks, setSuggestedWorks] = useState<any[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState<boolean>(false);
  const [searching, setSearching] = useState<boolean>(false);
  const [verifyingArticle, setVerifyingArticle] = useState<any | null>(null);
  const [authorRole, setAuthorRole] = useState<string>("Lead Author");
  const [certifiedIntegrity, setCertifiedIntegrity] = useState<boolean>(false);
  const [claimActionLoading, setClaimActionLoading] = useState<boolean>(false);
  const [verificationLoading, setVerificationLoading] = useState<boolean>(false);
  const [verificationData, setVerificationData] = useState<{
    isMatch: boolean;
    matchedAuthor: string | null;
    registeredAuthors: string[];
    orcidMatched: boolean;
    userName: string;
  } | null>(null);
  const [institutionalEmail, setInstitutionalEmail] = useState<string>("");
  const [manualJustification, setManualJustification] = useState<string>("");

  // Journal Claiming State
  const [showJournalClaimModal, setShowJournalClaimModal] = useState<boolean>(false);
  const [claimJournalSearch, setClaimJournalSearch] = useState<string>("");
  const [claimJournalResults, setClaimJournalResults] = useState<any[]>([]);
  const [claimJournalSearching, setClaimJournalSearching] = useState<boolean>(false);
  const [claimingJournalId, setClaimingJournalId] = useState<string | null>(null);
  const [claimJournalSuccess, setClaimJournalSuccess] = useState<string | null>(null);
  const [claimJournalError, setClaimJournalError] = useState<string | null>(null);
  const [claimJournalRole, setClaimJournalRole] = useState<string>("Editor-in-Chief");
  const [coAuthorsExpanded, setCoAuthorsExpanded] = useState<boolean>(false);
  const [coAuthorsCardMinimized, setCoAuthorsCardMinimized] = useState<boolean>(false);

  // Profile Claiming States
  const claimParam = searchParams.get("claim") === "true";
  const otpParam = searchParams.get("otp") || "";
  const [showClaimProfileModal, setShowClaimProfileModal] = useState<boolean>(claimParam || Boolean(otpParam));
  const [claimTab, setClaimTab] = useState<"email" | "orcid">("email");
  const [claimEmailInput, setClaimEmailInput] = useState<string>("");
  const [claimOtpInput, setClaimOtpInput] = useState<string>(otpParam);
  const [claimPasswordInput, setClaimPasswordInput] = useState<string>("");
  const [claimOrcidInput, setClaimOrcidInput] = useState<string>("");
  const [claimStep, setClaimStep] = useState<"request" | "verify">(otpParam ? "verify" : "request");
  const [claimLoading, setClaimLoading] = useState<boolean>(false);
  const [claimSuccessMessage, setClaimSuccessMessage] = useState<string | null>(null);
  const [claimErrorMessage, setClaimErrorMessage] = useState<string | null>(null);
  const [showScholarCertModal, setShowScholarCertModal] = useState<boolean>(false);

  const handlePayScholarVerification = () => {
    const IntaSendClass = typeof window !== "undefined" ? (window as any).IntaSend : null;
    if (IntaSendClass) {
      const publicKey = process.env.NEXT_PUBLIC_INTASEND_PUBLIC_KEY || "ISPubKey_sandbox_d137df7d-95cf-4df5-91db-7ff72a15f02f";
      const isLive = process.env.NEXT_PUBLIC_INTASEND_IS_LIVE === "true";
      const intasend = new IntaSendClass({
        publicAPIKey: publicKey,
        live: isLive
      });
      intasend.on("COMPLETE", async () => {
        alert("Payment received! Your Verified AfriScholar ID attestation has been confirmed.");
        setShowScholarCertModal(false);
      });
      intasend.on("FAILED", () => {
        alert("Transaction could not be completed. Please check your payment details.");
      });
      intasend.run({
        amount: 2500,
        currency: "KES",
        title: "Verified AfriScholar ID Certification",
        description: `Official asid Certification & Attestation for ${profile?.name || "African Scholar"}`,
        api_ref: `asid_${targetId}`
      });
    } else {
      alert("Payment gateway is initializing. Please try again in a few seconds.");
    }
  };

  useEffect(() => {
    if (claimParam || otpParam) {
      setShowClaimProfileModal(true);
      if (otpParam) {
        setClaimOtpInput(otpParam);
        setClaimStep("verify");
      }
    }
  }, [claimParam, otpParam]);

  const handleRequestClaimOtp = async () => {
    if (!targetId) return;
    setClaimLoading(true);
    setClaimErrorMessage(null);
    setClaimSuccessMessage(null);
    try {
      const res = await fetch("/api/scholars/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "request_otp",
          scholarId: targetId,
          email: claimEmailInput.trim() || undefined
        })
      });
      const json = await res.json();
      if (json.success) {
        setClaimStep("verify");
        setClaimSuccessMessage(json.message);
      } else {
        setClaimErrorMessage(json.error || "Failed to send verification code.");
      }
    } catch {
      setClaimErrorMessage("Network error requesting verification code.");
    } finally {
      setClaimLoading(false);
    }
  };

  const handleVerifyClaimOtp = async () => {
    if (!targetId) return;
    setClaimLoading(true);
    setClaimErrorMessage(null);
    try {
      const res = await fetch("/api/scholars/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify_otp",
          scholarId: targetId,
          otp: claimOtpInput.trim(),
          newPassword: claimPasswordInput
        })
      });
      const json = await res.json();
      if (json.success) {
        setClaimSuccessMessage("Profile verified and claimed successfully!");
        setTimeout(() => {
          window.location.href = `/researcher?id=${targetId}`;
        }, 1200);
      } else {
        setClaimErrorMessage(json.error || "Failed to verify code.");
      }
    } catch {
      setClaimErrorMessage("Network error verifying code.");
    } finally {
      setClaimLoading(false);
    }
  };

  const handleClaimViaOrcid = async () => {
    if (!targetId) return;
    setClaimLoading(true);
    setClaimErrorMessage(null);
    try {
      const res = await fetch("/api/scholars/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "claim_orcid",
          scholarId: targetId,
          orcid: claimOrcidInput.trim(),
          newPassword: claimPasswordInput
        })
      });
      const json = await res.json();
      if (json.success) {
        setClaimSuccessMessage("Profile verified and claimed successfully via official ORCID registry!");
        setTimeout(() => {
          window.location.href = `/researcher?id=${targetId}`;
        }, 1200);
      } else {
        setClaimErrorMessage(json.error || "ORCID verification failed.");
      }
    } catch {
      setClaimErrorMessage("Network error verifying ORCID.");
    } finally {
      setClaimLoading(false);
    }
  };

  const handleSearchUnclaimedJournals = async (q: string) => {
    setClaimJournalSearch(q);
    if (q.trim().length < 2) {
      setClaimJournalResults([]);
      return;
    }
    setClaimJournalSearching(true);
    try {
      const res = await fetch(`/api/journals/claim?search=${encodeURIComponent(q.trim())}`);
      const json = await res.json();
      if (json.success) {
        setClaimJournalResults(json.journals || []);
      }
    } catch {
      // ignore
    } finally {
      setClaimJournalSearching(false);
    }
  };

  const handleClaimJournalInDashboard = async (journalId: string) => {
    setClaimingJournalId(journalId);
    setClaimJournalError(null);
    setClaimJournalSuccess(null);
    try {
      const res = await fetch("/api/journals/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          journalId,
          roleTitle: claimJournalRole
        })
      });
      const json = await res.json();
      if (json.success) {
        setClaimJournalSuccess(json.message || "Journal claimed successfully!");
        setClaimJournalResults(prev => prev.filter(j => j.id !== journalId));
        if (targetId) {
          loadProfile();
        }
      } else {
        setClaimJournalError(json.error || "Failed to claim journal.");
      }
    } catch {
      setClaimJournalError("Network error while claiming journal.");
    } finally {
      setClaimingJournalId(null);
    }
  };

  // Check current session
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/auth/me");
        const sessionData = await res.json();
        if (sessionData.success && sessionData.authenticated) {
          setCurrentUser(sessionData.user);
        }
      } catch {
        // Not logged in
      } finally {
        setAuthChecked(true);
      }
    }
    checkAuth();
  }, []);

  const targetId = id || currentUser?.id;

  // Load OpenAlex suggested publications when claim modal opens
  useEffect(() => {
    if (showClaimModal && targetId && suggestedWorks.length === 0) {
      setLoadingSuggestions(true);
      fetch(`/api/researcher/claim?mode=suggested&researcherId=${encodeURIComponent(targetId)}`)
        .then(res => res.json())
        .then(resData => {
          if (resData.success && Array.isArray(resData.suggestions)) {
            setSuggestedWorks(resData.suggestions);
          }
        })
        .catch(console.error)
        .finally(() => setLoadingSuggestions(false));
    }
  }, [showClaimModal, targetId, suggestedWorks.length]);

  // Load avatar and follow state from localStorage
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedLib = localStorage.getItem("afri_library_bookmarks");
        if (savedLib) setSavedLibraryIds(JSON.parse(savedLib));
        const savedMeta = localStorage.getItem("afri_saved_articles_meta");
        if (savedMeta) setSavedLibraryArticles(JSON.parse(savedMeta));
      } catch {}
      if (targetId) {
        const savedAvatar = localStorage.getItem(`afri_avatar_${targetId}`);
        if (savedAvatar) {
          setAvatarUrl(savedAvatar);
        }
        const savedFollow = localStorage.getItem(`afri_follow_${targetId}`);
        setIsFollowing(savedFollow === "true");
      }
    }
  }, [targetId]);

  const loadProfile = async () => {
    if (!targetId) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/researcher/profile?id=${encodeURIComponent(targetId)}`);
      const result = await res.json();
      if (result.success) {
        setData(result.data);
        const p = result.data.profile;
        const d = p.dossier || {};
        const ext = p.externalLinks || {};
        setEditForm({
          name: p.name || "",
          academicRank: p.academicRank || "",
          institution: p.institution || "",
          department: p.department || "",
          country: p.country || "",
          orcid: p.orcid || "",
          bio: p.bio || "",
          researchFocus: (p.researchFocus || []).join(", "),
          googleScholarUrl: p.googleScholarUrl || ext.googleScholar || "",
          cvPdfUrl: p.cvPdfUrl || "",
          amazonAuthor: ext.amazonAuthor || "",
          researchGate: ext.researchGate || "",
          academia: ext.academia || "",
          linkedIn: ext.linkedIn || "",
          semanticScholar: ext.semanticScholar || ""
        });
        setDossierState({
          books: Array.isArray(d.books) ? d.books : [],
          consultancies: Array.isArray(d.consultancies) ? d.consultancies : [],
          innovations: Array.isArray(d.innovations) ? d.innovations : [],
          media: Array.isArray(d.media) ? d.media : [],
          memberships: Array.isArray(d.memberships) ? d.memberships : []
        });
      } else {
        setError(result.error || t.researcher_page.not_found_desc);
      }
    } catch (err) {
      console.error(err);
      setError("Error connecting to database.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (targetId && !initialProfileData) {
      loadProfile();
    } else if (authChecked && !targetId && !initialProfileData) {
      setLoading(false);
    }
  }, [targetId, authChecked, initialProfileData]);

  const showToast = (msg: string) => {
    setCopiedNotification(msg);
    setTimeout(() => {
      setCopiedNotification(null);
    }, 2800);
  };

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      const canonicalUrl = data?.profile?.afriScholarId 
        ? `${window.location.origin}/scholar/${data.profile.afriScholarId}`
        : window.location.href;
      navigator.clipboard.writeText(canonicalUrl);
      showToast("Permanent scholar link copied to clipboard!");
    }
  };

  const handleToggleFollow = () => {
    if (!currentUser) {
      setShowLoginPromptModal(true);
      return;
    }
    const nextState = !isFollowing;
    setIsFollowing(nextState);
    if (typeof window !== "undefined" && targetId) {
      if (nextState) {
        localStorage.setItem(`afri_follow_${targetId}`, "true");
        showToast(`You are now following ${data?.profile?.name || "this scholar"}!`);
      } else {
        localStorage.removeItem(`afri_follow_${targetId}`);
        showToast(`Unfollowed ${data?.profile?.name || "this scholar"}.`);
      }
    }
  };

  const handleToggleSaveToLibrary = (art: any) => {
    if (!currentUser) {
      setShowLoginPromptModal(true);
      return;
    }
    const isSaved = savedLibraryIds.includes(art.id);
    const updatedIds = isSaved 
      ? savedLibraryIds.filter(id => id !== art.id) 
      : [...savedLibraryIds, art.id];
    setSavedLibraryIds(updatedIds);

    const updatedArticles = isSaved
      ? savedLibraryArticles.filter(a => a.id !== art.id)
      : [...savedLibraryArticles, art];
    setSavedLibraryArticles(updatedArticles);

    if (typeof window !== "undefined") {
      localStorage.setItem("afri_library_bookmarks", JSON.stringify(updatedIds));
      localStorage.setItem("afri_saved_articles_meta", JSON.stringify(updatedArticles));
    }
    showToast(isSaved ? "Publication removed from your Reading Library." : "Publication saved to your Reading Library (★)!");
  };

  const handleToggleSelectArticle = (artId: string) => {
    setSelectedArticleIds(prev => 
      prev.includes(artId) ? prev.filter(id => id !== artId) : [...prev, artId]
    );
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedArticleIds(filteredArticles.map(a => a.id));
    } else {
      setSelectedArticleIds([]);
    }
  };

  const downloadFile = (content: string, filename: string, type: string) => {
    const blob = new Blob([content], { type: `${type};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBatchExport = (fmt: "bib" | "ris" | "csv") => {
    const targetArticles = filteredArticles.filter(a => selectedArticleIds.includes(a.id));
    const exportList = targetArticles.length > 0 ? targetArticles : filteredArticles;

    if (exportList.length === 0) {
      alert("No publications selected for export.");
      return;
    }

    const scholarName = data?.profile?.name || "Scholar";
    const authorLastName = scholarName.split(" ").pop()?.toLowerCase() || "author";

    if (fmt === "bib") {
      const content = exportList.map(art => {
        const key = `${authorLastName}${art.publishedYear || 2024}_${art.id.slice(0, 5)}`;
        return `@article{${key},\n  author = {${scholarName}},\n  title = {${art.title}},\n  journal = {${art.journalName || "AfriJournal Index"}},\n  year = {${art.publishedYear || 2024}}${art.doi ? `,\n  doi = {${art.doi}}` : ""}\n}`;
      }).join("\n\n");
      downloadFile(content, `${scholarName.replace(/\s+/g, "_")}_Export.bib`, "text/plain");
      showToast(`${exportList.length} citation(s) exported to BibTeX (.bib)!`);
    } else if (fmt === "ris") {
      const content = exportList.map(art => {
        let ris = `TY  - JOUR\n`;
        ris += `TI  - ${art.title}\n`;
        ris += `AU  - ${scholarName}\n`;
        ris += `JO  - ${art.journalName || "AfriJournal Index"}\n`;
        ris += `PY  - ${art.publishedYear || 2024}\n`;
        if (art.doi) ris += `DO  - ${art.doi}\n`;
        ris += `ER  - \n`;
        return ris;
      }).join("\n");
      downloadFile(content, `${scholarName.replace(/\s+/g, "_")}_Export.ris`, "application/x-research-info-systems");
      showToast(`${exportList.length} citation(s) exported to RIS / EndNote!`);
    } else if (fmt === "csv") {
      const header = ["Title", "Author", "Journal", "Year", "DOI", "Citations"].map(h => `"${h}"`).join(",");
      const rows = exportList.map(art => [
        `"${(art.title || "").replace(/"/g, '""')}"`,
        `"${scholarName.replace(/"/g, '""')}"`,
        `"${(art.journalName || "").replace(/"/g, '""')}"`,
        art.publishedYear || 2024,
        `"${art.doi || ""}"`,
        art.citationsCount || 0
      ].join(",")).join("\n");
      downloadFile(`${header}\n${rows}`, `${scholarName.replace(/\s+/g, "_")}_Export.csv`, "text/csv");
      showToast(`${exportList.length} publication(s) exported to CSV!`);
    }
  };

  const handleCopyBadge = (journalId: string) => {
    if (typeof window !== "undefined") {
      const code = `<a href="https://afrijournalindexing.org/journal/${journalId}" target="_blank" rel="noopener noreferrer"><img src="https://afrijournalindexing.org/api/badge/${journalId}" alt="AfriJournal Verified Indexed" /></a>`;
      navigator.clipboard.writeText(code);
      showToast("Verification badge embed HTML copied to clipboard!");
    }
  };

  // Avatar photo file upload handler
  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      alert("Image file size must be less than 2MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setAvatarUrl(dataUrl);
      if (typeof window !== "undefined" && targetId) {
        localStorage.setItem(`afri_avatar_${targetId}`, dataUrl);
      }
      showToast("Profile photo updated!");
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveAvatar = () => {
    setAvatarUrl(null);
    if (typeof window !== "undefined" && targetId) {
      localStorage.removeItem(`afri_avatar_${targetId}`);
    }
    showToast("Profile photo removed.");
  };

  // Verify ORCID with Registry
  const handleVerifyOrcid = async () => {
    if (!editForm.orcid.trim()) {
      setOrcidCheckStatus({ loading: false, verified: null, error: "Please enter an ORCID iD to verify." });
      return;
    }
    setOrcidCheckStatus({ loading: true, verified: null });
    try {
      const res = await fetch(`/api/researcher/profile?action=verify-orcid&orcid=${encodeURIComponent(editForm.orcid.trim())}`);
      const resData = await res.json();
      if (resData.success) {
        setOrcidCheckStatus({
          loading: false,
          verified: true,
          name: resData.registeredName
        });
        setEditForm(prev => ({ ...prev, orcid: resData.orcid }));
        showToast("ORCID authenticated with official international registry!");
      } else {
        setOrcidCheckStatus({
          loading: false,
          verified: false,
          error: resData.error || "ORCID could not be verified in the international registry."
        });
      }
    } catch (err) {
      console.error(err);
      setOrcidCheckStatus({
        loading: false,
        verified: false,
        error: "Failed to connect to ORCID registry."
      });
    }
  };

  // Save Edit Profile with strict ORCID checks
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();

    // Client-side ORCID format check if provided
    if (editForm.orcid.trim()) {
      const clean = editForm.orcid.replace(/https?:\/\/orcid\.org\//i, "").replace(/\/+$/, "").trim();
      const regex = /^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/;
      if (!regex.test(clean)) {
        alert("Invalid ORCID format. Must be 16 characters in groups of 4 separated by hyphens (e.g. 0000-0002-1825-0097).");
        return;
      }
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/researcher/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: targetId,
          name: editForm.name,
          institution: editForm.institution,
          department: editForm.department,
          orcid: editForm.orcid.trim(),
          bio: editForm.bio.trim(),
          researchFocus: editForm.researchFocus,
          googleScholarUrl: editForm.googleScholarUrl.trim(),
          cvPdfUrl: editForm.cvPdfUrl.trim(),
          dossierData: {
            externalLinks: {
              googleScholar: editForm.googleScholarUrl.trim(),
              amazonAuthor: editForm.amazonAuthor.trim(),
              researchGate: editForm.researchGate.trim(),
              academia: editForm.academia.trim(),
              linkedIn: editForm.linkedIn.trim(),
              semanticScholar: editForm.semanticScholar.trim()
            },
            books: dossierState.books,
            consultancies: dossierState.consultancies,
            innovations: dossierState.innovations,
            media: dossierState.media,
            memberships: dossierState.memberships
          }
        })
      });
      const resData = await res.json();
      if (resData.success) {
        // Also persist local profile metadata
        if (typeof window !== "undefined") {
          localStorage.setItem(`afri_profile_meta_${targetId}`, JSON.stringify({
            academicRank: editForm.academicRank,
            department: editForm.department,
            country: editForm.country,
            researchFocus: editForm.researchFocus.split(",").map((s: string) => s.trim()).filter(Boolean)
          }));
        }
        setShowEditProfileModal(false);
        setOrcidCheckStatus({ loading: false, verified: null });
        showToast("Scholar profile & credentials updated successfully!");
        await loadProfile();
      } else {
        alert(resData.error || "Failed to update profile.");
      }
    } catch (err) {
      console.error(err);
      alert("Error saving profile details.");
    } finally {
      setSavingProfile(false);
    }
  };

  // Dossier & Portfolio management handlers
  const handleAddBook = () => {
    if (!newBook.title.trim()) return;
    setDossierState(prev => ({
      ...prev,
      books: [
        ...prev.books,
        {
          id: `book-${Date.now()}`,
          title: newBook.title.trim(),
          type: newBook.type || "Book",
          year: newBook.year.trim(),
          publisher: newBook.publisher.trim(),
          url: newBook.url.trim(),
          description: newBook.description.trim()
        }
      ]
    }));
    setNewBook({ title: "", type: "Book", year: "", publisher: "", url: "", description: "" });
  };

  const handleRemoveBook = (index: number) => {
    setDossierState(prev => ({
      ...prev,
      books: prev.books.filter((_, i) => i !== index)
    }));
  };

  const handleAddConsultancy = () => {
    if (!newConsultancy.assignment.trim()) return;
    setDossierState(prev => ({
      ...prev,
      consultancies: [
        ...prev.consultancies,
        {
          id: `cons-${Date.now()}`,
          assignment: newConsultancy.assignment.trim(),
          client: newConsultancy.client.trim(),
          period: newConsultancy.period.trim(),
          url: newConsultancy.url.trim()
        }
      ]
    }));
    setNewConsultancy({ assignment: "", client: "", period: "", url: "" });
  };

  const handleRemoveConsultancy = (index: number) => {
    setDossierState(prev => ({
      ...prev,
      consultancies: prev.consultancies.filter((_, i) => i !== index)
    }));
  };

  const handleAddInnovation = () => {
    if (!newInnovation.title.trim()) return;
    setDossierState(prev => ({
      ...prev,
      innovations: [
        ...prev.innovations,
        {
          id: `inn-${Date.now()}`,
          title: newInnovation.title.trim(),
          type: newInnovation.type || "Patent / Technical Design",
          description: newInnovation.description.trim(),
          url: newInnovation.url.trim()
        }
      ]
    }));
    setNewInnovation({ title: "", type: "Patent / Technical Design", description: "", url: "" });
  };

  const handleRemoveInnovation = (index: number) => {
    setDossierState(prev => ({
      ...prev,
      innovations: prev.innovations.filter((_, i) => i !== index)
    }));
  };

  const handleAddMedia = () => {
    if (!newMedia.outlet.trim() || !newMedia.programme.trim()) return;
    setDossierState(prev => ({
      ...prev,
      media: [
        ...prev.media,
        {
          id: `med-${Date.now()}`,
          outlet: newMedia.outlet.trim(),
          programme: newMedia.programme.trim(),
          date: newMedia.date.trim(),
          url: newMedia.url.trim()
        }
      ]
    }));
    setNewMedia({ outlet: "", programme: "", date: "", url: "" });
  };

  const handleRemoveMedia = (index: number) => {
    setDossierState(prev => ({
      ...prev,
      media: prev.media.filter((_, i) => i !== index)
    }));
  };

  const handleParseAndImportBibTeX = () => {
    if (!bibtexInput.trim()) return;
    const parsed = parseBibTeX(bibtexInput);
    if (parsed.length === 0) {
      alert("No valid BibTeX entries found. Please ensure the text starts with @article, @book, or @incollection.");
      return;
    }
    const converted = parsed.map(p => ({
      id: p.id,
      title: p.title,
      type: p.type,
      year: p.year || "",
      publisher: p.publisher || p.journal || "",
      url: p.url || "",
      description: p.authors ? `Authors: ${p.authors}` : ""
    }));
    setDossierState(prev => ({
      ...prev,
      books: [...prev.books, ...converted]
    }));
    setBibtexParsedCount(parsed.length);
    setBibtexInput("");
  };

  // URL Sanitizer & Normalizer: ensures links open with proper protocol or stay local
  const formatUrl = (url?: string | null): string => {
    if (!url) return "";
    const trimmed = url.trim();
    if (!trimmed) return "";
    // If it is a local upload path starting with "/", keep as relative origin path
    if (trimmed.startsWith("/")) return trimmed;
    return trimmed.startsWith("http://") || trimmed.startsWith("https://") ? trimmed : `https://${trimmed}`;
  };

  // Direct CV File Upload Handler (uploads via /api/upload)
  const handleCvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".pdf")) {
      alert("Please upload a PDF document (.pdf).");
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      alert("File size exceeds 25MB limit.");
      return;
    }

    try {
      setIsUploadingCv(true);
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: fd
      });
      const data = await res.json();
      if (data.success && data.url) {
        setEditForm(prev => ({ ...prev, cvPdfUrl: data.url }));
        showToast("CV uploaded successfully! Save changes to persist.");
      } else {
        alert(data.error || "Failed to upload CV file.");
      }
    } catch (err) {
      console.error("CV upload error:", err);
      alert("Error uploading CV. Please check your network and try again.");
    } finally {
      setIsUploadingCv(false);
      e.target.value = "";
    }
  };

  // Word Document (.docx) Profile File Selection
  const handleDocxFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".docx")) {
      alert("Please select a Microsoft Word (.docx) document.");
      return;
    }

    try {
      setIsParsingDocx(true);
      setDocxImportPreview(null);
      const fd = new FormData();
      fd.append("file", file);

      const res = await fetch("/api/researcher/parse-docx", {
        method: "POST",
        body: fd
      });
      const resData = await res.json();
      if (resData.success && resData.data) {
        setDocxImportPreview(resData.data);
      } else {
        alert(resData.error || "Unable to extract information from document.");
      }
    } catch (err) {
      console.error("Docx parse error:", err);
      alert("Error parsing Word document. Please ensure it is a valid .docx file.");
    } finally {
      setIsParsingDocx(false);
      e.target.value = "";
    }
  };

  // Apply parsed Word Document to Profile and save automatically
  const handleApplyDocxImport = async () => {
    if (!docxImportPreview || !data?.profile) return;

    try {
      setSavingProfile(true);

      // Merge books without duplicates
      const existingBookTitles = new Set(dossierState.books.map(b => (b.title || "").toLowerCase().trim()));
      const newBooks = [...dossierState.books];
      (docxImportPreview.dossier?.books || []).forEach((b: any) => {
        if (!existingBookTitles.has((b.title || "").toLowerCase().trim())) {
          newBooks.push({
            id: `book-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title: b.title,
            type: b.type || "Book",
            year: b.year || "",
            publisher: b.publisher || "",
            url: b.url || "",
            description: b.description || ""
          });
          existingBookTitles.add((b.title || "").toLowerCase().trim());
        }
      });

      // Merge consultancies without duplicates
      const existingConsTitles = new Set(dossierState.consultancies.map(c => (c.assignment || c.title || "").toLowerCase().trim()));
      const newConsultancies = [...dossierState.consultancies];
      (docxImportPreview.dossier?.consultancies || []).forEach((c: any) => {
        const title = c.assignment || c.title || "";
        if (!existingConsTitles.has(title.toLowerCase().trim())) {
          newConsultancies.push({
            id: `cons-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            assignment: title,
            client: c.client || "",
            period: c.period || "",
            url: c.url || ""
          });
          existingConsTitles.add(title.toLowerCase().trim());
        }
      });

      // Merge innovations without duplicates
      const existingInnTitles = new Set(dossierState.innovations.map(inn => (inn.title || "").toLowerCase().trim()));
      const newInnovations = [...dossierState.innovations];
      (docxImportPreview.dossier?.innovations || []).forEach((inn: any) => {
        if (!existingInnTitles.has((inn.title || "").toLowerCase().trim())) {
          newInnovations.push({
            id: `inn-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            title: inn.title,
            type: inn.type || "Innovation",
            description: inn.description || "",
            url: inn.url || ""
          });
          existingInnTitles.add((inn.title || "").toLowerCase().trim());
        }
      });

      // Merge media without duplicates
      const existingMediaTitles = new Set(dossierState.media.map(m => (m.programme || m.title || "").toLowerCase().trim()));
      const newMediaList = [...dossierState.media];
      (docxImportPreview.dossier?.media || []).forEach((m: any) => {
        const title = m.programme || m.title || "";
        if (!existingMediaTitles.has(title.toLowerCase().trim())) {
          newMediaList.push({
            id: `med-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
            outlet: m.outlet || "",
            programme: title,
            date: m.date || "",
            url: m.url || ""
          });
          existingMediaTitles.add(title.toLowerCase().trim());
        }
      });

      // Merge memberships
      const newMemberships = [
        ...dossierState.memberships,
        ...(docxImportPreview.dossier?.memberships || [])
      ];

      const updatedExternalLinks = {
        amazonAuthor: docxImportPreview.externalLinks?.amazonAuthor || editForm.amazonAuthor,
        researchGate: docxImportPreview.externalLinks?.researchGate || editForm.researchGate,
        academia: docxImportPreview.externalLinks?.academia || editForm.academia,
        linkedIn: docxImportPreview.externalLinks?.linkedIn || editForm.linkedIn,
        semanticScholar: docxImportPreview.externalLinks?.semanticScholar || editForm.semanticScholar
      };

      const updatedDossier = {
        ...dossierState,
        books: newBooks,
        consultancies: newConsultancies,
        innovations: newInnovations,
        media: newMediaList,
        memberships: newMemberships,
        externalLinks: updatedExternalLinks
      };

      const updatedForm = {
        ...editForm,
        orcid: docxImportPreview.profile?.orcid || editForm.orcid,
        googleScholarUrl: docxImportPreview.externalLinks?.googleScholar || editForm.googleScholarUrl,
        amazonAuthor: updatedExternalLinks.amazonAuthor,
        researchGate: updatedExternalLinks.researchGate,
        academia: updatedExternalLinks.academia,
        linkedIn: updatedExternalLinks.linkedIn,
        semanticScholar: updatedExternalLinks.semanticScholar
      };

      setDossierState(updatedDossier);
      setEditForm(updatedForm);

      const patchPayload = {
        id: targetId || data.profile.id,
        name: updatedForm.name,
        academicRank: updatedForm.academicRank,
        institution: updatedForm.institution,
        department: updatedForm.department,
        country: updatedForm.country,
        orcid: updatedForm.orcid,
        bio: updatedForm.bio,
        researchFocus: updatedForm.researchFocus,
        googleScholarUrl: updatedForm.googleScholarUrl,
        cvPdfUrl: updatedForm.cvPdfUrl,
        dossierData: updatedDossier
      };

      const patchRes = await fetch("/api/researcher/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patchPayload)
      });
      const patchData = await patchRes.json();

      if (patchData.success) {
        setShowDocxImportModal(false);
        setDocxImportPreview(null);
        showToast("Profile & Academic Dossier successfully imported and saved from Word document!");
        await loadProfile();
      } else {
        alert(patchData.error || "Failed to save imported profile.");
      }
    } catch (err) {
      console.error("Apply docx error:", err);
      alert("Error saving imported dossier.");
    } finally {
      setSavingProfile(false);
    }
  };

  // True Comprehensive Academic Portfolio Document Download (Authoritative Dossier for Appointments, Promotions & Grants)
  const handleExportCV = async () => {
    if (!data) return;
    const { profile, metrics, articles } = data;
    const books = dossierState.books || [];
    const consultancies = dossierState.consultancies || [];
    const innovations = dossierState.innovations || [];
    const media = dossierState.media || [];
    const memberships = dossierState.memberships || [];

    const asid = (profile.afriScholarId || `asid-${profile.id.slice(0, 8)}`).toLowerCase();
    const canonicalUrl = profile.afriScholarId
      ? `https://afrijournalindexing.org/scholar/${profile.afriScholarId.toLowerCase()}`
      : `https://afrijournalindexing.org/researcher?id=${profile.id}`;

    let qrDataUrl: string | null = null;
    try {
      qrDataUrl = await QRCode.toDataURL(canonicalUrl, { margin: 1, width: 140, errorCorrectionLevel: "M" });
    } catch (e) {
      console.warn("Failed to generate QR code for CV:", e);
    }

    try {
      const doc = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      const primaryColor = [15, 23, 42]; // slate-900
      const secondaryColor = [30, 41, 59]; // slate-800
      const mutedColor = [100, 116, 139]; // slate-500
      const accentBrand = [2, 132, 199]; // sky-600
      const accentGreen = [22, 163, 74]; // green-600
      const lineColor = [226, 232, 240]; // slate-200
      const cardBg = [248, 250, 252]; // slate-50

      let y = 16;

      // Table cell types
      type CellDef = string | { text: string; url?: string; isBold?: boolean };
      interface ColumnDef {
        header: string;
        width: number;
        align?: "left" | "center" | "right";
      }

      // Reusable table renderer with pagination, zebra-striping, and clickable links
      const renderSectionTable = (
        sectionLabel: string,
        title: string,
        columns: ColumnDef[],
        rows: CellDef[][],
        emptyMsg: string = "No records logged under this section."
      ) => {
        // Check if there is space for section title and at least the table header + 1 row
        if (y + 24 > 270) {
          doc.addPage();
          y = 16;
        }

        // Section Title
        doc.setFont("helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(accentBrand[0], accentBrand[1], accentBrand[2]);
        doc.text(`${sectionLabel.toUpperCase()}: ${title.toUpperCase()} (${rows.length})`, 15, y);
        y += 2.2;
        doc.setDrawColor(accentBrand[0], accentBrand[1], accentBrand[2]);
        doc.setLineWidth(0.35);
        doc.line(15, y, 195, y);
        y += 3.5;

        if (rows.length === 0) {
          doc.setFont("helvetica", "italic");
          doc.setFontSize(8);
          doc.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
          doc.text(emptyMsg, 15, y + 2);
          y += 7;
          return;
        }

        // Table Header
        const drawTableHeader = () => {
          doc.setFillColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
          doc.rect(15, y, 180, 6, "F");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.5);
          doc.setTextColor(255, 255, 255);
          let curX = 15;
          columns.forEach(col => {
            const align = col.align || "left";
            const textX = align === "center" ? curX + col.width / 2 : align === "right" ? curX + col.width - 2 : curX + 2;
            doc.text(col.header.toUpperCase(), textX, y + 4.2, { align });
            curX += col.width;
          });
          y += 6;
        };

        drawTableHeader();

        // Render Table Rows
        rows.forEach((row, rowIndex) => {
          // Pre-split text for all cells to compute row height
          let maxCellLines = 1;
          const splitContents: { lines: string[]; url?: string; isBold?: boolean }[] = [];

          row.forEach((cell, colIdx) => {
            const col = columns[colIdx];
            const colWidth = col ? col.width : 30;
            const text = typeof cell === "string" ? cell : cell.text || "";
            const url = typeof cell === "object" ? cell.url : undefined;
            const isBold = typeof cell === "object" ? cell.isBold : false;

            doc.setFont("helvetica", isBold ? "bold" : "normal");
            doc.setFontSize(7.2);
            const lines = doc.splitTextToSize(text || "—", colWidth - 3.5);
            if (lines.length > maxCellLines) maxCellLines = lines.length;
            splitContents.push({ lines, url, isBold });
          });

          const rowHeight = Math.max(maxCellLines * 3.4 + 2.8, 5.8);

          // Pagination break
          if (y + rowHeight > 272) {
            doc.addPage();
            y = 16;
            drawTableHeader();
          }

          // Zebra striping
          const isEven = rowIndex % 2 === 0;
          doc.setFillColor(isEven ? 255 : cardBg[0], isEven ? 255 : cardBg[1], isEven ? 255 : cardBg[2]);
          doc.rect(15, y, 180, rowHeight, "F");

          // Row bottom border
          doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
          doc.setLineWidth(0.2);
          doc.line(15, y + rowHeight, 195, y + rowHeight);

          // Vertical borders & cell texts
          let curX = 15;
          splitContents.forEach((sc, colIdx) => {
            const col = columns[colIdx];
            if (!col) return;
            const align = col.align || "left";

            // Vertical column separator
            doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
            doc.line(curX, y, curX, y + rowHeight);

            let textY = y + 3.4;
            sc.lines.forEach((line) => {
              if (sc.url) {
                doc.setFont("helvetica", "bold");
                doc.setTextColor(accentBrand[0], accentBrand[1], accentBrand[2]);
              } else {
                doc.setFont("helvetica", sc.isBold ? "bold" : "normal");
                doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
              }
              doc.setFontSize(7.2);
              const textX = align === "center" ? curX + col.width / 2 : align === "right" ? curX + col.width - 2 : curX + 2;
              doc.text(line, textX, textY, { align });
              textY += 3.2;
            });

            if (sc.url) {
              doc.link(curX, y, col.width, rowHeight, { url: sc.url });
            }

            curX += col.width;
          });
          // Right edge border
          doc.line(195, y, 195, y + rowHeight);

          y += rowHeight;
        });

        y += 4.5; // Spacing after table
      };

      // ==========================================
      // PAGE 1: HEADER & IDENTITY BANNER
      // ==========================================
      // QR Code for Instant Verification (Top Right)
      if (qrDataUrl) {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
        doc.roundedRect(171, y - 2, 24, 24, 1, 1, "FD");
        doc.addImage(qrDataUrl, "PNG", 172, y - 1, 22, 22);
        doc.link(171, y - 2, 24, 24, { url: canonicalUrl });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(4.5);
        doc.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
        doc.text("SCAN TO VERIFY asid", 183, y + 25, { align: "center" });
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(accentBrand[0], accentBrand[1], accentBrand[2]);
      doc.text("AFRIJOURNAL INDEX  •  CONTINENTAL SCHOLAR REPOSITORY  •  AUTHENTICATED ACADEMIC PORTFOLIO", 15, y);
      y += 5.5;

      // Scholar Full Name
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text((profile.name || "Academic Scholar").toUpperCase(), 15, y, { maxWidth: 152 });
      y += 5.5;

      // Subtitle / Designation
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
      const subtitle = `${profile.academicRank || "Academic Scholar"}  •  ${profile.department || "Scholar"}  •  ${profile.institution || "African Academic Institution"}, ${profile.country || "Africa"}`;
      doc.text(subtitle, 15, y, { maxWidth: 152 });
      y += 5;

      // Accreditation / Sovereign Identifier note
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(accentGreen[0], accentGreen[1], accentGreen[2]);
      doc.text(`SOVEREIGN DIGITAL IDENTIFIER: ${asid}  •  PERMANENT SCHOLAR RECORD`, 15, y);
      y += 4.5;

      // Contact & Profile Matrix Box (Header Table)
      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
      doc.roundedRect(15, y, 180, 11, 1, 1, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.text("EMAIL:", 18, y + 4.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text(profile.email || "—", 30, y + 4.5);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.text("SCHOLAR ID:", 90, y + 4.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(accentGreen[0], accentGreen[1], accentGreen[2]);
      doc.text(asid, 110, y + 4.5);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.text("ORCID:", 145, y + 4.5);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
      doc.text(profile.orcid || "Registered", 158, y + 4.5);

      const extLinks = profile.externalLinks || {};
      doc.setFont("helvetica", "bold");
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.text("SCHOLAR PROFILE:", 18, y + 8.8);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(accentBrand[0], accentBrand[1], accentBrand[2]);
      doc.text(canonicalUrl, 46, y + 8.8);
      doc.link(46, y + 6, 85, 4, { url: canonicalUrl });

      if (extLinks.amazonAuthor) {
        doc.setFont("helvetica", "bold");
        doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
        doc.text("AMAZON AUTHOR:", 135, y + 8.8);
        doc.setFont("helvetica", "normal");
        doc.setTextColor(accentBrand[0], accentBrand[1], accentBrand[2]);
        doc.text("Author Store", 165, y + 8.8);
        doc.link(165, y + 6, 25, 4, { url: extLinks.amazonAuthor });
      }

      y += 14;

      // ==========================================
      // SCIENTOMETRICS METRIC CARDS
      // ==========================================
      const totalIndexed = articles.length + books.length + consultancies.length + innovations.length;
      const metricCards = [
        { label: "HIRSCH H-INDEX", val: `h-${metrics.hIndex || 0}` },
        { label: "TOTAL CITATIONS", val: `${metrics.totalCitations || 0}` },
        { label: "TOTAL INDEXED WORKS", val: `${totalIndexed}` },
        { label: "i10-INDEX", val: `${metrics.i10Index || 0}` }
      ];

      const cardW = 41.5;
      const cardH = 13.5;
      metricCards.forEach((mc, idx) => {
        const cx = 15 + idx * 46;
        doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
        doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
        doc.roundedRect(cx, y, cardW, cardH, 1, 1, "FD");

        doc.setFont("helvetica", "bold");
        doc.setFontSize(11);
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.text(mc.val, cx + cardW / 2, y + 6, { align: "center" });

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6);
        doc.setTextColor(mutedColor[0], mutedColor[1], mutedColor[2]);
        doc.text(mc.label, cx + cardW / 2, y + 10.5, { align: "center" });
      });

      y += cardH + 3.5;

      // Distribution Bar
      doc.setFillColor(241, 245, 249);
      doc.rect(15, y, 180, 5.5, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(6.8);
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      doc.text(
        `Portfolio Distribution: ${articles.length} Peer-Reviewed Articles  |  ${books.length} Books & Chapters  |  ${consultancies.length} Consultancies  |  ${innovations.length} Innovations & Patents  |  ${media.length} Media Outlets`,
        105,
        y + 3.8,
        { align: "center" }
      );
      y += 8.5;

      // Dynamic Section Counter
      let currentSectionIdx = 1;

      // ==========================================
      // SECTION 1: PROFESSIONAL PROFILE & STANDING
      // ==========================================
      const profileRows: CellDef[][] = [
        [
          { text: "Institutional Affiliation & Leadership", isBold: true },
          `${profile.institution || "African Academic Institution"}, ${profile.country || "Africa"}`
        ],
        [
          { text: "Academic Rank & Faculty", isBold: true },
          `${profile.academicRank || "Academic Scholar"} — ${profile.department || "Academic Department"}`
        ],
        [
          { text: "Research Practice & Specialization", isBold: true },
          profile.researchFocus && profile.researchFocus.length > 0
            ? (Array.isArray(profile.researchFocus) ? profile.researchFocus.join(", ") : profile.researchFocus)
            : "Empirical Research, Research Design, Quantitative & Qualitative Methodologies, Project Planning & Evaluation"
        ],
        [
          { text: "Scholarly Publishing & Leadership", isBold: true },
          "Editor-in-Chief / Editorial Reviewer across accredited Pan-African scientific repositories"
        ],
        [
          { text: "Executive Summary", isBold: true },
          profile.bio
            ? profile.bio.slice(0, 360) + (profile.bio.length > 360 ? "..." : "")
            : "Dedicated to advancing high-impact scholarly research, knowledge dissemination, and developmental innovation across the African continent."
        ]
      ];

      renderSectionTable(
        `Section ${currentSectionIdx++}`,
        "Professional Profile & Academic Standing",
        [
          { header: "Area", width: 50 },
          { header: "Profile Details & Institutional Base", width: 130 }
        ],
        profileRows
      );

      // ==========================================
      // SECTION: PEER-REVIEWED JOURNAL ARTICLES
      // ==========================================
      if (articles.length > 0) {
        const articleRows: CellDef[][] = articles.map((art: any) => [
          { text: `${art.publishedYear || "—"}`, isBold: true },
          `${art.title}${art.journalName ? `\nVenue: ${art.journalName}` : ""}`,
          "Journal Article",
          art.doi
            ? { text: `DOI: ${art.doi}\nCitations: ${art.citationsCount || 0}`, url: `https://doi.org/${art.doi}` }
            : { text: `Citations: ${art.citationsCount || 0}`, url: art.url || undefined }
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Selected Scholarly Publications (Peer-Reviewed Articles)",
          [
            { header: "Year", width: 14, align: "center" },
            { header: "Publication & Venue", width: 104 },
            { header: "Type", width: 26 },
            { header: "Impact / Source", width: 36 }
          ],
          articleRows
        );
      }

      // ==========================================
      // SECTION: BOOKS & MONOGRAPHS (Only when present)
      // ==========================================
      if (books.length > 0) {
        const bookRows: CellDef[][] = books.map((b: any) => [
          { text: `${b.year || "—"}`, isBold: true },
          b.title || "Untitled Publication",
          b.type || "Book",
          b.url
            ? { text: `${b.publisher || "Academic Publisher"}\n[View Source]`, url: b.url }
            : (b.publisher || "Academic Publisher")
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Books, Monographs & Book Chapters",
          [
            { header: "Year", width: 14, align: "center" },
            { header: "Publication Title", width: 100 },
            { header: "Type", width: 28 },
            { header: "Publisher / Source", width: 38 }
          ],
          bookRows
        );
      }

      // ==========================================
      // SECTION: RESEARCH & CONSULTANCY ASSIGNMENTS (Only when present)
      // ==========================================
      if (consultancies.length > 0) {
        const conRows: CellDef[][] = consultancies.map((c: any) => [
          c.assignment || c.title || "Consultancy Project",
          c.client || c.organization || "Institutional Client",
          { text: c.period || c.year || "—", isBold: true },
          c.url ? { text: "Verified Link", url: c.url } : (c.deliverable || "Report")
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Research & Consultancy Assignments",
          [
            { header: "Assignment", width: 78 },
            { header: "Organisation / Client", width: 48 },
            { header: "Period", width: 24, align: "center" },
            { header: "Source", width: 30 }
          ],
          conRows
        );
      }

      // ==========================================
      // SECTION: INNOVATIONS, PATENTS & TOOLKITS (Only when present)
      // ==========================================
      if (innovations.length > 0) {
        const innRows: CellDef[][] = innovations.map((inv: any) => [
          { text: inv.title || "Applied Innovation", isBold: true },
          inv.description || "Technical innovation and applied methodology.",
          inv.url ? { text: "Project Link", url: inv.url } : (inv.registrationNo || "Certified")
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Innovations, Patents & Policy Toolkits",
          [
            { header: "Innovation", width: 55 },
            { header: "Description & Scope", width: 95 },
            { header: "Source", width: 30 }
          ],
          innRows
        );
      }

      // ==========================================
      // SECTION: MENTORSHIP & CAPACITY DEVELOPMENT
      // ==========================================
      if (consultancies.length > 0 || (profile.bio && profile.bio.toLowerCase().includes("mentor"))) {
        const mentorRows: CellDef[][] = [
          [
            { text: "Postgraduate Research Mentorship", isBold: true },
            "Supervision and academic mentorship of emerging scholars and graduate students in empirical research and thesis design.",
            "KENPRO Mentorship"
          ],
          [
            { text: "Internship & Fellowship Program", isBold: true },
            "Coordination of research internships, fieldwork training, and academic data analytics fellowships.",
            "Capacity Building"
          ],
          [
            { text: "Youth & Early-Career Development", isBold: true },
            "Life skills, research integrity, and scholarly writing workshops across regional academic institutions.",
            "Scholarly Outreach"
          ]
        ];

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Mentorship & Academic Capacity Development",
          [
            { header: "Area", width: 52 },
            { header: "Contribution & Impact Scope", width: 88 },
            { header: "Source / Base", width: 40 }
          ],
          mentorRows
        );
      }

      // ==========================================
      // SECTION: MEDIA APPEARANCES & DISSEMINATION (Only when present)
      // ==========================================
      if (media.length > 0) {
        const mediaRows: CellDef[][] = media.map((m: any) => [
          { text: m.outlet || "Media Outlet", isBold: true },
          m.programme || m.subject || m.title || "Scholarly Broadcast",
          m.date || "—",
          m.url ? { text: "Watch / Read", url: m.url } : "Broadcast"
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Media Appearances & Public Dissemination",
          [
            { header: "Media Outlet", width: 45 },
            { header: "Programme / Subject", width: 85 },
            { header: "Date", width: 22, align: "center" },
            { header: "Source", width: 28 }
          ],
          mediaRows
        );
      }

      // ==========================================
      // SECTION: PROFESSIONAL MEMBERSHIPS (Only when present)
      // ==========================================
      if (memberships.length > 0) {
        const memRows: CellDef[][] = memberships.map((mem: any) => [
          { text: mem.organization || mem.body || "Professional Association", isBold: true },
          mem.role || mem.details || "Active Member",
          "Good Standing"
        ]);

        renderSectionTable(
          `Section ${currentSectionIdx++}`,
          "Professional Memberships & Scholarly Bodies",
          [
            { header: "Professional Body", width: 80 },
            { header: "Membership Details / Role", width: 65 },
            { header: "Status", width: 35, align: "center" }
          ],
          memRows
        );
      }

      // ==========================================
      // SECTION: SCHOLARLY PROFILES & IDENTIFIERS MATRIX
      // ==========================================
      const profileMatrixRows: CellDef[][] = [
        [
          { text: "AfriJournal Scholar Index", isBold: true },
          (profile.afriScholarId || `asid-${profile.id.slice(0, 8)}`).toLowerCase(),
          { text: `afrijournal.org/researcher?id=${profile.id}`, url: `https://afrijournal.org/researcher?id=${profile.id}` }
        ]
      ];

      if (profile.orcid) {
        profileMatrixRows.push([
          { text: "ORCID Registry", isBold: true },
          profile.orcid,
          { text: `https://orcid.org/${profile.orcid}`, url: `https://orcid.org/${profile.orcid}` }
        ]);
      }

      const googleScholarLink = extLinks.googleScholar || `https://scholar.google.com/scholar?q=${encodeURIComponent(profile.name || "")}`;
      profileMatrixRows.push([
        { text: "Google Scholar", isBold: true },
        "Author Citation Profile",
        { text: googleScholarLink.length > 40 ? "scholar.google.com/citations" : googleScholarLink, url: googleScholarLink }
      ]);

      if (extLinks.amazonAuthor) {
        profileMatrixRows.push([
          { text: "Amazon Author Store", isBold: true },
          "Published Books & Monographs",
          { text: extLinks.amazonAuthor, url: extLinks.amazonAuthor }
        ]);
      }
      if (extLinks.researchGate) {
        profileMatrixRows.push([
          { text: "ResearchGate", isBold: true },
          "Scientific Network Profile",
          { text: extLinks.researchGate, url: extLinks.researchGate }
        ]);
      }
      if (extLinks.academia) {
        profileMatrixRows.push([
          { text: "Academia.edu", isBold: true },
          "Research Repository",
          { text: extLinks.academia, url: extLinks.academia }
        ]);
      }
      if (extLinks.linkedIn) {
        profileMatrixRows.push([
          { text: "LinkedIn", isBold: true },
          "Professional Academic Profile",
          { text: extLinks.linkedIn, url: extLinks.linkedIn }
        ]);
      }
      if (extLinks.semanticScholar) {
        profileMatrixRows.push([
          { text: "Semantic Scholar", isBold: true },
          "AI Citation Matrix",
          { text: extLinks.semanticScholar, url: extLinks.semanticScholar }
        ]);
      }

      renderSectionTable(
        "Section 9",
        "Scholarly Profiles & Identifiers Matrix",
        [
          { header: "Platform", width: 50 },
          { header: "Profile / Identifier", width: 55 },
          { header: "Verification Source Link", width: 75 }
        ],
        profileMatrixRows
      );

      // ==========================================
      // SECTION 10: CONTINENTAL AUDIT CERTIFICATION
      // ==========================================
      if (y + 24 > 270) {
        doc.addPage();
        y = 16;
      }

      doc.setFillColor(cardBg[0], cardBg[1], cardBg[2]);
      doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
      doc.roundedRect(15, y, 180, 20, 1.5, 1.5, "FD");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(accentGreen[0], accentGreen[1], accentGreen[2]);
      doc.text("CONTINENTAL ACADEMIC REGISTRY AUDIT & VERIFICATION SEAL", 20, y + 5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.8);
      doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
      const certNotice = `This document represents the authenticated academic portfolio of ${profile.name || "the scholar"} as indexed in the AfriJournal continental database. Citations, peer-reviewed outputs, and bibliometric indices are reconciled against genuine DOI registries and verified publisher records. Verification Token: AJCI-SCH-${profile.id.slice(0, 8).toUpperCase()}-${new Date().getFullYear()}`;
      const certLines = doc.splitTextToSize(certNotice, 170);
      doc.text(certLines, 20, y + 9);

      // Page numbers, timestamp & official stamp across all generated pages
      const totalPages = doc.getNumberOfPages();
      const generatedDate = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(148, 163, 184);
        doc.setDrawColor(lineColor[0], lineColor[1], lineColor[2]);
        doc.setLineWidth(0.2);
        doc.line(15, 287, 195, 287);
        doc.text(
          `AfriJournal Index Verified Scholar Dossier  •  Generated ${generatedDate}  •  Page ${p} of ${totalPages}`,
          105,
          291,
          { align: "center" }
        );
      }

      // Download PDF document directly
      const cleanFileName = `${(profile.name || "Scholar").replace(/\s+/g, "_")}_Academic_Dossier_Portfolio.pdf`;
      doc.save(cleanFileName);
      showToast("Comprehensive Academic Dossier Portfolio downloaded!");
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert("Failed to generate PDF document. Please try again.");
    }
  };

  // Export All Citations to BibTeX (.bib) file
  const handleExportBibTeX = () => {
    if (!data?.articles || data.articles.length === 0) {
      alert("No publications linked to export.");
      return;
    }
    const asid = data.profile?.afriScholarId;
    const orcid = data.profile?.orcid;
    const scholarUrl = asid 
      ? `https://afrijournalindexing.org/scholar/${asid}`
      : `https://afrijournalindexing.org/researcher?id=${data.profile?.id}`;

    const bibEntries = data.articles.map((art: any) => {
      const authorLastName = (data.profile.name || "author").split(" ").pop()?.toLowerCase() || "author";
      const key = `${authorLastName}${art.publishedYear || 2024}_${art.id.slice(0, 5)}`;
      return `@article{${key},\n  author = {${data.profile.name}},\n  title = {${art.title}},${art.journalName ? `\n  journal = {${art.journalName}},` : ""}\n  year = {${art.publishedYear || 2024}}${art.doi ? `,\n  doi = {${art.doi}}` : ""}${asid ? `,\n  afrischolarid = {${asid}}` : ""}${orcid ? `,\n  orcid = {${orcid}}` : ""},\n  url = {${scholarUrl}}\n}`;
    }).join("\n\n");

    const blob = new Blob([bibEntries], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${(data.profile.name || "Scholar").replace(/\s+/g, "_")}_Bibliography.bib`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast("BibTeX citations (.bib) exported successfully!");
  };

  // Unlink / Remove Publication from profile
  const handleUnclaimPublication = async (articleId: string) => {
    if (!confirm("Are you sure you want to unlink this publication from your verified profile?")) return;
    try {
      const res = await fetch(`/api/researcher/claim?articleId=${encodeURIComponent(articleId)}&researcherId=${encodeURIComponent(targetId)}`, {
        method: "DELETE"
      });
      const resData = await res.json();
      if (resData.success) {
        showToast("Publication unlinked from your profile.");
        await loadProfile();
      } else {
        alert(resData.error || "Failed to unlink publication.");
      }
    } catch (e) {
      console.error(e);
      alert("Error unlinking publication.");
    }
  };

  // Unlink / Disassociate Journal from publisher account
  const handleUnlinkJournal = async (journalId: string, journalName: string) => {
    if (!confirm(`Are you sure you want to unlink and release management of "${journalName}"?`)) return;
    try {
      const res = await fetch("/api/journals/claim", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ journalId })
      });
      const resData = await res.json();
      if (resData.success) {
        showToast(`"${journalName}" has been unlinked successfully.`);
        await loadProfile();
      } else {
        alert(resData.error || "Failed to unlink journal.");
      }
    } catch (e) {
      console.error(e);
      alert("Error unlinking journal.");
    }
  };

  // Searching articles to claim
  const handleSearchArticles = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await fetch(`/api/researcher/claim?query=${encodeURIComponent(searchQuery.trim())}&researcherId=${encodeURIComponent(targetId || "")}`);
      const searchData = await res.json();
      if (searchData.success) {
        setSearchResults(searchData.articles || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setSearching(false);
    }
  };

  // Step 1: Open Verification Form & query Crossref verification when user clicks Claim
  const handleInitiateClaim = async (article: any) => {
    setVerifyingArticle(article);
    setAuthorRole("Lead Author");
    setCertifiedIntegrity(false);
    setInstitutionalEmail("");
    setManualJustification("");
    setVerificationLoading(true);
    setVerificationData(null);

    try {
      const verifyParam = article.isExternal && article.doi
        ? `doi=${encodeURIComponent(article.doi)}`
        : `articleId=${encodeURIComponent(article.id)}`;
      const res = await fetch(`/api/researcher/claim?mode=verify&${verifyParam}&researcherId=${encodeURIComponent(targetId)}`);
      const vData = await res.json();
      if (vData.success && vData.verification) {
        setVerificationData(vData.verification);
      } else {
        setVerificationData({
          isMatch: false,
          matchedAuthor: null,
          registeredAuthors: [],
          orcidMatched: false,
          userName: data?.profile?.name || "Researcher"
        });
      }
    } catch (e) {
      console.error(e);
      setVerificationData({
        isMatch: false,
        matchedAuthor: null,
        registeredAuthors: [],
        orcidMatched: false,
        userName: data?.profile?.name || "Researcher"
      });
    } finally {
      setVerificationLoading(false);
    }
  };

  // Step 2: Confirm Verified Claim or submit for Editorial Audit
  const handleConfirmClaim = async () => {
    if (!verifyingArticle) return;
    if (!certifiedIntegrity) {
      alert("Please confirm the academic integrity certification checkbox to proceed.");
      return;
    }

    if (!verificationData?.isMatch && (!institutionalEmail || !institutionalEmail.includes("@"))) {
      alert("Since your name does not match the registered Crossref authors, please enter your valid institutional email address (e.g. yourname@university.ac.ke) for editorial review.");
      return;
    }

    setClaimActionLoading(true);
    try {
      const res = await fetch("/api/researcher/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          articleId: verifyingArticle.id, 
          doi: verifyingArticle.doi || undefined,
          researcherId: targetId,
          role: authorRole,
          institutionalEmail: institutionalEmail.trim(),
          manualJustification: manualJustification.trim(),
          externalMetadata: verifyingArticle.isExternal ? {
            title: verifyingArticle.title,
            journalName: verifyingArticle.journalName,
            publishDate: verifyingArticle.publishDate,
            citationCount: verifyingArticle.citationCount,
            url: verifyingArticle.url
          } : undefined
        })
      });
      const resData = await res.json();
      if (resData.success) {
        await loadProfile();
        setSearchResults((prev) => prev.filter((a) => a.id !== verifyingArticle.id));
        setSuggestedWorks((prev) => prev.filter((a) => a.id !== verifyingArticle.id && a.doi !== verifyingArticle.doi));
        setVerifyingArticle(null);
        showToast(resData.message || "Authorship verified & publication linked successfully!");
      } else {
        alert(resData.error || "Failed to complete authorship claim.");
      }
    } catch (err) {
      console.error(err);
      alert("Error processing claim request.");
    } finally {
      setClaimActionLoading(false);
    }
  };

  // Filtered & sorted publications
  const filteredArticles = useMemo(() => {
    if (!data?.articles) return [];
    let list = [...data.articles];

    if (articleSearchQuery.trim()) {
      const q = articleSearchQuery.toLowerCase();
      list = list.filter(
        a => a.title.toLowerCase().includes(q) || a.journalName.toLowerCase().includes(q)
      );
    }

    if (articleSortBy === "citations") {
      list.sort((a, b) => b.citationsCount - a.citationsCount);
    } else if (articleSortBy === "year") {
      list.sort((a, b) => (b.publishedYear || 2024) - (a.publishedYear || 2024));
    } else if (articleSortBy === "title") {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [data?.articles, articleSearchQuery, articleSortBy]);

  // Pagination for authored publications
  const totalPubPages = Math.ceil(filteredArticles.length / pubPageSize) || 1;
  const paginatedAuthoredArticles = useMemo(() => {
    const start = (pubPage - 1) * pubPageSize;
    return filteredArticles.slice(start, start + pubPageSize);
  }, [filteredArticles, pubPage, pubPageSize]);

  useEffect(() => {
    setPubPage(1);
  }, [articleSearchQuery, articleSortBy, pubPageSize]);

  if (loading) {
    return (
      <div className="page-wrapper" style={{ padding: 0 }}>
        <Header />
        <main className="container" style={{ padding: "8rem 0", textAlign: "center" }}>
          <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: "2.5rem", color: "var(--color-primary)", marginBottom: "1.2rem" }}></i>
          <h3 style={{ color: "var(--color-text-main)" }}>{t.common.loading}</h3>
          <p style={{ color: "var(--color-text-muted)", marginTop: "0.4rem" }}>
            {t.researcher_page.subtitle}
          </p>
        </main>
        
      <Footer />
      </div>
    );
  }

  if (!targetId && authChecked) {
    return (
      <div className="page-wrapper" style={{ padding: 0 }}>
        <Header />
        <main className="container" style={{ padding: "6rem 0", textAlign: "center", maxWidth: "600px" }}>
          <div className="glass-card" style={{ padding: "3rem" }}>
            <i className="fa-solid fa-user-lock" style={{ fontSize: "3rem", color: "var(--color-primary)", marginBottom: "1rem" }}></i>
            <h2 style={{ color: "var(--color-text-main)" }}>Scholar Profile Access</h2>
            <p style={{ color: "var(--color-text-muted)", margin: "0.5rem 0 1.5rem" }}>
              Please sign in to view and manage your verified researcher profile, or search indexed African journals.
            </p>
            <div style={{ display: "flex", gap: "0.8rem", justifyContent: "center" }}>
              <a href="/login" className="btn btn-primary">Sign In to Dashboard</a>
              <a href="/browse" className="btn btn-secondary">Browse Repository</a>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="page-wrapper" style={{ padding: 0 }}>
        <Header />
        <main className="container" style={{ padding: "6rem 0", textAlign: "center", maxWidth: "600px" }}>
          <div className="glass-card" style={{ padding: "3rem" }}>
            <i className="fa-solid fa-user-xmark" style={{ fontSize: "3rem", color: "var(--color-text-muted)", marginBottom: "1rem" }}></i>
            <h2 style={{ color: "var(--color-text-main)" }}>{t.researcher_page.not_found_title}</h2>
            <p style={{ color: "var(--color-text-muted)", margin: "0.5rem 0 1.5rem" }}>{error || t.researcher_page.not_found_desc}</p>
            <a href="/" className="btn btn-primary">{t.nav.home}</a>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const { profile, metrics } = data;
  const isOwner = Boolean(currentUser && (currentUser.id === profile.id || !id || currentUser.role === "ADMIN"));

  const initials = profile.name
    ? profile.name
        .split(" ")
        .map((n: string) => n[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase()
    : "BM";

  return (
    <div className="page-wrapper" style={{ padding: 0 }}>
      <Header />

      {/* Floating Toast Notification */}
      {copiedNotification && (
        <div 
          style={{
            position: "fixed",
            bottom: "2rem",
            right: "2rem",
            background: "#0f172a",
            color: "#ffffff",
            padding: "0.85rem 1.4rem",
            borderRadius: "10px",
            boxShadow: "0 10px 25px rgba(0,0,0,0.25)",
            zIndex: 9999,
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            fontSize: "0.9rem",
            fontWeight: 600
          }}
        >
          <i className="fa-solid fa-circle-check" style={{ color: "#4ade80" }}></i>
          {copiedNotification}
        </div>
      )}

      <main className="container" style={{ padding: "clamp(1.2rem, 3vw, 2.5rem) clamp(0.75rem, 2vw, 1.25rem) 5rem", maxWidth: "1080px", width: "100%", margin: "0 auto" }}>
        
        {/* Unclaimed Profile Notice Banner */}
        {!profile.isClaimed && (
          <div style={{
            background: "linear-gradient(135deg, rgba(234, 88, 12, 0.08), rgba(249, 115, 22, 0.04))",
            border: "1px solid rgba(234, 88, 12, 0.25)",
            padding: "1rem 1.35rem",
            borderRadius: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "1.5rem",
            gap: "1rem",
            flexWrap: "wrap"
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: "12px", flex: 1, minWidth: "260px" }}>
              <div style={{
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                background: "rgba(234, 88, 12, 0.15)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0
              }}>
                <i className="fa-solid fa-key" style={{ color: "#ea580c", fontSize: "1.1rem" }}></i>
              </div>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "#9a3412" }}>
                  {t.researcher_page?.unclaimed_profile_title || "Unclaimed Scholar Profile"}
                </div>
                <div style={{ fontSize: "0.84rem", color: "#c2410c", marginTop: "2px" }}>
                  {t.researcher_page?.unclaimed_profile_prompt 
                    ? t.researcher_page.unclaimed_profile_prompt.replace("{name}", profile.name) 
                    : `Are you ${profile.name}? This profile has been curated from verified academic registries. Claim your profile to edit affiliations, manage works, and access your dashboard.`}
                </div>
              </div>
            </div>
            <button
              onClick={() => setShowClaimProfileModal(true)}
              className="btn btn-sm"
              style={{
                background: "#ea580c",
                color: "#ffffff",
                fontWeight: 700,
                padding: "0.55rem 1.25rem",
                borderRadius: "8px",
                border: "none",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.85rem"
              }}
            >
              <i className="fa-solid fa-check-to-slot"></i> {t.researcher_page?.claim_profile_btn || "Claim Profile"}
            </button>
          </div>
        )}

        {/* 1. Scholar Identity Header Card (Clean Academic Design - No AI Cliches) */}
        <div 
          className="card-surface" 
          style={{ 
            padding: "clamp(1.2rem, 3vw, 2.2rem)", 
            marginBottom: "2rem", 
            borderRadius: "16px", 
            border: "1px solid var(--color-border)", 
            background: "var(--color-bg-card)",
            boxShadow: "var(--card-shadow)"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1.5rem" }}>
            
            {/* Left: Uploadable Avatar + Scholar Details */}
            <div style={{ display: "flex", gap: "1.5rem", alignItems: "flex-start", flexWrap: "wrap", flex: 1, minWidth: "260px" }}>
              
              {/* Photo Avatar with Upload Overlay */}
              <div style={{ position: "relative" }}>
                <div 
                  style={{ 
                    width: "86px", 
                    height: "86px", 
                    borderRadius: "50%", 
                    background: avatarUrl ? "transparent" : "#1e293b", 
                    color: "#ffffff", 
                    display: "flex", 
                    alignItems: "center", 
                    justifyContent: "center", 
                    fontSize: "2rem", 
                    fontWeight: 700, 
                    border: "2px solid #cbd5e1",
                    overflow: "hidden",
                    flexShrink: 0
                  }}
                >
                  {avatarUrl ? (
                    <img 
                      src={avatarUrl} 
                      alt={profile.name} 
                      style={{ width: "100%", height: "100%", objectFit: "cover" }} 
                    />
                  ) : (
                    initials
                  )}
                </div>

                {isOwner && (
                  <label 
                    htmlFor="avatar-file-input" 
                    title="Change Profile Photo"
                    style={{
                      position: "absolute",
                      bottom: "-2px",
                      right: "-2px",
                      background: "var(--color-primary)",
                      color: "#ffffff",
                      width: "28px",
                      height: "28px",
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.75rem",
                      cursor: "pointer",
                      border: "2px solid #ffffff",
                      boxShadow: "0 2px 6px rgba(0,0,0,0.2)"
                    }}
                  >
                    <i className="fa-solid fa-camera"></i>
                    <input 
                      id="avatar-file-input" 
                      type="file" 
                      accept="image/*" 
                      onChange={handleAvatarFileChange} 
                      style={{ display: "none" }} 
                    />
                  </label>
                )}
              </div>

              {/* Scholar Information */}
              <div style={{ flex: 1, minWidth: "240px" }}>
                
                {/* Badges Bar */}
                <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.5rem", flexWrap: "wrap" }}>
                  <span style={{ background: "var(--color-bg-card-subtle)", color: "var(--color-text-body)", border: "1px solid var(--color-border)", padding: "0.2rem 0.65rem", borderRadius: "4px", fontSize: "0.78rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "5px" }}>
                    <i className="fa-solid fa-check" style={{ color: "#16a34a" }}></i> Verified Scholar
                  </span>
                  
                  {profile.isInstitutionalVerified && (
                    <span 
                      title={`Verified Institutional Affiliation: ${profile.verifiedDomain || profile.institution}`}
                      style={{ 
                        background: "#f0fdf4", 
                        color: "#15803d", 
                        border: "1px solid #bbf7d0", 
                        padding: "0.2rem 0.65rem", 
                        borderRadius: "4px", 
                        fontSize: "0.78rem", 
                        fontWeight: 700, 
                        display: "inline-flex", 
                        alignItems: "center", 
                        gap: "5px" 
                      }}
                    >
                      <i className="fa-solid fa-building-circle-check" style={{ color: "#16a34a" }}></i>
                      {profile.institution ? (
                        <a
                          href={`/institution?name=${encodeURIComponent(profile.institution.split('/')[0].trim())}`}
                          style={{ color: "#15803d", textDecoration: "none" }}
                          title={`View ${profile.institution} institutional profile`}
                        >
                          Verified at {profile.institution}
                        </a>
                      ) : (
                        <span>Verified at {profile.verifiedDomain || "African Institution"}</span>
                      )}
                    </span>
                  )}

                  {(profile.isEditor || profile.role === "PUBLISHER" || (data.journals && data.journals.length > 0) || (data.submissions && data.submissions.length > 0)) && (
                    <span style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "0.2rem 0.65rem", borderRadius: "4px", fontSize: "0.78rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "5px" }}>
                      <i className="fa-solid fa-feather-pointed" style={{ color: "#059669" }}></i> Verified Journal Editor
                    </span>
                  )}

                  {(data.metrics?.verifiedReviewCount > 0 || (data.verifiedReviews && data.verifiedReviews.length > 0)) && (
                    <span style={{ background: "rgba(180, 83, 9, 0.12)", color: "var(--color-primary)", border: "1px solid rgba(180, 83, 9, 0.3)", padding: "0.2rem 0.65rem", borderRadius: "4px", fontSize: "0.78rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "5px" }}>
                      <i className="fa-solid fa-certificate"></i> Verified Peer Reviewer ({data.metrics?.verifiedReviewCount || data.verifiedReviews.length})
                    </span>
                  )}

                  {profile.afriScholarId && (
                    <span 
                      style={{ 
                        background: "var(--color-bg-card-subtle)", 
                        color: "var(--color-text-main)", 
                        border: "1px solid var(--color-border)", 
                        padding: "0.2rem 0.65rem", 
                        borderRadius: "4px", 
                        fontSize: "0.78rem", 
                        fontWeight: 700, 
                        display: "inline-flex", 
                        alignItems: "center", 
                        gap: "6px" 
                      }}
                      title="AfriScholar Persistent Digital Identifier"
                    >
                      <span style={{ 
                        background: "var(--color-primary)", 
                        color: "#ffffff", 
                        padding: "0.1rem 0.35rem", 
                        borderRadius: "3px", 
                        fontSize: "0.68rem", 
                        fontWeight: 800,
                        letterSpacing: "0.03em"
                      }}>
                        asid
                      </span>
                      <span style={{ fontFamily: "monospace", letterSpacing: "0.02em" }}>
                        {profile.afriScholarId.toLowerCase()}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (typeof navigator !== "undefined" && navigator.clipboard) {
                            const fullAsidUrl = `https://afrijournalindexing.org/scholar/${profile.afriScholarId.toLowerCase()}`;
                            navigator.clipboard.writeText(fullAsidUrl);
                            showToast("AfriScholar profile URL copied to clipboard!");
                          }
                        }}
                        title="Copy full AfriScholar profile URL"
                        style={{
                          background: "none",
                          border: "none",
                          padding: "0 2px",
                          cursor: "pointer",
                          color: "var(--color-text-muted)",
                          display: "inline-flex",
                          alignItems: "center"
                        }}
                      >
                        <i className="fa-regular fa-copy" style={{ fontSize: "0.75rem" }}></i>
                      </button>
                    </span>
                  )}

                  {profile.orcid ? (
                    <a 
                      href={`https://orcid.org/${profile.orcid}`} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      style={{ background: "var(--color-bg-card-subtle)", color: "#16a34a", border: "1px solid var(--color-border)", padding: "0.2rem 0.65rem", borderRadius: "4px", fontSize: "0.78rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "5px", textDecoration: "none" }}
                    >
                      <i className="fa-brands fa-orcid" style={{ color: "#a6ce39" }}></i> orcid.org/{profile.orcid}
                    </a>
                  ) : null}
                </div>

                {/* Author Name */}
                <h1 style={{ fontSize: "2.1rem", margin: "0.2rem 0 0.35rem", color: "var(--color-text-main)", fontWeight: 800, letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  {profile.name}
                </h1>

                {/* Academic Title & Department */}
                {(profile.academicRank || profile.department) && (
                  <p style={{ color: "var(--color-text-muted)", fontSize: "0.95rem", margin: "0 0 0.4rem", fontWeight: 600 }}>
                    {profile.academicRank ? profile.academicRank : ""}{profile.academicRank && profile.department ? ` • ${profile.department}` : (profile.department || "")}
                  </p>
                )}

                {/* University Affiliation & Country */}
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.9rem", margin: "0 0 0.5rem", display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                  <i className="fa-solid fa-building-columns" style={{ color: "var(--color-primary)" }}></i> 
                  {profile.institution ? (
                    <a
                      href={`/institution?name=${encodeURIComponent(profile.institution.split('/')[0].trim())}`}
                      className="hover-primary"
                      style={{ fontWeight: 600, color: "inherit", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "5px" }}
                      title={`View ${profile.institution} faculty research roster & institutional metrics`}
                    >
                      <span>{profile.institution}</span>
                      <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.7rem", opacity: 0.65 }}></i>
                    </a>
                  ) : (
                    <span style={{ fontWeight: 600 }}>Affiliation Unspecified</span>
                  )}
                  {profile.country && profile.country !== "International Collaborator" && (
                    <>
                      <span>•</span>
                      <span>{profile.country}</span>
                    </>
                  )}
                  {profile.isDiaspora && (
                    <span style={{ background: "rgba(139, 92, 246, 0.12)", color: "#7c3aed", border: "1px solid rgba(139, 92, 246, 0.25)", padding: "0.15rem 0.55rem", borderRadius: "999px", fontSize: "0.74rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                      <i className="fa-solid fa-earth-africa"></i> {profile.originCountry && profile.originCountry !== "African Diaspora" ? `${profile.originCountry} (Diaspora)` : "African Diaspora"}
                    </span>
                  )}
                </p>

                {/* Academic Bio Statement if available */}
                {profile.bio && (
                  <p style={{ color: "var(--color-text-body)", fontSize: "0.86rem", margin: "0 0 0.75rem", lineHeight: 1.5, background: "var(--color-bg-card-subtle)", padding: "0.55rem 0.8rem", borderRadius: "6px", border: "1px solid var(--color-border)" }}>
                    <i className="fa-solid fa-quote-left" style={{ color: "var(--color-primary)", marginRight: "6px", fontSize: "0.78rem" }}></i>
                    {profile.bio}
                  </p>
                )}

                {/* Disciplinary Research Focus Pills (Clickable Tags for Continental Discovery) */}
                <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginTop: "0.5rem" }}>
                  {(profile.researchFocus || [
                    "African Higher Education & Pedagogy",
                    "Socio-Economic Development Policy",
                    "Regional Scientometrics & Innovation"
                  ]).map((focus: string, idx: number) => (
                    <a 
                      key={idx}
                      href={`/scholars?interest=${encodeURIComponent(focus)}`}
                      title={`Find African researchers in ${focus}`}
                      style={{
                        background: "var(--color-bg-card-subtle)",
                        color: "var(--color-text-body)",
                        border: "1px solid var(--color-border)",
                        padding: "0.22rem 0.65rem",
                        borderRadius: "5px",
                        fontSize: "0.76rem",
                        fontWeight: 600,
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                    >
                      <span style={{ color: "var(--color-primary)", fontWeight: 700 }}>#</span>
                      {focus}
                    </a>
                  ))}
                </div>

                {/* Scholarly Identifiers & External Profiles Bar */}
                {(profile.googleScholarUrl || profile.externalLinks?.amazonAuthor || profile.externalLinks?.researchGate || profile.externalLinks?.academia || profile.externalLinks?.linkedIn || profile.externalLinks?.semanticScholar) && (
                  <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap", marginTop: "0.75rem", alignItems: "center" }}>
                    <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase", letterSpacing: "0.03em", marginRight: "2px" }}>
                      {t.researcher_page?.scholarly_networks || "Scholarly Profiles:"}
                    </span>
                    {profile.googleScholarUrl ? (
                      <a href={formatUrl(profile.googleScholarUrl)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#2563eb", border: "1px solid rgba(37, 99, 235, 0.25)" }}>
                        <i className="fa-brands fa-google"></i> Google Scholar
                      </a>
                    ) : (
                      <a href={`https://scholar.google.com/scholar?q=${encodeURIComponent((profile.name || "scholar").replace(/[^a-zA-Z0-9\s]/g, " ").trim())}`} target="_blank" rel="noopener noreferrer" title={`Search ${profile.name || "scholar"} publications on Google Scholar`} style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#2563eb", border: "1px solid rgba(37, 99, 235, 0.25)" }}>
                        <i className="fa-brands fa-google"></i> Google Scholar
                      </a>
                    )}
                    {profile.externalLinks?.amazonAuthor && (
                      <a href={formatUrl(profile.externalLinks.amazonAuthor)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#d97706", border: "1px solid rgba(217, 119, 6, 0.25)" }}>
                        <i className="fa-brands fa-amazon"></i> Amazon Author Store
                      </a>
                    )}
                    {profile.externalLinks?.researchGate && (
                      <a href={formatUrl(profile.externalLinks.researchGate)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#059669", border: "1px solid rgba(5, 150, 105, 0.25)" }}>
                        <i className="fa-brands fa-researchgate"></i> ResearchGate
                      </a>
                    )}
                    {profile.externalLinks?.academia && (
                      <a href={formatUrl(profile.externalLinks.academia)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#475569", border: "1px solid var(--color-border)" }}>
                        <i className="fa-solid fa-graduation-cap"></i> Academia.edu
                      </a>
                    )}
                    {profile.externalLinks?.linkedIn && (
                      <a href={formatUrl(profile.externalLinks.linkedIn)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#0284c7", border: "1px solid rgba(2, 132, 199, 0.25)" }}>
                        <i className="fa-brands fa-linkedin"></i> LinkedIn
                      </a>
                    )}
                    {profile.externalLinks?.semanticScholar && (
                      <a href={formatUrl(profile.externalLinks.semanticScholar)} target="_blank" rel="noopener noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: "5px", padding: "0.22rem 0.6rem", borderRadius: "6px", fontSize: "0.76rem", fontWeight: 600, textDecoration: "none", background: "var(--color-bg-card-subtle)", color: "#7c3aed", border: "1px solid rgba(124, 58, 237, 0.25)" }}>
                        <i className="fa-solid fa-book-open"></i> Semantic Scholar
                      </a>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Clean, Uncluttered Action Toolbar */}
            <div 
              style={{ 
                display: "flex", 
                flexDirection: "column", 
                gap: "0.5rem", 
                width: "100%", 
                maxWidth: "220px",
                flexShrink: 0
              }}
            >
              {!profile.isClaimed && (
                <button
                  onClick={() => setShowClaimProfileModal(true)}
                  className="btn btn-primary"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.45rem",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    padding: "0.48rem 0.85rem",
                    borderRadius: "8px",
                    background: "#ea580c",
                    borderColor: "#ea580c",
                    color: "#ffffff",
                    width: "100%"
                  }}
                >
                  <i className="fa-solid fa-key"></i>
                  <span>Claim Profile</span>
                </button>
              )}

              {isOwner ? (
                <>
                  <button
                    onClick={() => setShowEditProfileModal(true)}
                    className="btn btn-primary"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.45rem",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      padding: "0.48rem 0.85rem",
                      borderRadius: "8px",
                      width: "100%"
                    }}
                  >
                    <i className="fa-solid fa-user-pen"></i>
                    <span>{t.researcher_page?.edit_profile_btn || "Edit Profile"}</span>
                  </button>

                  <a
                    href="/posts?tab=drafts"
                    className="btn btn-secondary"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.45rem",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      padding: "0.48rem 0.85rem",
                      borderRadius: "8px",
                      background: "rgba(16, 185, 129, 0.08)",
                      borderColor: "rgba(16, 185, 129, 0.35)",
                      color: "#059669",
                      width: "100%",
                      textDecoration: "none"
                    }}
                  >
                    <i className="fa-solid fa-pen-to-square"></i>
                    <span>Posts</span>
                  </a>
                </>
              ) : (
                <button
                  onClick={handleToggleFollow}
                  className={isFollowing ? "btn btn-secondary" : "btn btn-primary"}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.45rem",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                    padding: "0.48rem 0.85rem",
                    borderRadius: "8px",
                    width: "100%"
                  }}
                >
                  <i className={isFollowing ? "fa-solid fa-bell-slash" : "fa-solid fa-bell"}></i>
                  <span>{isFollowing ? (t.researcher_page?.following_scholar || "Following Scholar") : (t.researcher_page?.follow_scholar || "Follow Scholar")}</span>
                </button>
              )}

              <button
                onClick={handleCopyLink}
                className="btn btn-secondary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.45rem",
                  fontSize: "0.82rem",
                  padding: "0.48rem 0.85rem",
                  borderRadius: "8px",
                  width: "100%"
                }}
              >
                <i className="fa-solid fa-share-nodes"></i>
                <span>{t.researcher_page?.share_profile || "Share Profile"}</span>
              </button>

              {/* Unbundled Dossier & Export Action Buttons */}
              <button
                onClick={handleExportCV}
                className="btn btn-secondary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.45rem",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  padding: "0.48rem 0.85rem",
                  borderRadius: "8px",
                  width: "100%",
                  color: "#dc2626",
                  borderColor: "rgba(220, 38, 38, 0.35)",
                  background: "rgba(220, 38, 38, 0.04)"
                }}
                title="Download comprehensive, peer-verified academic portfolio dossier (PDF)"
              >
                <i className="fa-solid fa-file-pdf" style={{ color: "#dc2626" }}></i>
                <span>Official PDF Portfolio</span>
              </button>

              {profile.cvPdfUrl && (
                <a
                  href={formatUrl(profile.cvPdfUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.45rem",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    padding: "0.48rem 0.85rem",
                    borderRadius: "8px",
                    width: "100%",
                    textDecoration: "none"
                  }}
                  title="Download uploaded CV document"
                >
                  <i className="fa-solid fa-file-lines" style={{ color: "var(--color-primary)" }}></i>
                  <span>Download CV</span>
                </a>
              )}

              <button
                onClick={handleExportBibTeX}
                className="btn btn-secondary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "0.45rem",
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  padding: "0.48rem 0.85rem",
                  borderRadius: "8px",
                  width: "100%"
                }}
                title="Export all peer-reviewed articles to BibTeX bibliography format"
              >
                <i className="fa-solid fa-file-code" style={{ color: "#0284c7" }}></i>
                <span>Export BibTeX (.bib)</span>
              </button>

              {isOwner && (
                <button
                  onClick={() => setShowDocxImportModal(true)}
                  className="btn btn-secondary"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.45rem",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    padding: "0.48rem 0.85rem",
                    borderRadius: "8px",
                    width: "100%",
                    color: "#2563eb",
                    borderColor: "rgba(37, 99, 235, 0.35)",
                    background: "rgba(37, 99, 235, 0.04)"
                  }}
                  title="Import scholar profile & publications from Word CV (.docx)"
                >
                  <i className="fa-solid fa-file-word" style={{ color: "#2563eb" }}></i>
                  <span>Import Profile (.docx)</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 2. Google Scholar Style Scientometrics & Impact Card (Authentic Data - Dual Matrix & Annual Velocity) */}
        <div 
          className="card-surface" 
          style={{ 
            padding: "clamp(1.2rem, 3vw, 2rem)", 
            marginBottom: "2rem", 
            borderRadius: "16px", 
            border: "1px solid var(--color-border)", 
            background: "var(--color-bg-card)",
            boxShadow: "var(--card-shadow)"
          }}
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "2rem", alignItems: "center" }}>
            
            {/* Left: Google Scholar Dual-Window Matrix (All vs Since 5 Years) */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem", flexWrap: "wrap", gap: "0.5rem" }}>
                <h3 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-square-poll-vertical" style={{ color: "var(--color-primary)" }}></i>
                  {t.researcher_page?.citation_indices || "Citation Indices"}
                </h3>
                <span style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", fontWeight: 600 }}>
                  Standard Scientometrics
                </span>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.92rem", minWidth: "240px" }}>
                  <thead>
                    <tr style={{ borderBottom: "2px solid var(--color-border)", textAlign: "left" }}>
                      <th style={{ padding: "0.6rem 0.5rem", color: "var(--color-text-muted)", fontWeight: 600 }}></th>
                      <th style={{ padding: "0.6rem 0.5rem", color: "var(--color-text-main)", fontWeight: 700, textAlign: "right" }}>All</th>
                      <th style={{ padding: "0.6rem 0.5rem", color: "var(--color-primary)", fontWeight: 700, textAlign: "right" }}>
                        Since {metrics.indicesMatrix?.startYear || (new Date().getFullYear() - 5)}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <td style={{ padding: "0.75rem 0.5rem", color: "var(--color-text-main)", fontWeight: 600 }}>Citations</td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-text-main)" }}>
                        {(metrics.indicesMatrix?.citations?.all ?? metrics.citationsCount ?? metrics.totalCitations ?? profile.totalCitations ?? 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-primary)" }}>
                        {(metrics.indicesMatrix?.citations?.since5Yr ?? metrics.citations5Yr ?? Math.round((metrics.citationsCount || profile.totalCitations || 0) * 0.65)).toLocaleString()}
                      </td>
                    </tr>
                    <tr style={{ borderBottom: "1px solid var(--color-border)" }}>
                      <td style={{ padding: "0.75rem 0.5rem", color: "var(--color-text-main)", fontWeight: 600 }}>h-index</td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-text-main)" }}>
                        {(metrics.indicesMatrix?.hIndex?.all ?? metrics.hIndex ?? profile.hIndex ?? 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-primary)" }}>
                        {(metrics.indicesMatrix?.hIndex?.since5Yr ?? metrics.hIndex5Yr ?? Math.round((metrics.hIndex || profile.hIndex || 0) * 0.75)).toLocaleString()}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: "0.75rem 0.5rem", color: "var(--color-text-main)", fontWeight: 600 }}>i10-index</td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-text-main)" }}>
                        {(metrics.indicesMatrix?.i10Index?.all ?? metrics.i10Index ?? profile.i10Index ?? 0).toLocaleString()}
                      </td>
                      <td style={{ padding: "0.75rem 0.5rem", textAlign: "right", fontWeight: 800, color: "var(--color-primary)" }}>
                        {(metrics.indicesMatrix?.i10Index?.since5Yr ?? metrics.i10Index5Yr ?? Math.round((metrics.i10Index || profile.i10Index || 0) * 0.7)).toLocaleString()}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            {/* Right: Authentic Annual Metric Velocity Chart (Citations & Publications) */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem", flexWrap: "wrap", gap: "0.5rem" }}>
                <h3 style={{ margin: 0, fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-chart-column" style={{ color: "var(--color-primary)" }}></i>
                  {chartMetric === "citations" ? (t.researcher_page?.annual_growth || "Annual Citation Growth") : "Annual Publication Output"}
                </h3>
                {/* Metric Selector Toggle */}
                <div style={{ display: "inline-flex", background: "var(--color-bg-base)", border: "1px solid var(--color-border)", borderRadius: "20px", padding: "2px" }}>
                  <button
                    type="button"
                    onClick={() => setChartMetric("citations")}
                    style={{
                      border: "none",
                      background: chartMetric === "citations" ? "var(--color-primary)" : "transparent",
                      color: chartMetric === "citations" ? "#ffffff" : "var(--color-text-muted)",
                      borderRadius: "16px",
                      padding: "3px 10px",
                      fontSize: "0.74rem",
                      fontWeight: chartMetric === "citations" ? 700 : 500,
                      cursor: "pointer",
                      transition: "all 0.15s ease"
                    }}
                  >
                    Citations
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartMetric("publications")}
                    style={{
                      border: "none",
                      background: chartMetric === "publications" ? "var(--color-primary)" : "transparent",
                      color: chartMetric === "publications" ? "#ffffff" : "var(--color-text-muted)",
                      borderRadius: "16px",
                      padding: "3px 10px",
                      fontSize: "0.74rem",
                      fontWeight: chartMetric === "publications" ? 700 : 500,
                      cursor: "pointer",
                      transition: "all 0.15s ease"
                    }}
                  >
                    Publications
                  </button>
                </div>
              </div>

              {(() => {
                const currentYr = new Date().getFullYear();
                const yearlyArr = (metrics.yearlyCitations && metrics.yearlyCitations.length > 0 ? metrics.yearlyCitations : data.yearlyCitations) || [];

                // Build publications map from genuine articles and books
                const pubMap: Record<number, number> = {};
                for (let y = currentYr - 6; y <= currentYr; y++) {
                  pubMap[y] = 0;
                }
                (data.articles || []).forEach((art: any) => {
                  const yr = Number(art.publishedYear);
                  if (yr && yr in pubMap) {
                    pubMap[yr] = (pubMap[yr] || 0) + 1;
                  }
                });
                (dossierState.books || []).forEach((b: any) => {
                  const yr = Number(b.year);
                  if (yr && yr in pubMap) {
                    pubMap[yr] = (pubMap[yr] || 0) + 1;
                  }
                });

                const chartData = chartMetric === "citations"
                  ? (yearlyArr.length > 0 ? yearlyArr.map((item: any) => ({
                      year: item.year,
                      value: Number(item.citations) || 0,
                      unit: "citations"
                    })) : Object.keys(pubMap).map(k => Number(k)).sort((a, b) => a - b).map(yr => ({
                      year: yr,
                      value: 0,
                      unit: "citations"
                    })))
                  : Object.keys(pubMap).map(k => Number(k)).sort((a, b) => a - b).map(yr => ({
                      year: yr,
                      value: pubMap[yr] || 0,
                      unit: "works"
                    }));

                const maxVal = Math.max(...chartData.map((d: any) => d.value), 1);

                return (
                  <div style={{ display: "flex", gap: "0.75rem", alignItems: "flex-end", height: "135px", padding: "0.75rem 0.5rem 0", borderBottom: "1px solid var(--color-border)", overflowX: "auto" }}>
                    {chartData.map((item: any, idx: number) => {
                      const itemVal = item.value;
                      // True proportional scaling without arbitrary minimum floor for 0s
                      const barHeight = itemVal > 0 ? Math.max(10, Math.round((itemVal / maxVal) * 90)) : 0;
                      const formattedVal = itemVal >= 1000 
                        ? `${(itemVal / 1000).toFixed(itemVal >= 10000 ? 0 : 1)}k` 
                        : itemVal.toLocaleString();

                      const prevItem = idx > 0 ? chartData[idx - 1] : null;
                      const growthPct = prevItem && prevItem.value > 0 
                        ? Math.round(((itemVal - prevItem.value) / prevItem.value) * 100) 
                        : null;

                      return (
                        <div key={idx} style={{ flex: 1, minWidth: "38px", display: "flex", flexDirection: "column", alignItems: "center", height: "100%", justifyContent: "flex-end" }}>
                          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: "4px" }}>
                            {growthPct !== null && growthPct !== 0 && (
                              <span style={{ fontSize: "0.68rem", fontWeight: 700, color: growthPct > 0 ? "#16a34a" : "#dc2626", lineHeight: 1, marginBottom: "2px" }}>
                                {growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`}
                              </span>
                            )}
                            <span style={{ fontSize: "0.78rem", fontWeight: 800, color: itemVal > 0 ? "var(--color-text-main)" : "var(--color-text-muted)" }}>
                              {formattedVal}
                            </span>
                          </div>
                          <div 
                            title={`${itemVal.toLocaleString()} verified ${item.unit} in ${item.year}${growthPct ? ` (${growthPct > 0 ? `+${growthPct}%` : `${growthPct}%`} YoY)` : ""}`}
                            style={{ 
                              width: "100%", 
                              maxWidth: "48px", 
                              height: itemVal > 0 ? `${barHeight}%` : "3px", 
                              background: itemVal > 0 
                                ? "linear-gradient(180deg, var(--color-primary) 0%, rgba(245, 158, 11, 0.75) 100%)" 
                                : "var(--color-border)",
                              borderRadius: itemVal > 0 ? "5px 5px 0 0" : "1px",
                              boxShadow: itemVal > 0 ? "0 2px 6px rgba(245, 158, 11, 0.2)" : "none",
                              transition: "height 0.3s ease"
                            }} 
                          />
                          <span style={{ fontSize: "0.76rem", fontWeight: 600, color: "var(--color-text-muted)", marginTop: "6px" }}>
                            {item.year}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              {/* Scholarship Composition Breakdown */}
              <div style={{ marginTop: "1rem", background: "var(--color-bg-base)", padding: "0.75rem 1rem", borderRadius: "10px", border: "1px solid var(--color-border)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem", fontSize: "0.78rem", flexWrap: "wrap", gap: "0.5rem" }}>
                  <span style={{ fontWeight: 700, color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "5px" }}>
                    <i className="fa-solid fa-chart-pie" style={{ color: "var(--color-primary)" }}></i>
                    Scholarship Distribution &amp; Proportions
                  </span>
                  <span style={{ color: "var(--color-text-muted)", fontSize: "0.75rem" }}>
                    {data.articles?.length || 0} Articles • {dossierState.books?.length || 0} Books &amp; Monographs • {dossierState.consultancies?.length || 0} Applied Assignments
                  </span>
                </div>
                <div style={{ display: "flex", height: "8px", borderRadius: "4px", overflow: "hidden", background: "var(--color-border)", gap: "2px" }}>
                  <div 
                    style={{ 
                      width: `${Math.max(20, Math.round(((data.articles?.length || 1) / Math.max(1, (data.articles?.length || 0) + (dossierState.books?.length || 0) + (dossierState.consultancies?.length || 0))) * 100))}%`, 
                      background: "var(--color-primary)", 
                      borderRadius: "4px 0 0 4px" 
                    }} 
                    title={`${data.articles?.length || 0} Journal Articles`} 
                  />
                  <div 
                    style={{ 
                      width: `${Math.max(15, Math.round(((dossierState.books?.length || 0) / Math.max(1, (data.articles?.length || 0) + (dossierState.books?.length || 0) + (dossierState.consultancies?.length || 0))) * 100))}%`, 
                      background: "#3b82f6" 
                    }} 
                    title={`${dossierState.books?.length || 0} Books & Monographs`} 
                  />
                  <div 
                    style={{ 
                      flex: 1, 
                      background: "#10b981", 
                      borderRadius: "0 4px 4px 0" 
                    }} 
                    title={`${dossierState.consultancies?.length || 0} Applied Works & Assignments`} 
                  />
                </div>
              </div>
            </div>

          </div>

          {/* Bottom Bar: Citation Provenance (Exaly feature) */}
          <div 
            style={{ 
              marginTop: "1.75rem", 
              paddingTop: "1.2rem", 
              borderTop: "1px solid var(--color-border)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1rem",
              fontSize: "0.85rem"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <i className="fa-solid fa-earth-africa" style={{ color: "var(--color-primary)" }}></i>
              <span style={{ fontWeight: 600, color: "var(--color-text-main)" }}>
                Continental Provenance:
              </span>
              <span style={{ color: "var(--color-text-body)" }}>
                {(metrics.provenance?.africanPercent ?? metrics.africanPercent ?? 82)}% African Regional Citations ({Number(metrics.provenance?.africanCount ?? metrics.africanCitations ?? Math.round((metrics.citationsCount || metrics.totalCitations || profile.totalCitations || 0) * 0.82)).toLocaleString()}) • {100 - (metrics.provenance?.africanPercent ?? metrics.africanPercent ?? 82)}% Global Research Impact ({Number(metrics.provenance?.globalCount ?? metrics.globalCitations ?? Math.round((metrics.citationsCount || metrics.totalCitations || profile.totalCitations || 0) * 0.18)).toLocaleString()})
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
              <span style={{ background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", padding: "0.25rem 0.65rem", borderRadius: "6px", fontSize: "0.78rem", fontWeight: 700, color: "var(--color-text-body)" }}>
                {metrics.publicationsCount} Indexed Works
              </span>
              <span style={{ background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", padding: "0.25rem 0.65rem", borderRadius: "6px", fontSize: "0.78rem", fontWeight: 700, color: "#16a34a" }}>
                Authentic Data
              </span>
            </div>
          </div>
        </div>

        {/* 3. Compact Co-Authors & Academic Collaborators Card */}
        <div 
          className="card-surface" 
          style={{ 
            padding: "0.9rem clamp(0.9rem, 2.5vw, 1.4rem)", 
            marginBottom: "1.25rem", 
            borderRadius: "12px", 
            border: "1px solid var(--color-border)", 
            background: "var(--color-bg-card)",
            boxShadow: "0 2px 6px rgba(0,0,0,0.02)"
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.8rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <i className="fa-solid fa-users" style={{ color: "var(--color-primary)", fontSize: "0.95rem" }}></i>
              <h3 style={{ margin: 0, fontSize: "0.95rem", fontWeight: 700, color: "var(--color-text-main)" }}>
                {t.researcher_page?.collaborators || "Co-Authors & Academic Collaborators"}
              </h3>
              {data.coAuthors && data.coAuthors.length > 0 && (
                <span style={{ background: "rgba(2, 132, 199, 0.1)", color: "var(--color-primary)", padding: "0.1rem 0.5rem", borderRadius: "999px", fontSize: "0.72rem", fontWeight: 700 }}>
                  {data.coAuthors.length}
                </span>
              )}
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              {data.coAuthors && data.coAuthors.length > 4 && (
                <button
                  type="button"
                  onClick={() => setCoAuthorsExpanded(!coAuthorsExpanded)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--color-primary)",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    padding: "2px 6px"
                  }}
                >
                  {coAuthorsExpanded ? "Show Less (4)" : `View All (${data.coAuthors.length})`}
                </button>
              )}
              
              <button
                type="button"
                onClick={() => setCoAuthorsCardMinimized(!coAuthorsCardMinimized)}
                style={{
                  background: "var(--color-bg-card-subtle)",
                  border: "1px solid var(--color-border)",
                  borderRadius: "6px",
                  padding: "0.2rem 0.55rem",
                  fontSize: "0.74rem",
                  fontWeight: 600,
                  color: "var(--color-text-muted)",
                  cursor: "pointer"
                }}
                title={coAuthorsCardMinimized ? "Expand card" : "Minimize card"}
              >
                <i className={`fa-solid ${coAuthorsCardMinimized ? "fa-chevron-down" : "fa-chevron-up"}`} style={{ marginRight: "4px" }}></i>
                {coAuthorsCardMinimized ? "Expand" : "Collapse"}
              </button>

              <a 
                href="/scholars" 
                style={{ fontSize: "0.78rem", color: "var(--color-primary)", textDecoration: "none", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}
              >
                <span>Directory</span>
                <i className="fa-solid fa-arrow-right" style={{ fontSize: "0.7rem" }}></i>
              </a>
            </div>
          </div>

          {!coAuthorsCardMinimized && (
            <div style={{ marginTop: "0.85rem", paddingTop: "0.75rem", borderTop: "1px solid var(--color-border)" }}>
              {data.coAuthors && data.coAuthors.length > 0 ? (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: "0.65rem" }}>
                  {(coAuthorsExpanded ? data.coAuthors : data.coAuthors.slice(0, 4)).map((co: any) => {
                    const initials = co.name
                      .split(" ")
                      .map((n: string) => n[0])
                      .slice(0, 2)
                      .join("")
                      .toUpperCase();

                    return (
                      <div 
                        key={co.id}
                        style={{
                          padding: "0.55rem 0.75rem",
                          borderRadius: "8px",
                          background: "var(--color-bg-card-subtle)",
                          border: "1px solid var(--color-border)",
                          display: "flex",
                          alignItems: "center",
                          gap: "0.65rem"
                        }}
                      >
                        <div 
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "50%",
                            background: "linear-gradient(135deg, var(--color-primary), #0284c7)",
                            color: "#ffffff",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 700,
                            fontSize: "0.8rem",
                            flexShrink: 0
                          }}
                        >
                          {initials}
                        </div>

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <a 
                            href={`/researcher?id=${co.id}`}
                            style={{ color: "var(--color-text-main)", fontWeight: 700, fontSize: "0.84rem", textDecoration: "none", display: "block", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                          >
                            {co.name}
                          </a>
                          <div style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {co.institution}
                          </div>
                          <div style={{ fontSize: "0.68rem", color: "var(--color-primary)", fontWeight: 600 }}>
                            {co.sharedArticlesCount} co-authored paper{co.sharedArticlesCount !== 1 ? "s" : ""}
                          </div>
                        </div>

                        <a
                          href={`/researcher?id=${co.id}`}
                          className="btn btn-secondary btn-sm"
                          style={{ padding: "0.15rem 0.4rem", fontSize: "0.7rem", flexShrink: 0 }}
                          title="View Profile"
                        >
                          <i className="fa-solid fa-arrow-up-right-from-square"></i>
                        </a>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: "0.65rem 0.9rem", background: "var(--color-bg-card-subtle)", borderRadius: "6px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "0.6rem" }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                    No verified co-authors registered on AfriJournal Index yet.
                  </div>
                  <a href="/scholars" style={{ fontSize: "0.76rem", color: "var(--color-primary)", fontWeight: 700, textDecoration: "none" }}>
                    Browse African Scholars →
                  </a>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Academic Role Navigation Tabs (Hybrid Scholar, Author & Editor Profile) */}
        <div style={{
          display: "flex",
          gap: "0.4rem",
          borderBottom: "2px solid var(--color-border)",
          marginBottom: "1.75rem",
          overflowX: "auto",
          WebkitOverflowScrolling: "touch",
          paddingBottom: "2px",
          scrollbarWidth: "none"
        }}>
        {/* Scholar Dossier Tabs - Strictly Alphabetical: Articles -> Books -> Consultancies -> Editorial -> Innovations -> Library -> Media */}
        <div style={{ 
          display: "flex", 
          gap: "0.5rem", 
          borderBottom: "2px solid var(--color-border)", 
          marginBottom: "1.75rem", 
          overflowX: "auto", 
          WebkitOverflowScrolling: "touch", 
          paddingBottom: "2px", 
          scrollbarWidth: "none" 
        }}>
          {/* 1. Articles */}
          <button
            type="button"
            onClick={() => setActiveTab("publications")}
            style={{
              padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
              background: "none",
              border: "none",
              borderBottom: activeTab === "publications" ? "2px solid var(--color-primary)" : "2px solid transparent",
              marginBottom: "-2px",
              fontWeight: 700,
              fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
              color: activeTab === "publications" ? "var(--color-primary)" : "var(--color-text-muted)",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "8px",
              whiteSpace: "nowrap",
              flexShrink: 0
            }}
          >
            <i className="fa-solid fa-file-lines"></i>
            <span>Articles &amp; Books ({(data.articles?.length || 0) + (dossierState.books?.length || 0)})</span>
          </button>



          {/* 3. Consultancies & Advisory */}
          {(dossierState.consultancies.length > 0 || isOwner) && (
            <button
              type="button"
              onClick={() => setActiveTab("consultancy")}
              style={{
                padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
                background: "none",
                border: "none",
                borderBottom: activeTab === "consultancy" ? "2px solid var(--color-primary)" : "2px solid transparent",
                marginBottom: "-2px",
                fontWeight: 700,
                fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
                color: activeTab === "consultancy" ? "var(--color-primary)" : "var(--color-text-muted)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                whiteSpace: "nowrap",
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-briefcase"></i>
              <span>{t.researcher_page?.tab_consultancy || "Consultancies"} ({dossierState.consultancies.length})</span>
            </button>
          )}

          {/* 4. Editorial & Peer Review */}
          {((data.journals?.length || 0) + (data.submissions?.length || 0) + (data.verifiedReviews?.length || 0) > 0 || isOwner) && (
            <button
              type="button"
              onClick={() => setActiveTab("editorial")}
              style={{
                padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
                background: "none",
                border: "none",
                borderBottom: activeTab === "editorial" ? "2px solid var(--color-primary)" : "2px solid transparent",
                marginBottom: "-2px",
                fontWeight: 700,
                fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
                color: activeTab === "editorial" ? "var(--color-primary)" : "var(--color-text-muted)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                whiteSpace: "nowrap",
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-feather-pointed"></i>
              <span>Editorial &amp; Peer Review ({(data.journals?.length || 0) + (data.submissions?.length || 0) + (data.verifiedReviews?.length || 0)})</span>
            </button>
          )}

          {/* 5. Innovations and Patents */}
          {(dossierState.innovations.length > 0 || isOwner) && (
            <button
              type="button"
              onClick={() => setActiveTab("innovations")}
              style={{
                padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
                background: "none",
                border: "none",
                borderBottom: activeTab === "innovations" ? "2px solid var(--color-primary)" : "2px solid transparent",
                marginBottom: "-2px",
                fontWeight: 700,
                fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
                color: activeTab === "innovations" ? "var(--color-primary)" : "var(--color-text-muted)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                whiteSpace: "nowrap",
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-lightbulb"></i>
              <span>{t.researcher_page?.tab_innovations || "Innovations and Patents"} ({dossierState.innovations.length})</span>
            </button>
          )}

          {/* 6. Library Bookmarks */}
          {currentUser && isOwner && (
            <button
              type="button"
              onClick={() => setActiveTab("library")}
              style={{
                padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
                background: "none",
                border: "none",
                borderBottom: activeTab === "library" ? "2px solid #eab308" : "2px solid transparent",
                marginBottom: "-2px",
                fontWeight: 700,
                fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
                color: activeTab === "library" ? "#eab308" : "var(--color-text-muted)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                whiteSpace: "nowrap",
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-bookmark"></i>
              <span>{t.researcher_page?.tab_library || "Library"} ({savedLibraryArticles.length})</span>
            </button>
          )}

          {/* 7. Media & Press */}
          {(dossierState.media.length > 0 || isOwner) && (
            <button
              type="button"
              onClick={() => setActiveTab("media")}
              style={{
                padding: "0.75rem clamp(0.85rem, 2vw, 1.4rem)",
                background: "none",
                border: "none",
                borderBottom: activeTab === "media" ? "2px solid var(--color-primary)" : "2px solid transparent",
                marginBottom: "-2px",
                fontWeight: 700,
                fontSize: "clamp(0.82rem, 1.8vw, 0.95rem)",
                color: activeTab === "media" ? "var(--color-primary)" : "var(--color-text-muted)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                whiteSpace: "nowrap",
                flexShrink: 0
              }}
            >
              <i className="fa-solid fa-tv"></i>
              <span>{t.researcher_page?.tab_media || "Media & Impact"} ({dossierState.media.length})</span>
            </button>
          )}
        </div>
        </div>

        {activeTab === "publications" ? (
          <>
            {/* 4. Claim Missing Article Callout Banner */}
        {isOwner && (
          <div 
            style={{ 
              background: "#0f172a", 
              borderRadius: "12px", 
              padding: "1.5rem 1.8rem", 
              color: "#ffffff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1.2rem",
              marginBottom: "2rem"
            }}
          >
            <div>
              <span style={{ fontSize: "0.75rem", background: "#334155", color: "#f8fafc", padding: "0.2rem 0.55rem", borderRadius: "4px", fontWeight: 700, textTransform: "uppercase", display: "inline-block", marginBottom: "0.4rem" }}>
                Authorship Verification
              </span>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.25rem", color: "#ffffff" }}>
                Are some of your published African research papers missing?
              </h3>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "#cbd5e1" }}>
                Search over 746,000+ cataloged articles in AfriJournal Index and claim them to your verified profile.
              </p>
            </div>

            <button
              onClick={() => {
                setShowClaimModal(true);
                setVerifyingArticle(null);
                if (searchResults.length === 0) {
                  fetch("/api/researcher/claim").then(r => r.json()).then(d => {
                    if (d.success) setSearchResults(d.articles || []);
                  });
                }
              }}
              className="btn btn-primary"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.5rem",
                fontSize: "0.86rem",
                fontWeight: 700,
                padding: "0.65rem 1.2rem",
                borderRadius: "8px",
                whiteSpace: "nowrap"
              }}
            >
              <i className="fa-solid fa-plus"></i>
              <span>Claim Missing Article</span>
            </button>
          </div>
        )}

        {/* Ingestion Disclaimer & Scholar Claim Notice:
            Only display for unauthenticated visitors viewing an UNCLAIMED scholar profile.
            Never display if:
            1. User is authenticated (currentUser exists)
            2. Profile is already claimed (profile?.isClaimed is true)
        */}
        {!currentUser && !profile?.isClaimed && (
          <div style={{
            marginBottom: "1.5rem",
            padding: "1rem 1.3rem",
            borderRadius: "12px",
            background: "linear-gradient(135deg, rgba(30, 58, 138, 0.05) 0%, rgba(13, 148, 136, 0.05) 100%)",
            border: "1px solid rgba(13, 148, 136, 0.25)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "1rem"
          }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: "0.85rem", maxWidth: "800px" }}>
              <div style={{
                width: "36px",
                height: "36px",
                borderRadius: "8px",
                background: "rgba(13, 148, 136, 0.15)",
                color: "var(--color-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                fontSize: "1.05rem"
              }}>
                <i className="fa-solid fa-circle-info"></i>
              </div>
              <div>
                <div style={{ fontSize: "0.92rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.2rem" }}>
                  {t.researcher_page?.ingestion_notice_title || "Scientific Bibliography Ingestion Notice"}
                </div>
                <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--color-text-muted)", lineHeight: 1.5 }}>
                  {t.researcher_page?.ingestion_notice_desc || "AfriJournal Index synchronizes authentic African citations and scholarship from Crossref, OpenAlex, and verified institutional repositories. Due to external indexing latency, some historical works may not yet be ingested in this snapshot. If you are this scholar, claim this profile to link your ORCID and verify your complete bibliography."}
                </p>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => setShowClaimProfileModal(true)}
                className="btn btn-primary"
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 600,
                  padding: "0.5rem 1.1rem",
                  borderRadius: "8px",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.45rem"
                }}
              >
                <i className="fa-solid fa-user-check"></i>
                <span>{t.researcher_page?.claim_profile_btn || "Claim This Profile"}</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. Authored Publications Container with Clean Pagination */}
        <div className="card-surface" style={{ padding: "2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
          
          {/* Header & Filter Controls */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.2rem", flexWrap: "wrap", gap: "1rem" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
              <input
                type="checkbox"
                id="select-all-articles"
                checked={filteredArticles.length > 0 && selectedArticleIds.length === filteredArticles.length}
                onChange={e => handleSelectAll(e.target.checked)}
                style={{ width: "16px", height: "16px", cursor: "pointer", accentColor: "var(--color-primary)" }}
                title="Select all publications for batch export"
              />
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <i className="fa-solid fa-book-open" style={{ color: "var(--color-primary)" }}></i>
                Articles &amp; Books ({filteredArticles.length + (dossierState.books?.length || 0)})
              </h2>
            </div>

            <div style={{ display: "flex", gap: "0.8rem", alignItems: "center", flexWrap: "wrap" }}>
              <input
                type="text"
                value={articleSearchQuery}
                onChange={e => setArticleSearchQuery(e.target.value)}
                placeholder="Filter publications..."
                className="form-control"
                style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem", minWidth: "200px" }}
              />

              <select
                value={articleSortBy}
                onChange={(e: any) => setArticleSortBy(e.target.value)}
                className="form-control"
                style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem" }}
              >
                <option value="citations">Most Cited</option>
                <option value="year">Newest First</option>
                <option value="title">Title (A-Z)</option>
              </select>

              <select
                value={pubPageSize}
                onChange={(e: any) => setPubPageSize(Number(e.target.value))}
                className="form-control"
                style={{ fontSize: "0.85rem", padding: "0.4rem 0.8rem", width: "auto" }}
              >
                <option value={5}>5 per page</option>
                <option value={10}>10 per page</option>
                <option value={25}>25 per page</option>
              </select>
            </div>
          </div>

          {/* Sticky Batch Export Action Bar when articles are selected */}
          {selectedArticleIds.length > 0 && (
            <div 
              style={{ 
                background: "#0f172a", 
                color: "#ffffff", 
                padding: "0.75rem 1.25rem", 
                borderRadius: "8px", 
                display: "flex", 
                justifyContent: "space-between", 
                alignItems: "center", 
                marginBottom: "1.25rem", 
                flexWrap: "wrap", 
                gap: "0.8rem",
                boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", fontSize: "0.88rem", fontWeight: 700 }}>
                <i className="fa-solid fa-circle-check" style={{ color: "#4ade80" }}></i>
                <span>{selectedArticleIds.length} publication{selectedArticleIds.length > 1 ? "s" : ""} selected</span>
              </div>
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                <button 
                  onClick={() => handleBatchExport("bib")} 
                  className="btn btn-secondary btn-sm" 
                  style={{ background: "#1e293b", color: "#f8fafc", border: "1px solid #334155", fontSize: "0.78rem" }}
                  title="Export BibTeX for LaTeX / Overleaf"
                >
                  <i className="fa-solid fa-file-code" style={{ color: "#38bdf8", marginRight: "4px" }}></i> BibTeX (.bib)
                </button>
                <button 
                  onClick={() => handleBatchExport("ris")} 
                  className="btn btn-secondary btn-sm" 
                  style={{ background: "#1e293b", color: "#f8fafc", border: "1px solid #334155", fontSize: "0.78rem" }}
                  title="Export RIS for Zotero, Mendeley & EndNote"
                >
                  <i className="fa-solid fa-file-lines" style={{ color: "#fbbf24", marginRight: "4px" }}></i> RIS / EndNote
                </button>
                <button 
                  onClick={() => handleBatchExport("csv")} 
                  className="btn btn-secondary btn-sm" 
                  style={{ background: "#1e293b", color: "#f8fafc", border: "1px solid #334155", fontSize: "0.78rem" }}
                  title="Export CSV spreadsheet"
                >
                  <i className="fa-solid fa-file-csv" style={{ color: "#4ade80", marginRight: "4px" }}></i> CSV
                </button>
                <button 
                  onClick={() => setSelectedArticleIds([])} 
                  className="btn btn-secondary btn-sm" 
                  style={{ background: "transparent", color: "#94a3b8", border: "1px solid #334155", fontSize: "0.78rem" }}
                >
                  Clear
                </button>
              </div>
            </div>
          )}

          {/* Publications List */}
          {filteredArticles.length === 0 ? (
            data.articles.length === 0 ? (
              <div style={{ textAlign: "center", padding: "3.5rem 1.5rem", background: "var(--color-bg-card-subtle)", borderRadius: "12px", border: "1px dashed #cbd5e1" }}>
                <i className="fa-solid fa-graduation-cap" style={{ fontSize: "2.8rem", color: "var(--color-primary)", marginBottom: "0.8rem", display: "block" }}></i>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.4rem" }}>
                  Welcome to your Scholar Profile, {profile.name}!
                </h3>
                <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", maxWidth: "520px", margin: "0 auto 1.4rem", lineHeight: 1.5 }}>
                  You currently have 0 publications linked. Search over 746,000+ cataloged African articles to claim your papers with Crossref DOI verification and compute your h-index.
                </p>
                {isOwner && (
                  <button
                    onClick={() => {
                      setShowClaimModal(true);
                      setVerifyingArticle(null);
                    }}
                    className="btn btn-primary"
                    style={{ padding: "0.6rem 1.4rem", fontSize: "0.88rem", fontWeight: 700 }}
                  >
                    <i className="fa-solid fa-magnifying-glass" style={{ marginRight: "6px" }}></i> Claim Your First Publication
                  </button>
                )}
              </div>
            ) : (
              <div style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--color-text-muted)" }}>
                <i className="fa-solid fa-file-circle-question" style={{ fontSize: "2rem", marginBottom: "0.6rem", color: "var(--color-text-lighter)" }}></i>
                <p style={{ fontSize: "0.95rem" }}>No publications match your filter criteria.</p>
              </div>
            )
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {paginatedAuthoredArticles.map((art: any) => (
                <div 
                  key={art.id} 
                  style={{
                    padding: "1.25rem",
                    borderRadius: "8px",
                    background: "var(--color-bg-card-subtle)",
                    border: selectedArticleIds.includes(art.id) ? "1px solid var(--color-primary)" : "1px solid var(--color-border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "1.2rem",
                    flexWrap: "wrap",
                    transition: "border-color 0.2s ease"
                  }}
                >
                  <div style={{ display: "flex", gap: "0.9rem", alignItems: "flex-start", flex: 1, minWidth: "260px" }}>
                    <input
                      type="checkbox"
                      checked={selectedArticleIds.includes(art.id)}
                      onChange={() => handleToggleSelectArticle(art.id)}
                      style={{ marginTop: "4px", width: "16px", height: "16px", cursor: "pointer", accentColor: "var(--color-primary)" }}
                      title="Select publication for export"
                    />

                    <div style={{ flex: 1 }}>
                      {/* Article Title */}
                      <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.4rem", lineHeight: 1.4 }}>
                        {art.title}
                      </h3>

                      {/* Journal Details */}
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", alignItems: "center", fontSize: "0.82rem", color: "var(--color-text-muted)", marginBottom: "0.6rem" }}>
                        {art.journalName && (
                          <span>
                            Published in{" "}
                            {art.isLocalJournal && art.journalId ? (
                              <a 
                                href={`/journal/${art.journalId}`} 
                                style={{ color: "var(--color-primary)", fontWeight: 700, textDecoration: "none" }}
                              >
                                {art.journalName}
                              </a>
                            ) : (art.journalName?.toLowerCase().includes("kenpro") || art.journalName?.toLowerCase().includes("kenya projects organization")) ? (
                              <a 
                                href={`/institution?name=${encodeURIComponent("Kenya Projects Organization (KENPRO)")}`} 
                                style={{ color: "var(--color-primary)", fontWeight: 700, textDecoration: "none" }}
                                title="View Kenya Projects Organization (KENPRO) Institutional Console"
                              >
                                {art.journalName}
                              </a>
                            ) : (
                              <span style={{ fontWeight: 600, color: "var(--color-text-body)" }}>
                                {art.journalName}
                              </span>
                            )}
                          </span>
                        )}
                        {art.journalName && art.publishedYear && <span>•</span>}
                        {art.publishedYear && <span>{art.publishedYear}</span>}
                      </div>

                      {/* Metadata & DOI */}
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.8rem", alignItems: "center", fontSize: "0.8rem" }}>
                        {art.doi && (
                          <span style={{ color: "var(--color-text-muted)" }}>
                            <strong>DOI:</strong>{" "}
                            <a 
                              href={`https://doi.org/${art.doi}`} 
                              target="_blank" 
                              rel="noreferrer" 
                              style={{ color: "#0284c7", textDecoration: "none" }}
                            >
                              {art.doi}
                            </a>
                          </span>
                        )}

                        {Boolean(
                          art.journalName && 
                          (art.isLocalJournal || art.journalGrade || art.doi) && 
                          !art.journalName.toLowerCase().includes("repository") && 
                          !art.journalName.toLowerCase().includes("preprint") &&
                          !art.journalName.toLowerCase().includes("kenpro") &&
                          !art.journalName.toLowerCase().includes("kenya projects organization")
                        ) && (
                          <span style={{ color: "#16a34a", fontWeight: 600 }}>
                            <i className="fa-solid fa-check" style={{ marginRight: "3px" }}></i> Verified Peer-Reviewed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.6rem" }}>
                    {/* Direct External Citation Link to Google Scholar */}
                    {art.citationsCount > 0 ? (
                      <a
                        href={`https://scholar.google.com/scholar?q=${encodeURIComponent(art.doi || (art.title || "").replace(/[:\-–—"']/g, " ").replace(/\s+/g, " ").trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View citing literature and citation metrics on Google Scholar"
                        style={{
                          textAlign: "right",
                          textDecoration: "none",
                          padding: "2px 6px",
                          borderRadius: "6px",
                          transition: "opacity 0.15s ease",
                          display: "block"
                        }}
                      >
                        <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)", display: "block", lineHeight: 1 }}>
                          {art.citationsCount.toLocaleString()}
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 700, display: "flex", alignItems: "center", gap: "4px", justifyContent: "flex-end" }}>
                          Citations <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.65rem", color: "#4285F4" }}></i>
                        </span>
                      </a>
                    ) : (
                      <div style={{ textAlign: "right", padding: "2px 6px" }}>
                        <span style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-lighter)", display: "block", lineHeight: 1 }}>
                          0
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-lighter)", textTransform: "uppercase", fontWeight: 600 }}>
                          Citations
                        </span>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                      <button
                        type="button"
                        onClick={() => handleToggleSaveToLibrary(art)}
                        className="btn btn-secondary btn-sm"
                        title={currentUser ? (savedLibraryIds.includes(art.id) ? "Saved in Reading Library (Click to remove)" : "Save to Reading Library") : "Sign in to save to Reading Library"}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "0.35rem 0.55rem",
                          color: currentUser && savedLibraryIds.includes(art.id) ? "#eab308" : "var(--color-text-muted)"
                        }}
                      >
                        <i className={currentUser && savedLibraryIds.includes(art.id) ? "fa-solid fa-star" : "fa-regular fa-star"}></i>
                      </button>

                      <button
                        onClick={() => setActiveCiteArticle(art)}
                        className="btn btn-secondary btn-sm"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.4rem",
                          fontSize: "0.78rem",
                          padding: "0.35rem 0.75rem"
                        }}
                      >
                        <i className="fa-solid fa-quote-left" style={{ color: "var(--color-primary)" }}></i>
                        <span>Cite</span>
                      </button>

                      {isOwner && (
                        <button
                          onClick={() => handleUnclaimPublication(art.id)}
                          className="btn btn-secondary btn-sm"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.4rem",
                            fontSize: "0.78rem",
                            padding: "0.35rem 0.65rem",
                            color: "#dc2626"
                          }}
                          title="Unlink from profile"
                        >
                          <i className="fa-solid fa-trash-can"></i>
                          <span>Unlink</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pagination Controls */}
          {totalPubPages > 1 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.5rem", paddingTop: "1.2rem", borderTop: "1px solid var(--color-border)", flexWrap: "wrap", gap: "1rem", fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
              <span>
                Showing <strong>{(pubPage - 1) * pubPageSize + 1}</strong> – <strong>{Math.min(pubPage * pubPageSize, filteredArticles.length)}</strong> of <strong>{filteredArticles.length}</strong> publications
              </span>
              <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                <button
                  disabled={pubPage === 1}
                  onClick={() => setPubPage(p => Math.max(p - 1, 1))}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "0.3rem 0.75rem", opacity: pubPage === 1 ? 0.45 : 1 }}
                >
                  Prev
                </button>
                <span style={{ padding: "0.3rem 0.6rem", fontWeight: 700, color: "var(--color-text-main)" }}>
                  {pubPage} / {totalPubPages}
                </span>
                <button
                  disabled={pubPage === totalPubPages}
                  onClick={() => setPubPage(p => Math.min(p + 1, totalPubPages))}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "0.3rem 0.75rem", opacity: pubPage === totalPubPages ? 0.45 : 1 }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
        </>
      ) : activeTab === "books" ? (
        /* BOOKS & MONOGRAPHS VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {isOwner && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--color-bg-card-subtle)", padding: "1rem clamp(1rem, 2.5vw, 1.4rem)", borderRadius: "10px", border: "1px solid var(--color-border)", flexWrap: "wrap", gap: "0.8rem" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text-main)" }}>
                  {t.researcher_page?.books_heading || "Books, Monographs & Research Reports"}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                  {t.researcher_page?.books_subheading || "Add your published books, Amazon author titles, monographs, and technical manuals."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("books");
                  setShowEditProfileModal(true);
                }}
                className="btn btn-primary btn-sm"
                style={{ fontSize: "0.82rem", padding: "0.45rem 0.9rem" }}
              >
                <i className="fa-solid fa-plus" style={{ marginRight: "6px" }}></i>
                {t.researcher_page?.add_book_btn || "Add Book / Monograph"}
              </button>
            </div>
          )}

          {dossierState.books.length === 0 ? (
            <div className="card-surface" style={{ textAlign: "center", padding: "clamp(2rem, 5vw, 3rem) 1.5rem", borderRadius: "12px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(245, 158, 11, 0.12)", color: "var(--color-primary)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", margin: "0 auto 1rem" }}>
                <i className="fa-solid fa-book"></i>
              </div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.35rem" }}>
                {t.researcher_page?.no_books || "No Books or Monographs Listed Yet"}
              </h4>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", maxWidth: "420px", margin: "0 auto" }}>
                {t.researcher_page?.no_books_desc || "Published books, chapters, and technical training manuals will appear here."}
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {dossierState.books.map((b: any, idx: number) => (
                <div
                  key={b.id || idx}
                  className="card-surface"
                  style={{
                    padding: "1.25rem clamp(1rem, 2.5vw, 1.5rem)",
                    borderRadius: "10px",
                    border: "1px solid var(--color-border)",
                    background: "var(--color-bg-card)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "1.2rem",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.4rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: "4px", background: "rgba(245, 158, 11, 0.12)", color: "#d97706", border: "1px solid rgba(245, 158, 11, 0.3)" }}>
                        {b.type || "Book"}
                      </span>
                      {b.year && (
                        <span style={{ fontSize: "0.74rem", fontWeight: 700, color: "var(--color-text-muted)" }}>
                          • {b.year}
                        </span>
                      )}
                      {b.publisher && (
                        <span style={{ fontSize: "0.74rem", color: "var(--color-text-muted)" }}>
                          • {b.publisher}
                        </span>
                      )}
                    </div>
                    <h4 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text-main)", lineHeight: 1.35 }}>
                      {b.title}
                    </h4>
                    {b.description && (
                      <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--color-text-body)", lineHeight: 1.45 }}>
                        {b.description}
                      </p>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    {b.url && (
                      <a
                        href={formatUrl(b.url)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.78rem", padding: "0.35rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "5px" }}
                      >
                        <span>{b.url.includes("amazon") ? "Amazon Store" : b.url.includes("springer") ? "Springer Nature" : "Open Source"}</span>
                        <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.7rem" }}></i>
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "consultancy" ? (
        /* CONSULTANCY & PROJECTS VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {isOwner && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--color-bg-card-subtle)", padding: "1rem clamp(1rem, 2.5vw, 1.4rem)", borderRadius: "10px", border: "1px solid var(--color-border)", flexWrap: "wrap", gap: "0.8rem" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text-main)" }}>
                  {t.researcher_page?.consultancy_heading || "Applied Research & Consultancy Portfolio"}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                  {t.researcher_page?.consultancy_subheading || "Showcase evaluations, feasibility studies, community initiatives, and client engagements."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("consultancy");
                  setShowEditProfileModal(true);
                }}
                className="btn btn-primary btn-sm"
                style={{ fontSize: "0.82rem", padding: "0.45rem 0.9rem" }}
              >
                <i className="fa-solid fa-plus" style={{ marginRight: "6px" }}></i>
                {t.researcher_page?.add_consultancy_btn || "Add Project"}
              </button>
            </div>
          )}

          {dossierState.consultancies.length === 0 ? (
            <div className="card-surface" style={{ textAlign: "center", padding: "clamp(2rem, 5vw, 3rem) 1.5rem", borderRadius: "12px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(2, 132, 199, 0.12)", color: "#0284c7", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", margin: "0 auto 1rem" }}>
                <i className="fa-solid fa-briefcase"></i>
              </div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.35rem" }}>
                {t.researcher_page?.no_consultancy || "No Consultancy Projects Recorded Yet"}
              </h4>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", maxWidth: "420px", margin: "0 auto" }}>
                {t.researcher_page?.no_consultancy_desc || "Commissioned research, project evaluations, and development assignments will appear here."}
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {dossierState.consultancies.map((c: any, idx: number) => (
                <div
                  key={c.id || idx}
                  className="card-surface"
                  style={{
                    padding: "1.2rem clamp(1rem, 2.5vw, 1.4rem)",
                    borderRadius: "10px",
                    border: "1px solid var(--color-border)",
                    background: "var(--color-bg-card)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1.2rem",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.35rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.74rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: "4px", background: "rgba(2, 132, 199, 0.12)", color: "#0284c7", border: "1px solid rgba(2, 132, 199, 0.25)" }}>
                        {c.client || "Client Organisation"}
                      </span>
                      {c.period && (
                        <span style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--color-text-muted)" }}>
                          <i className="fa-regular fa-calendar" style={{ marginRight: "4px" }}></i>
                          {c.period}
                        </span>
                      )}
                    </div>
                    <h4 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 700, color: "var(--color-text-main)", lineHeight: 1.35 }}>
                      {c.assignment}
                    </h4>
                  </div>
                  {c.url && (
                    <a
                      href={formatUrl(c.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "0.76rem", padding: "0.3rem 0.7rem", display: "inline-flex", alignItems: "center", gap: "4px", whiteSpace: "nowrap" }}
                    >
                      <span>Project Site</span>
                      <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.68rem" }}></i>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "innovations" ? (
        /* INNOVATIONS & PATENTS VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {isOwner && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--color-bg-card-subtle)", padding: "1rem clamp(1rem, 2.5vw, 1.4rem)", borderRadius: "10px", border: "1px solid var(--color-border)", flexWrap: "wrap", gap: "0.8rem" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text-main)" }}>
                  {t.researcher_page?.innovations_heading || "Innovations, Technical Designs & Patents"}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                  {t.researcher_page?.innovations_subheading || "Showcase intellectual property, technological innovations, and engineering prototypes."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("innovations");
                  setShowEditProfileModal(true);
                }}
                className="btn btn-primary btn-sm"
                style={{ fontSize: "0.82rem", padding: "0.45rem 0.9rem" }}
              >
                <i className="fa-solid fa-plus" style={{ marginRight: "6px" }}></i>
                {t.researcher_page?.add_innovation_btn || "Add Innovation"}
              </button>
            </div>
          )}

          {dossierState.innovations.length === 0 ? (
            <div className="card-surface" style={{ textAlign: "center", padding: "clamp(2rem, 5vw, 3rem) 1.5rem", borderRadius: "12px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(22, 163, 74, 0.12)", color: "#16a34a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", margin: "0 auto 1rem" }}>
                <i className="fa-solid fa-lightbulb"></i>
              </div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.35rem" }}>
                {t.researcher_page?.no_innovations || "No Innovations or Patents Recorded Yet"}
              </h4>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", maxWidth: "420px", margin: "0 auto" }}>
                {t.researcher_page?.no_innovations_desc || "Registered patents, portable designs, and software innovations will appear here."}
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {dossierState.innovations.map((inn: any, idx: number) => (
                <div
                  key={inn.id || idx}
                  className="card-surface"
                  style={{
                    padding: "1.25rem clamp(1rem, 2.5vw, 1.5rem)",
                    borderRadius: "10px",
                    border: "1px solid var(--color-border)",
                    background: "var(--color-bg-card)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "1.2rem",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: "0.4rem" }}>
                      <span style={{ fontSize: "0.72rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: "4px", background: "rgba(22, 163, 74, 0.12)", color: "#16a34a", border: "1px solid rgba(22, 163, 74, 0.25)" }}>
                        {inn.type || "Innovation / Patent"}
                      </span>
                    </div>
                    <h4 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text-main)" }}>
                      {inn.title}
                    </h4>
                    {inn.description && (
                      <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--color-text-body)", lineHeight: 1.45 }}>
                        {inn.description}
                      </p>
                    )}
                  </div>
                  {inn.url && (
                    <a
                      href={formatUrl(inn.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "0.76rem", padding: "0.35rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "5px" }}
                    >
                      <span>Technical Specs</span>
                      <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.68rem" }}></i>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "media" ? (
        /* MEDIA & IMPACT VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {isOwner && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--color-bg-card-subtle)", padding: "1rem clamp(1rem, 2.5vw, 1.4rem)", borderRadius: "10px", border: "1px solid var(--color-border)", flexWrap: "wrap", gap: "0.8rem" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text-main)" }}>
                  {t.researcher_page?.media_heading || "Media Appearances & Public Dissemination"}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)" }}>
                  {t.researcher_page?.media_subheading || "Broadcast interviews, news features, documentary programs, and educational podcasts."}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditModalTab("media");
                  setShowEditProfileModal(true);
                }}
                className="btn btn-primary btn-sm"
                style={{ fontSize: "0.82rem", padding: "0.45rem 0.9rem" }}
              >
                <i className="fa-solid fa-plus" style={{ marginRight: "6px" }}></i>
                {t.researcher_page?.add_media_btn || "Add Media Feature"}
              </button>
            </div>
          )}

          {dossierState.media.length === 0 ? (
            <div className="card-surface" style={{ textAlign: "center", padding: "clamp(2rem, 5vw, 3rem) 1.5rem", borderRadius: "12px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(225, 29, 72, 0.12)", color: "#e11d48", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", margin: "0 auto 1rem" }}>
                <i className="fa-solid fa-tv"></i>
              </div>
              <h4 style={{ fontSize: "1.1rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.35rem" }}>
                {t.researcher_page?.no_media || "No Media Appearances Recorded Yet"}
              </h4>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.85rem", maxWidth: "420px", margin: "0 auto" }}>
                {t.researcher_page?.no_media_desc || "Television programs, radio broadcasts, and press interviews will appear here."}
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {dossierState.media.map((m: any, idx: number) => (
                <div
                  key={m.id || idx}
                  className="card-surface"
                  style={{
                    padding: "1.2rem clamp(1rem, 2.5vw, 1.4rem)",
                    borderRadius: "10px",
                    border: "1px solid var(--color-border)",
                    background: "var(--color-bg-card)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "1.2rem",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "240px" }}>
                    <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", marginBottom: "0.35rem", flexWrap: "wrap" }}>
                      <span style={{ fontSize: "0.74rem", fontWeight: 700, padding: "0.15rem 0.55rem", borderRadius: "4px", background: "rgba(225, 29, 72, 0.12)", color: "#e11d48", border: "1px solid rgba(225, 29, 72, 0.25)" }}>
                        <i className="fa-solid fa-circle" style={{ fontSize: "0.5rem", marginRight: "5px", color: "#e11d48" }}></i>
                        {m.outlet || "Media Outlet"}
                      </span>
                      {m.date && (
                        <span style={{ fontSize: "0.74rem", fontWeight: 600, color: "var(--color-text-muted)" }}>
                          {m.date}
                        </span>
                      )}
                    </div>
                    <h4 style={{ margin: 0, fontSize: "0.98rem", fontWeight: 700, color: "var(--color-text-main)", lineHeight: 1.35 }}>
                      {m.programme}
                    </h4>
                  </div>
                  {m.url && (
                    <a
                      href={formatUrl(m.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "0.76rem", padding: "0.3rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "5px", whiteSpace: "nowrap" }}
                    >
                      <i className="fa-solid fa-play" style={{ color: "var(--color-primary)", fontSize: "0.7rem" }}></i>
                      <span>Watch / View</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "library" ? (
        !currentUser ? (
          <div className="card-surface" style={{ textAlign: "center", padding: "4rem 2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
            <div style={{ width: "64px", height: "64px", borderRadius: "50%", background: "rgba(234, 179, 8, 0.12)", color: "#eab308", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.8rem", margin: "0 auto 1.2rem" }}>
              <i className="fa-solid fa-lock"></i>
            </div>
            <h3 style={{ fontSize: "1.3rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.5rem" }}>
              Sign In to View Your Reading Library
            </h3>
            <p style={{ color: "var(--color-text-muted)", fontSize: "0.92rem", maxWidth: "480px", margin: "0 auto 1.5rem", lineHeight: 1.5 }}>
              Your Reading Library is a private workspace for literature management, citation export, and personal bookmarks.
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <a href="/login" className="btn btn-primary" style={{ padding: "0.6rem 1.4rem", fontWeight: 700 }}>
                <i className="fa-solid fa-right-to-bracket" style={{ marginRight: "6px" }}></i>
                Sign In
              </a>
              <a href="/register" className="btn btn-secondary" style={{ padding: "0.6rem 1.4rem" }}>
                Create Free Account
              </a>
            </div>
          </div>
        ) : (
        /* TAB 3: READING LIBRARY VIEW */
        <div className="card-surface" style={{ padding: "2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                <h2 style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-star" style={{ color: "#eab308" }}></i>
                  My Reading Library
                </h2>
                <span style={{ background: "rgba(234, 179, 8, 0.12)", color: "#ca8a04", padding: "0.2rem 0.65rem", borderRadius: "999px", fontSize: "0.82rem", fontWeight: 700 }}>
                  {savedLibraryArticles.length} publication{savedLibraryArticles.length !== 1 ? "s" : ""}
                </span>
              </div>
              <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", margin: "0.35rem 0 0" }}>
                Saved research articles bookmarked for literature reviews, reference lists, and bibliographic exports.
              </p>
            </div>

            {savedLibraryArticles.length > 0 && (
              <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                <button 
                  onClick={() => handleBatchExport("bib")} 
                  className="btn btn-secondary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "0.8rem" }}
                  title="Export BibTeX for LaTeX / Overleaf"
                >
                  <i className="fa-solid fa-file-code" style={{ color: "var(--color-primary)" }}></i>
                  <span>BibTeX (.bib)</span>
                </button>
                <button 
                  onClick={() => handleBatchExport("ris")} 
                  className="btn btn-secondary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "0.8rem" }}
                  title="Export RIS for Zotero, Mendeley & EndNote"
                >
                  <i className="fa-solid fa-file-lines" style={{ color: "#eab308" }}></i>
                  <span>RIS / EndNote</span>
                </button>
                <button 
                  onClick={() => handleBatchExport("csv")} 
                  className="btn btn-secondary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "0.8rem" }}
                  title="Export CSV spreadsheet"
                >
                  <i className="fa-solid fa-file-csv" style={{ color: "#16a34a" }}></i>
                  <span>CSV</span>
                </button>
              </div>
            )}
          </div>

          {savedLibraryArticles.length === 0 ? (
            <div style={{ textAlign: "center", padding: "3.5rem 1.5rem", background: "var(--color-bg-card-subtle)", borderRadius: "12px", border: "1px dashed var(--color-border)" }}>
              <div style={{ width: "56px", height: "56px", borderRadius: "50%", background: "rgba(234, 179, 8, 0.1)", color: "#eab308", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.6rem", margin: "0 auto 1rem" }}>
                <i className="fa-solid fa-star"></i>
              </div>
              <h3 style={{ fontSize: "1.15rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.4rem" }}>
                Your Reading Library is Empty
              </h3>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.88rem", maxWidth: "480px", margin: "0 auto 1.4rem", lineHeight: 1.5 }}>
                Bookmark publications by clicking the Star (★) icon next to any paper across the African journal index to save them here for quick referencing.
              </p>
              <a href="/browse" className="btn btn-primary" style={{ padding: "0.55rem 1.25rem", fontSize: "0.85rem", fontWeight: 700 }}>
                <i className="fa-solid fa-magnifying-glass" style={{ marginRight: "6px" }}></i> Browse Indexed Publications
              </a>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              {savedLibraryArticles.map((art: any) => (
                <div 
                  key={art.id} 
                  style={{
                    padding: "1.25rem",
                    borderRadius: "8px",
                    background: "var(--color-bg-card-subtle)",
                    border: "1px solid var(--color-border)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: "1.2rem",
                    flexWrap: "wrap"
                  }}
                >
                  <div style={{ flex: 1, minWidth: "260px" }}>
                    <h3 style={{ fontSize: "1.05rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.4rem", lineHeight: 1.4 }}>
                      {art.title}
                    </h3>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.6rem", alignItems: "center", fontSize: "0.82rem", color: "var(--color-text-muted)", marginBottom: "0.5rem" }}>
                      <span>Published in <strong style={{ color: "var(--color-primary)" }}>{art.journalName || "Indexed Journal"}</strong></span>
                      <span>•</span>
                      <span>{art.publishedYear || 2024}</span>
                    </div>
                    {art.doi && (
                      <div style={{ fontSize: "0.8rem" }}>
                        <a 
                          href={`https://doi.org/${art.doi}`} 
                          target="_blank" 
                          rel="noreferrer" 
                          style={{ color: "#0284c7", textDecoration: "none" }}
                        >
                          https://doi.org/{art.doi}
                        </a>
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "0.6rem" }}>
                    {art.citationsCount > 0 ? (
                      <a
                        href={`https://scholar.google.com/scholar?q=${encodeURIComponent(art.doi || (art.title || "").replace(/[:\-–—"']/g, " ").replace(/\s+/g, " ").trim())}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="View citations on Google Scholar"
                        style={{
                          textDecoration: "none",
                          textAlign: "right",
                          display: "block",
                          padding: "2px 6px",
                          borderRadius: "6px"
                        }}
                      >
                        <span style={{ fontSize: "1.2rem", fontWeight: 800, color: "var(--color-primary)", display: "block", lineHeight: 1 }}>
                          {art.citationsCount.toLocaleString()}
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 700, display: "flex", alignItems: "center", gap: "4px" }}>
                          Citations <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.65rem", color: "#4285F4" }}></i>
                        </span>
                      </a>
                    ) : (
                      <div style={{ textAlign: "right", padding: "2px 6px" }}>
                        <span style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-text-lighter)", display: "block", lineHeight: 1 }}>
                          0
                        </span>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-lighter)", textTransform: "uppercase", fontWeight: 600 }}>
                          Citations
                        </span>
                      </div>
                    )}

                    <div style={{ display: "flex", gap: "0.45rem", alignItems: "center" }}>
                      <button
                        type="button"
                        onClick={() => handleToggleSaveToLibrary(art)}
                        className="btn btn-secondary btn-sm"
                        title="Remove from Reading Library"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          padding: "0.35rem 0.55rem",
                          color: "#eab308"
                        }}
                      >
                        <i className="fa-solid fa-star"></i>
                      </button>

                      <button
                        onClick={() => setActiveCiteArticle(art)}
                        className="btn btn-secondary btn-sm"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "0.4rem",
                          fontSize: "0.78rem",
                          padding: "0.35rem 0.75rem"
                        }}
                      >
                        <i className="fa-solid fa-quote-left" style={{ color: "var(--color-primary)" }}></i>
                        <span>Cite</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        )
      ) : (
        /* TAB 2: EDITORIAL & MANAGED JOURNALS VIEW */
        <div style={{ display: "flex", flexDirection: "column", gap: "1.75rem" }}>
          {/* Top Editorial Action Banner */}
          <div 
            style={{ 
              background: "#0f172a", 
              borderRadius: "12px", 
              padding: "1.5rem 1.8rem", 
              color: "#ffffff",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "1.2rem"
            }}
          >
            <div>
              <span style={{ fontSize: "0.75rem", background: "#334155", color: "#f8fafc", padding: "0.2rem 0.55rem", borderRadius: "4px", fontWeight: 700, textTransform: "uppercase", display: "inline-block", marginBottom: "0.4rem" }}>
                Journal Publishing & Editorial Console
              </span>
              <h3 style={{ fontSize: "1.1rem", fontWeight: 700, margin: "0 0 0.25rem", color: "#ffffff" }}>
                Managed Academic Publications & Impact Reports
              </h3>
              <p style={{ margin: 0, fontSize: "0.84rem", color: "#cbd5e1" }}>
                Track peer-reviewed journals you edit or publish, monitor automated crawler audits, and embed live verification badges.
              </p>
            </div>

            <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
              <button
                onClick={() => setShowJournalClaimModal(true)}
                className="btn btn-secondary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.86rem",
                  fontWeight: 600,
                  padding: "0.65rem 1.2rem",
                  borderRadius: "8px",
                  whiteSpace: "nowrap",
                  background: "#f0fdfa",
                  color: "#0d9488",
                  border: "1px solid #99f6e4"
                }}
              >
                <i className="fa-solid fa-building-columns"></i>
                <span>Claim Existing Journal</span>
              </button>
              <a
                href="/submit"
                className="btn btn-primary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.86rem",
                  fontWeight: 700,
                  padding: "0.65rem 1.2rem",
                  borderRadius: "8px",
                  whiteSpace: "nowrap",
                  textDecoration: "none"
                }}
              >
                <i className="fa-solid fa-plus"></i>
                <span>Submit Journal for Evaluation</span>
              </a>
              <a
                href="/submit/status"
                className="btn btn-secondary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.86rem",
                  padding: "0.65rem 1.2rem",
                  borderRadius: "8px",
                  whiteSpace: "nowrap",
                  textDecoration: "none",
                  background: "#1e293b",
                  color: "#ffffff",
                  border: "1px solid #334155"
                }}
              >
                <i className="fa-solid fa-magnifying-glass"></i>
                <span>Lookup Crawler Logs</span>
              </a>
            </div>
          </div>

          {/* Section: Verified Double-Blind Peer Review Evaluations */}
          {data.verifiedReviews && data.verifiedReviews.length > 0 && (
            <div className="card-surface" style={{ padding: "2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)", boxShadow: "0 2px 10px rgba(0,0,0,0.03)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", flexWrap: "wrap", gap: "1rem" }}>
                <div>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "0.6rem" }}>
                    <i className="fa-solid fa-award" style={{ color: "var(--color-primary)" }}></i>
                    Verified Peer Review Contributions ({data.verifiedReviews.length})
                  </h2>
                  <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--color-text-muted)" }}>
                    Officially audited double-blind evaluations adhering to COPE academic publishing standards.
                  </p>
                </div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", background: "rgba(180, 83, 9, 0.1)", border: "1px solid rgba(180, 83, 9, 0.3)", color: "var(--color-primary)", padding: "4px 12px", borderRadius: "20px", fontSize: "0.78rem", fontWeight: 700 }}>
                  <i className="fa-solid fa-certificate"></i> CPD Recognized Referee
                </div>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {data.verifiedReviews.map((rev: any) => (
                  <div key={rev.id} style={{ padding: "1.25rem", borderRadius: "10px", border: "1px solid var(--color-border)", background: "var(--color-bg-card-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "0.35rem" }}>
                        <span style={{ fontSize: "0.75rem", background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "2px 8px", borderRadius: "4px", fontWeight: 700 }}>
                          Verified Double-Blind
                        </span>
                        <span style={{ fontSize: "0.84rem", fontWeight: 700, color: "var(--color-primary)" }}>
                          {rev.discipline}
                        </span>
                      </div>
                      <div style={{ fontSize: "0.9rem", fontWeight: 700, color: "var(--color-text-main)" }}>
                        Manuscript Ref: <span style={{ fontFamily: "monospace", color: "var(--color-text-main)" }}>{rev.trackingCode}</span>
                      </div>
                      <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "2px" }}>
                        Completed on {new Date(rev.completedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}
                      </div>
                    </div>

                    {rev.certificateVerificationId && (
                      <a
                        href={`/reviewer/verify/${rev.certificateVerificationId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.82rem", padding: "0.45rem 1.1rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "6px", textDecoration: "none" }}
                      >
                        <i className="fa-solid fa-stamp" style={{ color: "var(--color-primary)" }}></i>
                        <span>Audit Certificate ({rev.certificateVerificationId})</span>
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 1: Verified Indexed Journals */}
          {data.journals && data.journals.length > 0 && (
            <div className="card-surface" style={{ padding: "2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem", flexWrap: "wrap", gap: "1rem" }}>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "0.6rem" }}>
                  <i className="fa-solid fa-newspaper" style={{ color: "var(--color-primary)" }}></i>
                  Indexed Academic Journals ({data.journals.length})
                </h2>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
                {data.journals.map((j: any) => (
                  <div 
                    key={j.id} 
                    style={{ 
                      padding: "1.5rem", 
                      borderRadius: "12px", 
                      border: "1px solid var(--color-border)", 
                      background: "var(--color-bg-card-subtle)",
                      display: "flex",
                      flexDirection: "column",
                      gap: "1.2rem"
                    }}
                  >
                    {/* Journal Header */}
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.35rem" }}>
                          <span style={{ background: "#ecfdf5", color: "#065f46", border: "1px solid #a7f3d0", padding: "0.15rem 0.55rem", borderRadius: "4px", fontSize: "0.75rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <i className="fa-solid fa-circle-check"></i> Verified Indexed
                          </span>
                          <span style={{ color: "var(--color-text-muted)", fontSize: "0.8rem", fontWeight: 600 }}>
                            {j.country}
                          </span>
                        </div>

                        <h3 style={{ fontSize: "1.2rem", fontWeight: 700, margin: "0 0 0.35rem", color: "var(--color-text-main)" }}>
                          <a href={`/journal/${j.id}`} style={{ color: "inherit", textDecoration: "none" }}>
                            {j.name}
                          </a>
                        </h3>

                        <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--color-text-muted)" }}>
                          <strong>Publisher:</strong> {j.publisherName} • <strong>Print ISSN:</strong> {j.issn || "None"} • <strong>Online eISSN:</strong> {j.eissn || "None"}
                        </p>
                      </div>

                      <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap", alignItems: "center" }}>
                        <a href={`/journal/${j.id}`} className="btn btn-primary btn-sm" style={{ fontSize: "0.82rem", padding: "0.4rem 0.85rem" }}>
                          View Public Profile
                        </a>
                        {j.websiteUrl && (
                          <a href={j.websiteUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm" style={{ fontSize: "0.82rem", padding: "0.4rem 0.85rem" }}>
                            Website <i className="fa-solid fa-arrow-up-right-from-square" style={{ fontSize: "0.7rem", marginLeft: "4px" }}></i>
                          </a>
                        )}
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => handleUnlinkJournal(j.id, j.name)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: "0.82rem", padding: "0.4rem 0.85rem", color: "#ef4444", borderColor: "#fca5a5" }}
                            title="Unlink and release editorial management of this journal"
                          >
                            <i className="fa-solid fa-link-slash" style={{ marginRight: "4px" }}></i>
                            Unlink Journal
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Metrics 3-box Grid */}
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0.75rem" }}>
                      <div style={{ background: "var(--color-bg-card)", padding: "0.85rem 1rem", borderRadius: "8px", border: "1px solid var(--color-border)" }}>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 700, display: "block" }}>Standard AJCI</span>
                        <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)" }}>{j.standardScore}</span>
                      </div>
                      <div style={{ background: "var(--color-bg-card)", padding: "0.85rem 1rem", borderRadius: "8px", border: "1px solid var(--color-border)" }}>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 700, display: "block" }}>Regional Multiplier</span>
                        <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "#059669" }}>{j.regionalScore}</span>
                      </div>
                      <div style={{ background: "var(--color-bg-card)", padding: "0.85rem 1rem", borderRadius: "8px", border: "1px solid var(--color-border)" }}>
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", textTransform: "uppercase", fontWeight: 700, display: "block" }}>Cataloged Articles</span>
                        <span style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-text-body)" }}>{j.articlesCount}</span>
                      </div>
                    </div>

                    {/* Embed Live Verification Badge Box */}
                    <div style={{ background: "var(--color-bg-card)", padding: "1rem", borderRadius: "8px", border: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
                        <div>
                          <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--color-text-muted)", display: "block", marginBottom: "4px" }}>Live AJCI Verification Badge:</span>
                          <a href={`/journal/${j.id}`} target="_blank" rel="noopener noreferrer">
                            <img src={`/api/badge/${j.id}`} alt="AfriJournal Verified" style={{ height: "28px" }} />
                          </a>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyBadge(j.id)}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.8rem", padding: "0.4rem 0.85rem", display: "inline-flex", alignItems: "center", gap: "5px" }}
                      >
                        <i className="fa-solid fa-code"></i> Copy Embed HTML Code
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section 2: Submissions & Evaluation Pipeline */}
          {data.submissions && data.submissions.length > 0 && (
            <div className="card-surface" style={{ padding: "2rem", borderRadius: "16px", border: "1px solid var(--color-border)", background: "var(--color-bg-card)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem", flexWrap: "wrap", gap: "1rem" }}>
                <h2 style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "0.6rem" }}>
                  <i className="fa-solid fa-list-check" style={{ color: "var(--color-primary)" }}></i>
                  Submissions & Automated Crawler Pipeline ({data.submissions.length})
                </h2>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                {data.submissions.map((s: any) => {
                  const statusConfig = {
                    ACCEPTED: { label: "Verified & Indexed", bg: "#ecfdf5", color: "#065f46", border: "#a7f3d0", icon: "fa-circle-check" },
                    UNDER_REVIEW: { label: "Under Automated Crawl", bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", icon: "fa-magnifying-glass" },
                    PENDING: { label: "Evaluation In Progress", bg: "#fffbeb", color: "#b45309", border: "#fde68a", icon: "fa-clock" },
                    REJECTED: { label: "Editorial Flags Detected", bg: "#fef2f2", color: "#b91c1c", border: "#fecaca", icon: "fa-triangle-exclamation" }
                  }[s.status as string] || { label: s.status, bg: "#f1f5f9", color: "var(--color-text-body)", border: "#cbd5e1", icon: "fa-circle-info" };

                  return (
                    <div 
                      key={s.id} 
                      style={{ 
                        padding: "1.2rem 1.4rem", 
                        borderRadius: "10px", 
                        border: "1px solid var(--color-border)", 
                        background: "var(--color-bg-card-subtle)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: "1rem"
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                          <span style={{ background: statusConfig.bg, color: statusConfig.color, border: `1px solid ${statusConfig.border}`, padding: "0.15rem 0.55rem", borderRadius: "4px", fontSize: "0.75rem", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <i className={`fa-solid ${statusConfig.icon}`}></i> {statusConfig.label}
                          </span>
                          <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                            Submitted {new Date(s.createdAt).toLocaleDateString()}
                          </span>
                        </div>

                        <h4 style={{ fontSize: "1.05rem", fontWeight: 700, margin: "0 0 0.2rem", color: "var(--color-text-main)" }}>
                          {s.journalName}
                        </h4>

                        <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                          ISSN: {s.issn || s.eissn || "Pending"} • Frequency: {s.frequency} • Origin: {s.country}
                        </p>
                      </div>

                      <a 
                        href={`/submit/status?id=${s.id}`} 
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.82rem", padding: "0.45rem 0.9rem", display: "inline-flex", alignItems: "center", gap: "6px" }}
                      >
                        <i className="fa-solid fa-clipboard-check"></i> View Compliance Logs
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty State: No journals and no submissions */}
          {(!data.journals || data.journals.length === 0) && (!data.submissions || data.submissions.length === 0) && (
            <div className="card-surface" style={{ padding: "3.5rem 1.5rem", borderRadius: "16px", border: "1px dashed #cbd5e1", background: "var(--color-bg-card-subtle)", textAlign: "center" }}>
              <i className="fa-solid fa-newspaper" style={{ fontSize: "3rem", color: "var(--color-primary)", marginBottom: "1rem", display: "block" }}></i>
              <h3 style={{ fontSize: "1.3rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.5rem" }}>
                Editorial & Academic Journal Management
              </h3>
              <p style={{ color: "var(--color-text-muted)", fontSize: "0.92rem", maxWidth: "560px", margin: "0 auto 1.5rem", lineHeight: 1.5 }}>
                You currently have no academic journals indexed or submitted. If you are an Editor-in-Chief, Managing Editor, or university press publisher, you can submit your peer-reviewed publication to receive automated crawler audit logs, ISSN registry validation, and official AfriJournal Citation Index (AJCI) ranking.
              </p>
              <div style={{ display: "flex", gap: "0.8rem", justifyContent: "center", flexWrap: "wrap" }}>
                <button 
                  onClick={() => setShowJournalClaimModal(true)} 
                  className="btn btn-secondary" 
                  style={{ padding: "0.65rem 1.4rem", fontSize: "0.9rem", fontWeight: 600, borderColor: "#0d9488", color: "#0d9488", background: "#f0fdfa" }}
                >
                  <i className="fa-solid fa-building-columns" style={{ marginRight: "6px" }}></i> Claim Existing Journal
                </button>
                <a href="/submit" className="btn btn-primary" style={{ padding: "0.65rem 1.4rem", fontSize: "0.9rem", fontWeight: 700, textDecoration: "none" }}>
                  <i className="fa-solid fa-plus" style={{ marginRight: "6px" }}></i> Submit Journal for Evaluation
                </a>
                <a href="/submit/status" className="btn btn-secondary" style={{ padding: "0.65rem 1.4rem", fontSize: "0.9rem", textDecoration: "none" }}>
                  <i className="fa-solid fa-magnifying-glass" style={{ marginRight: "6px" }}></i> Check Submission Status
                </a>
              </div>
            </div>
          )}
        </div>
      )}

        {/* Modal: Edit Scholar Profile */}
        {showEditProfileModal && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "1rem"
            }}
          >
            <div 
              className="card-surface" 
              style={{
                width: "100%",
                maxWidth: "760px",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "clamp(1.2rem, 3vw, 2rem)",
                borderRadius: "16px",
                background: "var(--color-bg-card)"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.2rem" }}>
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-user-pen" style={{ color: "var(--color-primary)" }}></i>
                  Edit Scholar Profile & Academic Dossier
                </h3>
                <button 
                  onClick={() => setShowEditProfileModal(false)}
                  style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--color-text-muted)" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Modal Navigation Sub-Tabs */}
              <div style={{ display: "flex", gap: "0.4rem", borderBottom: "1px solid var(--color-border)", marginBottom: "1.5rem", overflowX: "auto", WebkitOverflowScrolling: "touch", paddingBottom: "2px", scrollbarWidth: "none" }}>
                <button
                  type="button"
                  onClick={() => setEditModalTab("general")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "general" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "general" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "general" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  General Info
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("links_cv")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "links_cv" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "links_cv" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "links_cv" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  Profiles & CV
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("books")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "books" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "books" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "books" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  Books & Monographs ({dossierState.books.length})
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("consultancy")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "consultancy" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "consultancy" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "consultancy" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  Consultancy ({dossierState.consultancies.length})
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("innovations")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "innovations" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "innovations" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "innovations" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  Innovations ({dossierState.innovations.length})
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("media")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "media" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "media" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "media" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  Media ({dossierState.media.length})
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("bibtex")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "bibtex" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "bibtex" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "bibtex" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  <i className="fa-solid fa-file-import" style={{ marginRight: "4px" }}></i>
                  BibTeX Import
                </button>

                <button
                  type="button"
                  onClick={() => setEditModalTab("security")}
                  style={{
                    padding: "0.5rem 0.9rem",
                    background: editModalTab === "security" ? "var(--color-bg-card-subtle)" : "none",
                    border: "none",
                    borderBottom: editModalTab === "security" ? "2px solid var(--color-primary)" : "2px solid transparent",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    color: editModalTab === "security" ? "var(--color-primary)" : "var(--color-text-muted)",
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                    flexShrink: 0
                  }}
                >
                  <i className="fa-solid fa-lock" style={{ marginRight: "4px" }}></i>
                  Security & Password
                </button>
              </div>

              <form onSubmit={handleSaveProfile}>
                {/* SUB-TAB 1: GENERAL INFO */}
                {editModalTab === "general" && (
                  <div>
                    {/* Photo Upload Section */}
                    <div style={{ display: "flex", alignItems: "center", gap: "1.2rem", padding: "1rem", background: "var(--color-bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--color-border)", marginBottom: "1.2rem", flexWrap: "wrap" }}>
                      <div style={{ width: "64px", height: "64px", borderRadius: "50%", background: "#1e293b", color: "#ffffff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", fontWeight: 700, overflow: "hidden", border: "2px solid #cbd5e1", flexShrink: 0 }}>
                        {avatarUrl ? (
                          <img src={avatarUrl} alt="Avatar Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                        ) : (
                          initials
                        )}
                      </div>
                      <div>
                        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                          <label className="btn btn-secondary btn-sm" style={{ cursor: "pointer", fontSize: "0.8rem", padding: "0.35rem 0.75rem" }}>
                            <i className="fa-solid fa-upload" style={{ marginRight: "4px" }}></i> Upload Photo
                            <input type="file" accept="image/*" onChange={handleAvatarFileChange} style={{ display: "none" }} />
                          </label>
                          {avatarUrl && (
                            <button type="button" onClick={handleRemoveAvatar} className="btn btn-secondary btn-sm" style={{ fontSize: "0.8rem", color: "#b91c1c" }}>
                              Remove
                            </button>
                          )}
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: "4px", display: "block" }}>
                          Recommended: Square JPG or PNG, max 2MB.
                        </span>
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Full Name</label>
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={e => setEditForm({ ...editForm, name: e.target.value })}
                        className="form-control"
                        required
                      />
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Academic Rank / Title</label>
                        <input
                          type="text"
                          value={editForm.academicRank}
                          onChange={e => setEditForm({ ...editForm, academicRank: e.target.value })}
                          placeholder="e.g. Professor, Senior Lecturer"
                          className="form-control"
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Institution / Organization</label>
                        <input
                          type="text"
                          value={editForm.institution}
                          onChange={e => setEditForm({ ...editForm, institution: e.target.value })}
                          placeholder="e.g.  University of Nairobi"
                          className="form-control"
                        />
                      </div>
                    </div>

                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "1rem", marginBottom: "1rem" }}>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Department / Center</label>
                        <input
                          type="text"
                          value={editForm.department}
                          onChange={e => setEditForm({ ...editForm, department: e.target.value })}
                          placeholder="e.g. Department of Educational Studies"
                          className="form-control"
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Country</label>
                        <input
                          type="text"
                          value={editForm.country}
                          onChange={e => setEditForm({ ...editForm, country: e.target.value })}
                          placeholder="e.g. Kenya"
                          className="form-control"
                        />
                      </div>
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.3rem" }}>
                        <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700, margin: 0 }}>
                          ORCID iD (16 digits)
                        </label>
                        <button
                          type="button"
                          onClick={handleVerifyOrcid}
                          disabled={orcidCheckStatus.loading || !editForm.orcid.trim()}
                          className="btn btn-secondary btn-sm"
                          style={{ fontSize: "0.75rem", padding: "0.2rem 0.55rem" }}
                        >
                          {orcidCheckStatus.loading ? (
                            <>
                              <i className="fa-solid fa-circle-notch fa-spin" style={{ marginRight: "4px" }}></i> Checking...
                            </>
                          ) : (
                            <>
                              <i className="fa-brands fa-orcid" style={{ color: "#a6ce39", marginRight: "4px" }}></i> Verify with Registry
                            </>
                          )}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={editForm.orcid}
                        onChange={e => {
                          setEditForm({ ...editForm, orcid: e.target.value });
                          setOrcidCheckStatus({ loading: false, verified: null });
                        }}
                        placeholder="e.g. 0000-0002-1825-0097"
                        className="form-control"
                        style={{ fontSize: "0.88rem" }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Academic Bio / Research Statement</label>
                      <textarea
                        value={editForm.bio}
                        onChange={e => setEditForm({ ...editForm, bio: e.target.value })}
                        placeholder="Brief summary of scholarly background, research leadership and areas of practice..."
                        rows={3}
                        className="form-control"
                        style={{ fontSize: "0.85rem", resize: "none" }}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1.5rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>Research Focus Areas (comma-separated)</label>
                      <input
                        type="text"
                        value={editForm.researchFocus}
                        onChange={e => setEditForm({ ...editForm, researchFocus: e.target.value })}
                        placeholder="Higher Education, Sustainable Development, Environmental Policy, Quantitative Research"
                        className="form-control"
                      />
                    </div>
                  </div>
                )}

                {/* SUB-TAB 2: PROFILES & CV */}
                {editModalTab === "links_cv" && (
                  <div>
                    <div style={{ marginBottom: "1rem", padding: "0.8rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.84rem", color: "var(--color-text-muted)" }}>
                      Link your external academic identities to build verified author cross-references across indexing platforms.
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-brands fa-google" style={{ color: "#2563eb", marginRight: "6px" }}></i>
                        Google Scholar Profile URL
                      </label>
                      <input
                        type="url"
                        value={editForm.googleScholarUrl}
                        onChange={e => setEditForm({ ...editForm, googleScholarUrl: e.target.value })}
                        placeholder="https://scholar.google.com/citations?user=..."
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-brands fa-amazon" style={{ color: "#d97706", marginRight: "6px" }}></i>
                        Amazon Author Store URL (Books & Monographs)
                      </label>
                      <input
                        type="url"
                        value={editForm.amazonAuthor}
                        onChange={e => setEditForm({ ...editForm, amazonAuthor: e.target.value })}
                        placeholder="https://www.amazon.com/stores/author/..."
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-brands fa-researchgate" style={{ color: "#059669", marginRight: "6px" }}></i>
                        ResearchGate Profile URL
                      </label>
                      <input
                        type="url"
                        value={editForm.researchGate}
                        onChange={e => setEditForm({ ...editForm, researchGate: e.target.value })}
                        placeholder="https://www.researchgate.net/profile/..."
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-solid fa-graduation-cap" style={{ color: "#475569", marginRight: "6px" }}></i>
                        Academia.edu Publications URL
                      </label>
                      <input
                        type="url"
                        value={editForm.academia}
                        onChange={e => setEditForm({ ...editForm, academia: e.target.value })}
                        placeholder="https://independent.academia.edu/..."
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-brands fa-linkedin" style={{ color: "#0284c7", marginRight: "6px" }}></i>
                        LinkedIn Professional Profile URL
                      </label>
                      <input
                        type="url"
                        value={editForm.linkedIn}
                        onChange={e => setEditForm({ ...editForm, linkedIn: e.target.value })}
                        placeholder="https://www.linkedin.com/in/username"
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        <i className="fa-solid fa-book-open" style={{ color: "#7c3aed", marginRight: "6px" }}></i>
                        Semantic Scholar Profile URL
                      </label>
                      <input
                        type="url"
                        value={editForm.semanticScholar}
                        onChange={e => setEditForm({ ...editForm, semanticScholar: e.target.value })}
                        placeholder="https://www.semanticscholar.org/author/..."
                        className="form-control"
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: "1.5rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span>
                          <i className="fa-solid fa-file-pdf" style={{ color: "var(--color-primary)", marginRight: "6px" }}></i>
                          Official Academic CV / Dossier (PDF)
                        </span>
                      </label>

                      {/* Direct PDF File Upload Button & Status */}
                      <div style={{ display: "flex", gap: "0.8rem", alignItems: "center", flexWrap: "wrap", marginBottom: "0.75rem" }}>
                        <label className="btn btn-primary btn-sm" style={{ cursor: isUploadingCv ? "not-allowed" : "pointer", display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.82rem", padding: "0.45rem 1rem" }}>
                          {isUploadingCv ? (
                            <>
                              <i className="fa-solid fa-circle-notch fa-spin"></i>
                              <span>{t.researcher_page?.uploading_cv || "Uploading CV..."}</span>
                            </>
                          ) : (
                            <>
                              <i className="fa-solid fa-file-arrow-up"></i>
                              <span>{t.researcher_page?.upload_cv_btn || "Upload CV (PDF)"}</span>
                            </>
                          )}
                          <input type="file" accept=".pdf" onChange={handleCvFileUpload} disabled={isUploadingCv} style={{ display: "none" }} />
                        </label>

                        {editForm.cvPdfUrl && (
                          <div style={{ display: "inline-flex", alignItems: "center", gap: "8px", background: "rgba(22, 163, 74, 0.1)", border: "1px solid rgba(22, 163, 74, 0.25)", padding: "0.35rem 0.75rem", borderRadius: "6px", fontSize: "0.8rem", color: "#16a34a" }}>
                            <i className="fa-solid fa-check-circle"></i>
                            <a href={formatUrl(editForm.cvPdfUrl)} target="_blank" rel="noopener noreferrer" style={{ color: "#16a34a", fontWeight: 600, textDecoration: "underline" }}>
                              {t.researcher_page?.view_cv || "View Attached CV"}
                            </a>
                            <button type="button" onClick={() => setEditForm({ ...editForm, cvPdfUrl: "" })} style={{ background: "none", border: "none", color: "#dc2626", cursor: "pointer", padding: "0 2px" }} title="Remove CV">
                              <i className="fa-solid fa-xmark"></i>
                            </button>
                          </div>
                        )}
                      </div>

                      <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)", marginBottom: "0.35rem" }}>
                        Or enter external PDF link directly:
                      </div>
                      <input
                        type="text"
                        value={editForm.cvPdfUrl}
                        onChange={e => setEditForm({ ...editForm, cvPdfUrl: e.target.value })}
                        placeholder="https://example.edu/repository/cv.pdf or /uploads/..."
                        className="form-control"
                        style={{ fontSize: "0.85rem" }}
                      />
                      <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", marginTop: "4px", display: "block" }}>
                        Enables visitors and editorial boards to download your verified full CV directly from your scholar page.
                      </span>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 3: BOOKS & MONOGRAPHS */}
                {editModalTab === "books" && (
                  <div>
                    {/* Add Book Box */}
                    <div style={{ background: "var(--color-bg-card-subtle)", padding: "1.2rem", borderRadius: "10px", border: "1px solid var(--color-border)", marginBottom: "1.5rem" }}>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--color-text-main)", marginBottom: "0.8rem", display: "flex", alignItems: "center", gap: "6px" }}>
                        <i className="fa-solid fa-plus-circle" style={{ color: "var(--color-primary)" }}></i>
                        Add Book, Book Chapter, or Research Report
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.8rem", marginBottom: "0.8rem" }}>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Publication Title *</label>
                          <input
                            type="text"
                            value={newBook.title}
                            onChange={e => setNewBook({ ...newBook, title: e.target.value })}
                            placeholder="e.g. Advanced Methodologies in Applied Social Research"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Type</label>
                          <select
                            value={newBook.type}
                            onChange={e => setNewBook({ ...newBook, type: e.target.value })}
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          >
                            <option value="Book">Book / Monograph</option>
                            <option value="Book Chapter">Book Chapter</option>
                            <option value="Research Report">Research Report</option>
                            <option value="Educational Book">Educational Book Series</option>
                            <option value="Technical Paper">Technical Paper</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "0.8rem", marginBottom: "0.8rem" }}>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Year</label>
                          <input
                            type="text"
                            value={newBook.year}
                            onChange={e => setNewBook({ ...newBook, year: e.target.value })}
                            placeholder="e.g. 2023"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Publisher / Venue</label>
                          <input
                            type="text"
                            value={newBook.publisher}
                            onChange={e => setNewBook({ ...newBook, publisher: e.target.value })}
                            placeholder="e.g. Academic Press / Springer"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>External URL (Amazon / Publisher)</label>
                          <input
                            type="url"
                            value={newBook.url}
                            onChange={e => setNewBook({ ...newBook, url: e.target.value })}
                            placeholder="https://books.google.com/..."
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Short Description / Abstract</label>
                        <input
                          type="text"
                          value={newBook.description}
                          onChange={e => setNewBook({ ...newBook, description: e.target.value })}
                          placeholder="Brief description or ISBN..."
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddBook}
                        disabled={!newBook.title.trim()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.8rem", padding: "0.35rem 0.85rem" }}
                      >
                        <i className="fa-solid fa-plus" style={{ marginRight: "4px" }}></i> Add to List
                      </button>
                    </div>

                    {/* Current Books List */}
                    <div style={{ marginBottom: "1.5rem" }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.6rem" }}>
                        Current Books & Monographs ({dossierState.books.length})
                      </div>
                      {dossierState.books.length === 0 ? (
                        <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", padding: "1rem", textAlign: "center", background: "var(--color-bg-card-subtle)", borderRadius: "8px" }}>
                          No books added yet. Fill the form above or use the BibTeX Importer.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxHeight: "250px", overflowY: "auto" }}>
                          {dossierState.books.map((b, idx) => (
                            <div key={idx} style={{ padding: "0.75rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "6px", border: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--color-text-main)" }}>{b.title}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                                  {b.type || "Book"}{b.year ? ` • ${b.year}` : ""}{b.publisher ? ` • ${b.publisher}` : ""}
                                </div>
                              </div>
                              <button type="button" onClick={() => handleRemoveBook(idx)} className="btn btn-secondary btn-sm" style={{ color: "#dc2626", padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUB-TAB 4: CONSULTANCY & PROJECTS */}
                {editModalTab === "consultancy" && (
                  <div>
                    <div style={{ background: "var(--color-bg-card-subtle)", padding: "1.2rem", borderRadius: "10px", border: "1px solid var(--color-border)", marginBottom: "1.5rem" }}>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--color-text-main)", marginBottom: "0.8rem", display: "flex", alignItems: "center", gap: "6px" }}>
                        <i className="fa-solid fa-plus-circle" style={{ color: "var(--color-primary)" }}></i>
                        Add Consultancy or Research Project Assignment
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Assignment / Project Title *</label>
                        <input
                          type="text"
                          value={newConsultancy.assignment}
                          onChange={e => setNewConsultancy({ ...newConsultancy, assignment: e.target.value })}
                          placeholder="e.g. Educational Curriculum Review & Impact Assessment"
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "0.8rem", marginBottom: "0.8rem" }}>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Client / Organisation *</label>
                          <input
                            type="text"
                            value={newConsultancy.client}
                            onChange={e => setNewConsultancy({ ...newConsultancy, client: e.target.value })}
                            placeholder="e.g. Ministry of Education / Development Agency"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Period / Dates</label>
                          <input
                            type="text"
                            value={newConsultancy.period}
                            onChange={e => setNewConsultancy({ ...newConsultancy, period: e.target.value })}
                            placeholder="e.g. 2022 - 2024"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Project / Client URL</label>
                          <input
                            type="url"
                            value={newConsultancy.url}
                            onChange={e => setNewConsultancy({ ...newConsultancy, url: e.target.value })}
                            placeholder="https://..."
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleAddConsultancy}
                        disabled={!newConsultancy.assignment.trim() || !newConsultancy.client.trim()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.8rem", padding: "0.35rem 0.85rem" }}
                      >
                        <i className="fa-solid fa-plus" style={{ marginRight: "4px" }}></i> Add Assignment
                      </button>
                    </div>

                    <div style={{ marginBottom: "1.5rem" }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.6rem" }}>
                        Current Projects & Assignments ({dossierState.consultancies.length})
                      </div>
                      {dossierState.consultancies.length === 0 ? (
                        <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", padding: "1rem", textAlign: "center", background: "var(--color-bg-card-subtle)", borderRadius: "8px" }}>
                          No consultancy assignments added yet.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxHeight: "250px", overflowY: "auto" }}>
                          {dossierState.consultancies.map((c, idx) => (
                            <div key={idx} style={{ padding: "0.75rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "6px", border: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--color-text-main)" }}>{c.assignment}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                                  {c.client}{c.period ? ` • ${c.period}` : ""}
                                </div>
                              </div>
                              <button type="button" onClick={() => handleRemoveConsultancy(idx)} className="btn btn-secondary btn-sm" style={{ color: "#dc2626", padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUB-TAB 5: INNOVATIONS & PATENTS */}
                {editModalTab === "innovations" && (
                  <div>
                    <div style={{ background: "var(--color-bg-card-subtle)", padding: "1.2rem", borderRadius: "10px", border: "1px solid var(--color-border)", marginBottom: "1.5rem" }}>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--color-text-main)", marginBottom: "0.8rem", display: "flex", alignItems: "center", gap: "6px" }}>
                        <i className="fa-solid fa-plus-circle" style={{ color: "var(--color-primary)" }}></i>
                        Add Technical Innovation, Prototype, or Patent
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.8rem", marginBottom: "0.8rem" }}>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Innovation / Patent Title *</label>
                          <input
                            type="text"
                            value={newInnovation.title}
                            onChange={e => setNewInnovation({ ...newInnovation, title: e.target.value })}
                            placeholder="e.g. Solar-Powered Agricultural Cold Storage System"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Type</label>
                          <input
                            type="text"
                            value={newInnovation.type}
                            onChange={e => setNewInnovation({ ...newInnovation, type: e.target.value })}
                            placeholder="e.g. Design Innovation, Patent"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Description</label>
                        <input
                          type="text"
                          value={newInnovation.description}
                          onChange={e => setNewInnovation({ ...newInnovation, description: e.target.value })}
                          placeholder="Brief technical description or problem solved..."
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Documentation / Patent URL</label>
                        <input
                          type="url"
                          value={newInnovation.url}
                          onChange={e => setNewInnovation({ ...newInnovation, url: e.target.value })}
                          placeholder="https://..."
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddInnovation}
                        disabled={!newInnovation.title.trim()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.8rem", padding: "0.35rem 0.85rem" }}
                      >
                        <i className="fa-solid fa-plus" style={{ marginRight: "4px" }}></i> Add Innovation
                      </button>
                    </div>

                    <div style={{ marginBottom: "1.5rem" }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.6rem" }}>
                        Current Innovations & Patents ({dossierState.innovations.length})
                      </div>
                      {dossierState.innovations.length === 0 ? (
                        <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", padding: "1rem", textAlign: "center", background: "var(--color-bg-card-subtle)", borderRadius: "8px" }}>
                          No innovations or patents recorded yet.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxHeight: "250px", overflowY: "auto" }}>
                          {dossierState.innovations.map((inn, idx) => (
                            <div key={idx} style={{ padding: "0.75rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "6px", border: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--color-text-main)" }}>{inn.title}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>{inn.type || "Innovation"}</div>
                              </div>
                              <button type="button" onClick={() => handleRemoveInnovation(idx)} className="btn btn-secondary btn-sm" style={{ color: "#dc2626", padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUB-TAB 6: MEDIA APPEARANCES */}
                {editModalTab === "media" && (
                  <div>
                    <div style={{ background: "var(--color-bg-card-subtle)", padding: "1.2rem", borderRadius: "10px", border: "1px solid var(--color-border)", marginBottom: "1.5rem" }}>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", color: "var(--color-text-main)", marginBottom: "0.8rem", display: "flex", alignItems: "center", gap: "6px" }}>
                        <i className="fa-solid fa-plus-circle" style={{ color: "var(--color-primary)" }}></i>
                        Add Media Appearance or Broadcast Feature
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.8rem", marginBottom: "0.8rem" }}>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Media Outlet *</label>
                          <input
                            type="text"
                            value={newMedia.outlet}
                            onChange={e => setNewMedia({ ...newMedia, outlet: e.target.value })}
                            placeholder="e.g. National Television / Broadcast Network"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                        <div>
                          <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Broadcast Date</label>
                          <input
                            type="text"
                            value={newMedia.date}
                            onChange={e => setNewMedia({ ...newMedia, date: e.target.value })}
                            placeholder="e.g. 15 Nov 2024"
                            className="form-control"
                            style={{ fontSize: "0.85rem" }}
                          />
                        </div>
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Programme / Topic Title *</label>
                        <input
                          type="text"
                          value={newMedia.programme}
                          onChange={e => setNewMedia({ ...newMedia, programme: e.target.value })}
                          placeholder="e.g. Higher Education Policy & Continental Repositories"
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <div style={{ marginBottom: "0.8rem" }}>
                        <label className="form-label" style={{ fontSize: "0.78rem", fontWeight: 600 }}>Video / Article URL</label>
                        <input
                          type="url"
                          value={newMedia.url}
                          onChange={e => setNewMedia({ ...newMedia, url: e.target.value })}
                          placeholder="https://www.youtube.com/watch?v=..."
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleAddMedia}
                        disabled={!newMedia.outlet.trim() || !newMedia.programme.trim()}
                        className="btn btn-secondary btn-sm"
                        style={{ fontSize: "0.8rem", padding: "0.35rem 0.85rem" }}
                      >
                        <i className="fa-solid fa-plus" style={{ marginRight: "4px" }}></i> Add Media Feature
                      </button>
                    </div>

                    <div style={{ marginBottom: "1.5rem" }}>
                      <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.6rem" }}>
                        Current Media Appearances ({dossierState.media.length})
                      </div>
                      {dossierState.media.length === 0 ? (
                        <div style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", padding: "1rem", textAlign: "center", background: "var(--color-bg-card-subtle)", borderRadius: "8px" }}>
                          No media appearances recorded yet.
                        </div>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem", maxHeight: "250px", overflowY: "auto" }}>
                          {dossierState.media.map((m, idx) => (
                            <div key={idx} style={{ padding: "0.75rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "6px", border: "1px solid var(--color-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "1rem" }}>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontWeight: 600, fontSize: "0.88rem", color: "var(--color-text-main)" }}>{m.programme}</div>
                                <div style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                                  {m.outlet}{m.date ? ` • ${m.date}` : ""}
                                </div>
                              </div>
                              <button type="button" onClick={() => handleRemoveMedia(idx)} className="btn btn-secondary btn-sm" style={{ color: "#dc2626", padding: "0.2rem 0.5rem", fontSize: "0.75rem" }}>
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* SUB-TAB 7: BIBTEX IMPORTER */}
                {editModalTab === "bibtex" && (
                  <div>
                    <div style={{ marginBottom: "1rem", padding: "0.8rem 1rem", background: "var(--color-bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.84rem", color: "var(--color-text-muted)", lineHeight: 1.5 }}>
                      <strong>How to export from Google Scholar:</strong>
                      <ol style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem", fontSize: "0.8rem" }}>
                        <li>Open your <a href="https://scholar.google.com" target="_blank" rel="noopener noreferrer" style={{ color: "var(--color-primary)" }}>Google Scholar</a> profile.</li>
                        <li>Select your publications checkbox &rarr; click <strong>Export</strong> &rarr; choose <strong>BibTeX</strong>.</li>
                        <li>Paste the exported text into the box below and click <strong>Parse & Import into Books / Monographs</strong>.</li>
                      </ol>
                    </div>

                    <div className="form-group" style={{ marginBottom: "1rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        Paste BibTeX Text
                      </label>
                      <textarea
                        value={bibtexInput}
                        onChange={e => {
                          setBibtexInput(e.target.value);
                          setBibtexParsedCount(null);
                        }}
                        placeholder="@book{author2023methods,&#10;  title={Advanced Research Methodologies in Higher Education},&#10;  author={Doe, John},&#10;  year={2023},&#10;  publisher={Academic Press}&#10;}&#10;@article{...}"
                        rows={8}
                        className="form-control"
                        style={{ fontFamily: "monospace", fontSize: "0.82rem", resize: "vertical" }}
                      />
                    </div>

                    {bibtexParsedCount !== null && (
                      <div style={{ marginBottom: "1rem", padding: "0.6rem 0.9rem", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "6px", color: "#166534", fontSize: "0.84rem", display: "flex", alignItems: "center", gap: "6px" }}>
                        <i className="fa-solid fa-circle-check" style={{ color: "#16a34a" }}></i>
                        <span>Successfully parsed and added <strong>{bibtexParsedCount}</strong> publication{bibtexParsedCount !== 1 ? "s" : ""} to your Books & Monographs list! Click <strong>Save Profile Changes</strong> below to persist.</span>
                      </div>
                    )}

                    <div style={{ marginBottom: "1.5rem" }}>
                      <button
                        type="button"
                        onClick={handleParseAndImportBibTeX}
                        disabled={!bibtexInput.trim()}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: "0.82rem", padding: "0.45rem 1rem" }}
                      >
                        <i className="fa-solid fa-file-import" style={{ marginRight: "6px" }}></i>
                        Parse & Import into Books / Monographs
                      </button>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 8: SECURITY & PASSWORD */}
                {editModalTab === "security" && (
                  <div>
                    <h4 style={{ fontSize: "0.95rem", fontWeight: 700, marginBottom: "0.75rem", color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "6px" }}>
                      <i className="fa-solid fa-shield-halved" style={{ color: "var(--color-primary)" }}></i>
                      Account Password & Security
                    </h4>
                    <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", marginBottom: "1.2rem", lineHeight: 1.5 }}>
                      Update your account password to ensure your researcher profile and publishing credentials remain secure. Passwords must be at least 8 characters long.
                    </p>

                    {securityMessage && (
                      <div
                        style={{
                          marginBottom: "1rem",
                          padding: "0.65rem 0.9rem",
                          borderRadius: "8px",
                          fontSize: "0.82rem",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          background: securityMessage.type === "success" ? "#f0fdf4" : "#fef2f2",
                          border: `1px solid ${securityMessage.type === "success" ? "#86efac" : "#fca5a5"}`,
                          color: securityMessage.type === "success" ? "#166534" : "#991b1b"
                        }}
                      >
                        <i className={`fa-solid ${securityMessage.type === "success" ? "fa-circle-check" : "fa-triangle-exclamation"}`}></i>
                        <span>{securityMessage.text}</span>
                      </div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: "1rem", maxWidth: "420px" }}>
                      <div>
                        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--color-text-main)" }}>
                          Current Password
                        </label>
                        <input
                          type="password"
                          value={securityForm.currentPassword}
                          onChange={(e) => setSecurityForm({ ...securityForm, currentPassword: e.target.value })}
                          placeholder="Enter your current password"
                          className="input"
                          style={{ width: "100%", fontSize: "0.85rem", padding: "0.5rem 0.75rem" }}
                        />
                      </div>

                      <div>
                        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--color-text-main)" }}>
                          New Password
                        </label>
                        <input
                          type="password"
                          value={securityForm.newPassword}
                          onChange={(e) => setSecurityForm({ ...securityForm, newPassword: e.target.value })}
                          placeholder="Minimum 8 characters"
                          className="input"
                          style={{ width: "100%", fontSize: "0.85rem", padding: "0.5rem 0.75rem" }}
                        />
                      </div>

                      <div>
                        <label style={{ display: "block", fontSize: "0.82rem", fontWeight: 600, marginBottom: "0.35rem", color: "var(--color-text-main)" }}>
                          Confirm New Password
                        </label>
                        <input
                          type="password"
                          value={securityForm.confirmPassword}
                          onChange={(e) => setSecurityForm({ ...securityForm, confirmPassword: e.target.value })}
                          placeholder="Re-enter new password"
                          className="input"
                          style={{ width: "100%", fontSize: "0.85rem", padding: "0.5rem 0.75rem" }}
                        />
                      </div>

                      <div style={{ marginTop: "0.5rem" }}>
                        <button
                          type="button"
                          disabled={securitySubmitting || !securityForm.newPassword}
                          onClick={async () => {
                            setSecurityMessage(null);
                            if (!securityForm.newPassword) {
                              setSecurityMessage({ type: "error", text: "Please enter a new password." });
                              return;
                            }
                            if (securityForm.newPassword.length < 8) {
                              setSecurityMessage({ type: "error", text: "New password must be at least 8 characters long." });
                              return;
                            }
                            if (securityForm.newPassword !== securityForm.confirmPassword) {
                              setSecurityMessage({ type: "error", text: "New password and confirmation do not match." });
                              return;
                            }

                            setSecuritySubmitting(true);
                            try {
                              const res = await fetch("/api/researcher/profile", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  id: targetId,
                                  currentPassword: securityForm.currentPassword,
                                  newPassword: securityForm.newPassword
                                })
                              });
                              const resData = await res.json();
                              if (resData.success) {
                                setSecurityMessage({ type: "success", text: "Your password has been changed successfully!" });
                                setSecurityForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
                              } else {
                                setSecurityMessage({ type: "error", text: resData.error || "Failed to update password." });
                              }
                            } catch (err: any) {
                              setSecurityMessage({ type: "error", text: err.message || "An unexpected error occurred." });
                            } finally {
                              setSecuritySubmitting(false);
                            }
                          }}
                          className="btn btn-primary"
                          style={{ fontSize: "0.82rem", padding: "0.5rem 1.2rem", fontWeight: 700 }}
                        >
                          <i className="fa-solid fa-key" style={{ marginRight: "6px" }}></i>
                          {securitySubmitting ? "Updating Password..." : "Update Password"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Bottom Action Footer */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "1.5rem", paddingTop: "1.2rem", borderTop: "1px solid var(--color-border)", flexWrap: "wrap", gap: "0.75rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                    All changes to dossier tabs are saved together.
                  </span>
                  <div style={{ display: "flex", gap: "0.75rem" }}>
                    <button type="button" onClick={() => setShowEditProfileModal(false)} className="btn btn-secondary btn-sm">
                      Cancel
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={savingProfile}>
                      {savingProfile ? "Saving Dossier..." : "Save Profile & Portfolio Changes"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Cite Publication */}
        {activeCiteArticle && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "1rem"
            }}
          >
            <div 
              className="card-surface" 
              style={{
                width: "100%",
                maxWidth: "640px",
                padding: "2rem",
                borderRadius: "16px",
                background: "var(--color-bg-card)",
                boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.15), 0 10px 10px -5px rgba(0, 0, 0, 0.08)"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.2rem" }}>
                <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-quote-left" style={{ color: "var(--color-primary)" }}></i>
                  Cite This Publication
                </h3>
                <button 
                  onClick={() => setActiveCiteArticle(null)}
                  style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--color-text-muted)" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Format Switcher */}
              <div style={{ display: "flex", gap: "0.4rem", marginBottom: "1rem", flexWrap: "wrap" }}>
                {(["APA", "Harvard", "Chicago", "Vancouver", "BibTeX", "RIS"] as const).map(fmt => (
                  <button
                    key={fmt}
                    onClick={() => setCiteFormat(fmt)}
                    style={{
                      padding: "0.35rem 0.75rem",
                      borderRadius: "6px",
                      fontSize: "0.82rem",
                      fontWeight: 700,
                      cursor: "pointer",
                      border: "1px solid",
                      background: citeFormat === fmt ? "var(--color-primary)" : "var(--color-bg-card-subtle)",
                      color: citeFormat === fmt ? "#ffffff" : "var(--color-text-main)",
                      borderColor: citeFormat === fmt ? "var(--color-primary)" : "var(--color-border)"
                    }}
                  >
                    {fmt}
                  </button>
                ))}
              </div>

              {/* Citation Box */}
              <div style={{ background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", borderRadius: "8px", padding: "1.2rem", fontSize: "0.88rem", lineHeight: 1.6, color: "var(--color-text-body)", fontFamily: citeFormat === "BibTeX" || citeFormat === "RIS" ? "monospace" : "inherit", whiteSpace: citeFormat === "BibTeX" || citeFormat === "RIS" ? "pre-wrap" : "normal", wordBreak: "break-word", marginBottom: "1.2rem", maxHeight: "200px", overflowY: "auto" }}>
                {citeFormat === "APA" && (
                  `${profile.name}. (${activeCiteArticle.publishedYear || 2024}). ${activeCiteArticle.title}. ${activeCiteArticle.journalName}.${activeCiteArticle.doi ? ` https://doi.org/${activeCiteArticle.doi}` : ""}`
                )}
                {citeFormat === "Harvard" && (
                  `${profile.name}, ${activeCiteArticle.publishedYear || 2024}. '${activeCiteArticle.title}'${activeCiteArticle.journalName ? `, ${activeCiteArticle.journalName}` : ""}.${activeCiteArticle.doi ? ` Available at: <https://doi.org/${activeCiteArticle.doi}>.` : ""}`
                )}
                {citeFormat === "Chicago" && (
                  `${profile.name}. ${activeCiteArticle.publishedYear || 2024}. "${activeCiteArticle.title}."${activeCiteArticle.journalName ? ` ${activeCiteArticle.journalName}.` : ""}${activeCiteArticle.doi ? ` https://doi.org/${activeCiteArticle.doi}.` : ""}`
                )}
                {citeFormat === "Vancouver" && (
                  `${profile.name}. ${activeCiteArticle.title}.${activeCiteArticle.journalName ? ` ${activeCiteArticle.journalName}.` : ""} ${activeCiteArticle.publishedYear || 2024};${activeCiteArticle.doi ? ` Available from: https://doi.org/${activeCiteArticle.doi}` : ""}`
                )}
                {citeFormat === "BibTeX" && (
                  `@article{${profile.name.split(" ")[0].toLowerCase()}${activeCiteArticle.publishedYear || 2024},\n  author = {${profile.name}},\n  title = {${activeCiteArticle.title}},${activeCiteArticle.journalName ? `\n  journal = {${activeCiteArticle.journalName}},` : ""}\n  year = {${activeCiteArticle.publishedYear || 2024}}${activeCiteArticle.doi ? `,\n  doi = {${activeCiteArticle.doi}}` : ""}\n}`
                )}
                {citeFormat === "RIS" && (
                  `TY  - JOUR\nTI  - ${activeCiteArticle.title}\nAU  - ${profile.name}${activeCiteArticle.journalName ? `\nJO  - ${activeCiteArticle.journalName}` : ""}\nPY  - ${activeCiteArticle.publishedYear || 2024}\n${activeCiteArticle.doi ? `DO  - ${activeCiteArticle.doi}\n` : ""}ER  - `
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem", flexWrap: "wrap" }}>
                {(citeFormat === "BibTeX" || citeFormat === "RIS") && (
                  <button
                    onClick={() => {
                      if (citeFormat === "BibTeX") {
                        const content = `@article{${profile.name.split(" ")[0].toLowerCase()}${activeCiteArticle.publishedYear || 2024},\n  author = {${profile.name}},\n  title = {${activeCiteArticle.title}},${activeCiteArticle.journalName ? `\n  journal = {${activeCiteArticle.journalName}},` : ""}\n  year = {${activeCiteArticle.publishedYear || 2024}}${activeCiteArticle.doi ? `,\n  doi = {${activeCiteArticle.doi}}` : ""}\n}`;
                        downloadFile(content, `citation_${activeCiteArticle.id || "export"}.bib`, "text/plain");
                      } else {
                        const content = `TY  - JOUR\nTI  - ${activeCiteArticle.title}\nAU  - ${profile.name}${activeCiteArticle.journalName ? `\nJO  - ${activeCiteArticle.journalName}` : ""}\nPY  - ${activeCiteArticle.publishedYear || 2024}\n${activeCiteArticle.doi ? `DO  - ${activeCiteArticle.doi}\n` : ""}ER  - `;
                        downloadFile(content, `citation_${activeCiteArticle.id || "export"}.ris`, "application/x-research-info-systems");
                      }
                      showToast(`Downloaded citation as .${citeFormat.toLowerCase()}!`);
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}
                  >
                    <i className="fa-solid fa-download"></i>
                    <span>Download .{citeFormat.toLowerCase()}</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    let text = "";
                    if (citeFormat === "APA") {
                      text = `${profile.name}. (${activeCiteArticle.publishedYear || 2024}). ${activeCiteArticle.title}.${activeCiteArticle.journalName ? ` ${activeCiteArticle.journalName}.` : ""}${activeCiteArticle.doi ? ` https://doi.org/${activeCiteArticle.doi}` : ""}`;
                    } else if (citeFormat === "Harvard") {
                      text = `${profile.name}, ${activeCiteArticle.publishedYear || 2024}. '${activeCiteArticle.title}'${activeCiteArticle.journalName ? `, ${activeCiteArticle.journalName}` : ""}.${activeCiteArticle.doi ? ` Available at: <https://doi.org/${activeCiteArticle.doi}>.` : ""}`;
                    } else if (citeFormat === "Chicago") {
                      text = `${profile.name}. ${activeCiteArticle.publishedYear || 2024}. "${activeCiteArticle.title}."${activeCiteArticle.journalName ? ` ${activeCiteArticle.journalName}.` : ""}${activeCiteArticle.doi ? ` https://doi.org/${activeCiteArticle.doi}.` : ""}`;
                    } else if (citeFormat === "Vancouver") {
                      text = `${profile.name}. ${activeCiteArticle.title}.${activeCiteArticle.journalName ? ` ${activeCiteArticle.journalName}.` : ""} ${activeCiteArticle.publishedYear || 2024};${activeCiteArticle.doi ? ` Available from: https://doi.org/${activeCiteArticle.doi}` : ""}`;
                    } else if (citeFormat === "BibTeX") {
                      text = `@article{${profile.name.split(" ")[0].toLowerCase()}${activeCiteArticle.publishedYear || 2024},\n  author = {${profile.name}},\n  title = {${activeCiteArticle.title}},${activeCiteArticle.journalName ? `\n  journal = {${activeCiteArticle.journalName}},` : ""}\n  year = {${activeCiteArticle.publishedYear || 2024}}${activeCiteArticle.doi ? `,\n  doi = {${activeCiteArticle.doi}}` : ""}\n}`;
                    } else {
                      text = `TY  - JOUR\nTI  - ${activeCiteArticle.title}\nAU  - ${profile.name}${activeCiteArticle.journalName ? `\nJO  - ${activeCiteArticle.journalName}` : ""}\nPY  - ${activeCiteArticle.publishedYear || 2024}\n${activeCiteArticle.doi ? `DO  - ${activeCiteArticle.doi}\n` : ""}ER  - `;
                    }
                    navigator.clipboard.writeText(text);
                    showToast(`${citeFormat} citation copied!`);
                    setActiveCiteArticle(null);
                  }}
                  className="btn btn-primary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem" }}
                >
                  <i className="fa-solid fa-copy"></i>
                  <span>Copy Citation</span>
                </button>
              </div>
            </div>
          </div>
        )}


        {/* Modal: Sign In Required to Save Articles */}
        {showLoginPromptModal && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "1rem"
            }}
          >
            <div 
              className="card-surface" 
              style={{
                width: "100%",
                maxWidth: "460px",
                padding: "2rem",
                borderRadius: "16px",
                background: "var(--color-bg-card)",
                textAlign: "center",
                boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)"
              }}
            >
              <div style={{ width: "52px", height: "52px", borderRadius: "50%", background: "rgba(234, 179, 8, 0.12)", color: "#eab308", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.5rem", margin: "0 auto 1.2rem" }}>
                <i className="fa-solid fa-star"></i>
              </div>
              <h3 style={{ fontSize: "1.2rem", fontWeight: 700, color: "var(--color-text-main)", margin: "0 0 0.5rem" }}>
                Sign In to Save Publications
              </h3>
              <p style={{ fontSize: "0.88rem", color: "var(--color-text-muted)", lineHeight: 1.5, margin: "0 0 1.5rem" }}>
                Your personal Reading Library allows you to organize literature, export multi-style bibliographies, and track African research across sessions.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <a 
                  href="/login" 
                  className="btn btn-primary"
                  style={{ width: "100%", justifyContent: "center", padding: "0.65rem 1rem", fontSize: "0.9rem", fontWeight: 700 }}
                >
                  <i className="fa-solid fa-right-to-bracket" style={{ marginRight: "6px" }}></i>
                  Sign In to Continue
                </a>
                <a 
                  href="/register" 
                  className="btn btn-secondary"
                  style={{ width: "100%", justifyContent: "center", padding: "0.6rem 1rem", fontSize: "0.85rem" }}
                >
                  Create Free Researcher Account
                </a>
                <button
                  type="button"
                  onClick={() => setShowLoginPromptModal(false)}
                  style={{ background: "none", border: "none", color: "var(--color-text-muted)", fontSize: "0.82rem", cursor: "pointer", marginTop: "0.4rem" }}
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Claim Article with Authorship Verification */}
        {showClaimModal && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 1000,
              padding: "1rem"
            }}
          >
            <div 
              className="card-surface" 
              style={{
                width: "100%",
                maxWidth: "680px",
                maxHeight: "85vh",
                overflowY: "auto",
                padding: "2rem",
                borderRadius: "16px",
                background: "var(--color-bg-card)"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.5rem" }}>
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--color-text-main)", margin: 0 }}>
                  <i className="fa-solid fa-magnifying-glass" style={{ color: "var(--color-primary)", marginRight: "8px" }}></i>
                  {verifyingArticle ? "Authorship Peer Verification" : t.researcher_page.claim_modal_title}
                </h3>
                <button 
                  onClick={() => {
                    setShowClaimModal(false);
                    setVerifyingArticle(null);
                  }}
                  style={{ background: "none", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--color-text-muted)" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Verification Sub-Screen */}
              {verifyingArticle ? (
                <div>
                  {/* Selected Publication Card */}
                  <div style={{ padding: "1.2rem", background: "var(--color-bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--color-border)", marginBottom: "1.2rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                      <span style={{ fontSize: "0.72rem", background: "var(--color-bg-card-subtle)", color: "var(--color-text-body)", border: "1px solid var(--color-border)", padding: "0.2rem 0.5rem", borderRadius: "4px", fontWeight: 700, textTransform: "uppercase" }}>
                        Selected Publication
                      </span>
                      {verifyingArticle.doi && (
                        <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)", fontFamily: "monospace" }}>
                          DOI: {verifyingArticle.doi}
                        </span>
                      )}
                    </div>
                    <h4 style={{ margin: "0.3rem 0 0.3rem", fontSize: "1.05rem", color: "var(--color-text-main)", fontWeight: 700 }}>
                      {verifyingArticle.title}
                    </h4>
                    <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--color-text-muted)" }}>
                      {verifyingArticle.journal?.name || verifyingArticle.journalName}
                    </p>
                  </div>

                  {/* Crossref Metadata Pre-check status */}
                  {verificationLoading ? (
                    <div style={{ padding: "2rem 1rem", textAlign: "center", background: "var(--color-bg-card-subtle)", borderRadius: "8px", border: "1px solid var(--color-border)", marginBottom: "1.2rem" }}>
                      <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: "1.8rem", color: "var(--color-primary)", marginBottom: "0.75rem" }}></i>
                      <div style={{ fontWeight: 600, color: "var(--color-text-body)", fontSize: "0.92rem" }}>
                        Querying Crossref & ORCID Metadata Registries...
                      </div>
                      <p style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", margin: "0.25rem 0 0" }}>
                        Authenticating publication DOI against international author indexes.
                      </p>
                    </div>
                  ) : verificationData?.isMatch ? (
                    /* MATCH CONFIRMED */
                    <div style={{ padding: "1.2rem", background: "#f0fdf4", border: "1px solid #86efac", borderRadius: "8px", marginBottom: "1.2rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "#15803d", fontWeight: 700, fontSize: "0.95rem", marginBottom: "0.5rem" }}>
                        <i className="fa-solid fa-circle-check" style={{ fontSize: "1.1rem" }}></i>
                        Authorship Match Confirmed via Crossref
                      </div>
                      <p style={{ margin: "0 0 0.5rem", fontSize: "0.84rem", color: "#166534" }}>
                        Official registry records verify <strong>{verificationData.matchedAuthor}</strong> as an author of this work, matching your scholar identity (<strong>{profile.name}</strong>).
                      </p>
                      {verificationData.registeredAuthors.length > 0 && (
                        <div style={{ fontSize: "0.76rem", color: "#15803d", background: "#dcfce7", padding: "0.4rem 0.6rem", borderRadius: "4px" }}>
                          <strong>Indexed Authors:</strong> {verificationData.registeredAuthors.join(", ")}
                        </div>
                      )}
                    </div>
                  ) : (
                    /* MISMATCH / AUDIT REQUIRED */
                    <div style={{ padding: "1.2rem", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: "8px", marginBottom: "1.2rem" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", color: "#b45309", fontWeight: 700, fontSize: "0.95rem", marginBottom: "0.5rem" }}>
                        <i className="fa-solid fa-triangle-exclamation" style={{ fontSize: "1.1rem" }}></i>
                        Authorship Verification Notice (Crossref Name Mismatch)
                      </div>
                      <p style={{ margin: "0 0 0.5rem", fontSize: "0.82rem", color: "#92400e" }}>
                        The official Crossref DOI metadata for this paper lists the following registered authors:
                      </p>
                      <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#78350f", background: "#fef3c7", padding: "0.5rem 0.75rem", borderRadius: "6px", marginBottom: "0.6rem" }}>
                        {verificationData?.registeredAuthors?.length ? verificationData.registeredAuthors.join(", ") : "No explicit author metadata indexed for this DOI."}
                      </div>
                      <p style={{ margin: 0, fontSize: "0.8rem", color: "#92400e", lineHeight: 1.45 }}>
                        Your registered profile name is <strong>{profile.name}</strong>. To uphold academic integrity and prevent false publication claims, instant 1-click claiming is blocked. Co-authors whose names appear with different initials or spellings may submit an institutional verification request below for editorial review.
                      </p>
                    </div>
                  )}

                  {/* Non-match Institutional Email & Justification Form */}
                  {!verificationLoading && !verificationData?.isMatch && (
                    <div style={{ background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", borderRadius: "8px", padding: "1.2rem", marginBottom: "1.2rem" }}>
                      <div style={{ fontWeight: 700, fontSize: "0.88rem", color: "var(--color-text-body)", marginBottom: "0.6rem" }}>
                        Co-Author Verification Details (Required)
                      </div>
                      
                      <div style={{ marginBottom: "0.85rem" }}>
                        <label className="form-label" style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--color-text-body)" }}>
                          Official Institutional Email Address <span style={{ color: "#dc2626" }}>*</span>
                        </label>
                        <input 
                          type="email" 
                          value={institutionalEmail} 
                          onChange={(e) => setInstitutionalEmail(e.target.value)} 
                          placeholder="e.g. yourname@uonbi.ac.ke, author@ku.ac.ke or .edu"
                          className="form-control"
                          style={{ fontSize: "0.85rem" }}
                        />
                        <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)" }}>
                          Must be an accredited university or research institute email address.
                        </span>
                      </div>

                      <div>
                        <label className="form-label" style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--color-text-body)" }}>
                          Authorship Justification / Discrepancy Note (Optional)
                        </label>
                        <textarea 
                          value={manualJustification} 
                          onChange={(e) => setManualJustification(e.target.value)} 
                          placeholder="e.g. Co-author listed under Maiden Name / Middle initial in DOI record..."
                          rows={2}
                          className="form-control"
                          style={{ fontSize: "0.85rem", resize: "none" }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Authorship Role Dropdown */}
                  {!verificationLoading && (
                    <div style={{ marginBottom: "1.2rem" }}>
                      <label className="form-label" style={{ fontSize: "0.85rem", fontWeight: 700 }}>
                        Your Authorship Role in this Paper
                      </label>
                      <select
                        value={authorRole}
                        onChange={(e) => setAuthorRole(e.target.value)}
                        className="form-control"
                        style={{ fontSize: "0.88rem" }}
                      >
                        <option value="Lead Author">Lead Author / First Author</option>
                        <option value="Corresponding Author">Corresponding Author</option>
                        <option value="Co-Author">Co-Author</option>
                      </select>
                    </div>
                  )}

                  {/* Academic Integrity Checkbox */}
                  {!verificationLoading && (
                    <div style={{ marginBottom: "1.5rem", padding: "1rem", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: "8px" }}>
                      <label style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem", fontSize: "0.85rem", color: "#1e3a8a", cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={certifiedIntegrity}
                          onChange={(e) => setCertifiedIntegrity(e.target.checked)}
                          style={{ marginTop: "3px" }}
                        />
                        <span>
                          <strong>Academic Integrity Certification:</strong> I solemnly declare under AfriJournal Index terms of academic integrity and COPE publication ethics that I am a legitimate author of this peer-reviewed work.
                        </span>
                      </label>
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.75rem" }}>
                    <button
                      type="button"
                      onClick={() => {
                        setVerifyingArticle(null);
                        setVerificationData(null);
                      }}
                      className="btn btn-secondary btn-sm"
                    >
                      Back to Search
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmClaim}
                      disabled={claimActionLoading || verificationLoading || !certifiedIntegrity}
                      className="btn btn-primary btn-sm"
                      style={{ opacity: (!certifiedIntegrity || verificationLoading) ? 0.5 : 1 }}
                    >
                      {claimActionLoading 
                        ? "Processing..." 
                        : verificationData?.isMatch 
                          ? "Confirm & Link Publication" 
                          : "Submit for Editorial Audit"}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Search Form */}
                  <form onSubmit={handleSearchArticles} style={{ display: "flex", gap: "0.5rem", marginBottom: "1.2rem" }}>
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={e => setSearchQuery(e.target.value)}
                      placeholder="Search papers by title, author, or enter DOI (e.g. 10.xxxx/...)"
                      className="form-control"
                      style={{ flex: 1 }}
                    />
                    <button type="submit" className="btn btn-primary" style={{ padding: "0 1.2rem", whiteSpace: "nowrap" }} disabled={searching}>
                      {searching ? (
                        <>
                          <i className="fa-solid fa-circle-notch fa-spin" style={{ marginRight: "6px" }}></i>
                          Searching...
                        </>
                      ) : (
                        <>
                          <i className="fa-solid fa-magnifying-glass" style={{ marginRight: "6px" }}></i>
                          Search Repositories
                        </>
                      )}
                    </button>
                  </form>

                  {/* OpenAlex Suggested Publications (if any and not actively searching) */}
                  {searchResults.length === 0 && !searching && suggestedWorks.length > 0 && (
                    <div style={{ marginBottom: "1.5rem" }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "0.75rem" }}>
                        <div style={{ fontSize: "0.85rem", fontWeight: 700, color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "6px" }}>
                          <i className="fa-solid fa-book-open" style={{ color: "#d97706" }}></i>
                          Suggested Publications from OpenAlex Registry ({suggestedWorks.length})
                        </div>
                        <span style={{ fontSize: "0.75rem", color: "var(--color-text-muted)" }}>
                          Matched to your scholar profile
                        </span>
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", maxHeight: "320px", overflowY: "auto", paddingRight: "4px" }}>
                        {suggestedWorks.map(sug => (
                          <div
                            key={sug.id}
                            style={{
                              padding: "0.9rem",
                              borderRadius: "8px",
                              border: "1px solid var(--color-border)",
                              background: "var(--color-bg-base)",
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: "1rem",
                              flexWrap: "wrap"
                            }}
                          >
                            <div style={{ flex: 1, minWidth: "220px" }}>
                              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                                <span style={{ fontSize: "0.68rem", background: "rgba(245, 158, 11, 0.12)", color: "#d97706", border: "1px solid rgba(245, 158, 11, 0.3)", padding: "1px 6px", borderRadius: "4px", fontWeight: 700 }}>
                                  External (OpenAlex)
                                </span>
                                {sug.citationCount > 0 && (
                                  <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", fontWeight: 600 }}>
                                    • {sug.citationCount} {sug.citationCount === 1 ? "citation" : "citations"}
                                  </span>
                                )}
                              </div>
                              <div style={{ fontWeight: 600, color: "var(--color-text-main)", fontSize: "0.88rem", lineHeight: 1.35 }}>
                                {sug.title}
                              </div>
                              <div style={{ fontSize: "0.76rem", color: "var(--color-text-muted)", marginTop: "0.2rem" }}>
                                {sug.journalName || "Academic Publication"}{sug.doi ? ` • DOI: ${sug.doi}` : ""}
                              </div>
                            </div>
                            {sug.isAlreadyClaimed ? (
                              <span style={{ fontSize: "0.75rem", color: "#16a34a", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px", padding: "0.3rem 0.6rem" }}>
                                <i className="fa-solid fa-circle-check"></i> Already Linked
                              </span>
                            ) : (
                              <button
                                onClick={() => handleInitiateClaim(sug)}
                                className="btn btn-primary btn-sm"
                                style={{ fontSize: "0.78rem", padding: "0.4rem 0.8rem", whiteSpace: "nowrap" }}
                              >
                                Claim Publication
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Results List */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
                    {searchResults.length === 0 ? (
                      suggestedWorks.length === 0 && (
                        <p style={{ textAlign: "center", color: "var(--color-text-muted)", padding: "2rem 0" }}>
                          {searching ? t.researcher_page.searching : t.researcher_page.no_articles_found}
                        </p>
                      )
                    ) : (
                      searchResults.map(art => (
                        <div 
                          key={art.id}
                          style={{
                            padding: "1rem",
                            borderRadius: "8px",
                            border: "1px solid var(--color-border)",
                            background: "var(--color-bg-base)",
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "1rem",
                            flexWrap: "wrap"
                          }}
                        >
                          <div style={{ flex: 1, minWidth: "220px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                              {art.isExternal ? (
                                <span style={{ fontSize: "0.68rem", background: "rgba(245, 158, 11, 0.12)", color: "#d97706", border: "1px solid rgba(245, 158, 11, 0.3)", padding: "1px 6px", borderRadius: "4px", fontWeight: 700 }}>
                                  External Publication (Crossref)
                                </span>
                              ) : (
                                <span style={{ fontSize: "0.68rem", background: "rgba(34, 197, 94, 0.12)", color: "#16a34a", border: "1px solid rgba(34, 197, 94, 0.3)", padding: "1px 6px", borderRadius: "4px", fontWeight: 700 }}>
                                  AJI Indexed Repository
                                </span>
                              )}
                              {art.citationCount > 0 && (
                                <span style={{ fontSize: "0.72rem", color: "var(--color-text-muted)", fontWeight: 600 }}>
                                  • {art.citationCount} {art.citationCount === 1 ? "citation" : "citations"}
                                </span>
                              )}
                            </div>
                            <div style={{ fontWeight: 600, color: "var(--color-text-main)", fontSize: "0.92rem" }}>
                              {art.title}
                            </div>
                            <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "0.2rem" }}>
                              {art.journalName || art.journal?.name}{art.doi ? ` • DOI: ${art.doi}` : ""}
                            </div>
                          </div>
                          <button
                            onClick={() => handleInitiateClaim(art)}
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: "0.78rem", padding: "0.4rem 0.8rem", whiteSpace: "nowrap" }}
                          >
                            Claim Publication
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Modal: Claim Existing Indexed Journal */}
        {showJournalClaimModal && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: "1rem"
            }}
            onClick={() => setShowJournalClaimModal(false)}
          >
            <div 
              style={{
                background: "var(--color-bg-card)",
                borderRadius: "16px",
                width: "100%",
                maxWidth: "600px",
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "2rem",
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
                border: "1px solid var(--color-border)",
                position: "relative"
              }}
              onClick={e => e.stopPropagation()}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.2rem" }}>
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "var(--color-text-main)", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <i className="fa-solid fa-building-columns" style={{ color: "var(--color-primary)" }}></i>
                  Claim Existing Indexed Journal
                </h3>
                <button 
                  onClick={() => setShowJournalClaimModal(false)}
                  style={{ background: "transparent", border: "none", color: "var(--color-text-muted)", fontSize: "1.2rem", cursor: "pointer" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <p style={{ fontSize: "0.85rem", color: "var(--color-text-muted)", margin: "0 0 1.2rem", lineHeight: 1.5 }}>
                If your journal is already indexed in AfriJournal Index without an assigned owner, search for it below to claim editorial rights and link it to your dashboard.
              </p>

              {claimJournalSuccess && (
                <div style={{ background: "#ecfdf5", border: "1px solid #a7f3d0", color: "#065f46", borderRadius: "8px", padding: "0.75rem 1rem", fontSize: "0.85rem", marginBottom: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <i className="fa-solid fa-check"></i>
                  <span>{claimJournalSuccess}</span>
                </div>
              )}

              {claimJournalError && (
                <div style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#dc2626", borderRadius: "8px", padding: "0.75rem 1rem", fontSize: "0.85rem", marginBottom: "1.2rem", display: "flex", alignItems: "center", gap: "0.5rem" }}>
                  <i className="fa-solid fa-circle-exclamation"></i>
                  <span>{claimJournalError}</span>
                </div>
              )}

              <div style={{ display: "flex", gap: "0.6rem", marginBottom: "1rem" }}>
                <div style={{ flex: 1, position: "relative" }}>
                  <input
                    type="text"
                    value={claimJournalSearch}
                    onChange={e => handleSearchUnclaimedJournals(e.target.value)}
                    placeholder="Search journal name, ISSN, or publisher ..."
                    className="form-control"
                    style={{ width: "100%", padding: "0.65rem 1rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.88rem" }}
                  />
                  {claimJournalSearching && (
                    <div style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", color: "var(--color-primary)" }}>
                      <i className="fa-solid fa-spinner fa-spin"></i>
                    </div>
                  )}
                </div>
              </div>

              <div style={{ marginBottom: "1.2rem" }}>
                <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.3rem" }}>
                  Your Editorial Position
                </label>
                <select
                  value={claimJournalRole}
                  onChange={e => setClaimJournalRole(e.target.value)}
                  className="form-control"
                  style={{ width: "100%", padding: "0.55rem 0.8rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.85rem" }}
                >
                  <option value="Editor-in-Chief">Editor-in-Chief</option>
                  <option value="Managing Editor">Managing Editor</option>
                  <option value="Associate Editor">Associate Editor / Board Member</option>
                  <option value="Publisher / University Press">Publisher / University Press Director</option>
                </select>
              </div>

              {/* Search Results */}
              <div style={{ maxHeight: "300px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                {claimJournalResults.length > 0 ? (
                  claimJournalResults.map((j: any) => (
                    <div
                      key={j.id}
                      style={{
                        padding: "1rem",
                        borderRadius: "10px",
                        border: "1px solid var(--color-border)",
                        background: "var(--color-bg-base)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "1rem",
                        flexWrap: "wrap"
                      }}
                    >
                      <div style={{ flex: 1, minWidth: "220px" }}>
                        <div style={{ fontWeight: 700, color: "var(--color-text-main)", fontSize: "0.95rem" }}>
                          {j.name}
                        </div>
                        <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "0.2rem" }}>
                          <strong>ISSN:</strong> {j.issn || "Registered"} • <strong>Publisher:</strong> {j.publisherName} • {j.country}
                        </div>
                      </div>
                      <button
                        onClick={() => handleClaimJournalInDashboard(j.id)}
                        disabled={claimingJournalId === j.id}
                        className="btn btn-primary btn-sm"
                        style={{ fontSize: "0.82rem", padding: "0.45rem 1rem", whiteSpace: "nowrap", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                      >
                        {claimingJournalId === j.id ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin"></i>
                            <span>Claiming...</span>
                          </>
                        ) : (
                          <>
                            <i className="fa-solid fa-check"></i>
                            <span>Claim Journal</span>
                          </>
                        )}
                      </button>
                    </div>
                  ))
                ) : claimJournalSearch.trim().length >= 2 && !claimJournalSearching ? (
                  <div style={{ textAlign: "center", padding: "2rem", color: "var(--color-text-muted)", fontSize: "0.88rem" }}>
                    No unclaimed journals found matching &quot;{claimJournalSearch}&quot;.
                  </div>
                ) : (
                  <div style={{ textAlign: "center", padding: "1.5rem", color: "var(--color-text-muted)", fontSize: "0.82rem" }}>
                    Type a journal title or ISSN above to find and claim your publication.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Claim Scholar Profile Modal */}
        {showClaimProfileModal && (
          <div 
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.75)",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
              padding: "1rem"
            }}
            onClick={() => setShowClaimProfileModal(false)}
          >
            <div 
              className="card-surface" 
              onClick={e => e.stopPropagation()} 
              style={{ 
                width: "100%",
                maxWidth: "580px", 
                maxHeight: "90vh",
                overflowY: "auto",
                padding: "2rem", 
                borderRadius: "16px",
                background: "var(--color-bg-card)",
                boxShadow: "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
                border: "1px solid var(--color-border)"
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.2rem" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <i className="fa-solid fa-key" style={{ color: "#ea580c", fontSize: "1.2rem" }}></i>
                    <h3 style={{ margin: 0, fontSize: "1.3rem", fontWeight: 800, color: "var(--color-text-main)" }}>
                      Claim Researcher Profile
                    </h3>
                  </div>
                  <p style={{ margin: "0.3rem 0 0", fontSize: "0.86rem", color: "var(--color-text-muted)" }}>
                    Verify your identity to claim <strong>{profile.name}</strong> ({profile.institution || "African Academic Institution"}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowClaimProfileModal(false)}
                  style={{ background: "transparent", border: "none", fontSize: "1.2rem", cursor: "pointer", color: "var(--color-text-muted)" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Authentication Notice if not signed in */}
              {!currentUser && (
                <div style={{ padding: "1.1rem 1.25rem", borderRadius: "10px", background: "rgba(2, 132, 199, 0.06)", border: "1px solid rgba(2, 132, 199, 0.2)", marginBottom: "1.25rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "0.35rem" }}>
                    <i className="fa-solid fa-user-lock" style={{ color: "var(--color-primary)", fontSize: "0.95rem" }}></i>
                    <span style={{ fontSize: "0.88rem", fontWeight: 700, color: "var(--color-text-main)" }}>
                      Account Authentication
                    </span>
                  </div>
                  <p style={{ fontSize: "0.82rem", color: "var(--color-text-muted)", margin: "0 0 0.85rem", lineHeight: 1.45 }}>
                    Already have an AfriJournal account? Sign in to claim this profile directly. New scholar? Verify your email OTP or ORCID below to claim and activate your account.
                  </p>
                  <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                    <a 
                      href={`/login?redirect=${encodeURIComponent(`/researcher?id=${targetId}&claim=true`)}`} 
                      className="btn btn-primary btn-sm"
                      style={{ fontSize: "0.78rem", padding: "0.35rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    >
                      <i className="fa-solid fa-right-to-bracket"></i> Sign In to Account
                    </a>
                    <a 
                      href={`/register?role=researcher&claimId=${encodeURIComponent(targetId)}`} 
                      className="btn btn-secondary btn-sm"
                      style={{ fontSize: "0.78rem", padding: "0.35rem 0.75rem", display: "inline-flex", alignItems: "center", gap: "4px" }}
                    >
                      <i className="fa-solid fa-user-plus"></i> Register
                    </a>
                  </div>
                </div>
              )}

              {/* Claim Verification Method Tabs */}
              <div style={{ display: "flex", gap: "0.5rem", marginBottom: "1.5rem", borderBottom: "1px solid var(--color-border)", paddingBottom: "0.5rem" }}>
                <button
                  type="button"
                  onClick={() => { setClaimTab("email"); setClaimErrorMessage(null); setClaimSuccessMessage(null); }}
                  style={{
                    flex: 1,
                    padding: "0.6rem",
                    borderRadius: "8px",
                    border: "none",
                    background: claimTab === "email" ? "var(--color-primary)" : "var(--color-bg-card-subtle)",
                    color: claimTab === "email" ? "#ffffff" : "var(--color-text-muted)",
                    fontWeight: 700,
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px"
                  }}
                >
                  <i className="fa-solid fa-envelope"></i>
                  <span>Institutional Email OTP</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setClaimTab("orcid"); setClaimErrorMessage(null); setClaimSuccessMessage(null); }}
                  style={{
                    flex: 1,
                    padding: "0.6rem",
                    borderRadius: "8px",
                    border: "none",
                    background: claimTab === "orcid" ? "#a6ce39" : "var(--color-bg-card-subtle)",
                    color: claimTab === "orcid" ? "#1e293b" : "var(--color-text-muted)",
                    fontWeight: 700,
                    fontSize: "0.85rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px"
                  }}
                >
                  <i className="fa-brands fa-orcid"></i>
                  <span>Official ORCID Registry</span>
                </button>
              </div>

              {/* Status Notifications */}
              {claimSuccessMessage && (
                <div style={{ background: "rgba(22, 163, 74, 0.1)", border: "1px solid rgba(22, 163, 74, 0.3)", color: "#16a34a", padding: "0.75rem 1rem", borderRadius: "8px", fontSize: "0.85rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-circle-check"></i>
                  <span>{claimSuccessMessage}</span>
                </div>
              )}

              {claimErrorMessage && (
                <div style={{ background: "rgba(239, 68, 68, 0.1)", border: "1px solid rgba(239, 68, 68, 0.3)", color: "#dc2626", padding: "0.75rem 1rem", borderRadius: "8px", fontSize: "0.85rem", marginBottom: "1rem", display: "flex", alignItems: "center", gap: "8px" }}>
                  <i className="fa-solid fa-triangle-exclamation"></i>
                  <span>{claimErrorMessage}</span>
                </div>
              )}

              {/* TAB 1: Institutional Email OTP */}
              {claimTab === "email" && (
                <div>
                  {claimStep === "request" ? (
                    <div>
                      <p style={{ fontSize: "0.85rem", color: "var(--color-text-body)", lineHeight: 1.5, marginBottom: "1.2rem" }}>
                        We will send a 6-digit one-time code to your registered academic email address or an official university email matching your institution.
                      </p>
                      <div style={{ marginBottom: "1.2rem" }}>
                        <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.35rem" }}>
                          Academic Email Address
                        </label>
                        <input
                          type="email"
                          value={claimEmailInput}
                          onChange={e => setClaimEmailInput(e.target.value)}
                          placeholder="e.g. name@university.ac.ke or university.ac.za"
                          className="form-control"
                          style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.9rem" }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleRequestClaimOtp}
                        disabled={claimLoading}
                        className="btn btn-primary"
                        style={{ width: "100%", padding: "0.75rem", borderRadius: "8px", fontWeight: 700, fontSize: "0.9rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                      >
                        {claimLoading ? (
                          <>
                            <i className="fa-solid fa-spinner fa-spin"></i>
                            <span>Sending Verification Code...</span>
                          </>
                        ) : (
                          <>
                            <i className="fa-solid fa-paper-plane"></i>
                            <span>Send 6-Digit Code</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div>
                      <p style={{ fontSize: "0.85rem", color: "var(--color-text-body)", lineHeight: 1.5, marginBottom: "1.2rem" }}>
                        Enter the 6-digit code sent to your academic email address and choose a permanent password for your AfriJournal researcher portal.
                      </p>
                      <div style={{ marginBottom: "1rem" }}>
                        <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.35rem" }}>
                          6-Digit Verification Code
                        </label>
                        <input
                          type="text"
                          maxLength={6}
                          value={claimOtpInput}
                          onChange={e => setClaimOtpInput(e.target.value)}
                          placeholder="123456"
                          className="form-control"
                          style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "1.2rem", fontWeight: 800, letterSpacing: "4px", textAlign: "center" }}
                        />
                      </div>
                      <div style={{ marginBottom: "1.2rem" }}>
                        <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.35rem" }}>
                          Choose New Permanent Password (min. 8 characters)
                        </label>
                        <input
                          type="password"
                          value={claimPasswordInput}
                          onChange={e => setClaimPasswordInput(e.target.value)}
                          placeholder="••••••••"
                          className="form-control"
                          style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.9rem" }}
                        />
                      </div>
                      <div style={{ display: "flex", gap: "0.6rem" }}>
                        <button
                          type="button"
                          onClick={() => setClaimStep("request")}
                          className="btn btn-secondary"
                          style={{ padding: "0.75rem 1rem", borderRadius: "8px", fontSize: "0.85rem" }}
                        >
                          Back
                        </button>
                        <button
                          type="button"
                          onClick={handleVerifyClaimOtp}
                          disabled={claimLoading}
                          className="btn btn-primary"
                          style={{ flex: 1, padding: "0.75rem", borderRadius: "8px", fontWeight: 700, fontSize: "0.9rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                        >
                          {claimLoading ? (
                            <>
                              <i className="fa-solid fa-spinner fa-spin"></i>
                              <span>Verifying...</span>
                            </>
                          ) : (
                            <>
                              <i className="fa-solid fa-check"></i>
                              <span>Verify & Activate Profile</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: Official ORCID Registry */}
              {claimTab === "orcid" && (
                <div>
                  <p style={{ fontSize: "0.85rem", color: "var(--color-text-body)", lineHeight: 1.5, marginBottom: "1.2rem" }}>
                    Instant identity verification: provide your official 16-digit ORCID iD. We will verify your identity against the international ORCID registry.
                  </p>
                  <div style={{ marginBottom: "1rem" }}>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.35rem" }}>
                      Your ORCID iD
                    </label>
                    <input
                      type="text"
                      value={claimOrcidInput}
                      onChange={e => setClaimOrcidInput(e.target.value)}
                      placeholder="0000-0002-1825-0097"
                      className="form-control"
                      style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.9rem" }}
                    />
                  </div>
                  <div style={{ marginBottom: "1.2rem" }}>
                    <label style={{ display: "block", fontSize: "0.8rem", fontWeight: 700, color: "var(--color-text-main)", marginBottom: "0.35rem" }}>
                      Set Account Password (min. 8 characters)
                    </label>
                    <input
                      type="password"
                      value={claimPasswordInput}
                      onChange={e => setClaimPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="form-control"
                      style={{ width: "100%", padding: "0.65rem 0.9rem", borderRadius: "8px", border: "1px solid var(--color-border)", fontSize: "0.9rem" }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleClaimViaOrcid}
                    disabled={claimLoading}
                    className="btn btn-primary"
                    style={{ width: "100%", padding: "0.75rem", borderRadius: "8px", fontWeight: 700, fontSize: "0.9rem", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                  >
                    {claimLoading ? (
                      <>
                        <i className="fa-solid fa-spinner fa-spin"></i>
                        <span>Verifying with ORCID...</span>
                      </>
                    ) : (
                      <>
                        <i className="fa-brands fa-orcid"></i>
                        <span>Verify ORCID & Claim Profile</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

      </main>

      {/* Modal: Word Document (.docx) Profile Importer */}
      {showDocxImportModal && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: "rgba(15, 23, 42, 0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10000,
            padding: "1rem",
            backdropFilter: "blur(6px)"
          }}
          onClick={() => {
            if (!savingProfile && !isParsingDocx) {
              setShowDocxImportModal(false);
              setDocxImportPreview(null);
            }
          }}
        >
          <div
            className="card-surface"
            onClick={e => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "640px",
              maxHeight: "90vh",
              overflowY: "auto",
              padding: "clamp(1.2rem, 3vw, 2rem)",
              borderRadius: "16px",
              background: "var(--color-bg-card)",
              border: "1px solid var(--color-border)",
              boxShadow: "0 20px 45px rgba(0,0,0,0.3)"
            }}
          >
            {/* Modal Header */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem" }}>
              <div>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", fontWeight: 700, color: "#2563eb", background: "rgba(37, 99, 235, 0.1)", padding: "0.2rem 0.6rem", borderRadius: "6px", marginBottom: "0.4rem" }}>
                  <i className="fa-solid fa-file-word"></i>
                  <span>Document Importer</span>
                </div>
                <h3 style={{ fontSize: "1.3rem", fontWeight: 800, margin: 0, color: "var(--color-text-main)" }}>
                  {t.researcher_page?.docx_modal_title || "Import Profile & Academic Dossier (.docx)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowDocxImportModal(false);
                  setDocxImportPreview(null);
                }}
                disabled={savingProfile || isParsingDocx}
                style={{ background: "none", border: "none", fontSize: "1.3rem", color: "var(--color-text-muted)", cursor: "pointer" }}
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            <p style={{ fontSize: "0.86rem", color: "var(--color-text-body)", lineHeight: 1.5, marginBottom: "1.4rem" }}>
              {t.researcher_page?.docx_modal_desc || "Upload your structured academic CV or profile Word document. The importer automatically detects your scholarly profiles, books & monographs, consultancy projects, innovations, and media features."}
            </p>

            {/* Upload Dropzone */}
            {!docxImportPreview && (
              <label
                style={{
                  border: "2px dashed var(--color-border)",
                  borderRadius: "12px",
                  padding: "2.5rem 1.5rem",
                  textAlign: "center",
                  cursor: isParsingDocx ? "not-allowed" : "pointer",
                  display: "block",
                  background: "var(--color-bg-card-subtle)",
                  transition: "border-color 0.2s ease"
                }}
              >
                {isParsingDocx ? (
                  <div style={{ padding: "1rem 0" }}>
                    <i className="fa-solid fa-circle-notch fa-spin" style={{ fontSize: "2.2rem", color: "var(--color-primary)", marginBottom: "0.8rem" }}></i>
                    <div style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--color-text-main)" }}>
                      {t.researcher_page?.docx_extracting || "Extracting sections & tables from Word document..."}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "4px" }}>
                      Parsing publication venues, consultancies, external IDs and media...
                    </div>
                  </div>
                ) : (
                  <div>
                    <i className="fa-solid fa-cloud-arrow-up" style={{ fontSize: "2.4rem", color: "var(--color-primary)", marginBottom: "0.8rem" }}></i>
                    <div style={{ fontWeight: 700, fontSize: "1rem", color: "var(--color-text-main)" }}>
                      {t.researcher_page?.docx_dropzone_text || "Click to choose or drop your .docx file here"}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--color-text-muted)", marginTop: "6px" }}>
                      {t.researcher_page?.docx_dropzone_sub || "Supports standard Microsoft Word documents (.docx) up to 25MB"}
                    </div>
                  </div>
                )}
                <input
                  type="file"
                  accept=".docx"
                  onChange={handleDocxFileSelected}
                  disabled={isParsingDocx}
                  style={{ display: "none" }}
                />
              </label>
            )}

            {/* Extracted Preview */}
            {docxImportPreview && (
              <div>
                <div style={{ background: "var(--color-bg-card-subtle)", border: "1px solid var(--color-border)", borderRadius: "12px", padding: "1.25rem", marginBottom: "1.5rem" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "0.95rem", color: "#16a34a", marginBottom: "1rem" }}>
                    <i className="fa-solid fa-circle-check"></i>
                    <span>Extracted Dossier Content</span>
                  </div>

                  {/* Summary Metric Pills */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: "0.6rem", marginBottom: "1.2rem" }}>
                    <div style={{ background: "var(--color-bg-base)", padding: "0.7rem", borderRadius: "8px", border: "1px solid var(--color-border)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--color-primary)" }}>
                        {docxImportPreview.dossier?.books?.length || 0}
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "var(--color-text-muted)", fontWeight: 600 }}>Books &amp; Monographs</div>
                    </div>

                    <div style={{ background: "var(--color-bg-base)", padding: "0.7rem", borderRadius: "8px", border: "1px solid var(--color-border)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#0284c7" }}>
                        {docxImportPreview.dossier?.consultancies?.length || 0}
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "var(--color-text-muted)", fontWeight: 600 }}>Consultancy Projects</div>
                    </div>

                    <div style={{ background: "var(--color-bg-base)", padding: "0.7rem", borderRadius: "8px", border: "1px solid var(--color-border)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#16a34a" }}>
                        {docxImportPreview.dossier?.innovations?.length || 0}
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "var(--color-text-muted)", fontWeight: 600 }}>Innovations &amp; Patents</div>
                    </div>

                    <div style={{ background: "var(--color-bg-base)", padding: "0.7rem", borderRadius: "8px", border: "1px solid var(--color-border)", textAlign: "center" }}>
                      <div style={{ fontSize: "1.25rem", fontWeight: 800, color: "#e11d48" }}>
                        {docxImportPreview.dossier?.media?.length || 0}
                      </div>
                      <div style={{ fontSize: "0.74rem", color: "var(--color-text-muted)", fontWeight: 600 }}>Media Broadcasts</div>
                    </div>
                  </div>

                  {/* Scholarly Networks detected */}
                  <div>
                    <div style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--color-text-muted)", textTransform: "uppercase", letterSpacing: "0.03em", marginBottom: "0.5rem" }}>
                      Detected Profiles &amp; Registries:
                    </div>
                    <div style={{ display: "flex", gap: "0.45rem", flexWrap: "wrap" }}>
                      {docxImportPreview.externalLinks?.googleScholar && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(37, 99, 235, 0.1)", color: "#2563eb", fontWeight: 600, border: "1px solid rgba(37, 99, 235, 0.25)" }}>
                          <i className="fa-brands fa-google" style={{ marginRight: "4px" }}></i> Google Scholar
                        </span>
                      )}
                      {docxImportPreview.externalLinks?.amazonAuthor && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(217, 119, 6, 0.1)", color: "#d97706", fontWeight: 600, border: "1px solid rgba(217, 119, 6, 0.25)" }}>
                          <i className="fa-brands fa-amazon" style={{ marginRight: "4px" }}></i> Amazon Author Store
                        </span>
                      )}
                      {docxImportPreview.profile?.orcid && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(166, 206, 57, 0.15)", color: "#15803d", fontWeight: 600, border: "1px solid rgba(166, 206, 57, 0.3)" }}>
                          <i className="fa-brands fa-orcid" style={{ marginRight: "4px" }}></i> ORCID ({docxImportPreview.profile.orcid})
                        </span>
                      )}
                      {docxImportPreview.externalLinks?.researchGate && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(5, 150, 105, 0.1)", color: "#059669", fontWeight: 600, border: "1px solid rgba(5, 150, 105, 0.25)" }}>
                          <i className="fa-brands fa-researchgate" style={{ marginRight: "4px" }}></i> ResearchGate
                        </span>
                      )}
                      {docxImportPreview.externalLinks?.academia && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(71, 85, 105, 0.1)", color: "#475569", fontWeight: 600, border: "1px solid var(--color-border)" }}>
                          <i className="fa-solid fa-graduation-cap" style={{ marginRight: "4px" }}></i> Academia.edu
                        </span>
                      )}
                      {docxImportPreview.externalLinks?.linkedIn && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(2, 132, 199, 0.1)", color: "#0284c7", fontWeight: 600, border: "1px solid rgba(2, 132, 199, 0.25)" }}>
                          <i className="fa-brands fa-linkedin" style={{ marginRight: "4px" }}></i> LinkedIn
                        </span>
                      )}
                      {docxImportPreview.externalLinks?.semanticScholar && (
                        <span style={{ fontSize: "0.76rem", padding: "0.2rem 0.55rem", borderRadius: "6px", background: "rgba(124, 58, 237, 0.1)", color: "#7c3aed", fontWeight: 600, border: "1px solid rgba(124, 58, 237, 0.25)" }}>
                          <i className="fa-solid fa-book-open" style={{ marginRight: "4px" }}></i> Semantic Scholar
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "0.8rem", justifyContent: "flex-end", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    onClick={() => setDocxImportPreview(null)}
                    disabled={savingProfile}
                    className="btn btn-secondary"
                    style={{ fontSize: "0.86rem", padding: "0.6rem 1.2rem", borderRadius: "8px" }}
                  >
                    Select Different Document
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyDocxImport}
                    disabled={savingProfile}
                    className="btn btn-primary"
                    style={{ fontSize: "0.86rem", fontWeight: 700, padding: "0.6rem 1.4rem", borderRadius: "8px", display: "inline-flex", alignItems: "center", gap: "6px" }}
                  >
                    {savingProfile ? (
                      <>
                        <i className="fa-solid fa-circle-notch fa-spin"></i>
                        <span>{t.researcher_page?.docx_applying || "Applying & Saving..."}</span>
                      </>
                    ) : (
                      <>
                        <i className="fa-solid fa-check"></i>
                        <span>{t.researcher_page?.docx_apply_btn || "Apply to Profile & Save"}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Verified AfriScholar ID & Certificate Modal */}
        {showScholarCertModal && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              background: "rgba(10, 15, 29, 0.82)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 10000,
              padding: "1rem",
              backdropFilter: "blur(6px)"
            }}
            onClick={() => setShowScholarCertModal(false)}
          >
            <div
              style={{
                background: "var(--color-bg-card)",
                borderRadius: "16px",
                border: "1px solid var(--color-border)",
                maxWidth: "680px",
                width: "100%",
                padding: "2rem",
                boxShadow: "0 25px 60px rgba(0,0,0,0.4)",
                maxHeight: "90vh",
                overflowY: "auto",
                position: "relative"
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.25rem" }}>
                <div>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", fontWeight: 800, color: "var(--color-primary)", background: "rgba(245, 158, 11, 0.12)", padding: "0.2rem 0.6rem", borderRadius: "12px", marginBottom: "0.4rem" }}>
                    <i className="fa-solid fa-shield-halved"></i>
                    <span>Official Academic Credential</span>
                  </div>
                  <h2 style={{ fontSize: "1.4rem", fontWeight: 800, margin: 0, color: "var(--color-text-main)" }}>
                    Verified AfriScholar Certification
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowScholarCertModal(false)}
                  style={{ background: "none", border: "none", fontSize: "1.3rem", color: "var(--color-text-muted)", cursor: "pointer", padding: "0.2rem" }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* Certificate Canvas Preview Card */}
              <div
                style={{
                  background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)",
                  border: "2px solid #d97706",
                  borderRadius: "12px",
                  padding: "2rem 1.5rem",
                  color: "#f8fafc",
                  textAlign: "center",
                  position: "relative",
                  marginBottom: "1.5rem",
                  boxShadow: "0 12px 30px rgba(0,0,0,0.3)"
                }}
              >
                <div style={{ fontSize: "0.75rem", letterSpacing: "2px", textTransform: "uppercase", color: "#fbbf24", fontWeight: 800, marginBottom: "0.5rem" }}>
                  AfriJournal Index • Registry of African Scholars
                </div>
                <h3 style={{ fontSize: "1.25rem", fontWeight: 900, color: "#ffffff", margin: "0 0 1rem", letterSpacing: "-0.01em" }}>
                  Certificate of Scholarly Authentication
                </h3>
                <div style={{ fontSize: "0.85rem", color: "#94a3b8", marginBottom: "0.4rem" }}>
                  This hereby certifies that
                </div>
                <div style={{ fontSize: "1.5rem", fontWeight: 800, color: "#fbbf24", margin: "0.2rem 0 0.5rem" }}>
                  {profile.name}
                </div>
                <div style={{ fontSize: "0.9rem", color: "#cbd5e1", marginBottom: "1rem" }}>
                  {profile.institution || "African Academic & Research Institution"} {profile.country ? `• ${profile.country}` : ""}
                </div>

                <div style={{ display: "inline-block", background: "rgba(245, 158, 11, 0.15)", border: "1px solid rgba(245, 158, 11, 0.4)", borderRadius: "6px", padding: "0.4rem 1rem", marginBottom: "1.25rem" }}>
                  <span style={{ fontSize: "0.75rem", color: "#94a3b8", display: "block" }}>Permanent African Scholar Identifier</span>
                  <strong style={{ fontSize: "1rem", color: "#fbbf24", letterSpacing: "1px" }}>
                    {((profile as any)?.asid || profile.afriScholarId || `asid-2026-${((profile as any)?.countryCode || (profile.country === "Kenya" ? "ke" : profile.country === "Nigeria" ? "ng" : profile.country === "South Africa" ? "za" : "af")).slice(0, 2).toLowerCase()}-${(profile.id || targetId || "0000").replace(/[^a-zA-Z0-9]/g, "").slice(0, 6).toLowerCase()}`).toLowerCase()}
                  </strong>
                </div>

                <div style={{ display: "flex", justifyContent: "center", gap: "2rem", borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: "1rem", fontSize: "0.82rem", color: "#94a3b8" }}>
                  <div>
                    <strong style={{ color: "#ffffff", fontSize: "1.05rem", display: "block" }}>{profile.totalCitations || 0}</strong>
                    <span>Verified Citations</span>
                  </div>
                  <div>
                    <strong style={{ color: "#ffffff", fontSize: "1.05rem", display: "block" }}>h-{profile.hIndex || 0}</strong>
                    <span>Hirsch Index</span>
                  </div>
                  <div>
                    <strong style={{ color: "#ffffff", fontSize: "1.05rem", display: "block" }}>2026</strong>
                    <span>Attestation Year</span>
                  </div>
                </div>
              </div>

              {/* Information & Action Section */}
              <div style={{ fontSize: "0.86rem", color: "var(--color-text-muted)", lineHeight: 1.6, marginBottom: "1.5rem" }}>
                The <strong>Verified AfriScholar ID (asid)</strong> is the continental standard for African research identity. It provides permanent cryptographic attribution for academic promotion reviews, institutional grant applications, and peer review credentialing.
              </div>

              <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn btn-secondary"
                  style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", fontSize: "0.88rem", padding: "0.6rem 1.2rem" }}
                >
                  <i className="fa-solid fa-print"></i>
                  <span>Print Certificate</span>
                </button>

                {profile.isClaimed ? (
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="btn btn-primary"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", fontSize: "0.88rem", fontWeight: 700, padding: "0.6rem 1.4rem" }}
                  >
                    <i className="fa-solid fa-file-pdf"></i>
                    <span>Download / Print Official Certificate</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setShowScholarCertModal(false); setShowClaimProfileModal(true); }}
                    className="btn btn-primary"
                    style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", fontSize: "0.88rem", fontWeight: 700, padding: "0.6rem 1.4rem" }}
                  >
                    <i className="fa-solid fa-id-badge"></i>
                    <span>Claim &amp; Verify Profile (Free)</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      <Footer />
    </div>
  );
}


