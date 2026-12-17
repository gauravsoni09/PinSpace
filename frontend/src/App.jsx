import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Routes, Route, Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import Register from "./pages/Register";
import Login from "./pages/Login";
import CreatePin from "./pages/CreatePin";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import Admin from "./pages/Admin";
import Profile from "./pages/Profile";
import HashtagAutocompleteTextarea from "./components/HashtagAutocompleteTextarea";
import { ToastProvider } from "./components/Toast";
import { useToast } from "./components/useToast";
import API_URL from "./services/api";
import { getLocalStorageItem } from "./services/storage";
import hashtags from "./data/hashtags";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
const read = (key, fallback) => {
  try {
    const v = getLocalStorageItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key, value) => {
  try {
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

const getUserId = (u) => (u ? u._id || u.id || null : null);
const getLikeId = (u) => (u ? u._id || u.id || u.email || null : null);
const rawOwner = (pin) => pin?.createdBy || pin?.user || pin?.postedBy || pin?.author || pin?.authorId || null;
const getOwnerId = (pin) => {
  const o = rawOwner(pin);
  return o && typeof o === "object" ? o._id || o.id : o;
};
const getOwnerName = (pin) => {
  const o = rawOwner(pin);
  return o && typeof o === "object" ? o.username || o.name || null : null;
};

function timeAgo(ts) {
  if (!ts) return "";
  const timestamp = new Date(ts).getTime();
  if (!Number.isFinite(timestamp)) return "";
  const s = Math.floor((Date.now() - timestamp) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

const FALLBACK_IMG =
  "data:image/svg+xml;charset=utf-8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#27272a"/><text x="300" y="205" fill="#a1a1aa" font-family="sans-serif" font-size="22" text-anchor="middle">Image unavailable</text></svg>`
  );

async function downloadImage(pin) {
  const safeName =
    (pin.title || "pinspace-image")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "pinspace-image";
  const extensionFor = (type) => {
    const extension = (type || "").split("/")[1]?.toLowerCase().replace("jpeg", "jpg");
    return ["jpg", "png", "webp", "gif", "avif", "bmp"].includes(extension) ? extension : "jpg";
  };
  const trigger = (href, name) => {
    const a = document.createElement("a");
    a.href = href;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };
  const imageUrl = pin.imageUrl || "";
  if (imageUrl.startsWith("data:image/")) {
    const m = imageUrl.match(/^data:image\/([^;,]+)[;,]/i);
    trigger(imageUrl, `${safeName}.${extensionFor(m ? `image/${m[1]}` : "")}`);
    return true;
  }
  try {
    const res = await fetch(imageUrl);
    if (!res.ok) throw new Error("Unable to download image");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    trigger(url, `${safeName}.${extensionFor(blob.type)}`);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    if (imageUrl) window.open(imageUrl, "_blank", "noopener,noreferrer");
    return false;
  }
}

const btnNeutral =
  "inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-zinc-100 px-3 py-2 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-200 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700";

function Avatar({ name, className = "size-8 text-sm" }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-red-600 font-semibold text-white ${className}`}>
      {(name || "?").charAt(0).toUpperCase()}
    </span>
  );
}

function LinkedDescription({ text, onHashtagClick, className = "" }) {
  if (!text) return null;
  return (
    <p className={className}>
      {text.split(/(#[\p{L}\p{N}_]+)/gu).map((part, index) =>
        /^#[\p{L}\p{N}_]+$/u.test(part) ? (
          <button
            key={`${part}-${index}`}
            type="button"
            onClick={() => onHashtagClick(part)}
            className="font-medium text-red-600 hover:underline dark:text-red-400"
          >
            {part}
          </button>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Pin card + skeleton                                                 */
/* ------------------------------------------------------------------ */
function PinCard({ pin, likeCount, liked, canDelete, deleting, onOpen, onLike, onDelete, onHashtagClick }) {
  const [loaded, setLoaded] = useState(false);
  const owner = getOwnerName(pin);

  return (
    <article className="group mb-6 break-inside-avoid transition-transform duration-300 hover:-translate-y-0.5">
      <div
        className={`relative overflow-hidden rounded-[1.4rem] bg-zinc-200 shadow-md shadow-zinc-900/5 ring-1 ring-black/5 transition duration-300 group-hover:shadow-xl dark:bg-zinc-800 dark:ring-white/10 dark:shadow-black/20 ${
          loaded ? "" : "min-h-52"
        }`}
      >
        <img
          src={pin.imageUrl}
          alt={pin.title}
          loading="lazy"
          onLoad={() => setLoaded(true)}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_IMG;
            setLoaded(true);
          }}
          className={`block h-auto w-full object-cover transition duration-500 group-hover:scale-[1.03] ${
            loaded ? "opacity-100" : "opacity-0"
          }`}
        />
        <button
          type="button"
          onClick={() => onOpen(pin)}
          aria-label={`Open ${pin.title}`}
          className="absolute inset-0 cursor-zoom-in bg-linear-to-t from-black/50 via-transparent to-transparent opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red-500"
        />
        <div className="absolute right-2.5 top-2.5 z-10 flex gap-2 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          {canDelete && (
            <button
              type="button"
              disabled={deleting}
              onClick={() => onDelete(pin)}
              title="Delete"
              aria-label="Delete pin"
              className="flex size-9 items-center justify-center rounded-full border border-white/60 bg-white/90 text-base text-zinc-900 shadow-lg backdrop-blur-md transition hover:scale-105 hover:bg-red-600 hover:text-white focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:opacity-50"
            >
              🗑️
            </button>
          )}
          <button
            type="button"
            onClick={() => onLike(pin._id)}
            aria-pressed={liked}
            title={liked ? "Unlike" : "Like"}
            className={`flex h-9 min-w-9 items-center justify-center gap-1.5 rounded-full px-2.5 text-sm font-semibold shadow-md backdrop-blur transition ${
              liked ? "bg-red-600 text-white" : "border border-white/60 bg-white/90 text-zinc-900 hover:bg-white"
            }`}
          >
              {liked ? "❤️" : "🤍"} <span>{likeCount}</span>
          </button>
        </div>
      </div>

      <div className="flex items-start justify-between gap-3 px-2.5 pt-3">
        <div className="min-w-0">
          <h2 className="truncate text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">{pin.title}</h2>
          {pin.description && (
            <LinkedDescription
              text={pin.description}
              onHashtagClick={onHashtagClick}
              className="mt-1 line-clamp-2 wrap-break-word text-xs text-zinc-600 dark:text-zinc-400"
            />
          )}
          {(owner || pin.edited) && (
            <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
              {owner && `by ${owner}`}
              {pin.edited && <span>{owner ? " · Edited" : "· Edited"}</span>}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

function SkeletonGrid() {
  const heights = ["h-56", "h-72", "h-48", "h-80", "h-60", "h-64", "h-52", "h-72", "h-56", "h-48"];
  return (
    <div className="columns-2 gap-5 md:columns-3 lg:columns-4 xl:columns-5">
      {heights.map((h, i) => (
        <div key={i} className="mb-5 break-inside-avoid">
          <div className={`skeleton rounded-2xl ${h}`} />
          <div className="skeleton mt-3 h-3 w-2/3 rounded-full" />
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pin modal                                                           */
/* ------------------------------------------------------------------ */
function PinModal({
  pin, user, liked, likeCount, comments, isAuthor, deleting, canDeleteComment,
  onClose, onPrev, onNext, onLike, onDeletePin, onUpdatePin, onAddComment, onDeleteComment, onTogglePinComment,
  onToast, onHashtagClick,
}) {
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(pin.title || "");
  const [editDescription, setEditDescription] = useState(pin.description || "");
  const [saving, setSaving] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const owner = getOwnerName(pin);

  const cancelEdit = useCallback(() => {
    setEditTitle(pin.title || "");
    setEditDescription(pin.description || "");
    setIsEditing(false);
  }, [pin.title, pin.description]);

  useEffect(() => {
    const onKey = (e) => {
      const typing = ["INPUT", "TEXTAREA"].includes(e.target.tagName);
      if (e.key === "Escape") {
        if (isEditing) cancelEdit();
        else onClose();
      }
      else if (!typing && e.key === "ArrowLeft" && onPrev) onPrev();
      else if (!typing && e.key === "ArrowRight" && onNext) onNext();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancelEdit, isEditing, onClose, onPrev, onNext]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/?pin=${pin._id}`);
      setCopied(true);
      onToast("Link copied to clipboard", "success");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast("Couldn't copy the link", "error");
    }
  }

  async function handleDownload() {
    if (await downloadImage(pin)) onToast("Download started", "success");
  }

  async function submit(e) {
    e.preventDefault();
    const commentText = text.trim();
    if (!commentText || postingComment) return;

    setPostingComment(true);
    try {
      const added = await onAddComment(pin._id, commentText);
      if (added !== false) setText("");
    } finally {
      setPostingComment(false);
    }
  }

  const hasChanges =
    editTitle.trim() !== (pin.title || "") || editDescription.trim() !== (pin.description || "");

  async function saveEdit() {
    if (!editTitle.trim() || !hasChanges || saving) return;
    setSaving(true);
    const updated = await onUpdatePin(pin._id, {
      title: editTitle.trim(),
      description: editDescription.trim(),
    });
    setSaving(false);
    if (updated) setIsEditing(false);
  }

  const navBtn =
    "absolute top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-xl text-zinc-900 shadow-lg transition hover:bg-white";

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex animate-fade-in items-center justify-center bg-black/70 p-0 backdrop-blur-sm sm:p-6"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={pin.title}
        onClick={(e) => e.stopPropagation()}
        className="grid max-h-dvh w-full max-w-5xl animate-pop-in grid-cols-1 overflow-y-auto bg-white shadow-2xl dark:bg-zinc-900 sm:max-h-[90vh] sm:rounded-3xl md:h-[85vh] md:grid-cols-[1.15fr_1fr] md:overflow-hidden"
      >
        {/* Image */}
        <div className="relative flex max-h-[50vh] min-h-0 items-center justify-center bg-zinc-950 md:max-h-none">
          <img
            src={pin.imageUrl}
            alt={pin.title}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = FALLBACK_IMG;
            }}
            className="h-full w-full object-contain"
          />
          {onPrev && (
            <button onClick={onPrev} aria-label="Previous pin" className={`${navBtn} left-3`}>
              ‹
            </button>
          )}
          {onNext && (
            <button onClick={onNext} aria-label="Next pin" className={`${navBtn} right-3`}>
              ›
            </button>
          )}
        </div>

        {/* Details */}
        <div className="flex min-h-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 p-3 dark:border-zinc-800 sm:p-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <button
                onClick={() => onLike(pin._id)}
                aria-pressed={liked}
                className={`${btnNeutral} ${liked ? "bg-red-600! text-white! hover:bg-red-700!" : ""}`}
              >
                {liked ? "❤️" : "🤍"} {likeCount}
              </button>
              <button onClick={handleShare} className={btnNeutral}>
                {copied ? "✅ Copied" : "🔗 Share"}
              </button>
              <button onClick={handleDownload} className={btnNeutral}>
                ⬇️ Download
              </button>
            </div>
            <button
              onClick={onClose}
              aria-label="Close"
              className="rounded-full px-3 py-1.5 text-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              ✕
            </button>
          </div>

          <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-5">
            <div className="flex items-start justify-between gap-3">
              {isEditing ? (
                <div className="min-w-0 flex-1">
                  <label htmlFor="edit-pin-title" className="mb-1.5 block text-sm font-medium">
                    Title
                  </label>
                  <input
                    id="edit-pin-title"
                    type="text"
                    value={editTitle}
                    maxLength={100}
                    disabled={saving}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
                    {editTitle.length}/100
                  </p>
                  <label htmlFor="edit-pin-description" className="mb-1.5 mt-3 block text-sm font-medium">
                    Description
                  </label>
                  <HashtagAutocompleteTextarea
                    id="edit-pin-description"
                    value={editDescription}
                    maxLength={500}
                    rows={4}
                    disabled={saving}
                    onChange={setEditDescription}
                    className="w-full resize-y rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                  />
                  <p className="mt-1 text-right text-xs text-zinc-500 dark:text-zinc-400">
                    {editDescription.length}/500
                  </p>
                </div>
              ) : (
                <h2 className="wrap-break-word text-2xl font-bold tracking-tight">{pin.title}</h2>
              )}
              {isAuthor && (
                <span className="mt-1 shrink-0 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                  Your pin
                </span>
              )}
            </div>
            {(owner || pin.edited) && (
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                {owner && `Posted by ${owner}`}
                {pin.edited && (
                  <span
                    className={owner ? "ml-2 text-xs" : "text-xs"}
                    title={pin.editedAt ? new Date(pin.editedAt).toLocaleString() : undefined}
                  >
                    Edited
                  </span>
                )}
              </p>
            )}
            {!isEditing && pin.description && (
              <LinkedDescription
                text={pin.description}
                onHashtagClick={onHashtagClick}
                className="mt-3 whitespace-pre-line text-sm leading-relaxed text-zinc-700 dark:text-zinc-300"
              />
            )}

            {isAuthor && (
              <div className="mt-4 flex flex-wrap gap-2">
                {isEditing ? (
                  <>
                    <button
                      type="button"
                      onClick={cancelEdit}
                      className="rounded-xl border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveEdit}
                      disabled={saving || !editTitle.trim() || !hasChanges}
                      className="rounded-xl bg-red-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {saving ? "Saving…" : "Save changes"}
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditing(true)}
                    className="rounded-xl border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                  >
                    Edit
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeletePin(pin)}
                  disabled={deleting}
                  className="rounded-xl border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:border-zinc-700 dark:text-red-400 dark:hover:bg-red-950/30"
                >
                  {deleting ? "Deleting…" : "🗑️ Delete pin"}
                </button>
              </div>
            )}

            <hr className="my-5 border-zinc-100 dark:border-zinc-800" />

            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
              Comments
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400">
                {comments.length}
              </span>
            </h3>

            {comments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 px-4 py-6 text-center text-sm text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                No comments yet. Start the conversation.
              </p>
            ) : (
              <ul className="space-y-3">
                {comments.map((c) => (
                  <li
                    key={c.id}
                    className={`flex gap-3 rounded-xl p-3 text-sm ${
                      c.pinned
                        ? "bg-amber-50 ring-1 ring-amber-200 dark:bg-amber-950/30 dark:ring-amber-900"
                        : "bg-zinc-50 dark:bg-zinc-800/60"
                    }`}
                  >
                    <Avatar name={c.author} className="size-7 text-xs" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-semibold">{c.author}</span>
                        <span className="text-xs text-zinc-400">{timeAgo(c.id)}</span>
                        {c.pinned && (
                          <span className="text-xs font-medium text-amber-700 dark:text-amber-400">📌 Pinned</span>
                        )}
                      </div>
                      <p className="mt-0.5 wrap-break-word text-zinc-700 dark:text-zinc-300">{c.text}</p>
                      <div className="mt-1.5 flex gap-3 text-xs font-medium">
                        {isAuthor && (
                          <button
                            onClick={() => onTogglePinComment(pin._id, c.id)}
                            className="text-amber-700 hover:underline dark:text-amber-400"
                          >
                            {c.pinned ? "Unpin" : "Pin"}
                          </button>
                        )}
                        {canDeleteComment(c) && (
                          <button
                            onClick={() => onDeleteComment(pin._id, c.id)}
                            className="text-red-600 hover:underline dark:text-red-400"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border-t border-zinc-100 p-4 dark:border-zinc-800">
            {user ? (
              <form onSubmit={submit} className="flex items-center gap-2">
                <Avatar name={user.name || user.username} />
                <input
                  type="text"
                  value={text}
                  maxLength={280}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Add a comment"
                  aria-label="Add a comment"
                  disabled={postingComment}
                  className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-white px-4 py-2 text-sm text-zinc-900 placeholder-zinc-400 transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                />
                <button
                  type="submit"
                  disabled={!text.trim() || postingComment}
                  className="rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                  {postingComment ? "Posting…" : "Post"}
                </button>
              </form>
            ) : (
              <p className="text-center text-sm text-zinc-600 dark:text-zinc-400">
                <Link to="/login" className="font-semibold text-red-600 hover:underline">
                  Log in
                </Link>{" "}
                to like and comment.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Home page: search, filter, sort, grid, modal                        */
/* ------------------------------------------------------------------ */
function EmptyState({ emoji, title, text, action }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center py-20 text-center">
      <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-zinc-100 text-2xl dark:bg-zinc-900">
        {emoji}
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

const primaryBtn =
  "inline-flex min-h-11 items-center justify-center rounded-xl bg-linear-to-r from-red-600 to-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-red-600/15 transition duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0";
const secondaryBtn =
  "inline-flex min-h-11 items-center justify-center rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 shadow-sm transition hover:-translate-y-0.5 hover:bg-zinc-50 hover:shadow-md active:translate-y-0 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800";

function Home({
  pins, loading, error, onRetry, user, comments, isPinAuthor, deletingPinId,
  onRequestDelete, onUpdatePin, onToggleLike, onAddComment, onDeleteComment, onTogglePinComment, onToast,
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const [slow, setSlow] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [highlightedSuggestion, setHighlightedSuggestion] = useState(-1);
  const searchWrapperRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    if (!loading) return undefined;
    const t = setTimeout(() => setSlow(true), 3000);
    return () => clearTimeout(t);
  }, [loading]);

  const suggestions = useMemo(() => {
    const candidates = [...hashtags];
    pins.forEach((pin) => {
      if (pin.title?.trim()) candidates.push(pin.title.trim());
      const text = `${pin.title || ""} ${pin.description || ""}`;
      candidates.push(...(text.match(/#[\p{L}\p{N}_]+/gu) || []));
    });

    const seen = new Set();
    const unique = candidates.filter((candidate) => {
      const normalized = candidate.toLowerCase();
      if (seen.has(normalized)) return false;
      seen.add(normalized);
      return true;
    });
    const q = query.trim().toLowerCase();
    if (!q) return unique.slice(0, 8);
    return unique
      .filter((candidate) => candidate.toLowerCase().includes(q))
      .sort((a, b) => {
        const aPrefix = a.toLowerCase().startsWith(q);
        const bPrefix = b.toLowerCase().startsWith(q);
        return Number(bPrefix) - Number(aPrefix);
      })
      .slice(0, 8);
  }, [pins, query]);

  useEffect(() => {
    if (!suggestionsOpen) return undefined;
    const dismissOutside = (event) => {
      if (!searchWrapperRef.current?.contains(event.target)) setSuggestionsOpen(false);
    };
    const dismissEscape = (event) => {
      if (event.key === "Escape") setSuggestionsOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [suggestionsOpen]);

  function chooseSuggestion(value) {
    setQuery(value);
    setSuggestionsOpen(false);
    setHighlightedSuggestion(-1);
  }

  function searchForHashtag(tag) {
    setQuery(tag);
    setSuggestionsOpen(false);
    setHighlightedSuggestion(-1);
    setSearchParams({});
    window.requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function handleSearchKeyDown(event) {
    if (event.key === "Escape") {
      setSuggestionsOpen(false);
      setHighlightedSuggestion(-1);
    } else if (event.key === "ArrowDown" && suggestions.length) {
      event.preventDefault();
      setSuggestionsOpen(true);
      setHighlightedSuggestion((current) => (current + 1) % suggestions.length);
    } else if (event.key === "ArrowUp" && suggestions.length) {
      event.preventDefault();
      setSuggestionsOpen(true);
      setHighlightedSuggestion((current) =>
        current <= 0 ? suggestions.length - 1 : current - 1
      );
    } else if (event.key === "Enter" && highlightedSuggestion >= 0) {
      event.preventDefault();
      chooseSuggestion(suggestions[highlightedSuggestion]);
    }
  }

  const likeId = getLikeId(user);
  const likesOf = (pin) =>
    Array.isArray(pin?.likes)
      ? pin.likes.map((like) => String(typeof like === "object" ? like._id || like.id : like))
      : [];

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = pins.filter((p) => {
      if (q && !`${p.title || ""} ${p.description || ""}`.toLowerCase().includes(q)) return false;
      if (filter === "liked") return likeId && likesOf(p).includes(String(likeId));
      if (filter === "mine") return isPinAuthor(p);
      return true;
    });
    if (sort === "oldest") list = [...list].reverse();
    if (sort === "liked") list = [...list].sort((a, b) => likesOf(b).length - likesOf(a).length);
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, query, filter, sort, user]);

  const selectedId = searchParams.get("pin");
  const selectedPin = selectedId ? pins.find((p) => p._id === selectedId) : null;
  const idx = selectedPin ? visible.findIndex((p) => p._id === selectedPin._id) : -1;

  const open = (pin) => setSearchParams({ pin: pin._id });
  const close = useCallback(() => setSearchParams({}), [setSearchParams]);
  const go = (pin) => setSearchParams({ pin: pin._id }, { replace: true });

  const sortedComments = selectedPin
    ? [...(comments[selectedPin._id] || [])].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned))
    : [];

  const tabs = [
    { id: "all", label: "All" },
    ...(user ? [{ id: "liked", label: "Liked" }, { id: "mine", label: "My pins" }] : []),
  ];

  return (
    <main className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <section className="relative isolate mx-auto max-w-4xl rounded-4xl border border-white/80 bg-linear-to-br from-white via-rose-50/70 to-white px-5 py-10 text-center shadow-[0_28px_90px_-55px_rgba(24,24,27,0.3)] ring-1 ring-zinc-900/5 dark:border-zinc-800 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-950 dark:ring-white/5 sm:px-12 sm:py-14">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
          <div className="absolute -left-20 -top-24 size-64 rounded-full bg-rose-300/25 blur-3xl dark:bg-red-950/40" />
          <div className="absolute -right-16 -bottom-28 size-72 rounded-full bg-orange-200/30 blur-3xl dark:bg-rose-950/25" />
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-red-100 bg-white/80 px-3.5 py-1.5 text-xs font-semibold tracking-wide text-red-700 shadow-sm dark:border-red-900/60 dark:bg-zinc-950/70 dark:text-red-300">
          <span className="size-1.5 rounded-full bg-red-500" />
          A little inspiration, saved
        </span>
        <h1 className="mx-auto mt-5 max-w-3xl text-3xl font-bold tracking-tight text-zinc-950 sm:text-5xl dark:text-white">
          Find something worth saving
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-sm leading-6 text-zinc-600 dark:text-zinc-400 sm:text-base">
          Browse images shared by the community, or add your own.
        </p>
        <div className="relative mx-auto mt-8 max-w-2xl text-left" ref={searchWrapperRef}>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-5 top-1/2 size-5 -translate-y-1/2 text-zinc-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="10.8" cy="10.8" r="6.8" />
            <path strokeLinecap="round" d="m16 16 4.2 4.2" />
          </svg>
          <input
            type="search"
            value={query}
            onFocus={() => setSuggestionsOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setHighlightedSuggestion(-1);
              setSuggestionsOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search by title or description"
            aria-label="Search pins"
            aria-autocomplete="list"
            aria-expanded={suggestionsOpen && suggestions.length > 0}
            aria-controls="pin-search-recommendations"
            className="min-h-14 w-full rounded-2xl border border-zinc-200/90 bg-white/95 py-4 pl-12 pr-12 text-sm text-zinc-900 shadow-lg shadow-zinc-900/6 transition placeholder:text-zinc-400 focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-950/80 dark:text-zinc-100 dark:shadow-black/20 sm:text-base [&::-webkit-search-cancel-button]:appearance-none"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full px-2 py-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
            >
              ✕
            </button>
          )}
          {suggestionsOpen && suggestions.length > 0 && (
            <ul
              id="pin-search-recommendations"
              role="listbox"
              className="absolute left-0 right-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-zinc-200 bg-white/95 p-1.5 text-left shadow-2xl backdrop-blur-xl dark:border-zinc-700 dark:bg-zinc-900/95"
            >
              {suggestions.map((suggestion, index) => (
                <li key={`${suggestion.toLowerCase()}-${index}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={highlightedSuggestion === index}
                    onMouseEnter={() => setHighlightedSuggestion(index)}
                    onClick={() => chooseSuggestion(suggestion)}
                    className={`w-full rounded-xl px-3.5 py-2.5 text-left text-sm transition ${
                      highlightedSuggestion === index
                        ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-white"
                        : "text-zinc-700 hover:bg-zinc-50 dark:text-zinc-300 dark:hover:bg-zinc-800/70"
                    }`}
                  >
                    {suggestion}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {!loading && !error && pins.length > 0 && (
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-white/75 p-2.5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900/75 sm:mt-10">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-zinc-100/80 p-1 dark:bg-zinc-950/70" role="tablist">
            {tabs.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={filter === t.id}
                onClick={() => setFilter(t.id)}
                className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${
                  filter === t.id
                    ? "bg-white text-red-700 shadow-sm ring-1 ring-black/5 dark:bg-zinc-800 dark:text-red-300 dark:ring-white/5"
                    : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-sm text-zinc-500 dark:text-zinc-400">
            <span>
              {visible.length} {visible.length === 1 ? "pin" : "pins"}
            </span>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              aria-label="Sort by"
              className="rounded-xl border border-zinc-200 bg-white py-2 pl-3 pr-8 text-sm font-medium text-zinc-800 shadow-sm transition focus:border-red-500 focus:outline-none focus:ring-4 focus:ring-red-500/15 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="liked">Most liked</option>
            </select>
          </div>
        </div>
      )}

      <div ref={resultsRef} className="mt-8 scroll-mt-24">
        {loading ? (
          <>
            <SkeletonGrid />
            {slow && (
              <p className="mt-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Waking up server (can take ~30s on free tier)...
              </p>
            )}
          </>
        ) : error ? (
          <EmptyState
            emoji="⚠️"
            title="Couldn't load pins"
            text="Check your connection and try again."
            action={
              <button
                onClick={() => {
                  setSlow(false);
                  onRetry();
                }}
                className={primaryBtn}
              >
                Try again
              </button>
            }
          />
        ) : pins.length === 0 ? (
          <EmptyState
            emoji="🖼️"
            title="No pins yet"
            text="Be the first to share an image."
            action={
              <Link to={user ? "/create" : "/register"} className={primaryBtn}>
                {user ? "+ Create a pin" : "Sign up to create a pin"}
              </Link>
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            emoji="🔍"
            title="No matching pins"
            text={
              filter === "liked"
                ? "You haven't liked any pins yet."
                : filter === "mine"
                ? "You haven't created any pins yet."
                : "Try a different search term."
            }
            action={
              (query || filter !== "all") && (
                <button
                  className={secondaryBtn}
                  onClick={() => {
                    setQuery("");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </button>
              )
            }
          />
        ) : (
          <div className="columns-2 gap-5 md:columns-3 lg:columns-4 xl:columns-5">
            {visible.map((pin) => (
              <PinCard
                key={pin._id}
                pin={pin}
                likeCount={pin.likeCount ?? pin.likes?.length ?? 0}
                liked={!!likeId && likesOf(pin).includes(String(likeId))}
                canDelete={isPinAuthor(pin)}
                deleting={deletingPinId === pin._id}
                onOpen={open}
                onLike={onToggleLike}
                onDelete={onRequestDelete}
                onHashtagClick={searchForHashtag}
              />
            ))}
          </div>
        )}
      </div>

      {selectedPin && (
        <PinModal
          key={selectedPin._id}
          pin={selectedPin}
          user={user}
          liked={!!likeId && likesOf(selectedPin).includes(String(likeId))}
          likeCount={selectedPin.likeCount ?? selectedPin.likes?.length ?? 0}
          comments={sortedComments}
          isAuthor={isPinAuthor(selectedPin)}
          deleting={deletingPinId === selectedPin._id}
          canDeleteComment={(c) =>
            isPinAuthor(selectedPin) || (user && c.authorId && getUserId(user) === c.authorId)
          }
          onClose={close}
          onPrev={idx > 0 ? () => go(visible[idx - 1]) : null}
          onNext={idx >= 0 && idx < visible.length - 1 ? () => go(visible[idx + 1]) : null}
          onLike={onToggleLike}
          onDeletePin={onRequestDelete}
          onUpdatePin={onUpdatePin}
          onAddComment={onAddComment}
          onDeleteComment={onDeleteComment}
          onTogglePinComment={onTogglePinComment}
          onToast={onToast}
          onHashtagClick={searchForHashtag}
        />
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* App                                                                 */
/* ------------------------------------------------------------------ */
function AppShell() {
  const toast = useToast();
  const navigate = useNavigate();
  const [, setSearchParams] = useSearchParams();

  const [pins, setPins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [pinToDelete, setPinToDelete] = useState(null);
  const [deletingPinId, setDeletingPinId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationMenuTop, setNotificationMenuTop] = useState(64);
  const [loadingNotifications, setLoadingNotifications] = useState(false);
  const [markingNotificationsRead, setMarkingNotificationsRead] = useState(false);
  const [deletingNotificationId, setDeletingNotificationId] = useState(null);
  const [notificationError, setNotificationError] = useState("");

  const [user, setUser] = useState(() => read("user", null));
  const [comments, setComments] = useState(() => read("pinspace_comments", {}));
  const notificationMenuRef = useRef(null);
  const notificationRequestRef = useRef(0);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = getLocalStorageItem("pinspace_dark");
    if (saved !== null) return saved === "true";
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  });

  /* data */
  const fetchPins = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/pins`);
      if (!res.ok) throw new Error("Bad response");
      const data = await res.json();
      setPins(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  function retryFetchPins() {
    setLoading(true);
    setError(false);
    fetchPins();
  }

  useEffect(() => {
    fetchPins();
  }, [fetchPins]);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const requestId = ++notificationRequestRef.current;
    const token = getLocalStorageItem("token");
    setLoadingNotifications(true);
    setNotificationError("");

    try {
      if (!token) throw new Error("Your session expired. Log in again.");
      const res = await fetch(`${API_URL}/api/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 404) {
        if (requestId === notificationRequestRef.current) {
          setNotifications([]);
          setUnreadCount(0);
          setNotificationError("Notifications are unavailable right now.");
        }
        return;
      }
      if (!res.ok) throw new Error(data.message || "Couldn't load notifications.");
      if (requestId !== notificationRequestRef.current) return;
      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
      setUnreadCount(Number(data.unreadCount) || 0);
    } catch (error) {
      if (requestId === notificationRequestRef.current) {
        setNotificationError(error.message || "Couldn't load notifications.");
      }
    } finally {
      if (requestId === notificationRequestRef.current) setLoadingNotifications(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      notificationRequestRef.current += 1;
      return undefined;
    }

    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchNotifications();
    });
    return () => {
      active = false;
    };
  }, [fetchNotifications, user]);

  useEffect(() => {
    if (!user) return undefined;

    const refreshVisibleNotifications = () => {
      if (document.visibilityState === "visible") fetchNotifications();
    };
    const intervalId = window.setInterval(refreshVisibleNotifications, 10000);
    window.addEventListener("focus", refreshVisibleNotifications);
    document.addEventListener("visibilitychange", refreshVisibleNotifications);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", refreshVisibleNotifications);
      document.removeEventListener("visibilitychange", refreshVisibleNotifications);
    };
  }, [fetchNotifications, user]);

  useEffect(() => {
    if (!notificationsOpen) return undefined;
    const dismissOutside = (event) => {
      if (!notificationMenuRef.current?.contains(event.target)) setNotificationsOpen(false);
    };
    const dismissEscape = (event) => {
      if (event.key === "Escape") setNotificationsOpen(false);
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [notificationsOpen]);

  /* persistence */
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    write("pinspace_dark", String(darkMode));
  }, [darkMode]);
  useEffect(() => write("pinspace_comments", comments), [comments]);

  const closePinModal = () => setSearchParams({});

  const isPinAuthor = useCallback(
    (pin) => {
      const me = getUserId(user);
      const owner = pin && getOwnerId(pin);
      return Boolean(me && owner && String(me) === String(owner));
    },
    [user]
  );

  function handleLogout() {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    setNotificationsOpen(false);
    setNotificationError("");
    toast("You've been logged out", "success");
    navigate("/");
  }

  async function markAllNotificationsRead() {
    if (!unreadCount || markingNotificationsRead) return;
    const token = getLocalStorageItem("token");
    if (!token) {
      setNotificationError("Your session expired. Log in again.");
      return;
    }

    setMarkingNotificationsRead(true);
    setNotificationError("");
    try {
      const res = await fetch(`${API_URL}/api/notifications/read-all`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't mark notifications as read.");
      setNotifications((current) => current.map((notification) => ({ ...notification, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      setNotificationError(error.message || "Couldn't mark notifications as read.");
    } finally {
      setMarkingNotificationsRead(false);
    }
  }

  async function deleteNotification(notification) {
    const token = getLocalStorageItem("token");
    if (!token) {
      toast("Your session expired. Log in again.", "error");
      return;
    }

    setDeletingNotificationId(notification._id);
    notificationRequestRef.current += 1;
    try {
      const res = await fetch(
        `${API_URL}/api/notifications/${encodeURIComponent(notification._id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't delete notification.");

      notificationRequestRef.current += 1;
      setNotifications((current) =>
        current.filter((item) => item._id !== notification._id)
      );
      setUnreadCount(
        Number.isFinite(Number(data.unreadCount))
          ? Number(data.unreadCount)
          : Math.max(0, unreadCount - (notification.isRead ? 0 : 1))
      );
      toast("Notification moved to your profile history", "success");
    } catch (error) {
      toast(error.message || "Couldn't delete notification.", "error");
    } finally {
      setDeletingNotificationId(null);
    }
  }

  function openNotification(notification) {
    setNotificationsOpen(false);
    if (!notification.isRead) {
      const notificationId = notification._id;
      const token = getLocalStorageItem("token");
      notificationRequestRef.current += 1;
      setNotifications((current) =>
        current.map((item) =>
          item._id === notificationId ? { ...item, isRead: true } : item
        )
      );
      setUnreadCount((current) => Math.max(0, current - 1));

      fetch(`${API_URL}/api/notifications/${encodeURIComponent(notificationId)}/read`, {
        method: "PUT",
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      })
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.message || "Couldn't mark notification as read.");
        })
        .catch((error) => {
          setNotifications((current) =>
            current.map((item) =>
              item._id === notificationId ? { ...item, isRead: false } : item
            )
          );
          setUnreadCount((current) => current + 1);
          setNotificationError(error.message || "Couldn't mark notification as read.");
          toast(error.message || "Couldn't mark notification as read.", "error");
        });
    }
    const pinId = notification.pin?._id;
    if (pinId) navigate(`/?pin=${encodeURIComponent(pinId)}`);
  }

  function handleAccountDeleted() {
    const deletedUserId = String(getUserId(user));
    setPins((current) =>
      current
        .filter((pin) => String(getOwnerId(pin)) !== deletedUserId)
        .map((pin) => {
          const likes = Array.isArray(pin.likes)
            ? pin.likes.filter(
                (like) =>
                  String(typeof like === "object" ? like._id || like.id : like) !== deletedUserId
              )
            : [];
          return { ...pin, likes, likeCount: likes.length };
        })
    );
    setComments((current) =>
      Object.fromEntries(
        Object.entries(current).map(([pinId, pinComments]) => [
          pinId,
          pinComments.filter((comment) => String(comment.authorId) !== deletedUserId),
        ])
      )
    );
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    setNotificationsOpen(false);
    setNotificationError("");
  }

  function handleNameUpdated(name) {
    const updatedUser = { ...user, name };
    setUser(updatedUser);
    write("user", updatedUser);
  }

  function handlePinCreated(newPin) {
    setPins((prev) => [newPin, ...prev]);
  }

  async function handleUpdatePin(pinId, { title, description }) {
    const token = getLocalStorageItem("token");
    if (!token) {
      toast("Your session expired. Log in again.", "error");
      navigate("/login");
      return false;
    }

    try {
      const res = await fetch(`${API_URL}/api/pins/${pinId}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, description }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message || "Failed to update pin", "error");
        return false;
      }

      setPins((current) => current.map((pin) => (pin._id === pinId ? data : pin)));
      toast("Pin updated", "success");
      return true;
    } catch (error) {
      console.error(error);
      toast("Couldn't update the pin. Please try again.", "error");
      return false;
    }
  }

  function toggleLike(pinId) {
    if (!user) return toast("Log in to like pins", "error");
    const token = getLocalStorageItem("token");
    const pin = pins.find((item) => item._id === pinId);
    if (!token || !pin) {
      toast("Your session expired. Log in again.", "error");
      return;
    }

    const previousLikes = Array.isArray(pin.likes) ? pin.likes : [];
    const userId = String(getLikeId(user));
    const alreadyLiked = previousLikes.some((like) => String(typeof like === "object" ? like._id || like.id : like) === userId);
    const optimisticLikes = alreadyLiked
      ? previousLikes.filter((like) => String(typeof like === "object" ? like._id || like.id : like) !== userId)
      : [...previousLikes, userId];

    setPins((current) =>
      current.map((item) =>
        item._id === pinId ? { ...item, likes: optimisticLikes, likeCount: optimisticLikes.length } : item
      )
    );

    fetch(`${API_URL}/api/pins/${pinId}/like`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Failed to update like");
        setPins((current) =>
          current.map((item) =>
            item._id === pinId ? { ...item, likes: data.likes, likeCount: data.likeCount } : item
          )
        );
      })
      .catch((error) => {
        console.error(error);
        setPins((current) =>
          current.map((item) =>
            item._id === pinId
              ? { ...item, likes: previousLikes, likeCount: previousLikes.length }
              : item
          )
        );
        toast(error.message || "Couldn't update the like. Please try again.", "error");
      });
  }

  async function addComment(pinId, text) {
    if (!user) {
      toast("Log in to comment", "error");
      return false;
    }

    const token = getLocalStorageItem("token");
    if (!token) {
      toast("Your session expired. Log in again to comment.", "error");
      navigate("/login");
      return false;
    }

    try {
      const res = await fetch(`${API_URL}/api/pins/${pinId}/comments`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't post your comment.");

      const c = {
        id: Date.now(),
        author: user.name || user.username,
        authorId: getUserId(user),
        text,
        pinned: false,
      };
      setComments((prev) => ({ ...prev, [pinId]: [...(prev[pinId] || []), c] }));
      return true;
    } catch (error) {
      toast(error.message || "Couldn't post your comment.", "error");
      return false;
    }
  }
  const deleteComment = (pinId, commentId) =>
    setComments((prev) => ({ ...prev, [pinId]: (prev[pinId] || []).filter((c) => c.id !== commentId) }));
  const togglePinComment = (pinId, commentId) =>
    setComments((prev) => ({
      ...prev,
      [pinId]: (prev[pinId] || []).map((c) => (c.id === commentId ? { ...c, pinned: !c.pinned } : c)),
    }));

  async function confirmDelete() {
    const pin = pinToDelete;
    if (!pin) return;
    const token = getLocalStorageItem("token");
    if (!token) {
      setPinToDelete(null);
      toast("Your session expired. Log in again to delete this pin.", "error");
      navigate("/login");
      return;
    }
    setDeletingPinId(pin._id);
    try {
      const res = await fetch(`${API_URL}/api/pins/${pin._id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.message || "Failed to delete pin", "error");
        return;
      }
      setPins((cur) => cur.filter((p) => p._id !== pin._id));
      closePinModal();
      toast("Pin deleted", "success");
    } catch (err) {
      console.error(err);
      toast("Couldn't delete the pin. Please try again.", "error");
    } finally {
      setDeletingPinId(null);
      setPinToDelete(null);
    }
  }

  /* Esc closes the delete dialog */
  useEffect(() => {
    if (!pinToDelete || deletingPinId) return;
    const onKey = (e) => e.key === "Escape" && setPinToDelete(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pinToDelete, deletingPinId]);

  return (
    <div className="flex min-h-screen flex-col">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-zinc-200/70 bg-white/85 shadow-[0_8px_24px_-22px_rgba(24,24,27,0.35)] backdrop-blur-xl dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <nav className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 sm:flex-nowrap sm:px-6 sm:py-0">
          <Link
            to="/"
            onClick={closePinModal}
            className="shrink-0 bg-linear-to-r from-red-600 to-rose-500 bg-clip-text text-lg font-bold tracking-tight text-transparent sm:text-xl"
          >
            PinSpace
          </Link>

          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2">
            {pins.length > 0 && (
              <span className="hidden text-sm text-zinc-500 dark:text-zinc-400 md:inline">
                {pins.length > 99 ? "99+" : pins.length} pins
              </span>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? "Switch to light theme" : "Switch to dark theme"}
              className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg transition hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {darkMode ? "☀️" : "🌙"}
            </button>

            {user ? (
              <>
                <Link
                  to="/create"
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-linear-to-r from-red-600 to-rose-600 px-3 py-2 text-sm font-semibold text-white shadow-md shadow-red-600/15 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-red-600/20 focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 sm:px-4"
                >
                  <span>+</span>
                  <span className="hidden sm:inline">Create</span>
                </Link>
                <div ref={notificationMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      const opening = !notificationsOpen;
                      setNotificationsOpen(opening);
                      if (opening) {
                        setNotificationMenuTop(
                          (notificationMenuRef.current?.getBoundingClientRect().bottom ?? 64) + 12
                        );
                        fetchNotifications();
                      }
                    }}
                    aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
                    aria-haspopup="dialog"
                    aria-expanded={notificationsOpen}
                    title="Notifications"
                    className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-red-600 focus-visible:ring-2 focus-visible:ring-red-500 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-red-400"
                  >
                    <svg
                      aria-hidden="true"
                      className="size-5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10 21h4" />
                    </svg>
                    {unreadCount > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 flex min-h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-red-600 px-1 text-[10px] font-bold leading-none text-white shadow-sm dark:border-zinc-950">
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>

                  {notificationsOpen && (
                    <section
                      role="dialog"
                      aria-label="Notifications"
                      style={{ "--notification-menu-top": `${notificationMenuTop}px` }}
                      className="fixed left-4 right-4 top-(--notification-menu-top) z-70 mt-0 w-auto max-w-none overflow-hidden rounded-2xl border border-zinc-200/90 bg-white/95 shadow-2xl shadow-zinc-950/15 backdrop-blur-xl dark:border-zinc-700 dark:bg-zinc-900/95 dark:shadow-black/40 sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-96 sm:max-w-sm"
                    >
                      <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3.5 dark:border-zinc-800">
                        <div className="min-w-0">
                          <h2 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Notifications</h2>
                          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                            {unreadCount ? `${unreadCount} unread` : "You're all caught up"}
                          </p>
                        </div>
                        {unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={markAllNotificationsRead}
                            disabled={markingNotificationsRead}
                            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-60 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            {markingNotificationsRead ? "Marking…" : "Mark all as read"}
                          </button>
                        )}
                      </div>
                      <div className="max-h-[70vh] overscroll-contain overflow-y-auto p-2">
                        {notificationError && (
                          <div className="m-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" role="alert">
                            <p>{notificationError}</p>
                            <button
                              type="button"
                              onClick={fetchNotifications}
                              className="mt-2 text-xs font-semibold underline underline-offset-2"
                            >
                              Try again
                            </button>
                          </div>
                        )}
                        {loadingNotifications && notifications.length === 0 ? (
                          <p className="px-3 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400" role="status">
                            Loading notifications…
                          </p>
                        ) : notifications.length === 0 && !notificationError ? (
                          <p className="px-3 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                            No notifications yet.
                          </p>
                        ) : (
                          <ul className="space-y-1">
                            {notifications.map((notification) => {
                              const actorName =
                                notification.actor?.name || notification.actor?.username || "Someone";
                              const pinTitle = notification.pin?.title || "a pin";
                              const isComment = notification.type === "comment";
                              return (
                                <li key={notification._id} className="flex items-start gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openNotification(notification)}
                                    className={`flex min-w-0 flex-1 items-start gap-3 rounded-xl p-3 text-left transition hover:bg-zinc-100/80 dark:hover:bg-zinc-800/80 ${
                                      notification.isRead
                                        ? "text-zinc-600 dark:text-zinc-400"
                                        : "bg-red-50/70 text-zinc-800 ring-1 ring-red-100/80 dark:bg-red-950/25 dark:text-zinc-200 dark:ring-red-900/40"
                                    }`}
                                  >
                                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-red-500 to-rose-600 text-sm font-bold text-white shadow-sm">
                                      {actorName.charAt(0).toUpperCase()}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                      <span className="block text-sm leading-5">
                                        <strong className="font-semibold text-zinc-950 dark:text-white">{actorName}</strong>
                                        {isComment ? " commented on " : " liked your pin "}
                                        <strong className="font-semibold text-zinc-950 dark:text-white">{pinTitle}</strong>
                                        {isComment && notification.commentText ? `: ${notification.commentText}` : ""}
                                      </span>
                                      <span className="mt-1.5 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                        {timeAgo(notification.updatedAt || notification.createdAt)}
                                      </span>
                                    </span>
                                    {notification.pin?.imageUrl && (
                                      <img
                                        src={notification.pin.imageUrl}
                                        alt=""
                                        className="size-11 shrink-0 rounded-lg bg-zinc-100 object-cover dark:bg-zinc-800"
                                      />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteNotification(notification)}
                                    disabled={Boolean(deletingNotificationId)}
                                    aria-label={`Delete notification from ${actorName}`}
                                    title="Move to profile history"
                                    className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-50 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                  >
                                    <svg
                                      aria-hidden="true"
                                      className="size-4"
                                      viewBox="0 0 24 24"
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                    >
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M8 6V4h8v2m3 0-.8 14H5.8L5 6m5 4v6m4-6v6" />
                                    </svg>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </section>
                  )}
                </div>
                <Link
                  to="/profile"
                  title={user?.name || "Profile"}
                  aria-label="Open profile"
                  className="flex size-9 shrink-0 items-center justify-center rounded-full transition hover:ring-2 hover:ring-red-500/30 dark:hover:ring-red-400/30"
                >
                  <Avatar name={user.name || user.username} className="size-9 text-sm shadow-sm ring-2 ring-white dark:ring-zinc-950" />
                </Link>
                <button
                  onClick={handleLogout}
                  className="shrink-0 rounded-full px-2.5 py-2 text-sm font-semibold text-zinc-600 transition hover:bg-zinc-100 hover:text-red-600 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:px-3"
                >
                  Log out
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="shrink-0 rounded-full px-2.5 py-2 text-sm font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800 sm:px-3.5"
                >
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="shrink-0 rounded-full bg-red-600 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 sm:px-4"
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </nav>
      </header>

      {/* Routes */}
      <div className="flex-1">
        <Routes>
          <Route
            path="/"
            element={
              <Home
                pins={pins}
                loading={loading}
                error={error}
                onRetry={retryFetchPins}
                user={user}
                comments={comments}
                isPinAuthor={isPinAuthor}
                deletingPinId={deletingPinId}
                onRequestDelete={setPinToDelete}
                onUpdatePin={handleUpdatePin}
                onToggleLike={toggleLike}
                onAddComment={addComment}
                onDeleteComment={deleteComment}
                onTogglePinComment={togglePinComment}
                onToast={toast}
              />
            }
          />
          <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />
          <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login setUser={setUser} />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/admin" element={<Admin />} />
          <Route
            path="/profile"
            element={
              user ? (
                <Profile
                  onAccountDeleted={handleAccountDeleted}
                  onNameUpdated={handleNameUpdated}
                />
              ) : (
                <Navigate to="/login" state={{ from: "/profile" }} replace />
              )
            }
          />
          <Route
            path="/create"
            element={
              user ? (
                <CreatePin onPinCreated={handlePinCreated} darkMode={darkMode} />
              ) : (
                <Navigate to="/login" state={{ from: "/create" }} replace />
              )
            }
          />
          <Route
            path="*"
            element={
              <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
                <p className="text-6xl font-bold text-red-600">404</p>
                <h1 className="mt-4 text-xl font-semibold">Page not found</h1>
                <Link to="/" className={`${primaryBtn} mt-6`}>
                  Back to explore
                </Link>
              </div>
            }
          />
        </Routes>
      </div>

      {/* Footer */}
      <footer className="border-t border-zinc-200 bg-white py-6 text-sm text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <p>
            Designed and built by <span className="font-semibold text-red-600">Gaurav</span>
          </p>
          <div className="flex items-center gap-4">
            <a
              href="https://github.com/gauravsoni09"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium transition hover:text-red-600"
            >
              GitHub
            </a>
            <span>© 2026 PinSpace</span>
          </div>
        </div>
      </footer>

      {/* Delete confirmation */}
      {pinToDelete && (
        <div
          className="fixed inset-0 z-90 flex animate-fade-in items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={() => !deletingPinId && setPinToDelete(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm animate-pop-in rounded-2xl bg-white p-6 shadow-2xl ring-1 ring-black/5 dark:bg-zinc-900 dark:ring-white/10"
          >
            <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-red-100 text-xl dark:bg-red-950">
              🗑️
            </div>
            <h2 className="text-lg font-semibold">Delete this pin?</h2>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              This permanently removes the pin for everyone. You can't undo this.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                autoFocus
                onClick={() => setPinToDelete(null)}
                disabled={!!deletingPinId}
                className={`${secondaryBtn} disabled:opacity-60`}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={!!deletingPinId}
                className={`${primaryBtn} disabled:opacity-60`}
              >
                {deletingPinId ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}