"use client";

/* Private image URLs carry per-Library credentials, so they intentionally bypass the shared image optimizer. */
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  Copy,
  FolderPlus,
  Grid2X2,
  ImagePlus,
  Layers3,
  Link2,
  Plus,
  Settings2,
  Share2,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { buildShortcutEndpoint, LEGACY_DEVICE_ID, resolveDeviceId } from "../lib/device-id";
import { buildInviteShortcutEndpoint, buildInviteUrl, inviteOwnerLabel } from "../lib/invite";
import { removeCredentialQuery } from "../lib/url-security";
import { hasCompletedOnboarding, Onboarding, resetOnboarding } from "./Onboarding";

type ImageItem = { id: string; title: string; tags: string[]; createdAt: string; src: string };
type Board = { id: string; name: string; imageIds: string[]; createdAt: string };
type Library = { images: ImageItem[]; boards: Board[] };
type Tab = "library" | "boards" | "settings";
type Sheet = "add" | "board" | null;
type Status = "loading" | "ready" | "private" | "error";
type InviteResult = { displayName: string; inviteUrl: string; shortcutEndpoint: string; createdAt: string };

const emptyLibrary: Library = { images: [], boards: [] };

function displayDate(value: string) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(new Date(value));
}

function readDeviceId() {
  if (typeof window === "undefined") return LEGACY_DEVICE_ID;
  return resolveDeviceId(new URLSearchParams(window.location.search).get("device"));
}

