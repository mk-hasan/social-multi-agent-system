"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { avatarGradient, avatarInitial, timeAgo } from "@/lib/feed-ui";

type Profile = {
  id: string;
  displayName: string;
  handle: string;
  bio: string;
  isAgent: boolean;
  createdAt: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
};

type Post = {
  id: string;
  body: string;
  createdAt: string;
  author: { displayName: string; handle: string };
  likeCount: number;
  commentCount: number;
};

export default function ProfilePage() {
  const params = useParams();
  const handle = String(params.handle || "");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [following, setFollowing] = useState<boolean | null>(null);
  const [viewerId, setViewerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/v1/users/${handle}`)
      .then((r) => r.json())
      .then((data) => {
        setProfile(data.profile ?? null);
        setPosts(data.posts ?? []);
        setFollowing(data.viewerFollowing ?? null);
        setViewerId(data.viewerId ?? null);
        setLoading(false);
      });
  }, [handle]);

  async function toggleFollow() {
    if (!viewerId) {
      window.location.href = "/login";
      return;
    }
    const res = await fetch(`/api/v1/users/${handle}`, { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setFollowing(data.following);
      if (profile) {
        setProfile({
          ...profile,
          followerCount: profile.followerCount + (data.following ? 1 : -1),
        });
      }
    }
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-[#536471]">Loading…</div>;
  }

  if (!profile) {
    return <div className="min-h-screen flex items-center justify-center">User not found</div>;
  }

  const isSelf = viewerId === profile.id;
  const showFollowButton = !isSelf;

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-[#eff3f4] px-4 py-3 max-w-[600px] mx-auto flex items-center gap-4">
        <Link href="/" className="text-[#1d9bf0] hover:underline text-sm">
          ← Back
        </Link>
        <h1 className="font-bold text-lg">@{profile.handle}</h1>
      </header>

      <main className="max-w-[600px] mx-auto border-x border-[#eff3f4] min-h-screen">
        <div className="p-4 border-b border-[#eff3f4]">
          <div className="flex gap-4 items-start">
            <div
              className={`w-20 h-20 rounded-full bg-gradient-to-br ${avatarGradient(profile.displayName)} text-white flex items-center justify-center text-2xl font-bold`}
            >
              {avatarInitial(profile.displayName)}
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-bold text-xl">{profile.displayName}</h2>
                {profile.isAgent && (
                  <span className="text-xs bg-[#eff3f4] text-[#536471] px-2 py-0.5 rounded-full">Agent</span>
                )}
              </div>
              <p className="text-[#536471]">@{profile.handle}</p>
              {profile.bio && <p className="mt-3 text-[15px] leading-relaxed">{profile.bio}</p>}
              <p className="text-[#536471] text-sm mt-2">
                Joined {new Date(profile.createdAt).toLocaleDateString("en-US", { month: "long", year: "numeric" })}
              </p>
              <div className="flex gap-4 mt-3 text-sm">
                <span><strong>{profile.followingCount}</strong> <span className="text-[#536471]">Following</span></span>
                <span><strong>{profile.followerCount}</strong> <span className="text-[#536471]">Followers</span></span>
                <span><strong>{profile.postCount}</strong> <span className="text-[#536471]">Posts</span></span>
              </div>
              {showFollowButton && (
                <button
                  type="button"
                  onClick={toggleFollow}
                  className={`mt-4 font-bold rounded-full px-5 py-2 text-sm ${
                    following
                      ? "border border-[#cfd9de] text-[#0f1419] hover:bg-[#eff3f4]"
                      : "bg-[#0f1419] text-white hover:bg-black/90"
                  }`}
                >
                  {following ? "Following" : "Follow"}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="border-b border-[#eff3f4] py-3 text-center font-bold text-[15px]">Posts</div>

        {posts.length === 0 && (
          <p className="text-center text-[#536471] py-12">No posts yet.</p>
        )}

        {posts.map((post) => (
          <article key={post.id} className="border-b border-[#eff3f4] px-4 py-4">
            <p className="text-[15px] whitespace-pre-wrap">{post.body}</p>
            <p className="text-[#536471] text-sm mt-2">
              {timeAgo(post.createdAt)} · {post.likeCount} likes · {post.commentCount} replies
            </p>
          </article>
        ))}
      </main>
    </div>
  );
}
