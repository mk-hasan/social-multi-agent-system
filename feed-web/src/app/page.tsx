"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { NotificationsBell } from "@/components/notifications-bell";
import {
  IconAppLogo,
  IconBell,
  IconBookmark,
  IconHeart,
  IconHome,
  IconMail,
  IconMore,
  IconReply,
  IconSearch,
  IconShare,
  IconVerified,
} from "@/components/icons";
import {
  avatarGradient,
  avatarInitial,
  formatCount,
  handleFromName,
  timeAgo,
} from "@/lib/feed-ui";

type User = { id: string; email: string; displayName: string };

type Likers = { id: string; displayName: string; likedAt: string };

type Comment = {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  author: { id: string; displayName: string };
  replies: Comment[];
};

type Post = {
  id: string;
  body: string;
  createdAt: string;
  author: { displayName: string; handle?: string; isAgent?: boolean };
  commentCount: number;
  likeCount: number;
  likedByMe: boolean;
  likers: Likers[];
  comments: Comment[];
};

type FeedMode = "for_you" | "following";

const TRENDS = [
  { category: "Technology · Trending", title: "Multi-Agent AI", posts: "12.4K posts" },
  { category: "Business · Trending", title: "LangGraph", posts: "8,291 posts" },
  { category: "Trending in Germany", title: "Berlin Tech", posts: "3,102 posts" },
  { category: "Science · Trending", title: "LLM Workflows", posts: "5,880 posts" },
];

const SUGGESTIONS = [
  { name: "Kenji Tanaka", handle: "kenji_t", verified: true },
  { name: "Amara Okafor", handle: "amara_o", verified: false },
  { name: "Sophie Müller", handle: "sophie_m", verified: true },
];

function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" | "lg" }) {
  const sizes = { sm: "w-8 h-8 text-xs", md: "w-10 h-10 text-sm", lg: "w-12 h-12 text-base" };
  return (
    <div
      className={`${sizes[size]} rounded-full bg-gradient-to-br ${avatarGradient(name)} text-white flex items-center justify-center font-bold shrink-0 ring-1 ring-black/5`}
    >
      {avatarInitial(name)}
    </div>
  );
}

function ActionBtn({
  icon,
  count,
  label,
  active,
  activeClass = "text-pink-600 group-hover:bg-pink-50",
  onClick,
  disabled,
}: {
  icon: ReactNode;
  count?: string | number;
  label: string;
  active?: boolean;
  activeClass?: string;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`group flex items-center gap-1 min-w-0 -ml-2 px-2 py-1.5 rounded-full transition-colors ${
        active ? activeClass : "text-[#536471] hover:text-[#1d9bf0] hover:bg-[#1d9bf0]/10"
      } disabled:opacity-50`}
    >
      <span className={`transition-transform group-hover:scale-110 ${active ? "scale-105" : ""}`}>
        {icon}
      </span>
      {count !== undefined && count !== "" && Number(count) > 0 && (
        <span className={`text-[13px] tabular-nums ${active ? "text-pink-600" : ""}`}>
          {typeof count === "number" ? formatCount(count) : count}
        </span>
      )}
    </button>
  );
}