export function ResearchBook() {
  const router = useRouter();
  const [access] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("access")?.trim() ?? "");
  const [inviteToken] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("invite")?.trim() ?? "");
  const [ownerDeviceId] = useState(readDeviceId);
  const [deviceId, setDeviceId] = useState(ownerDeviceId);
  const [inviteName, setInviteName] = useState("");
  const [accessMode, setAccessMode] = useState<"owner" | "invite">("owner");
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const [tab, setTab] = useState<Tab>("library");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [boardName, setBoardName] = useState("new board");
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [shortcutUrl, setShortcutUrl] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(false);
  const [setupResolved, setSetupResolved] = useState(false);
  const [status, setStatus] = useState<Status>("loading");
  const [toast, setToast] = useState("");
  const [newInviteName, setNewInviteName] = useState("");
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null);
  const [inviteBusy, setInviteBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const setupCheckedRef = useRef(false);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 1800);
  }, []);

  const endpoint = useCallback((path: string) => {
    if (!access) return path;
    const params = new URLSearchParams({ access, device: ownerDeviceId });
    return `${path}?${params.toString()}`;
  }, [access, ownerDeviceId]);

  const refresh = useCallback(async () => {
    setStatus("loading");
    try {
      const [response, configResponse] = await Promise.all([
        fetch(endpoint("/api/library"), { cache: "no-store" }),
        fetch(endpoint("/api/config"), { cache: "no-store" }),
      ]);
      if (response.status === 401) {
        setStatus("private");
        setSetupResolved(true);
        return;
      }
      if (!response.ok) throw new Error("load failed");
      setLibrary(await response.json() as Library);
      if (configResponse.ok) {
        const config = await configResponse.json() as { shortcutUrl?: string | null; deviceId?: string; inviteName?: string; accessMode?: "owner" | "invite" };
        const nextShortcutUrl = config.shortcutUrl || null;
        setShortcutUrl(nextShortcutUrl);
        const resolvedDeviceId = resolveDeviceId(config.deviceId);
        setDeviceId(resolvedDeviceId);
        setInviteName(config.inviteName ?? "");
        setAccessMode(config.accessMode === "invite" ? "invite" : "owner");
        if (nextShortcutUrl && !setupCheckedRef.current) {
          setupCheckedRef.current = true;
          const forceSetup = new URLSearchParams(window.location.search).get("setup") === "1";
          if (forceSetup || !hasCompletedOnboarding(resolvedDeviceId)) setSetupOpen(true);
        }
      }
      setSetupResolved(true);
      setStatus("ready");
    } catch {
      setSetupResolved(true);
      setStatus("error");
    }
  }, [endpoint]);

  useEffect(() => {
    window.queueMicrotask(() => {
      if (inviteToken) {
        void (async () => {
          try {
            const response = await fetch("/api/session/exchange", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ invite: inviteToken }),
            });
            if (!response.ok) {
              setSetupResolved(true);
              setStatus("private");
              return;
            }
            window.history.replaceState({}, "", removeCredentialQuery(window.location.href));
            await refresh();
          } catch {
            setSetupResolved(true);
            setStatus("error");
          }
        })();
        return;
      }
      void refresh();
    });
  }, [inviteToken, refresh]);

  const selectedImages = library.images.filter((image) => selectedIds.includes(image.id));
  const activeBoard = library.boards.find((board) => board.id === activeBoardId) ?? null;

  function clearSelection() { setSelectedIds([]); }

  function toggleSelected(id: string) {
    if (!selectedIds.includes(id) && typeof navigator.vibrate === "function") navigator.vibrate(12);
    setSelectedIds((ids) => ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]);
  }

  async function copyShortcutEndpoint() {
    try {
      const shortcutEndpoint = inviteToken
        ? buildInviteShortcutEndpoint(window.location.origin, inviteToken)
        : buildShortcutEndpoint(window.location.origin, access, ownerDeviceId);
      await navigator.clipboard.writeText(shortcutEndpoint);
      showToast("専用保存URLをコピーしました");
    } catch {
      showToast("コピーできませんでした");
    }
  }

  async function copyThisLink() {
    try {
      const url = inviteToken ? buildInviteUrl(window.location.origin, inviteToken) : window.location.href;
      await navigator.clipboard.writeText(url);
      showToast("このリンクをコピーしました");
    } catch {
      showToast("コピーできませんでした");
    }
  }

  async function createInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inviteBusy || accessMode === "invite") return;
    setInviteBusy(true);
    try {
      const params = new URLSearchParams({ device: ownerDeviceId });
      const response = await fetch(`/api/invites?${params.toString()}`, {
        method: "POST",
        headers: { "authorization": `Bearer ${access}`, "content-type": "application/json" },
        body: JSON.stringify({ displayName: newInviteName }),
      });
      if (!response.ok) throw new Error("invite failed");
      const result = await response.json() as InviteResult;
      setInviteResult(result);
      try {
        await navigator.clipboard.writeText(result.inviteUrl);
        showToast("専用リンクを作成・コピーしました");
      } catch {
        showToast("専用リンクを作成しました");
      }
    } catch {
      showToast("専用リンクを作れませんでした");
    } finally {
      setInviteBusy(false);
    }
  }

  async function copyInviteResult() {
    if (!inviteResult) return;
    try {
      await navigator.clipboard.writeText(inviteResult.inviteUrl);
      showToast("専用リンクをコピーしました");
    } catch {
      showToast("コピーできませんでした");
    }
  }

  async function deleteSelected() {
    if (!selectedIds.length || !window.confirm("Delete selected images?")) return;
    setStatus("loading");
    try {
      const responses = await Promise.all(selectedIds.map((id) => fetch(endpoint(`/api/images/${id}`), { method: "DELETE" })));
      if (responses.some((response) => !response.ok)) throw new Error("delete failed");
      clearSelection();
      await refresh();
      showToast("deleted");
    } catch {
      setStatus("error");
    }
  }

  async function uploadFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
    if (!files.length) return;
    setSheet(null);
    setStatus("loading");
    try {
      for (const file of files) {
        const response = await fetch(endpoint("/api/images"), {
          method: "POST",
          headers: { "content-type": file.type, "x-file-name": encodeURIComponent(file.name) },
          body: file,
        });
        if (!response.ok) throw new Error("upload failed");
      }
      await refresh();
      showToast(`${files.length} saved`);
    } catch {
      setStatus("error");
    } finally {
      event.target.value = "";
    }
  }

  async function createBoard() {
    if (!selectedIds.length) return;
    const response = await fetch(endpoint("/api/boards"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: boardName, imageIds: selectedIds }),
    });
    if (!response.ok) {
      showToast("failed");
      return;
    }
    setSheet(null);
    setBoardName("new board");
    clearSelection();
    await refresh();
    setTab("boards");
    showToast("saved");
  }

  if (status === "private" && !access && !inviteToken) {
    return (
      <main className="gate">
        <h1>private</h1>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          const nextAccess = String(form.get("access") ?? "").trim();
          if (nextAccess) router.push(`/?access=${encodeURIComponent(nextAccess)}`);
        }}>
          <input name="access" type="password" aria-label="Access key" autoComplete="off" />
          <button type="submit">open</button>
        </form>
      </main>
    );
  }

  if (status === "private") return <main className="gate"><h1>private</h1></main>;
  if (!setupResolved) return <main className="setup-loading" aria-label="Loading"><span /></main>;

  return (
    <>
      <div className="app-shell" aria-busy={status === "loading"} inert={setupOpen}>
        <header className="app-header">
          <div className="masthead">
            <h1>{activeBoard ? activeBoard.name : tab}</h1>
            <div className="masthead-actions">
              <button className="icon-button" aria-label="Settings" onClick={() => { setTab("settings"); setActiveBoardId(null); }}><Settings2 size={19} strokeWidth={1.6} /></button>
              <button className="icon-button" aria-label="Add images" onClick={() => setSheet("add")}><Plus size={21} strokeWidth={1.6} /></button>
            </div>
          </div>
          <div className="header-rule" />
        </header>

        <main className="app-main">
          {status === "error" && <button className="retry" onClick={() => refresh()}>retry</button>}

          {accessMode === "invite" && (
            <aside className="dedicated-notice">
              <span><Link2 size={16} /></span>
              <p><strong>このリンクは{inviteOwnerLabel(inviteName)}専用</strong><small>ここに追加した画像は他のLibraryと混ざりません。</small></p>
              {inviteToken && <button onClick={copyThisLink}>このリンクを保存</button>}
            </aside>
          )}

          {tab === "library" && !activeBoard && (
            <section className="library-section">
              {library.images.length ? (
                <div className="image-grid">
                  {library.images.map((image) => {
                    const isSelected = selectedIds.includes(image.id);
                    return (
                      <article className={`image-card ${isSelected ? "is-selected" : ""}`} key={image.id}>
                        <div className="image-wrap">
                          <button className="image-button" aria-label={isSelected ? `Deselect ${image.title}` : `Select ${image.title}`} aria-pressed={isSelected} onClick={() => toggleSelected(image.id)}>
                            <img src={image.src} alt={image.title} loading="lazy" />
                          </button>
                          {isSelected && <span className="selection-confirmation" aria-hidden="true"><span /></span>}
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : <div className="empty-state"><Sparkles size={20} /><p>no images</p><button onClick={() => setSheet("add")}>add</button></div>}
            </section>
          )}

          {tab === "boards" && !activeBoard && (
            <section className="boards-view">
              <div className="section-head"><h2>boards</h2><span>{library.boards.length}</span></div>
              {library.boards.length ? (
                <div className="board-list">
                  {library.boards.map((board) => {
                    const boardImages = board.imageIds.map((id) => library.images.find((image) => image.id === id)).filter(Boolean) as ImageItem[];
                    return <button className="board-card" key={board.id} onClick={() => setActiveBoardId(board.id)}><span className="board-preview">{boardImages.slice(0, 4).map((image) => <img src={image.src} alt="" key={image.id} />)}</span><span className="board-meta"><span><strong>{board.name}</strong><small>{boardImages.length} · {displayDate(board.createdAt)}</small></span><ChevronRight size={18} /></span></button>;
                  })}
                </div>
              ) : <div className="empty-state"><Layers3 size={21} /><p>no boards</p><button onClick={() => setTab("library")}>select</button></div>}
            </section>
          )}

          {activeBoard && (
            <section className="board-detail">
              <div className="detail-toolbar"><button onClick={() => setActiveBoardId(null)}><ArrowLeft size={18} /> boards</button><button aria-label="Print" onClick={() => window.print()}><Share2 size={18} /></button></div>
              <div className="detail-heading"><span>{displayDate(activeBoard.createdAt)}</span><strong>{activeBoard.imageIds.length}</strong></div>
              <div className="detail-grid">{activeBoard.imageIds.map((id) => library.images.find((image) => image.id === id)).filter(Boolean).map((image) => <img src={image!.src} alt={image!.title} key={image!.id} />)}</div>
            </section>
          )}

          {tab === "settings" && !activeBoard && (
            <section className="settings-view">
              <div className="setting-row"><h2>storage</h2><span><Check size={14} /> cloud</span></div>
              <div className="setting-row"><h2>pair</h2><span className="device-id"><code>{deviceId.slice(0, 8)}</code><button disabled={accessMode === "invite" && !inviteToken} aria-label="Copy shortcut endpoint" onClick={copyShortcutEndpoint}><Copy size={15} /></button></span></div>
              <div className="setting-row"><h2>shortcut</h2><button disabled={!shortcutUrl || (accessMode === "invite" && !inviteToken)} onClick={() => { if (accessMode === "invite") setSetupOpen(true); else if (shortcutUrl) window.open(shortcutUrl, "_blank", "noopener,noreferrer"); }}>{shortcutUrl ? (accessMode === "invite" ? "guide" : "get") : "soon"}</button></div>
              <div className="setting-row"><h2>setup</h2><button disabled={!shortcutUrl || (accessMode === "invite" && !inviteToken)} onClick={() => { resetOnboarding(deviceId); setSetupOpen(true); }}>guide</button></div>
              <div className="setting-row"><h2>sync</h2><button onClick={() => refresh()}>now</button></div>
              {accessMode === "owner" && (
                <div className="invite-maker">
                  <div className="invite-maker-heading"><span><UserPlus size={18} /></span><div><h2>紹介用リンクを作る</h2><p>相手専用の空のLibraryが自動で作られます。</p></div></div>
                  <form onSubmit={createInvite}>
                    <label htmlFor="invite-name">表示名（任意）</label>
                    <div><input id="invite-name" value={newInviteName} maxLength={40} placeholder="例：田中" onChange={(event) => setNewInviteName(event.target.value)} /><button type="submit" disabled={inviteBusy}>{inviteBusy ? "作成中" : "専用リンクを作る"}</button></div>
                  </form>
                  {inviteResult && <div className="invite-result" role="status"><strong>{inviteOwnerLabel(inviteResult.displayName)}専用リンク</strong><p>作成したリンクはこの人だけに送ってください。</p><button onClick={copyInviteResult}><Copy size={15} /> リンクをコピー</button></div>}
                </div>
              )}
            </section>
          )}
        </main>

        {selectedIds.length > 0 && <div className="selection-bar"><button aria-label="Clear selection" onClick={clearSelection}><X size={20} /></button><strong>{selectedIds.length}</strong><span className="selection-actions">{accessMode === "owner" && <button aria-label="Delete selected images" onClick={deleteSelected}><Trash2 size={20} /></button>}<button aria-label="Choose board" onClick={() => setSheet("board")}><FolderPlus size={20} /></button></span></div>}

        <nav className="bottom-nav" aria-label="Main navigation">
          <button className={tab === "library" && !activeBoard ? "is-active" : ""} aria-label="Library" onClick={() => { setTab("library"); setActiveBoardId(null); clearSelection(); }}><Grid2X2 size={21} /></button>
          <button className={tab === "boards" || activeBoard ? "is-active" : ""} aria-label="Boards" onClick={() => { setTab("boards"); setActiveBoardId(null); clearSelection(); }}><Layers3 size={21} /></button>
          <button aria-label="Add images" onClick={() => setSheet("add")}><ImagePlus size={21} /></button>
        </nav>

        {sheet === "add" && <dialog className="sheet" open onClick={(event) => event.target === event.currentTarget && setSheet(null)}><div className="sheet-content"><div className="sheet-head"><h2>add</h2><button aria-label="Close" onClick={() => setSheet(null)}><X size={19} /></button></div><div className="capture-actions"><label><input ref={cameraInputRef} type="file" accept="image/jpeg,image/png" capture="environment" onChange={uploadFiles} /><span><Camera size={21} /></span><strong>camera</strong><ChevronRight size={18} /></label><label><input ref={fileInputRef} type="file" accept="image/jpeg,image/png" multiple onChange={uploadFiles} /><span><ImagePlus size={21} /></span><strong>photos</strong><ChevronRight size={18} /></label><button disabled={!shortcutUrl || (accessMode === "invite" && !inviteToken)} onClick={() => { setSheet(null); if (accessMode === "invite") setSetupOpen(true); else if (shortcutUrl) window.open(shortcutUrl, "_blank", "noopener,noreferrer"); }}><span><Sparkles size={21} /></span><strong>{accessMode === "invite" ? "shortcut guide" : "shortcut"}</strong><ChevronRight size={18} /></button></div></div></dialog>}

        {sheet === "board" && <dialog className="sheet" open onClick={(event) => event.target === event.currentTarget && setSheet(null)}><div className="sheet-content board-sheet"><div className="sheet-head"><h2>board</h2><button aria-label="Close" onClick={() => setSheet(null)}><X size={19} /></button></div><div className="selected-strip">{selectedImages.slice(0, 5).map((image) => <img src={image.src} alt="" key={image.id} />)}<span>{selectedImages.length}</span></div><label className="board-field"><span>new board</span><span><input value={boardName} onChange={(event) => setBoardName(event.target.value)} /><button aria-label="Create board" onClick={createBoard}><Plus size={20} /></button></span></label></div></dialog>}

        {status === "loading" && <div className="loading-mark" aria-label="Loading" />}
        {toast && <div className="toast" role="status"><Check size={16} /> {toast}</div>}
      </div>
      {setupOpen && shortcutUrl && (accessMode === "owner" || inviteToken) && <Onboarding shortcutUrl={shortcutUrl} shortcutEndpoint={accessMode === "invite" ? buildInviteShortcutEndpoint(window.location.origin, inviteToken) : buildShortcutEndpoint(window.location.origin, access, ownerDeviceId)} inviteUrl={accessMode === "invite" ? buildInviteUrl(window.location.origin, inviteToken) : window.location.href} deviceId={deviceId} inviteName={inviteName} accessMode={accessMode} onClose={() => setSetupOpen(false)} onComplete={() => setSetupOpen(false)} />}
    </>
  );
}
