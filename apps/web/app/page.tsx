"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Flame,
  Film,
  UploadCloud,
  ChartNoAxesCombined,
  KeyRound,
  Webhook,
  Settings,
  Search,
  LayoutGrid,
  List,
  Plus,
  ArrowUpRight,
  LogOut,
  Play,
  RefreshCw,
  X,
  FolderOpen,
  Check,
  Code2,
  Radio,
} from "lucide-react";
import { api, post, session, saveSession } from "../lib/api";
import { upload } from "../lib/upload";
import Player from "../components/Player";
type Video = {
  id: string;
  title: string;
  filename: string;
  status: string;
  privacy: string;
  size: string;
  created_at: string;
  metadata?: { width: number; height: number; duration: number; codec: string };
  progress: Record<string, number>;
  renditions: { name: string }[];
  error_code?: string;
  review_status?: "pending" | "approved" | "changes_requested";
  active_version_id?: string;
  embed_allowed_origins?: string[];
};
type Workspace = { id: string; name: string; role: string };
type WorkspaceMember = { user_id: string; email: string; role: string };
const size = (n: number) =>
  n > 1024 ** 3
    ? `${(n / 1024 ** 3).toFixed(1)} GB`
    : `${(n / 1024 ** 2).toFixed(1)} MB`;
const time = (n = 0) =>
  `${Math.floor(n / 60)}:${Math.floor(n % 60)
    .toString()
    .padStart(2, "0")}`;