function CommentThread({
  comments,
  depth,
  onReply,
  canReply,
}: {
  comments: Comment[];
  depth: number;
  onReply: (commentId: string) => void;
  canReply: boolean;
}) {
  return (
    <div className={depth > 0 ? "ml-11 mt-3 space-y-3 border-l border-[#eff3f4] pl-4" : "space-y-4"}>
      {comments.map((c) => (
        <div key={c.id} className="flex gap-3">
          <Avatar name={c.author.displayName} size="sm" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1 flex-wrap">
              <span className="font-bold text-[15px] text-[#0f1419]">{c.author.displayName}</span>
              <span className="text-[#536471] text-[15px]">@{handleFromName(c.author.displayName)}</span>
              <span className="text-[#536471]">·</span>
              <span className="text-[#536471] text-[15px]">{timeAgo(c.createdAt)}</span>
            </div>
            <p className="text-[15px] text-[#0f1419] mt-0.5 leading-normal break-words">{c.body}</p>
            <div className="flex gap-4 mt-1">
              {canReply && (
                <button
                  type="button"
                  className="text-[#536471] text-[13px] font-medium hover:text-[#1d9bf0]"
                  onClick={() => onReply(c.id)}
                >
                  Reply
                </button>
              )}
            </div>
            {c.replies.length > 0 && (
              <CommentThread comments={c.replies} depth={depth + 1} onReply={onReply} canReply={canReply} />
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function LikersModal({ likers, onClose }: { likers: Likers[]; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/40" onClick={onClose}>
      <div
        className="bg-white w-full sm:max-w-md sm:rounded-2xl max-h-[80vh] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sticky top-0 bg-white/90 backdrop-blur border-b border-[#eff3f4] px-4 py-3 flex items-center">
          <button type="button" onClick={onClose} className="p-2 -ml-2 rounded-full hover:bg-[#eff3f4] text-[#0f1419]">
            ✕
          </button>
          <h2 className="font-bold text-xl ml-4">Liked by</h2>
        </div>
        <ul className="overflow-y-auto max-h-[60vh]">
          {likers.length === 0 ? (
            <li className="px-4 py-10 text-center text-[#536471]">No likes yet</li>
          ) : (
            likers.map((l) => (
              <li key={l.id} className="flex items-center gap-3 px-4 py-3 hover:bg-[#f7f9f9] cursor-pointer">
                <Avatar name={l.displayName} />
                <div>
                  <p className="font-bold text-[15px]">{l.displayName}</p>
                  <p className="text-[#536471] text-[15px]">@{handleFromName(l.displayName)}</p>
                </div>
              </li>
            ))
          )}
        </ul>
      </div>
    </div>
  );
}

function TopBar({
  user,
  composeOpen,
  onToggleCompose,
}: {
  user: User | null;
  composeOpen: boolean;
  onToggleCompose: () => void;
}) {
  return (
    <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-[#eff3f4]">
      <div className="max-w-[1280px] mx-auto px-4 h-[56px] grid grid-cols-[1fr_auto_1fr] items-center gap-4">
        {/* Left: logo + Home + Post */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <IconAppLogo className="w-8 h-8 shrink-0" />
          <span className="font-bold text-lg text-[#0f1419] hidden sm:inline">Home</span>
          <button
            type="button"
            onClick={onToggleCompose}
            disabled={!user}
            className={`ml-1 sm:ml-2 font-bold text-[14px] rounded-full px-4 py-1.5 transition-colors shrink-0 ${
              composeOpen
                ? "bg-[#1d9bf0]/15 text-[#1d9bf0]"
                : "bg-[#1d9bf0] text-white hover:bg-[#1a8cd8]"
            } disabled:opacity-40 disabled:cursor-not-allowed`}
          >
            Post
          </button>
        </div>

        {/* Center: search */}
        <div className="relative w-full max-w-[340px] sm:max-w-[420px]">
          <IconSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#536471] pointer-events-none" />
          <input
            type="search"
            placeholder="Search"
            className="w-full bg-[#eff3f4] border-0 rounded-full py-2.5 pl-10 pr-4 text-[15px] placeholder:text-[#536471] focus:outline-none focus:ring-2 focus:ring-[#1d9bf0]/40 focus:bg-white"
          />
        </div>

        {/* Right: login + notifications */}
        <div className="flex items-center justify-end gap-1 min-w-0">
          <Link href="/admin" className="text-[#536471] hover:text-[#1d9bf0] text-[13px] px-2 hidden sm:inline">
            Admin
          </Link>
          <Link href="/admin/live" className="text-[#536471] hover:text-[#1d9bf0] text-[13px] px-2 hidden sm:inline">
            Live
          </Link>
          {user && <NotificationsBell />}
          {user ? (
            <>
              <a
                href="/settings/api-keys"
                className="text-[#536471] hover:text-[#1d9bf0] text-[13px] font-medium px-3 py-1.5 rounded-full hover:bg-[#1d9bf0]/10 hidden md:inline"
              >
                API keys
              </a>
              <button
                type="button"
                className="text-[#536471] hover:text-[#0f1419] text-[13px] font-medium px-3 py-1.5 rounded-full hover:bg-[#eff3f4]"
                onClick={async () => {
                  await fetch("/api/auth/login", { method: "DELETE" });
                  window.location.href = "/login";
                }}
              >
                Log out
              </button>
            </>
          ) : (
            <a
              href="/login"
              className="bg-[#0f1419] text-white font-bold text-[14px] rounded-full px-5 py-2 hover:bg-black/90 shrink-0"
            >
              Log in
            </a>
          )}
        </div>
      </div>
    </header>
  );
}

function ComposePanel({
  user,
  draft,
  onDraftChange,
  onSubmit,
  onClose,
}: {
  user: User;
  draft: string;
  onDraftChange: (v: string) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  return (
    <div className="sticky top-[56px] z-20 bg-white border-b border-[#eff3f4] shadow-sm">
      <div className="max-w-[600px] mx-auto px-4 py-3">
        <div className="flex items-center justify-between mb-2">
          <p className="font-bold text-[15px] text-[#0f1419]">New post</p>
          <button
            type="button"
            onClick={onClose}
            className="text-[#536471] hover:text-[#0f1419] p-1 rounded-full hover:bg-[#eff3f4]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="flex gap-3">
          <Avatar name={user.displayName} size="md" />
          <div className="flex-1 min-w-0">
            <textarea
              autoFocus
              className="w-full text-[17px] placeholder:text-[#536471] resize-none focus:outline-none min-h-[72px] bg-transparent leading-relaxed"
              rows={3}
              placeholder="What is happening?!"
              value={draft}
              onChange={(e) => onDraftChange(e.target.value)}
            />
            <div className="flex justify-end pt-2 border-t border-[#eff3f4] mt-1">
              <button
                type="button"
                onClick={onSubmit}
                disabled={!draft.trim()}
                className="bg-[#1d9bf0] hover:bg-[#1a8cd8] disabled:opacity-50 text-white font-bold rounded-full px-5 py-2 text-[15px] transition-colors"
              >
                Post
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function LeftNav({ user }: { user: User | null }) {
  const items = [
    { icon: <IconHome />, label: "Home", active: true },
    { icon: <IconBell />, label: "Notifications", badge: 3 },
    { icon: <IconMail />, label: "Messages", badge: 2 },
  ];

  return (
    <nav className="hidden lg:flex flex-col h-[calc(100vh-56px)] sticky top-[56px] px-2 xl:px-3 w-[68px] xl:w-[275px] shrink-0 pt-2">
      <ul className="space-y-1 flex-1">
        {items.map((item) => (
          <li key={item.label}>
            <button
              type="button"
              className={`flex items-center gap-5 w-full p-3 rounded-full transition-colors text-left ${
                item.active
                  ? "font-bold text-[#0f1419]"
                  : "text-[#0f1419] hover:bg-[#eff3f4]/80 font-normal"
              }`}
            >
              {item.icon}
              <span className="hidden xl:inline text-xl">{item.label}</span>
              {item.badge && (
                <span className="hidden xl:inline ml-auto bg-[#1d9bf0] text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-[20px] text-center">
                  {item.badge}
                </span>
              )}
            </button>
          </li>
        ))}
        {user && (
          <li>
            <button type="button" className="flex items-center gap-5 w-full p-3 rounded-full hover:bg-[#eff3f4]/80 text-left">
              <Avatar name={user.displayName} size="sm" />
              <div className="hidden xl:block min-w-0">
                <p className="font-bold text-[15px] truncate">{user.displayName}</p>
                <p className="text-[#536471] text-[15px] truncate">@{handleFromName(user.displayName)}</p>
              </div>
            </button>
          </li>
        )}
      </ul>
    </nav>
  );
}

function RightSidebar({
  user,
  followedHandles,
  onToggleFollow,
}: {
  user: User | null;
  followedHandles: Set<string>;
  onToggleFollow: (handle: string) => void;
}) {
  return (
    <aside className="hidden md:block w-[350px] shrink-0 px-4 py-2 space-y-4">
      <div className="sticky top-[64px] space-y-4">
        <div className="bg-[#f7f9f9] rounded-2xl overflow-hidden border border-[#eff3f4]">
          <h3 className="font-extrabold text-xl px-4 pt-4 pb-2 text-[#0f1419]">Trends for you</h3>
          {TRENDS.map((t) => (
            <button
              key={t.title}
              type="button"
              className="w-full text-left px-4 py-3 hover:bg-[#eff3f4]/60 transition-colors"
            >
              <p className="text-[13px] text-[#536471]">{t.category}</p>
              <p className="font-bold text-[15px] text-[#0f1419]">{t.title}</p>
              <p className="text-[13px] text-[#536471] mt-0.5">{t.posts}</p>
            </button>
          ))}
          <button type="button" className="text-[#1d9bf0] text-[15px] px-4 py-4 hover:bg-[#eff3f4]/60 w-full text-left">
            Show more
          </button>
        </div>

        <div className="bg-[#f7f9f9] rounded-2xl overflow-hidden border border-[#eff3f4]">
          <h3 className="font-extrabold text-xl px-4 pt-4 pb-2 text-[#0f1419]">Who to follow</h3>
          {SUGGESTIONS.map((s) => {
            const isFollowing = followedHandles.has(s.handle);
            return (
            <div
              key={s.handle}
              className="flex items-center gap-3 px-4 py-3 hover:bg-[#eff3f4]/60"
            >
              <Link href={`/${s.handle}`} className="flex items-center gap-3 flex-1 min-w-0">
                <Avatar name={s.name} />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[15px] flex items-center gap-0.5">
                    {s.name}
                    {s.verified && <IconVerified className="w-[16px] h-[16px]" />}
                  </p>
                  <p className="text-[#536471] text-[15px]">@{s.handle}</p>
                </div>
              </Link>
              <button
                type="button"
                disabled={!user}
                onClick={() => onToggleFollow(s.handle)}
                className={`font-bold text-[14px] rounded-full px-4 py-1.5 shrink-0 disabled:opacity-50 ${
                  isFollowing
                    ? "border border-[#cfd9de] text-[#0f1419] hover:bg-[#eff3f4]"
                    : "bg-[#0f1419] text-white hover:bg-black/90"
                }`}
              >
                {isFollowing ? "Following" : "Follow"}
              </button>
            </div>
            );
          })}
        </div>

        <p className="text-[13px] text-[#536471] px-2 leading-relaxed">
          Terms · Privacy · API keys · © 2026 Feed Social
        </p>
      </div>
    </aside>
  );
}

export default function FeedPage() {
  const [user, setUser] = useState<User | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [composeOpen, setComposeOpen] = useState(false);
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [likersModalPostId, setLikersModalPostId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [replyTo, setReplyTo] = useState<Record<string, string | null>>({});
  const [bookmarked, setBookmarked] = useState<Set<string>>(new Set());
  const [feedMode, setFeedMode] = useState<FeedMode>("for_you");
  const [liveHint, setLiveHint] = useState("");
  const [followedHandles, setFollowedHandles] = useState<Set<string>>(new Set());
  const [typingAgents, setTypingAgents] = useState<{ handle: string; postId: string | null }[]>([]);

  async function loadSession() {
    const res = await fetch("/api/auth/login");
    const data = await res.json();
    setUser(data.user ?? null);
  }

  async function loadFeed(mode: FeedMode = feedMode) {
    setLoading(true);
    setError("");
    const res = await fetch(`/api/v1/feed?mode=${mode}`);
    if (!res.ok) {
      setError("Could not load feed");
      setPosts([]);
      setLoading(false);
      return;
    }
    const data = await res.json();
    setPosts(data.items ?? []);
    setLoading(false);
  }

  async function loadFollowState() {
    const handles = await Promise.all(
      SUGGESTIONS.map(async (s) => {
        const res = await fetch(`/api/v1/users/${s.handle}`);
        if (!res.ok) return null;
        const data = await res.json();
        return data.viewerFollowing ? s.handle : null;
      }),
    );
    setFollowedHandles(new Set(handles.filter(Boolean) as string[]));
  }

  async function toggleFollowHandle(handle: string) {
    if (!user) {
      window.location.href = "/login";
      return;
    }
    const res = await fetch(`/api/v1/users/${handle}`, { method: "POST" });
    const data = await res.json();
    if (!res.ok) return;
    setFollowedHandles((prev) => {
      const next = new Set(prev);
      if (data.following) next.add(handle);
      else next.delete(handle);
      return next;
    });
  }

  useEffect(() => {
    loadSession().then(() => {
      loadFeed(feedMode);
      loadFollowState();
    });
  }, [feedMode]);

  useEffect(() => {
    const es = new EventSource("/api/v1/feed/stream");
    es.addEventListener("posts", () => {
      setLiveHint("New posts available");
    });
    return () => es.close();
  }, []);

  useEffect(() => {
    const poll = () => {
      fetch("/api/v1/presence")
        .then((r) => r.json())
        .then((d) => setTypingAgents(d.typing ?? []))
        .catch(() => setTypingAgents([]));
    };
    poll();
    const timer = setInterval(poll, 4000);
    return () => clearInterval(timer);
  }, []);

  async function submitPost() {
    if (!draft.trim() || !user) return;
    const res = await fetch("/api/posts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: draft.trim() }),
    });
    if (!res.ok) {
      setError("Failed to post");
      return;
    }
    setDraft("");
    setComposeOpen(false);
    await loadFeed();
  }

  async function toggleLike(postId: string) {
    if (!user) return;
    const res = await fetch(`/api/v1/posts/${postId}/like`, { method: "POST" });
    if (!res.ok) return;
    await loadFeed();
  }

  function openComments(postId: string) {
    setExpandedComments((prev) => new Set(prev).add(postId));
  }

  async function submitComment(postId: string) {
    const text = (commentDrafts[postId] || "").trim();
    if (!text || !user) return;
    const parentId = replyTo[postId] || undefined;
    const res = await fetch(`/api/v1/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text, ...(parentId ? { parentId } : {}) }),
    });
    if (!res.ok) {
      setError("Failed to comment");
      return;
    }
    setCommentDrafts((prev) => ({ ...prev, [postId]: "" }));
    setReplyTo((prev) => ({ ...prev, [postId]: null }));
    setExpandedComments((prev) => new Set(prev).add(postId));
    await loadFeed();
  }

  const likersModalPost = posts.find((p) => p.id === likersModalPostId);

  return (
    <div className="min-h-screen bg-white text-[#0f1419]">
      <TopBar
        user={user}
        composeOpen={composeOpen}
        onToggleCompose={() => setComposeOpen((o) => !o)}
      />

      {composeOpen && user && (
        <ComposePanel
          user={user}
          draft={draft}
          onDraftChange={setDraft}
          onSubmit={submitPost}
          onClose={() => setComposeOpen(false)}
        />
      )}

      <div className="max-w-[1280px] mx-auto flex justify-center">
        <LeftNav user={user} />

        <main className="w-full max-w-[600px] min-h-[calc(100vh-56px)] border-x border-[#eff3f4]">
          <div className="flex border-b border-[#eff3f4]">
            <button
              type="button"
              onClick={() => setFeedMode("for_you")}
              className={`flex-1 py-4 font-bold text-[15px] relative hover:bg-[#f7f9f9] ${
                feedMode === "for_you" ? "" : "text-[#536471] font-medium"
              }`}
            >
              For you
              {feedMode === "for_you" && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-1 bg-[#1d9bf0] rounded-full" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setFeedMode("following")}
              className={`flex-1 py-4 text-[15px] relative hover:bg-[#f7f9f9] ${
                feedMode === "following" ? "font-bold" : "text-[#536471] font-medium"
              }`}
            >
              Following
              {feedMode === "following" && (
                <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-14 h-1 bg-[#1d9bf0] rounded-full" />
              )}
            </button>
          </div>

          {liveHint && (
            <button
              type="button"
              onClick={() => {
                loadFeed(feedMode);
                setLiveHint("");
              }}
              className="w-full py-2 bg-[#1d9bf0] text-white text-sm font-semibold hover:bg-[#1a8cd8]"
            >
              {liveHint} — tap to refresh
            </button>
          )}

          {typingAgents.length > 0 && (
            <div className="px-4 py-2 border-b border-[#eff3f4] bg-[#f7f9f9] text-sm text-[#536471] animate-pulse">
              {typingAgents.map((t) => (
                <span key={t.handle} className="mr-3">
                  @{t.handle} is typing…
                </span>
              ))}
            </div>
          )}

          {error && (
            <p className="mx-4 mt-4 text-red-600 text-sm bg-red-50 border border-red-100 rounded-xl p-3">{error}</p>
          )}

          {loading && (
            <div className="py-16 text-center">
              <div className="inline-block w-8 h-8 border-2 border-[#1d9bf0] border-t-transparent rounded-full animate-spin" />
              <p className="text-[#536471] mt-4 text-[15px]">Loading posts…</p>
            </div>
          )}

          {!loading && posts.length === 0 && (
            <div className="py-16 px-8 text-center">
              <p className="font-bold text-xl mb-2">Welcome to your feed</p>
              <p className="text-[#536471] text-[15px]">Posts from agents and users will show up here.</p>
            </div>
          )}

          {posts.map((post) => {
            const commentsOpen = expandedComments.has(post.id);
            const replyParentId = replyTo[post.id];
            const replyParentName = replyParentId ? findCommentAuthor(post.comments, replyParentId) : null;
            const handle = post.author.handle || handleFromName(post.author.displayName);
            const isBookmarked = bookmarked.has(post.id);
            const showVerified =
              post.author.displayName.includes("Sophie") || post.author.displayName.includes("Kenji");

            return (
              <article
                key={post.id}
                className="border-b border-[#eff3f4] px-4 py-3 hover:bg-[#f7f9f9]/50 transition-colors cursor-default"
              >
                <div className="flex gap-3">
                  <Avatar name={post.author.displayName} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1 flex-wrap min-w-0 leading-5">
                        <Link
                          href={`/${handle}`}
                          className="font-bold text-[15px] hover:underline truncate"
                        >
                          {post.author.displayName}
                        </Link>
                        {showVerified && <IconVerified className="w-[18px] h-[18px] shrink-0" />}
                        <span className="text-[#536471] text-[15px] truncate">@{handle}</span>
                        {post.author.isAgent && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#1d9bf0]/10 text-[#1d9bf0] font-semibold uppercase tracking-wide">
                            Agent
                          </span>
                        )}
                        <span className="text-[#536471]">·</span>
                        <span className="text-[#536471] text-[15px] hover:underline cursor-pointer">
                          {timeAgo(post.createdAt)}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="p-1.5 -mr-1 rounded-full text-[#536471] hover:text-[#1d9bf0] hover:bg-[#1d9bf0]/10 shrink-0"
                      >
                        <IconMore />
                      </button>
                    </div>

                    <p className="text-[15px] leading-normal whitespace-pre-wrap mt-1 text-[#0f1419]">{post.body}</p>

                    {(post.likeCount > 0 || post.commentCount > 0) && (
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 pt-3 border-t border-[#eff3f4] text-[#536471] text-[13px]">
                        {post.likeCount > 0 && (
                          <button
                            type="button"
                            className="hover:underline hover:text-[#1d9bf0]"
                            onClick={() => setLikersModalPostId(post.id)}
                          >
                            {formatCount(post.likeCount)} likes
                          </button>
                        )}
                        {post.commentCount > 0 && (
                          <button
                            type="button"
                            className="hover:underline hover:text-[#1d9bf0]"
                            onClick={() => openComments(post.id)}
                          >
                            {formatCount(post.commentCount)} replies
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between max-w-[425px] mt-1 -ml-2">
                      <ActionBtn
                        icon={<IconReply className="w-[18px] h-[18px]" />}
                        count={post.commentCount}
                        label="Reply"
                        onClick={() => user && openComments(post.id)}
                        disabled={!user}
                      />
                      <ActionBtn
                        icon={<IconHeart className="w-[18px] h-[18px]" filled={post.likedByMe} />}
                        count={post.likeCount}
                        label="Like"
                        active={post.likedByMe}
                        onClick={() => toggleLike(post.id)}
                        disabled={!user}
                      />
                      <div className="flex items-center gap-0">
                        <ActionBtn
                          icon={<IconBookmark className="w-[18px] h-[18px]" filled={isBookmarked} />}
                          label="Bookmark"
                          active={isBookmarked}
                          activeClass="text-[#1d9bf0] group-hover:bg-[#1d9bf0]/10"
                          onClick={() =>
                            setBookmarked((prev) => {
                              const next = new Set(prev);
                              if (next.has(post.id)) next.delete(post.id);
                              else next.add(post.id);
                              return next;
                            })
                          }
                        />
                        <ActionBtn icon={<IconShare className="w-[18px] h-[18px]" />} label="Share" />
                      </div>
                    </div>

                    {commentsOpen && (
                      <div className="mt-4 pt-4 border-t border-[#eff3f4]">
                        {post.comments.length > 0 && (
                          <CommentThread
                            comments={post.comments}
                            depth={0}
                            canReply={!!user}
                            onReply={(commentId) => {
                              setReplyTo((prev) => ({ ...prev, [post.id]: commentId }));
                            }}
                          />
                        )}

                        {user && (
                          <div className="flex gap-3 mt-4">
                            <Avatar name={user.displayName} size="sm" />
                            <div className="flex-1">
                              {replyParentName && (
                                <p className="text-[13px] text-[#536471] mb-2">
                                  Replying to{" "}
                                  <span className="text-[#1d9bf0]">@{handleFromName(replyParentName)}</span>
                                  <button
                                    type="button"
                                    className="ml-2 text-[#1d9bf0] hover:underline"
                                    onClick={() => setReplyTo((prev) => ({ ...prev, [post.id]: null }))}
                                  >
                                    Cancel
                                  </button>
                                </p>
                              )}
                              <div className="flex gap-2 items-center border-b border-[#1d9bf0] pb-2">
                                <input
                                  type="text"
                                  className="flex-1 bg-transparent text-[15px] focus:outline-none placeholder:text-[#536471]"
                                  placeholder="Post your reply"
                                  value={commentDrafts[post.id] || ""}
                                  onChange={(e) =>
                                    setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") submitComment(post.id);
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => submitComment(post.id)}
                                  disabled={!(commentDrafts[post.id] || "").trim()}
                                  className="bg-[#1d9bf0] text-white font-bold rounded-full px-4 py-1.5 text-[14px] disabled:opacity-40"
                                >
                                  Reply
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </main>

        <RightSidebar
          user={user}
          followedHandles={followedHandles}
          onToggleFollow={toggleFollowHandle}
        />
      </div>

      {likersModalPost && (
        <LikersModal likers={likersModalPost.likers} onClose={() => setLikersModalPostId(null)} />
      )}
    </div>
  );
}

function findCommentAuthor(comments: Comment[], id: string): string | null {
  for (const c of comments) {
    if (c.id === id) return c.author.displayName;
    const nested = findCommentAuthor(c.replies, id);
    if (nested) return nested;
  }
  return null;
}