export default function Dashboard() {
  const [authenticated, setAuthenticated] = useState(false);
  const [mode, setMode] = useState("login");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState("");
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [view, setView] = useState("grid");
  const [section, setSection] = useState("library");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [offset, setOffset] = useState(0);
  useEffect(() => setOffset(0), [workspace, search, status]);
  useEffect(() => setPlaylistDetail(null), [workspace]);
  const [selected, setSelected] = useState<Video | null>(null);
  const [usage, setUsage] = useState({
    source_bytes: 0,
    storage_limit: 1,
    upload_bytes_this_month: 0,
    upload_bytes_monthly_limit: 1,
    videos: 0,
    active_live_streams: 0,
    live_concurrency_limit: 0,
    live_seconds_this_month: 0,
    live_minutes_monthly_limit: 0,
  });
  const [loading, setLoading] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [uploadState, setUploadState] = useState("");
  const [uploadPct, setUploadPct] = useState(0);
  const [speed, setSpeed] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [activeUploadId, setActiveUploadId] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const [keys, setKeys] = useState<any[]>([]);
  const [hooks, setHooks] = useState<any[]>([]);
  const [liveStreams, setLiveStreams] = useState<any[]>([]);
  const [liveCredential, setLiveCredential] = useState<any | null>(null);
  const [liveDetails, setLiveDetails] = useState<Record<string, any>>({});
  const [analytics, setAnalytics] = useState<any>(null);
  const [analyticsDaily, setAnalyticsDaily] = useState<any[]>([]);
  const [analyticsRealtime, setAnalyticsRealtime] = useState<any>(null);
  const [analyticsBreakdown, setAnalyticsBreakdown] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [chapters, setChapters] = useState<any[]>([]);
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [playlistDetail, setPlaylistDetail] = useState<any | null>(null);
  const [playlistCandidates, setPlaylistCandidates] = useState<Video[]>([]);
  const [draggedPlaylistVideoId, setDraggedPlaylistVideoId] = useState<string | null>(null);
  const [versions, setVersions] = useState<any[]>([]);
  const [reviewComments, setReviewComments] = useState<any[]>([]);
  const [transcriptResults, setTranscriptResults] = useState<any[]>([]);
  const [transcriptions, setTranscriptions] = useState<any[]>([]);
  const [aiGenerations, setAiGenerations] = useState<any[]>([]);
  const [operations, setOperations] = useState<any | null>(null);
  useEffect(() => {
    setAuthenticated(!!session());
    const q = new URLSearchParams(location.search);
    if (q.has("invite")) {
      const invite = q.get("invite");
      if (invite) sessionStorage.setItem("sf_pending_invite", invite);
      q.delete("invite");
      const query = q.toString();
      history.replaceState(
        {},
        "",
        `${location.pathname}${query ? `?${query}` : ""}`,
      );
    }
    if (q.has("verify")) {
      void post("/auth/verify", { token: q.get("verify") })
        .then(() => setNotice("Email verified. You can sign in."))
        .catch((e) => setNotice(e.message));
      history.replaceState({}, "", location.pathname);
    }
    if (q.has("reset")) setMode("reset");
  }, []);
  const loadWorkspaces = useCallback(async () => {
    try {
      const ws = await api<Workspace[]>("/workspaces");
      setWorkspaces(ws);
      setWorkspace((current) => current || ws[0]?.id || "");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (authenticated) void loadWorkspaces();
  }, [authenticated, loadWorkspaces]);
  useEffect(() => {
    if (!authenticated) return;
    const token = sessionStorage.getItem("sf_pending_invite");
    if (!token) return;
    sessionStorage.removeItem("sf_pending_invite");
    void post("/invites/accept", { token })
      .then(async (result) => {
        await loadWorkspaces();
        setWorkspace(result.workspaceId);
        setNotice("Workspace invitation accepted.");
      })
      .catch((e) => {
        sessionStorage.setItem("sf_pending_invite", token);
        setNotice(e.message);
      });
  }, [authenticated, loadWorkspaces]);
  const load = useCallback(async () => {
    if (!workspace) return;
    setLoading(true);
    try {
      const [v, u, n] = await Promise.all([
        api(
          `/videos?workspaceId=${workspace}&offset=${offset}&search=${encodeURIComponent(search)}${status ? `&status=${status}` : ""}`,
        ),
        api(`/workspaces/${workspace}/usage`),
        api(`/workspaces/${workspace}/notifications`),
      ]);
      setVideos(v.items);
      setUsage(u);
      setNotifications(n);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [workspace, search, status, offset]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!workspace) return;
    const controller = new AbortController();
    let alive = true;
    void (async () => {
      while (alive) {
        try {
          const r = await fetch(`/api/v1/workspaces/${workspace}/events`, {
            headers: { Authorization: `Bearer ${session()}` },
            signal: controller.signal,
          });
          if (!r.ok) throw Error("reconnect");
          const reader = r.body!.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (alive) {
            const chunk = await reader.read();
            if (chunk.done) break;
            buffer += decoder.decode(chunk.value, { stream: true });
            const messages = buffer.split("\n\n");
            buffer = messages.pop() ?? "";
            for (const m of messages) {
              const line = m.split("\n").find((x) => x.startsWith("data: "));
              if (!line) continue;
              const changes = JSON.parse(line.slice(6));
              setVideos((old) =>
                old.map((v) => ({
                  ...v,
                  ...changes.find((x: any) => x.id === v.id),
                })),
              );
              setSelected((old) =>
                old
                  ? { ...old, ...changes.find((x: any) => x.id === old.id) }
                  : null,
              );
            }
          }
        } catch {
          if (alive) await load();
        }
        if (alive) await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => {
      alive = false;
      controller.abort();
    };
  }, [workspace, load]);
  useEffect(() => {
    if (selected?.status === "ready") {
      void Promise.all([
        api(`/videos/${selected.id}/analytics`),
        api(`/videos/${selected.id}/analytics/daily?days=14`),
        api(`/videos/${selected.id}/analytics/realtime`),
        api(`/videos/${selected.id}/analytics/breakdown?days=30`),
      ])
        .then(([summary, daily, realtime, breakdown]) => {
          setAnalytics(summary);
          setAnalyticsDaily(daily);
          setAnalyticsRealtime(realtime);
          setAnalyticsBreakdown(breakdown);
        })
        .catch(() => {});
    } else {
      setAnalytics(null);
      setAnalyticsDaily([]);
      setAnalyticsRealtime(null);
      setAnalyticsBreakdown(null);
    }
  }, [selected?.id, selected?.status]);
  useEffect(() => {
    if (!selected) {
      setChapters([]);
      return;
    }
    void api(`/videos/${selected.id}/chapters`)
      .then(setChapters)
      .catch((e) => setNotice(e.message));
  }, [selected?.id]);
  useEffect(() => {
    if (!selected) {
      setVersions([]);
      setReviewComments([]);
      setTranscriptResults([]);
      setTranscriptions([]);
      setAiGenerations([]);
      return;
    }
    void Promise.all([
      api(`/videos/${selected.id}/versions`),
      api(`/videos/${selected.id}/review-comments`),
      api(`/videos/${selected.id}/transcriptions`),
      api(`/videos/${selected.id}/ai-generations`),
    ])
      .then(([versionRows, commentRows, transcriptionRows, generationRows]) => {
        setVersions(versionRows);
        setReviewComments(commentRows);
        setTranscriptions(transcriptionRows);
        setAiGenerations(generationRows);
      })
      .catch((e) => setNotice(e.message));
  }, [selected?.id]);
  useEffect(() => {
    if (!workspace) return;
    if (section === "keys")
      void api(`/api-keys?workspaceId=${workspace}`)
        .then(setKeys)
        .catch((e) => setNotice(e.message));
    if (section === "webhooks")
      void api(`/webhooks?workspaceId=${workspace}`)
        .then(setHooks)
        .catch((e) => setNotice(e.message));
    if (section === "playlists")
      void api(`/playlists?workspaceId=${workspace}`)
        .then(setPlaylists)
        .catch((e) => setNotice(e.message));
    if (section === "live")
      void api(`/live-streams?workspaceId=${workspace}`)
        .then(setLiveStreams)
        .catch((e) => setNotice(e.message));
    if (section === "operations")
      void api(`/workspaces/${workspace}/operations`)
        .then(setOperations)
        .catch((e) => {
          setOperations(null);
          setNotice(e.message);
        });
    if (section === "settings")
      void api(`/workspaces/${workspace}/members`)
        .then(setMembers)
        .catch((e) => setNotice(e.message));
  }, [section, workspace]);
  async function savePlaylistItems(nextItems: any[]) {
    if (!playlistDetail) return;
    await api(`/playlists/${playlistDetail.id}/items`, {
      method: "PUT",
      body: JSON.stringify({ videoIds: nextItems.map((item) => item.id) }),
    });
    const refreshed = await api(`/playlists/${playlistDetail.id}`);
    setPlaylistDetail(refreshed);
    setPlaylists(await api(`/playlists?workspaceId=${workspace}`));
  }

  async function authSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    const form = new FormData(e.currentTarget);
    try {
      const email = form.get("email");
      const password = form.get("password");
      if (mode === "login") {
        saveSession(await post("/auth/login", { email, password }));
        setAuthenticated(true);
      } else if (mode === "register") {
        await post("/auth/register", { email, password });
        setNotice(
          "Check your email to verify your account. Local development: Mailpit on port 8025.",
        );
        setMode("login");
      } else if (mode === "forgot") {
        const r = await post("/auth/forgot", { email });
        setNotice(r.message);
      } else {
        await post("/auth/reset", {
          password,
          token: new URLSearchParams(location.search).get("reset"),
        });
        history.replaceState({}, "", location.pathname);
        setMode("login");
        setNotice("Password reset. Sign in with your new password.");
      }
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function startUpload() {
    if (!file || !workspace) return;
    abort.current = new AbortController();
    setUploading(true);
    setNotice("");
    try {
      await upload(
        file,
        workspace,
        abort.current.signal,
        (bytes, bps) => {
          setUploadState("Uploading");
          setUploadPct(Math.round((bytes / file.size) * 100));
          setSpeed(bps);
        },
        (pct) => setUploadState(`Checking file integrity · ${pct}%`),
        (uploadSession) => {
          setActiveUploadId(uploadSession.id);
          if (uploadSession.resumed) {
            const confirmedPct = Math.round(
              (uploadSession.uploadedBytes / uploadSession.totalSize) * 100,
            );
            setUploadPct(confirmedPct);
            setUploadState(
              `Existing upload found · ${confirmedPct}% already confirmed. Resuming safely.`,
            );
          }
        },
      );
      if (abort.current.signal.aborted)
        setUploadState("Paused. Select Resume to continue.");
      else {
        setUploadState("Upload complete. Processing has started.");
        setActiveUploadId(null);
        setFile(null);
      }
      await load();
    } catch (e) {
      setUploadState("Interrupted. Resume to retry confirmed chunks.");
      setNotice((e as Error).message);
    } finally {
      setUploading(false);
    }
  }
  async function cancelUpload() {
    if (!activeUploadId) {
      setFile(null);
      setUploadPct(0);
      setSpeed(0);
      setUploadState("");
      if (input.current) input.current.value = "";
      return;
    }
    if (!confirm("Cancel this upload and discard its confirmed chunks?")) return;
    abort.current?.abort();
    try {
      await api(`/uploads/${activeUploadId}`, { method: "DELETE" });
      setActiveUploadId(null);
      setFile(null);
      setUploadPct(0);
      setSpeed(0);
      setUploadState("Upload cancelled. Confirmed chunks are queued for cleanup.");
      if (input.current) input.current.value = "";
      await load();
    } catch (e) {
      setNotice((e as Error).message);
    }
  }

  async function createWorkspace() {
    const name = prompt("Workspace name");
    if (!name) return;
    try {
      const w = await post("/workspaces", { name });
      await loadWorkspaces();
      setWorkspace(w.id);
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  if (!authenticated)
    return (
      <main className="auth">
        <div className="auth-story">
          <div className="brand">
            <Flame /> StreamForge
          </div>
          <span className="eyebrow">YOUR VIDEO. BUILT TO FLOW.</span>
          <h1>
            From raw footage
            <br />
            to a flawless
            <br />
            <em>first frame.</em>
          </h1>
          <p>
            Resumable uploads. Adaptive streaming. One reliable home for your
            media infrastructure.
          </p>
          <div className="flow">
            <UploadCloud />
            <span />
            <Film />
            <span />
            <Play />
          </div>
          <small>INGEST &nbsp; / &nbsp; PROCESS &nbsp; / &nbsp; DELIVER</small>
        </div>
        <section className="auth-form">
          <div className="eyebrow">WELCOME TO STREAMFORGE</div>
          <h2>
            {mode === "login"
              ? "Make something worth watching."
              : mode === "register"
                ? "Create your account."
                : mode === "forgot"
                  ? "Forgot your password?"
                  : "Set a new password."}
          </h2>
          <p>Your workspace is where every video begins.</p>
          {notice && (
            <div className="notice" role="status">
              {notice}
            </div>
          )}
          <form onSubmit={authSubmit}>
            {mode !== "reset" && (
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  placeholder="you@company.com"
                  required
                  autoComplete="email"
                />
              </label>
            )}
            {mode !== "forgot" && (
              <label>
                Password
                <input
                  type="password"
                  name="password"
                  minLength={12}
                  maxLength={128}
                  required
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  placeholder="At least 12 characters"
                />
              </label>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Please wait…"
                : mode === "login"
                  ? "Sign in to your workspace"
                  : mode === "register"
                    ? "Create account"
                    : mode === "forgot"
                      ? "Send reset link"
                      : "Reset password"}
              <ArrowUpRight size={18} />
            </button>
          </form>
          <div className="auth-links">
            <button
              onClick={async () => {
                const email = prompt("Email address for verification");
                if (!email) return;
                try {
                  const result = await post("/auth/resend-verification", {
                    email,
                  });
                  setNotice(result.message);
                } catch (error) {
                  setNotice((error as Error).message);
                }
              }}
            >
              Resend verification
            </button>
            <button
              onClick={() =>
                setMode(mode === "register" ? "login" : "register")
              }
            >
              {mode === "register"
                ? "Already have an account? Sign in"
                : "Create an account"}
            </button>
            <button onClick={() => setMode("forgot")}>Forgot password?</button>
          </div>
        </section>
      </main>
    );
  return (
    <div className="shell">
      <aside className="sidebar">
        <a className="brand" href="/">
          <Flame /> StreamForge
        </a>
        <label className="workspace-label">
          WORKSPACE
          <select
            value={workspace}
            onChange={(e) => setWorkspace(e.target.value)}
            aria-label="Workspace"
          >
            {workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <button className="new-workspace" onClick={createWorkspace}>
          <Plus size={14} /> New workspace
        </button>
        <div className="nav-caption">MANAGE</div>
        <nav>
          {[
            { id: "library", label: "Video library", icon: Film },
            { id: "activity", label: "Activity", icon: ChartNoAxesCombined },
            { id: "playlists", label: "Playlists", icon: FolderOpen },
            { id: "live", label: "Live streams", icon: Radio },
            { id: "operations", label: "Operations", icon: RefreshCw },
            { id: "keys", label: "API keys", icon: KeyRound },
            { id: "webhooks", label: "Webhooks", icon: Webhook },
            { id: "settings", label: "Workspace", icon: Settings },
          ].map((item) => (
            <button
              key={item.id}
              className={section === item.id ? "active" : ""}
              onClick={() => {
                setSection(item.id);
                setSelected(null);
                setPlaylistDetail(null);
              }}
            >
              <item.icon size={18} />
              {item.label}
              {item.id === "library" && <b>{usage.videos}</b>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="storage">
            <span>
              Source storage <small>{size(Number(usage.source_bytes))}</small>
            </span>
            <progress
              value={Number(usage.source_bytes)}
              max={Number(usage.storage_limit)}
            />
            <small>of {size(Number(usage.storage_limit))} reserved</small>
          </div>
          <div className="storage">
            <span>
              Monthly uploads{" "}
              <small>{size(Number(usage.upload_bytes_this_month))}</small>
            </span>
            <progress
              value={Number(usage.upload_bytes_this_month)}
              max={Number(usage.upload_bytes_monthly_limit)}
            />
            <small>
              of {size(Number(usage.upload_bytes_monthly_limit))} this month
            </small>
          </div>
          <button
            onClick={async () => {
              try {
                await post("/auth/logout", {});
              } finally {
                sessionStorage.clear();
                setAuthenticated(false);
              }
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <span>
            Workspace <span className="slash">/</span>{" "}
            <strong>
              {workspaces.find((w) => w.id === workspace)?.name ??
                "Get started"}
            </strong>
          </span>
          <span className="badge neutral">DEVELOPER PLATFORM</span>
        </header>
        <div className="content">
          {notice && (
            <div className="notice" role="alert">
              {notice}
              <button onClick={() => setNotice("")} aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          )}
          {!workspace ? (
            <div className="empty">
              <FolderOpen size={40} />
              <h2>Create your first workspace</h2>
              <p>Keep your videos, team, and developer tools together.</p>
              <button className="primary" onClick={createWorkspace}>
                <Plus size={16} /> Create workspace
              </button>
            </div>
          ) : selected ? (
            <>
              <button
                className="back"
                onClick={() => {
                  setSelected(null);
                  void load();
                }}
              >
                ← Back to library
              </button>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">VIDEO DETAILS</div>
                  <h1>{selected.title}</h1>
                </div>
                <span className={`badge ${selected.status}`}>
                  {selected.status}
                </span>
              </div>
              {selected.status === "ready" ? (
                <Player videoId={selected.id} />
              ) : (
                <div className="processing">
                  <RefreshCw
                    className={selected.status === "failed" ? "" : "spin"}
                  />
                  <h2>
                    {selected.status === "failed"
                      ? "Processing needs attention"
                      : "Your video is on its way"}
                  </h2>
                  <p>
                    {selected.error_code ??
                      "You can leave this page. Processing continues in the background."}
                  </p>
                  {Object.entries(selected.progress).map(([name, pct]) => (
                    <label key={name}>
                      {name} · {pct}%<progress max={100} value={pct} />
                    </label>
                  ))}
                  {selected.status === "failed" && (
                    <button
                      onClick={() =>
                        void post(`/videos/${selected.id}/retry`, {})
                          .then(load)
                          .catch((e) => setNotice(e.message))
                      }
                    >
                      Retry processing
                    </button>
                  )}
                </div>
              )}
              <div className="detail-grid">
                <section className="panel">
                  <h3>Asset information</h3>
                  <dl>
                    <dt>Playback ID</dt>
                    <dd>
                      <code>{selected.id}</code>
                    </dd>
                    <dt>Original file</dt>
                    <dd>{selected.filename}</dd>
                    <dt>Duration</dt>
                    <dd>{time(selected.metadata?.duration)}</dd>
                    <dt>Resolution</dt>
                    <dd>
                      {selected.metadata
                        ? `${selected.metadata.width} × ${selected.metadata.height}`
                        : "Analyzing"}
                    </dd>
                    <dt>Source size</dt>
                    <dd>{size(Number(selected.size))}</dd>
                    <dt>Privacy</dt>
                    <dd>{selected.privacy}</dd>
                  </dl>
                  <label>
                    Visibility
                    <select
                      value={selected.privacy}
                      onChange={async (e) => {
                        try {
                          await api(`/videos/${selected.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({
                              title: selected.title,
                              privacy: e.target.value,
                            }),
                          });
                          setSelected({ ...selected, privacy: e.target.value });
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      {["private", "unlisted", "public"].map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </section>
                <section className="panel">
                  <h3>Playback analytics</h3>
                  {analytics ? (
                    <>
                      <div className="analytics">
                        <div>
                          <strong>{analytics.plays}</strong>
                          <span>Plays</span>
                        </div>
                        <div>
                          <strong>{analytics.unique_viewers}</strong>
                          <span>Unique viewers</span>
                        </div>
                        <div>
                          <strong>{time(Number(analytics.watch_seconds))}</strong>
                          <span>Watch time</span>
                        </div>
                        <div>
                          <strong>
                            {Number(analytics.average_watch_percentage ?? 0).toFixed(1)}%
                          </strong>
                          <span>Average watched</span>
                        </div>
                        <div>
                          <strong>
                            {(Number(analytics.completion_rate ?? 0) * 100).toFixed(1)}%
                          </strong>
                          <span>Completion rate</span>
                        </div>
                        <div>
                          <strong>
                            {analytics.avg_startup_ms == null
                              ? "—"
                              : `${Math.round(Number(analytics.avg_startup_ms))} ms`}
                          </strong>
                          <span>Average startup</span>
                        </div>
                      </div>
                      <div className="realtime-strip">
                        <span className="live-dot" />
                        <strong>
                          {Number(analyticsRealtime?.active_viewers ?? 0)}
                        </strong>
                        <span>watching now</span>
                        <small>
                          {Object.entries(
                            analyticsRealtime?.qualities ?? {},
                          )
                            .map(([quality, count]) => `${quality}: ${count}`)
                            .join(" · ") || "No active quality data"}
                        </small>
                      </div>
                      {analyticsDaily.length > 0 && (
                        <div className="analytics-chart">
                          <div className="analytics-chart-head">
                            <strong>Last 14 days</strong>
                            <span>Daily plays</span>
                          </div>
                          <div className="analytics-bars">
                            {analyticsDaily.map((day) => {
                              const max = Math.max(
                                1,
                                ...analyticsDaily.map((x) => Number(x.plays)),
                              );
                              const height = Math.max(
                                5,
                                (Number(day.plays) / max) * 100,
                              );
                              return (
                                <div
                                  className="analytics-bar-item"
                                  key={day.day}
                                  title={`${day.day}: ${day.plays} plays`}
                                >
                                  <i style={{ height: `${height}%` }} />
                                  <span>
                                    {new Date(day.day).toLocaleDateString(
                                      undefined,
                                      { month: "short", day: "numeric" },
                                    )}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {analyticsBreakdown && (
                        <div className="analytics-breakdown">
                          {[
                            ["Devices", analyticsBreakdown.devices],
                            ["Browsers", analyticsBreakdown.browsers],
                            ["Operating systems", analyticsBreakdown.operatingSystems],
                          ].map(([label, values]) => (
                            <div key={label as string}>
                              <strong>{label as string}</strong>
                              {Object.entries(
                                (values ?? {}) as Record<string, number>,
                              )
                                .sort((a, b) => Number(b[1]) - Number(a[1]))
                                .map(([name, count]) => (
                                  <span key={name}>
                                    <b>{name}</b>
                                    <em>{String(count)}</em>
                                  </span>
                                ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </>
                  ) : (
                    <p>Analytics appear after your video is ready.</p>
                  )}
                  <button
                    onClick={async () => {
                      try {
                        const p = await api(`/videos/${selected.id}/playback`);
                        await navigator.clipboard.writeText(
                          `<iframe src="${p.embedUrl}" allow="autoplay; fullscreen; picture-in-picture" style="width:100%;aspect-ratio:16/9;border:0"></iframe>`,
                        );
                        setNotice(
                          "Embed copied. This signed link expires in one hour.",
                        );
                      } catch (e) {
                        setNotice((e as Error).message);
                      }
                    }}
                    disabled={selected.status !== "ready"}
                  >
                    <Code2 size={16} /> Copy secure embed
                  </button>
                  <form
                    className="embed-policy-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      const allowedOrigins = String(form.get("origins") ?? "")
                        .split(/[\n,]+/)
                        .map((value) => value.trim())
                        .filter(Boolean);
                      try {
                        const policy = await api(
                          `/videos/${selected.id}/embed-policy`,
                          {
                            method: "PUT",
                            body: JSON.stringify({ allowedOrigins }),
                          },
                        );
                        setSelected((current) =>
                          current
                            ? {
                                ...current,
                                embed_allowed_origins: policy.allowedOrigins,
                              }
                            : current,
                        );
                        setNotice(
                          policy.allowedOrigins.length
                            ? "Embed domain restrictions saved."
                            : "Embed domain restrictions cleared. Any parent origin may embed this video.",
                        );
                      } catch (err) {
                        setNotice((err as Error).message);
                      }
                    }}
                  >
                    <label>
                      Allowed embed origins
                      <textarea
                        name="origins"
                        rows={3}
                        defaultValue={(selected.embed_allowed_origins ?? []).join(
                          "\n",
                        )}
                        placeholder={"https://example.com\nhttps://app.example.com"}
                      />
                    </label>
                    <small>
                      One HTTPS/HTTP origin per line. Leave empty to allow any
                      parent origin.
                    </small>
                    <button>Save embed policy</button>
                  </form>
                </section>
              </div>
              <section className="panel">
                <h3>Subtitles</h3>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    const source = f.get("file") as File;
                    try {
                      await post(`/videos/${selected.id}/subtitles`, {
                        content: await source.text(),
                        language: f.get("language"),
                        label: f.get("label"),
                      });
                      setNotice(
                        "Subtitle track uploaded. Reopen the player to load it.",
                      );
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input
                    name="language"
                    placeholder="Language code, e.g. ar"
                    required
                    pattern="[a-z]{2,3}(-[A-Za-z0-9]{2,8})?"
                  />
                  <input
                    name="label"
                    placeholder="Label, e.g. العربية"
                    required
                  />
                  <input name="file" type="file" accept=".srt,.vtt" required aria-label="Subtitle file (SRT or WebVTT)" />
                  <button>Upload subtitles</button>
                </form>
              </section>
              <section className="panel">
                <h3>Automatic transcription</h3>
                <p>
                  Generate searchable subtitles from the source audio using the
                  configured Whisper-compatible provider.
                </p>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const language = String(form.get("language") ?? "auto");
                    try {
                      await api(`/videos/${selected.id}/transcriptions`, {
                        method: "POST",
                        body: JSON.stringify({ language }),
                      });
                      setTranscriptions(
                        await api(`/videos/${selected.id}/transcriptions`),
                      );
                      setNotice("Transcription queued.");
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <select name="language" defaultValue="auto" aria-label="Transcription language">
                    <option value="auto">Auto detect</option>
                    <option value="ar">Arabic</option>
                    <option value="en">English</option>
                  </select>
                  <button disabled={selected.status !== "ready"}>
                    Generate transcript
                  </button>
                </form>
                {transcriptions.length ? (
                  transcriptions.map((job) => (
                    <div className="resource-row" key={job.id}>
                      <div>
                        <strong>
                          {job.language.toUpperCase()} · {job.status}
                        </strong>
                        <p>
                          {job.status === "failed"
                            ? job.error_code || "Transcription failed"
                            : `${job.progress}% · ${job.model}`}
                        </p>
                      </div>
                      {job.subtitle_id && <span className="badge ready">Ready</span>}
                    </div>
                  ))
                ) : (
                  <p>No automatic transcription jobs yet.</p>
                )}
              </section>
              <section className="panel">
                <h3>AI media helpers</h3>
                <p>
                  Generate grounded suggestions from the indexed transcript.
                  Suggestions are never applied until you explicitly choose Apply.
                </p>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    try {
                      await api(`/videos/${selected.id}/ai-generations`, {
                        method: "POST",
                        body: JSON.stringify({
                          kind: String(form.get("kind") ?? "all"),
                          language: String(form.get("language") ?? "auto"),
                        }),
                      });
                      setAiGenerations(
                        await api(`/videos/${selected.id}/ai-generations`),
                      );
                      setNotice("AI generation queued.");
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <select name="kind" defaultValue="all" aria-label="Suggestion type">
                    <option value="all">All suggestions</option>
                    <option value="summary">Summary</option>
                    <option value="metadata">Title, description & tags</option>
                    <option value="chapters">Chapters</option>
                  </select>
                  <select name="language" defaultValue="auto" aria-label="Transcript language">
                    <option value="auto">Transcript language</option>
                    <option value="ar">Arabic</option>
                    <option value="en">English</option>
                  </select>
                  <button disabled={selected.status !== "ready"}>
                    Generate suggestions
                  </button>
                </form>
                {aiGenerations.length ? (
                  aiGenerations.map((generation) => (
                    <div className="ai-generation" key={generation.id}>
                      <div className="resource-row">
                        <div>
                          <strong>
                            {generation.kind} · {generation.status}
                          </strong>
                          <p>
                            {generation.status === "failed"
                              ? generation.error_code || "AI generation failed"
                              : `${generation.model} · ${generation.language.toUpperCase()}`}
                          </p>
                        </div>
                        {generation.status === "complete" && (
                          <button
                            onClick={async () => {
                              try {
                                await api(
                                  `/videos/${selected.id}/ai-generations/${generation.id}/apply`,
                                  {
                                    method: "POST",
                                    body: JSON.stringify({
                                      metadata: true,
                                      chapters: true,
                                    }),
                                  },
                                );
                                const [video, chapterRows] = await Promise.all([
                                  api(`/videos/${selected.id}`),
                                  api(`/videos/${selected.id}/chapters`),
                                ]);
                                setSelected(video);
                                setChapters(chapterRows);
                                setNotice("AI suggestions applied.");
                              } catch (err) {
                                setNotice((err as Error).message);
                              }
                            }}
                          >
                            Apply
                          </button>
                        )}
                      </div>
                      {generation.result && (
                        <div className="ai-result">
                          {generation.result.summary && (
                            <p>{generation.result.summary}</p>
                          )}
                          {generation.result.title && (
                            <p>
                              <strong>Title:</strong> {generation.result.title}
                            </p>
                          )}
                          {generation.result.description && (
                            <p>
                              <strong>Description:</strong>{" "}
                              {generation.result.description}
                            </p>
                          )}
                          {generation.result.tags?.length ? (
                            <p>
                              <strong>Tags:</strong>{" "}
                              {generation.result.tags.join(" · ")}
                            </p>
                          ) : null}
                          {generation.result.chapters?.length ? (
                            <div>
                              <strong>Suggested chapters</strong>
                              {generation.result.chapters.map(
                                (chapter: any, index: number) => (
                                  <p key={`${chapter.startSeconds}-${index}`}>
                                    {time(Number(chapter.startSeconds))} ·{" "}
                                    {chapter.title}
                                  </p>
                                ),
                              )}
                            </div>
                          ) : null}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <p>No AI suggestions generated yet.</p>
                )}
              </section>
              <section className="panel">
                <h3>Search transcript</h3>
                <p>
                  Uploaded SRT/WebVTT tracks are indexed as timestamped transcript
                  text. Search works without an AI provider.
                </p>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const query = String(form.get("query") ?? "").trim();
                    try {
                      const result = await api(
                        `/videos/${selected.id}/transcript?search=${encodeURIComponent(query)}&limit=100`,
                      );
                      setTranscriptResults(result.items);
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input
                    name="query"
                    maxLength={200}
                    placeholder="Search transcript…"
                  />
                  <button>Search</button>
                </form>
                {transcriptResults.length ? (
                  transcriptResults.map((segment) => (
                    <div className="resource-row" key={segment.id}>
                      <div>
                        <strong>
                          {time(Number(segment.start_seconds))} · {segment.language}
                        </strong>
                        <p>{segment.text}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No transcript results loaded yet.</p>
                )}
              </section>
              <section className="panel">
                <h3>Chapters</h3>
                {chapters.length ? (
                  chapters.map((chapter, index) => (
                    <div className="resource-row" key={chapter.id ?? `${chapter.start_seconds}-${index}`}>
                      <div>
                        <strong>{time(Number(chapter.start_seconds))}</strong>
                        <p>{chapter.title}</p>
                      </div>
                      <button
                        onClick={async () => {
                          const next = chapters.filter((_, i) => i !== index);
                          try {
                            await api(`/videos/${selected.id}/chapters`, {
                              method: "PUT",
                              body: JSON.stringify({
                                chapters: next.map((item) => ({
                                  startSeconds: Number(item.start_seconds),
                                  title: item.title,
                                })),
                              }),
                            });
                            setChapters(next);
                          } catch (err) {
                            setNotice((err as Error).message);
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))
                ) : (
                  <p>No chapters yet. Add timestamps to make long videos easier to navigate.</p>
                )}
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const startSeconds = Number(form.get("startSeconds"));
                    const title = String(form.get("title") ?? "").trim();
                    const next = [
                      ...chapters.map((item) => ({
                        start_seconds: Number(item.start_seconds),
                        title: item.title,
                      })),
                      { start_seconds: startSeconds, title },
                    ].sort((a, b) => a.start_seconds - b.start_seconds);
                    try {
                      await api(`/videos/${selected.id}/chapters`, {
                        method: "PUT",
                        body: JSON.stringify({
                          chapters: next.map((item) => ({
                            startSeconds: item.start_seconds,
                            title: item.title,
                          })),
                        }),
                      });
                      setChapters(next);
                      e.currentTarget.reset();
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input
                    name="startSeconds"
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="Start (seconds)"
                    required
                  />
                  <input name="title" maxLength={200} placeholder="Chapter title" required />
                  <button>Add chapter</button>
                </form>
              </section>
              <section className="panel">
                <h3>Versions & review</h3>
                <div className="inline-form">
                  <label>
                    Review status
                    <select
                      value={selected.review_status ?? "pending"}
                      onChange={async (e) => {
                        const value = e.target.value as "pending" | "approved" | "changes_requested";
                        try {
                          await api(`/videos/${selected.id}/review-status`, {
                            method: "PUT",
                            body: JSON.stringify({ status: value }),
                          });
                          setSelected({ ...selected, review_status: value });
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      <option value="pending">Pending review</option>
                      <option value="approved">Approved</option>
                      <option value="changes_requested">Changes requested</option>
                    </select>
                  </label>
                </div>

                {versions.map((version) => (
                  <div className="resource-row" key={version.id}>
                    <div>
                      <strong>v{version.version_number} · {version.label}</strong>
                      <p>
                        {version.filename ?? "Processed asset"} · {size(Number(version.size))}
                        {version.active ? " · Active" : ""}
                      </p>
                    </div>
                    {!version.active && (
                      <div>
                        <button
                          onClick={async () => {
                            try {
                              await api(
                                `/videos/${selected.id}/versions/${version.id}/activate`,
                                { method: "PUT", body: JSON.stringify({}) },
                              );
                              const [detail, nextVersions] = await Promise.all([
                                api(`/videos/${selected.id}`),
                                api(`/videos/${selected.id}/versions`),
                              ]);
                              setSelected(detail);
                              setVersions(nextVersions);
                              setNotice(`Version ${version.version_number} is now active.`);
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          Make active
                        </button>
                        <button
                          onClick={async () => {
                            if (!confirm(`Remove version ${version.version_number} from history?`)) return;
                            try {
                              await api(
                                `/videos/${selected.id}/versions/${version.id}`,
                                { method: "DELETE" },
                              );
                              setVersions(await api(`/videos/${selected.id}/versions`));
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>
                ))}

                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    try {
                      await post(`/videos/${selected.id}/versions`, {
                        sourceVideoId: form.get("sourceVideoId"),
                        label: form.get("label"),
                      });
                      setVersions(await api(`/videos/${selected.id}/versions`));
                      e.currentTarget.reset();
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <select name="sourceVideoId" required defaultValue="" aria-label="Replacement video">
                    <option value="" disabled>
                      Choose a processed replacement video
                    </option>
                    {videos
                      .filter((video) => video.status === "ready" && video.id !== selected.id)
                      .map((video) => (
                        <option key={video.id} value={video.id}>
                          {video.title}
                        </option>
                      ))}
                  </select>
                  <input name="label" maxLength={200} placeholder="Version label, e.g. Client revision" />
                  <button>Add version</button>
                </form>

                <h3>Timestamped comments</h3>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const timestampRaw = String(form.get("timestampSeconds") ?? "").trim();
                    try {
                      await post(`/videos/${selected.id}/review-comments`, {
                        timestampSeconds: timestampRaw ? Number(timestampRaw) : undefined,
                        body: form.get("body"),
                      });
                      setReviewComments(
                        await api(`/videos/${selected.id}/review-comments`),
                      );
                      e.currentTarget.reset();
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input
                    name="timestampSeconds"
                    type="number"
                    min="0"
                    step="0.1"
                    placeholder="Timestamp seconds (optional)"
                  />
                  <input name="body" maxLength={5000} placeholder="Leave review feedback…" required />
                  <button>Add comment</button>
                </form>

                {reviewComments.length ? (
                  reviewComments.map((comment) => (
                    <div className="resource-row" key={comment.id}>
                      <div>
                        <strong>
                          {comment.timestamp_seconds == null
                            ? "General"
                            : time(Number(comment.timestamp_seconds))}
                          {" · "}
                          {comment.author_email}
                          {comment.parent_id ? " · Reply" : ""}
                          {comment.resolved_at ? " · Resolved" : ""}
                        </strong>
                        <p>{comment.body}</p>
                      </div>
                      <div>
                        <button
                          onClick={async () => {
                            const body = prompt("Reply");
                            if (!body) return;
                            try {
                              await post(`/videos/${selected.id}/review-comments`, {
                                versionId: comment.version_id ?? undefined,
                                parentId: comment.id,
                                timestampSeconds:
                                  comment.timestamp_seconds == null
                                    ? undefined
                                    : Number(comment.timestamp_seconds),
                                body,
                              });
                              setReviewComments(
                                await api(`/videos/${selected.id}/review-comments`),
                              );
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          Reply
                        </button>
                        <button
                          onClick={async () => {
                            try {
                              await api(
                                `/videos/${selected.id}/review-comments/${comment.id}`,
                                {
                                  method: "PATCH",
                                  body: JSON.stringify({
                                    resolved: !comment.resolved_at,
                                  }),
                                },
                              );
                              setReviewComments(
                                await api(`/videos/${selected.id}/review-comments`),
                              );
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          {comment.resolved_at ? "Reopen" : "Resolve"}
                        </button>
                      </div>
                    </div>
                  ))
                ) : (
                  <p>No review comments yet.</p>
                )}
              </section>
              <button
                className="danger"
                onClick={async () => {
                  if (!confirm("Delete this video and its media files?"))
                    return;
                  try {
                    await api(`/videos/${selected.id}`, { method: "DELETE" });
                    setSelected(null);
                    await load();
                  } catch (e) {
                    setNotice((e as Error).message);
                  }
                }}
              >
                Delete video
              </button>
            </>
          ) : section === "library" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">YOUR MEDIA, IN MOTION</div>
                  <h1>
                    Video library<span className="count">{usage.videos}</span>
                  </h1>
                  <p>
                    Upload once. Deliver an exceptional experience everywhere.
                  </p>
                </div>
                <button
                  className="primary"
                  onClick={() => input.current?.click()}
                >
                  <Plus size={18} /> Upload video
                </button>
              </div>
              <div className="stats">
                <div>
                  <span>Total videos</span>
                  <strong>{usage.videos}</strong>
                  <small>Your workspace library</small>
                </div>
                <div>
                  <span>Ready to stream</span>
                  <strong>
                    {videos.filter((v) => v.status === "ready").length}
                  </strong>
                  <small>In the current results</small>
                </div>
                <div>
                  <span>Processing</span>
                  <strong>
                    {
                      videos.filter((v) =>
                        [
                          "queued",
                          "probing",
                          "processing",
                          "packaging",
                        ].includes(v.status),
                      ).length
                    }
                  </strong>
                  <small>In the current results</small>
                </div>
                <div>
                  <span>Source storage</span>
                  <strong>{size(Number(usage.source_bytes))}</strong>
                  <small>Original media reserved</small>
                </div>
              </div>
              <input
                ref={input}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-matroska"
                hidden
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setUploadPct(0);
                  setUploadState("Ready to upload");
                }}
              />
              {file || uploadState ? (
                <section className="upload-box">
                  <UploadCloud size={24} />
                  <div>
                    <strong>{file?.name ?? "Upload received"}</strong>
                    <p>
                      {uploadState}
                      {speed > 0 && uploading
                        ? ` · ${size(speed)}/s · ${Math.ceil((file!.size * (1 - uploadPct / 100)) / speed)}s remaining`
                        : ""}
                    </p>
                    <progress max={100} value={uploadPct} />
                  </div>
                  {file && (
                    <div className="upload-actions">
                      {uploading ? (
                        <button onClick={() => abort.current?.abort()}>
                          Pause
                        </button>
                      ) : (
                        <button
                          className="primary"
                          onClick={() => void startUpload()}
                        >
                          Start / Resume
                        </button>
                      )}
                      {activeUploadId ? (
                        <button
                          className="danger"
                          onClick={() => void cancelUpload()}
                        >
                          Cancel upload
                        </button>
                      ) : !uploading ? (
                        <button onClick={() => void cancelUpload()}>Remove</button>
                      ) : null}
                    </div>
                  )}
                </section>
              ) : (
                <button
                  className="dropzone"
                  onClick={() => input.current?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    setFile(e.dataTransfer.files[0] ?? null);
                    setUploadState("Ready to upload");
                  }}
                >
                  <div className="upload-symbol">
                    <UploadCloud size={25} />
                  </div>
                  <div>
                    <strong>Drop your next great video here</strong>
                    <p>
                      MP4, MOV, WebM, MKV · Resumable uploads with integrity
                      checks
                    </p>
                  </div>
                  <span>
                    Browse files <ArrowUpRight size={15} />
                  </span>
                </button>
              )}
              <div className="toolbar">
                <label className="search">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search your videos…"
                  />
                </label>
                <select
                  aria-label="Status filter"
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {["ready", "processing", "queued", "uploading", "failed"].map(
                    (s) => (
                      <option key={s}>{s}</option>
                    ),
                  )}
                </select>
                <div className="view-toggle">
                  <button
                    aria-label="Grid view"
                    className={view === "grid" ? "chosen" : ""}
                    onClick={() => setView("grid")}
                  >
                    <LayoutGrid size={17} />
                  </button>
                  <button
                    aria-label="Table view"
                    className={view === "table" ? "chosen" : ""}
                    onClick={() => setView("table")}
                  >
                    <List size={18} />
                  </button>
                </div>
                <button aria-label="Refresh" onClick={() => void load()}>
                  <RefreshCw size={16} />
                </button>
              </div>
              {loading && !videos.length ? (
                <div className="video-grid">
                  {[1, 2, 3].map((n) => (
                    <div className="skeleton" key={n} />
                  ))}
                </div>
              ) : !videos.length ? (
                <div className="empty">
                  <Film size={36} />
                  <h2>
                    {search || status
                      ? "No matching videos"
                      : "Your library starts here"}
                  </h2>
                  <p>
                    {search || status
                      ? "Try a different search or status."
                      : "Upload a video to see metadata, renditions, and playback analytics."}
                  </p>
                </div>
              ) : view === "table" ? (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Video</th>
                        <th>Status</th>
                        <th>Duration</th>
                        <th>Size</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {videos.map((v) => (
                        <tr key={v.id} onClick={() => setSelected(v)}>
                          <td>
                            <button>{v.title}</button>
                          </td>
                          <td>
                            <span className={`badge ${v.status}`}>
                              {v.status}
                            </span>
                          </td>
                          <td>{time(v.metadata?.duration)}</td>
                          <td>{size(Number(v.size))}</td>
                          <td>{new Date(v.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="video-grid">
                  {videos.map((v) => (
                    <button
                      className="video-card"
                      key={v.id}
                      onClick={() => setSelected(v)}
                    >
                      <VideoCover video={v} />
                      <div className="card-body">
                        <h3>{v.title}</h3>
                        <p>
                          {v.metadata
                            ? `${v.metadata.height}p · ${size(Number(v.size))}`
                            : size(Number(v.size))}
                          <span>{v.privacy}</span>
                        </p>
                        <div className="card-footer">
                          <span className={`badge ${v.status}`}>
                            {v.status === "ready" && <Check size={11} />}{" "}
                            {v.status}
                          </span>
                          <small>
                            {new Date(v.created_at).toLocaleDateString(
                              undefined,
                              { month: "short", day: "numeric" },
                            )}
                          </small>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
              <div className="pagination">
                <button
                  disabled={offset === 0 || loading}
                  onClick={() => setOffset((n) => Math.max(0, n - 30))}
                >
                  Previous
                </button>
                <span>Page {Math.floor(offset / 30) + 1}</span>
                <button
                  disabled={videos.length < 30 || loading}
                  onClick={() => setOffset((n) => n + 30)}
                >
                  Next
                </button>
              </div>
              <footer>
                Built for every frame.
                <span>StreamForge · Media infrastructure</span>
              </footer>
            </>
          ) : section === "playlists" ? (
            <>
              {playlistDetail ? (
                <>
                  <button className="back" onClick={() => setPlaylistDetail(null)}>
                    ← Back to playlists
                  </button>
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">ORDERED COLLECTION</div>
                      <h1>{playlistDetail.name}</h1>
                      <p>
                        {playlistDetail.items.length} video
                        {playlistDetail.items.length === 1 ? "" : "s"} · drag to reorder
                        or use the move buttons.
                      </p>
                    </div>
                  </div>

                  <form
                    className="panel inline-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      const name = String(form.get("name") ?? "").trim();
                      try {
                        await api(`/playlists/${playlistDetail.id}`, {
                          method: "PATCH",
                          body: JSON.stringify({ name }),
                        });
                        setPlaylistDetail({ ...playlistDetail, name });
                        setPlaylists(
                          await api(`/playlists?workspaceId=${workspace}`),
                        );
                      } catch (err) {
                        setNotice((err as Error).message);
                      }
                    }}
                  >
                    <input
                      name="name"
                      maxLength={200}
                      defaultValue={playlistDetail.name}
                      required
                    />
                    <button>Rename playlist</button>
                  </form>

                  <section className="panel">
                    <h3>Playlist order</h3>
                    {playlistDetail.items.length ? (
                      playlistDetail.items.map((item: any, index: number) => (
                        <div
                          className="resource-row"
                          key={item.id}
                          draggable
                          onDragStart={() => setDraggedPlaylistVideoId(item.id)}
                          onDragEnd={() => setDraggedPlaylistVideoId(null)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={async (e) => {
                            e.preventDefault();
                            if (
                              !draggedPlaylistVideoId ||
                              draggedPlaylistVideoId === item.id
                            )
                              return;
                            const next = [...playlistDetail.items];
                            const from = next.findIndex(
                              (video: any) => video.id === draggedPlaylistVideoId,
                            );
                            const to = next.findIndex(
                              (video: any) => video.id === item.id,
                            );
                            if (from < 0 || to < 0) return;
                            const [moved] = next.splice(from, 1);
                            next.splice(to, 0, moved);
                            try {
                              await savePlaylistItems(next);
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          <div>
                            <strong>
                              {index + 1}. {item.title}
                            </strong>
                            <p>
                              {item.metadata?.duration
                                ? time(Number(item.metadata.duration))
                                : "Duration unavailable"}{" "}
                              · {item.status}
                            </p>
                          </div>
                          <div>
                            <button
                              disabled={index === 0}
                              aria-label={`Move ${item.title} up`}
                              onClick={async () => {
                                const next = [...playlistDetail.items];
                                [next[index - 1], next[index]] = [
                                  next[index],
                                  next[index - 1],
                                ];
                                try {
                                  await savePlaylistItems(next);
                                } catch (err) {
                                  setNotice((err as Error).message);
                                }
                              }}
                            >
                              ↑
                            </button>
                            <button
                              disabled={index === playlistDetail.items.length - 1}
                              aria-label={`Move ${item.title} down`}
                              onClick={async () => {
                                const next = [...playlistDetail.items];
                                [next[index], next[index + 1]] = [
                                  next[index + 1],
                                  next[index],
                                ];
                                try {
                                  await savePlaylistItems(next);
                                } catch (err) {
                                  setNotice((err as Error).message);
                                }
                              }}
                            >
                              ↓
                            </button>
                            <button
                              onClick={async () => {
                                try {
                                  await savePlaylistItems(
                                    playlistDetail.items.filter(
                                      (video: any) => video.id !== item.id,
                                    ),
                                  );
                                } catch (err) {
                                  setNotice((err as Error).message);
                                }
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p>No videos in this playlist yet.</p>
                    )}

                    <form
                      className="inline-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const form = new FormData(e.currentTarget);
                        const videoId = String(form.get("videoId") ?? "");
                        const candidate = playlistCandidates.find(
                          (video) => video.id === videoId,
                        );
                        if (!candidate) return;
                        try {
                          await savePlaylistItems([
                            ...playlistDetail.items,
                            candidate,
                          ]);
                          e.currentTarget.reset();
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      <select name="videoId" defaultValue="" required>
                        <option value="" disabled>
                          Add a ready video…
                        </option>
                        {playlistCandidates
                          .filter(
                            (candidate) =>
                              !playlistDetail.items.some(
                                (item: any) => item.id === candidate.id,
                              ),
                          )
                          .map((candidate) => (
                            <option key={candidate.id} value={candidate.id}>
                              {candidate.title}
                            </option>
                          ))}
                      </select>
                      <button className="primary">Add video</button>
                    </form>
                  </section>

                  <button
                    className="danger"
                    onClick={async () => {
                      if (
                        !confirm(
                          `Delete playlist “${playlistDetail.name}”? Videos will not be deleted.`,
                        )
                      )
                        return;
                      try {
                        await api(`/playlists/${playlistDetail.id}`, {
                          method: "DELETE",
                        });
                        setPlaylistDetail(null);
                        setPlaylists(
                          await api(`/playlists?workspaceId=${workspace}`),
                        );
                      } catch (err) {
                        setNotice((err as Error).message);
                      }
                    }}
                  >
                    Delete playlist
                  </button>
                </>
              ) : (
                <>
                  <div className="page-heading">
                    <div>
                      <div className="eyebrow">ORGANIZE YOUR LIBRARY</div>
                      <h1>Playlists</h1>
                      <p>
                        Create ordered collections for delivery, review, or
                        curation.
                      </p>
                    </div>
                  </div>
                  <form
                    className="panel inline-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const form = new FormData(e.currentTarget);
                      try {
                        await post("/playlists", {
                          workspaceId: workspace,
                          name: form.get("name"),
                        });
                        setPlaylists(
                          await api(`/playlists?workspaceId=${workspace}`),
                        );
                        e.currentTarget.reset();
                      } catch (err) {
                        setNotice((err as Error).message);
                      }
                    }}
                  >
                    <input
                      name="name"
                      maxLength={200}
                      placeholder="Playlist name"
                      required
                    />
                    <button className="primary">Create playlist</button>
                  </form>
                  {playlists.length ? (
                    playlists.map((playlist) => (
                      <button
                        className="resource-row"
                        key={playlist.id}
                        onClick={async () => {
                          try {
                            const [detail, candidates] = await Promise.all([
                              api(`/playlists/${playlist.id}`),
                              api(
                                `/videos?workspaceId=${workspace}&status=ready&limit=100`,
                              ),
                            ]);
                            setPlaylistDetail(detail);
                            setPlaylistCandidates(candidates.items);
                          } catch (err) {
                            setNotice((err as Error).message);
                          }
                        }}
                      >
                        <FolderOpen />
                        <div>
                          <strong>{playlist.name}</strong>
                          <p>
                            {playlist.item_count} video
                            {Number(playlist.item_count) === 1 ? "" : "s"} · Open
                            editor
                          </p>
                        </div>
                        <ArrowUpRight size={16} />
                      </button>
                    ))
                  ) : (
                    <div className="empty">
                      <FolderOpen size={36} />
                      <h2>No playlists yet</h2>
                      <p>Create a playlist, then add and reorder ready videos.</p>
                    </div>
                  )}
                </>
              )}
            </>
          ) : section === "keys" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">DEVELOPER TOOLS</div>
                  <h1>API keys</h1>
                  <p>Scoped credentials for your server-side integrations.</p>
                </div>
              </div>
              <form
                className="panel inline-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  try {
                    const r = await post("/api-keys", {
                      workspaceId: workspace,
                      name: f.get("name"),
                      scopes: f.getAll("scope"),
                    });
                    setNotice(
                      `Save this key now. It will only be shown once: ${r.key}`,
                    );
                    setKeys(await api(`/api-keys?workspaceId=${workspace}`));
                  } catch (err) {
                    setNotice((err as Error).message);
                  }
                }}
              >
                <input name="name" placeholder="Key name" required />
                {[
                  "videos:read",
                  "videos:write",
                  "uploads:write",
                  "analytics:read",
                ].map((s) => (
                  <label className="checkbox" key={s}>
                    <input
                      name="scope"
                      type="checkbox"
                      value={s}
                      defaultChecked
                    />
                    {s}
                  </label>
                ))}
                <button className="primary">Create key</button>
              </form>
              {keys.map((k) => (
                <div className="resource-row" key={k.id}>
                  <KeyRound />
                  <div>
                    <strong>{k.name}</strong>
                    <p>{k.scopes.join(" · ")}</p>
                  </div>
                  <button
                    disabled={!!k.revoked_at}
                    onClick={async () => {
                      if (!confirm("Revoke this API key?")) return;
                      await api(`/api-keys/${k.id}`, { method: "DELETE" });
                      setKeys(await api(`/api-keys?workspaceId=${workspace}`));
                    }}
                  >
                    {k.revoked_at ? "Revoked" : "Revoke"}
                  </button>
                </div>
              ))}
            </>
          ) : section === "webhooks" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">EVENT DELIVERY</div>
                  <h1>Webhooks</h1>
                  <p>Signed notifications when your media changes.</p>
                </div>
              </div>
              <form
                className="panel inline-form"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const r = await post("/webhooks", {
                      workspaceId: workspace,
                      url: new FormData(e.currentTarget).get("url"),
                    });
                    setNotice(
                      `Store your signing secret securely: ${r.secret}`,
                    );
                    setHooks(await api(`/webhooks?workspaceId=${workspace}`));
                  } catch (err) {
                    setNotice((err as Error).message);
                  }
                }}
              >
                <input
                  name="url"
                  type="url"
                  placeholder="https://your-service.com/webhooks"
                  required
                />
                <button className="primary">Add endpoint</button>
              </form>
              {hooks.map((h) => (
                <div className="resource-row" key={h.id}>
                  <Webhook />
                  <div>
                    <strong>{h.url}</strong>
                    <p>{h.enabled ? "Enabled" : "Disabled"}</p>
                  </div>
                  <button
                    onClick={async () => {
                      const d = await api(`/webhooks/${h.id}/deliveries`);
                      setNotice(
                        d.length
                          ? d
                              .map(
                                (x: any) =>
                                  `${x.event}: ${x.status} (${x.response_status ?? "pending"})`,
                              )
                              .join("\n")
                          : "No deliveries yet.",
                      );
                    }}
                  >
                    Delivery history
                  </button>
                </div>
              ))}
            </>
          ) : section === "live" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">REALTIME DELIVERY</div>
                  <h1>Live streams</h1>
                  <p>Publish with RTMP or SRT and deliver low-latency HLS.</p>
                </div>
              </div>
              <div className="stats">
                <div>
                  <span>Active live streams</span>
                  <strong>
                    {Number(usage.active_live_streams)} /{" "}
                    {Number(usage.live_concurrency_limit)}
                  </strong>
                  <small>Concurrent workspace quota</small>
                </div>
                <div>
                  <span>Live usage this month</span>
                  <strong>
                    {Math.ceil(Number(usage.live_seconds_this_month) / 60)}m
                  </strong>
                  <small>
                    of {Number(usage.live_minutes_monthly_limit)}m monthly
                  </small>
                </div>
              </div>
              <section className="panel">
                <h3>Create live stream</h3>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    try {
                      const created = await api("/live-streams", {
                        method: "POST",
                        body: JSON.stringify({
                          workspaceId: workspace,
                          name: String(form.get("name") ?? "").trim(),
                          autoCreateVod: form.get("autoCreateVod") === "on",
                          dvrWindowSeconds: Number(
                            form.get("dvrWindowSeconds") ?? 600,
                          ),
                          liveProfile: String(
                            form.get("liveProfile") ?? "standard",
                          ),
                        }),
                      });
                      setLiveCredential(created);
                      setLiveStreams(
                        await api(`/live-streams?workspaceId=${workspace}`),
                      );
                      e.currentTarget.reset();
                      setNotice(
                        "Stream key created. Copy it now; it will not be shown again.",
                      );
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input name="name" placeholder="Live stream name" required />
                  <select name="liveProfile" defaultValue="standard">
                    <option value="source">Source quality</option>
                    <option value="standard">Standard · 360p / 720p</option>
                    <option value="high">High · up to 1080p</option>
                  </select>
                  <select name="dvrWindowSeconds" defaultValue="600">
                    <option value="120">2 minute DVR</option>
                    <option value="300">5 minute DVR</option>
                    <option value="600">10 minute DVR</option>
                    <option value="1800">30 minute DVR</option>
                  </select>
                  <label className="checkbox">
                    <input
                      name="autoCreateVod"
                      type="checkbox"
                      defaultChecked
                    />
                    Auto-create VOD after stream ends
                  </label>
                  <button className="primary">Create stream</button>
                </form>
                {liveCredential && (
                  <div className="live-credentials">
                    <strong>Ingest credentials · shown once</strong>
                    <label>
                      RTMP server
                      <code>{liveCredential.ingest?.rtmpServer}</code>
                    </label>
                    <label>
                      Primary stream key
                      <code>
                        {liveCredential.ingest?.primaryRtmpStreamKey}
                      </code>
                    </label>
                    <label>
                      Backup stream key
                      <code>
                        {liveCredential.ingest?.backupRtmpStreamKey}
                      </code>
                    </label>
                    <label>
                      Primary SRT URL
                      <code>{liveCredential.ingest?.primarySrtUrl}</code>
                    </label>
                    <label>
                      Backup SRT URL
                      <code>{liveCredential.ingest?.backupSrtUrl}</code>
                    </label>
                    <button
                      onClick={() =>
                        navigator.clipboard.writeText(
                          liveCredential.ingest?.primaryRtmpStreamKey ?? "",
                        )
                      }
                    >
                      Copy primary key
                    </button>
                  </div>
                )}
              </section>
              {liveStreams.map((stream) => (
                <div className="live-stream-card" key={stream.id}>
                  <div className="resource-row">
                    <Radio />
                    <div>
                      <strong>{stream.name}</strong>
                      <p>
                        {stream.status} · {stream.path}
                        {stream.last_started_at
                          ? ` · last started ${new Date(
                              stream.last_started_at,
                            ).toLocaleString()}`
                          : ""}
                      </p>
                      <p>
                        Auto VOD: {stream.auto_create_vod ? "On" : "Off"} ·
                        DVR {Math.round(Number(stream.dvr_window_seconds) / 60)}m ·
                        {stream.live_profile} · active {stream.active_ingest ?? "none"}
                      </p>
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const p = await api(
                            `/live-streams/${stream.id}/playback`,
                          );
                          await navigator.clipboard.writeText(p.hlsUrl);
                          setNotice(
                            "Signed HLS URL copied. It expires in 15 minutes.",
                          );
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                      disabled={stream.status !== "live"}
                    >
                      Copy HLS
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          await api(`/live-streams/${stream.id}`, {
                            method: "PATCH",
                            body: JSON.stringify({
                              autoCreateVod: !stream.auto_create_vod,
                            }),
                          });
                          setLiveStreams(
                            await api(
                              `/live-streams?workspaceId=${workspace}`,
                            ),
                          );
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      {stream.auto_create_vod ? "Disable Auto VOD" : "Enable Auto VOD"}
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          const detail = await api(
                            `/live-streams/${stream.id}`,
                          );
                          setLiveDetails((current) => ({
                            ...current,
                            [stream.id]: detail,
                          }));
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      Sessions
                    </button>
                    <button
                      onClick={async () => {
                        try {
                          const rotated = await api(
                            `/live-streams/${stream.id}/rotate-key`,
                            { method: "POST", body: JSON.stringify({}) },
                          );
                          setLiveCredential({
                            id: stream.id,
                            ingest: {
                              rtmpServer: "",
                              primaryRtmpStreamKey:
                                rotated.primaryRtmpStreamKey,
                              backupRtmpStreamKey:
                                rotated.backupRtmpStreamKey,
                              primarySrtUrl: rotated.primarySrtUrl,
                              backupSrtUrl: rotated.backupSrtUrl,
                            },
                          });
                          setNotice(
                            "Stream key rotated. Copy the new key now.",
                          );
                        } catch (err) {
                          setNotice((err as Error).message);
                        }
                      }}
                    >
                      Rotate key
                    </button>
                  </div>
                  {liveDetails[stream.id]?.sessions?.length ? (
                    <div className="live-sessions">
                      {liveDetails[stream.id].sessions.map((session: any) => (
                        <div key={session.id}>
                          <div>
                            <strong>
                              {new Date(session.started_at).toLocaleString()}
                            </strong>
                            <span>
                              {session.promotion_status}
                              {session.recording_video_id
                                ? ` · VOD ${session.recording_video_id}`
                                : ""}
                            </span>
                            {session.promotion_error && (
                              <small>{session.promotion_error}</small>
                            )}
                          </div>
                          {session.ended_at &&
                            session.promotion_status !== "complete" && (
                              <button
                                onClick={async () => {
                                  try {
                                    await api(
                                      `/live-streams/${stream.id}/sessions/${session.id}/retry-promotion`,
                                      {
                                        method: "POST",
                                        body: JSON.stringify({}),
                                      },
                                    );
                                    const detail = await api(
                                      `/live-streams/${stream.id}`,
                                    );
                                    setLiveDetails((current) => ({
                                      ...current,
                                      [stream.id]: detail,
                                    }));
                                    setNotice("VOD promotion queued.");
                                  } catch (err) {
                                    setNotice((err as Error).message);
                                  }
                                }}
                              >
                                Retry VOD
                              </button>
                            )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ))}
              {!liveStreams.length && (
                <div className="empty">
                  <Radio size={36} />
                  <h2>No live streams yet</h2>
                  <p>Create a stream and connect OBS or FFmpeg.</p>
                </div>
              )}
            </>
          ) : section === "operations" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">INTERNAL OPERATIONS</div>
                  <h1>Operations</h1>
                  <p>
                    Workspace-scoped health, queues, media processing and live
                    delivery diagnostics.
                  </p>
                </div>
                <button
                  onClick={() =>
                    void api(`/workspaces/${workspace}/operations`)
                      .then(setOperations)
                      .catch((e) => setNotice(e.message))
                  }
                >
                  <RefreshCw size={14} /> Refresh
                </button>
              </div>
              {operations ? (
                <>
                  <div className="stats">
                    {[
                      ["Database", operations.dependencies?.database ?? "unknown"],
                      ["Redis", operations.dependencies?.redis ?? "unknown"],
                      ["Storage", operations.dependencies?.storage ?? "unknown"],
                      [
                        "Workers",
                        operations.dependencies?.workers ?? "unknown",
                      ],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{value}</strong>
                      </div>
                    ))}
                  </div>

                  <div className="detail-grid">
                    <section className="panel">
                      <h3>Processing states</h3>
                      {operations.processing?.length ? (
                        operations.processing.map((row: any) => (
                          <div className="resource-row" key={row.status}>
                            <Film size={16} />
                            <div>
                              <strong>{row.status}</strong>
                              <p>{row.count} jobs</p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p>No processing jobs.</p>
                      )}
                    </section>
                    <section className="panel">
                      <h3>Live delivery</h3>
                      {operations.live?.length ? (
                        operations.live.map((row: any, index: number) => (
                          <div
                            className="resource-row"
                            key={`${row.status}-${row.active_ingest}-${index}`}
                          >
                            <Radio size={16} />
                            <div>
                              <strong>{row.status}</strong>
                              <p>
                                {row.count} streams · ingest{" "}
                                {row.active_ingest ?? "none"}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p>No live streams.</p>
                      )}
                    </section>
                  </div>

                  <section className="panel">
                    <h3>Workspace media footprint</h3>
                    <div className="stats">
                      <div>
                        <span>Source storage</span>
                        <strong>
                          {size(Number(operations.usage?.source_bytes ?? 0))}
                        </strong>
                      </div>
                      <div>
                        <span>Output storage</span>
                        <strong>
                          {size(Number(operations.usage?.output_bytes ?? 0))}
                        </strong>
                      </div>
                      <div>
                        <span>Videos</span>
                        <strong>{operations.usage?.videos ?? 0}</strong>
                      </div>
                      <div>
                        <span>Finalized live usage</span>
                        <strong>
                          {Math.ceil(
                            Number(
                              operations.usage?.finalized_live_seconds ?? 0,
                            ) / 60,
                          )}
                          m
                        </strong>
                      </div>
                    </div>
                  </section>

                  <div className="detail-grid">
                    <section className="panel">
                      <h3>Recent processing failures</h3>
                      {operations.recentFailures?.processing?.length ? (
                        operations.recentFailures.processing.map((row: any) => (
                          <div className="resource-row" key={row.id}>
                            <X size={16} />
                            <div>
                              <strong>{row.queue}</strong>
                              <p>
                                {row.error_code || "Unknown error"} · video{" "}
                                {row.video_id}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p>No recent processing failures.</p>
                      )}
                    </section>
                    <section className="panel">
                      <h3>Recent webhook failures</h3>
                      {operations.recentFailures?.webhooks?.length ? (
                        operations.recentFailures.webhooks.map((row: any) => (
                          <div className="resource-row" key={row.id}>
                            <Webhook size={16} />
                            <div>
                              <strong>{row.event}</strong>
                              <p>
                                {row.response_status
                                  ? `HTTP ${row.response_status}`
                                  : "Delivery failed"} · attempt{" "}
                                {row.attempts}
                              </p>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p>No recent webhook failures.</p>
                      )}
                    </section>
                  </div>
                  <p className="muted">
                    Snapshot generated{" "}
                    {new Date(operations.generatedAt).toLocaleString()}.
                    Prometheus and Grafana remain internal monitoring services.
                  </p>
                </>
              ) : (
                <div className="empty">
                  <RefreshCw size={36} />
                  <h2>Operations data unavailable</h2>
                  <p>
                    Workspace admin access is required to view operational
                    diagnostics.
                  </p>
                </div>
              )}
            </>
          ) : section === "activity" ? (
            <>
              <div className="page-heading">
                <div>
                  <div className="eyebrow">WORKSPACE UPDATES</div>
                  <h1>Activity</h1>
                </div>
              </div>
              {notifications.length ? (
                notifications.map((n) => (
                  <div className="resource-row" key={n.id}>
                    <Check />
                    <div>
                      <strong>{n.message}</strong>
                      <p>{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="empty">
                  <ChartNoAxesCombined />
                  <h2>No activity yet</h2>
                  <p>Media processing updates will appear here.</p>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <h1>Workspace settings</h1>
                  <p>Manage access with workspace-scoped roles.</p>
                </div>
              </div>
              <section className="panel">
                <h3>Members</h3>
                {members.length ? (
                  members.map((member) => {
                    const workspaceRole =
                      workspaces.find((item) => item.id === workspace)?.role ??
                      "viewer";
                    const canManage =
                      workspaceRole === "owner" && member.role !== "owner";
                    return (
                      <div className="resource-row" key={member.user_id}>
                        <div>
                          <strong>{member.email}</strong>
                          <p>{member.role}</p>
                        </div>
                        <select
                          aria-label={`Role for ${member.email}`}
                          value={member.role}
                          disabled={!canManage}
                          onChange={async (e) => {
                            try {
                              await api(
                                `/workspaces/${workspace}/members/${member.user_id}`,
                                {
                                  method: "PATCH",
                                  body: JSON.stringify({ role: e.target.value }),
                                },
                              );
                              setMembers(
                                await api(
                                  `/workspaces/${workspace}/members`,
                                ),
                              );
                              setNotice("Member role updated.");
                            } catch (err) {
                              setNotice((err as Error).message);
                            }
                          }}
                        >
                          {member.role === "owner" && <option>owner</option>}
                          <option>admin</option>
                          <option>editor</option>
                          <option>viewer</option>
                        </select>
                        {canManage && (
                          <>
                            <button
                              onClick={async () => {
                                if (
                                  !confirm(
                                    `Transfer workspace ownership to ${member.email}? You will become an admin.`,
                                  )
                                )
                                  return;
                                try {
                                  await api(
                                    `/workspaces/${workspace}/members/${member.user_id}/transfer-owner`,
                                    {
                                      method: "POST",
                                      body: JSON.stringify({}),
                                    },
                                  );
                                  await loadWorkspaces();
                                  setMembers(
                                    await api(
                                      `/workspaces/${workspace}/members`,
                                    ),
                                  );
                                  setNotice(
                                    `Ownership transferred to ${member.email}.`,
                                  );
                                } catch (err) {
                                  setNotice((err as Error).message);
                                }
                              }}
                            >
                              Transfer ownership
                            </button>
                            <button
                              className="danger"
                              onClick={async () => {
                                if (
                                  !confirm(
                                    `Remove ${member.email} from this workspace?`,
                                  )
                                )
                                  return;
                                try {
                                  await api(
                                    `/workspaces/${workspace}/members/${member.user_id}`,
                                    { method: "DELETE" },
                                  );
                                  setMembers(
                                    await api(
                                      `/workspaces/${workspace}/members`,
                                    ),
                                  );
                                  setNotice("Member removed.");
                                } catch (err) {
                                  setNotice((err as Error).message);
                                }
                              }}
                            >
                              Remove
                            </button>
                          </>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p>No members found.</p>
                )}
              </section>
              <section className="panel">
                <h3>Invite a teammate</h3>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const formElement = e.currentTarget;
                    const f = new FormData(formElement);
                    try {
                      await post(`/workspaces/${workspace}/invites`, {
                        email: f.get("email"),
                        role: f.get("role"),
                      });
                      setNotice(
                        "Invitation email sent. The link is valid for 7 days.",
                      );
                      formElement.reset();
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input
                    name="email"
                    type="email"
                    placeholder="teammate@company.com"
                    required
                  />
                  <select name="role">
                    <option>viewer</option>
                    <option>editor</option>
                    <option>admin</option>
                  </select>
                  <button>Generate invite</button>
                </form>
                <h3>Accept an invitation</h3>
                <form
                  className="inline-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await post("/invites/accept", {
                        token: new FormData(e.currentTarget).get("token"),
                      });
                      await loadWorkspaces();
                      setNotice("Invitation accepted.");
                    } catch (err) {
                      setNotice((err as Error).message);
                    }
                  }}
                >
                  <input name="token" placeholder="Invitation token" required />
                  <button>Join workspace</button>
                </form>
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
function VideoCover({ video }: { video: Video }) {
  const [poster, setPoster] = useState("");
  useEffect(() => {
    let active = true;
    if (video.status === "ready")
      void api(`/videos/${video.id}/playback`)
        .then((p) => {
          if (active) setPoster(p.poster);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [video.id, video.status]);
  return (
    <div className="video-cover">
      {poster ? <img alt="" src={poster} /> : <Film size={38} />}
      <span className="video-duration">{time(video.metadata?.duration)}</span>
      {video.status === "ready" && (
        <span className="play-icon">
          <Play size={20} fill="currentColor" />
        </span>
      )}
    </div>
  );
}
