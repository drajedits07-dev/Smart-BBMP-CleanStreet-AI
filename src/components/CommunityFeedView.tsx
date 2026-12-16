import React, { useEffect, useState } from 'react';
import {
  Flag,
  Heart,
  MessageSquare,
  Plus,
  Search,
  Send,
  Upload,
} from 'lucide-react';
import { apiFetch, uploadImage } from '../lib/api.ts';
import type { CommunityPost, User, Ward } from '../types.ts';

interface CommunityFeedViewProps {
  user: User | null;
  wards: Ward[];
  onRequireAuth: () => void;
}

export const CommunityFeedView: React.FC<CommunityFeedViewProps> = ({
  user,
  wards,
  onRequireAuth,
}) => {
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [wardFilter, setWardFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showCompose, setShowCompose] = useState(false);

  // New post form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [wardId, setWardId] = useState<number>(user?.ward_id || wards[0]?.id || 1);
  const [hashtagsText, setHashtagsText] = useState('#CleanBengaluru #ZeroWaste');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Per-post interaction state
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [expandedComments, setExpandedComments] = useState<Record<number, boolean>>({});
  const [feedback, setFeedback] = useState<string>('');

  const loadPosts = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (wardFilter !== 'all') qs.set('ward_id', wardFilter);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());
      const res = await apiFetch<{ posts: CommunityPost[] }>(
        `/api/community/posts?${qs.toString()}`
      );
      setPosts(res.posts);
    } catch {
      // handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPosts();
  }, [wardFilter]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setFeedback('');
    try {
      let imageUrl: string | null = null;
      if (photoFile) {
        imageUrl = await uploadImage(photoFile);
      }
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((t) => t.trim())
        .filter(Boolean);

      await apiFetch('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          ward_id: wardId,
          title,
          description,
          hashtags,
          image_url: imageUrl,
        }),
      });
      setTitle('');
      setDescription('');
      setPhotoFile(null);
      setShowCompose(false);
      setFeedback('Community update published.');
      await loadPosts();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to publish post.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleLike = async (postId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiFetch(`/api/community/posts/${postId}/like`, { method: 'POST' });
      await loadPosts();
    } catch {
      // ignore
    }
  };

  const handleAddComment = async (postId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    const content = (commentDrafts[postId] || '').trim();
    if (content.length < 2) return;
    try {
      await apiFetch(`/api/community/posts/${postId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ content }),
      });
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setExpandedComments((prev) => ({ ...prev, [postId]: true }));
      await loadPosts();
    } catch {
      // ignore
    }
  };

  const handleReportPost = async (postId: number) => {
    if (!user) {
      onRequireAuth();
      return;
    }
    try {
      await apiFetch(`/api/community/posts/${postId}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Flagged by community member for review' }),
      });
      setFeedback('Post reported for BBMP moderator review.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Already reported.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#101B2D]">
            Community Cleanliness Feed
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Share neighborhood cleanup updates, document local issues, and collaborate across
            Bengaluru wards.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (user ? setShowCompose((v) => !v) : onRequireAuth())}
          className="inline-flex items-center gap-2 rounded-lg bg-[#116B45] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0d5436] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" />
          <span>{showCompose ? 'Close Composer' : 'Share Update'}</span>
        </button>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-[#116B45]">
          {feedback}
        </div>
      )}

      {showCompose && (
        <form
          onSubmit={handleCreatePost}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6"
        >
          <h2 className="font-display text-lg font-bold text-[#101B2D]">
            Create Community Post
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Headline</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Saturday cleanup on 5th Cross"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Ward</label>
              <select
                value={wardId}
                onChange={(e) => setWardId(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    Ward {w.ward_number} · {w.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the cleanup activity or local cleanliness concern..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Hashtags</label>
              <input
                type="text"
                value={hashtagsText}
                onChange={(e) => setHashtagsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#16A36A] focus:outline-none"
              />
            </div>
            <div className="flex items-end">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-[#101B2D] hover:border-[#16A36A]">
                <Upload className="h-3.5 w-3.5" />
                <span>{photoFile ? photoFile.name : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
              </label>
            </div>
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-[#116B45] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0d5436] disabled:opacity-60"
          >
            {submitting ? 'Publishing...' : 'Publish Post'}
          </button>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <select
            value={wardFilter}
            onChange={(e) => setWardFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-[#101B2D]"
          >
            <option value="all">All Bengaluru Wards</option>
            {wards.map((w) => (
              <option key={w.id} value={String(w.id)}>
                Ward {w.ward_number} · {w.name}
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadPosts();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by keyword or #tag..."
              className="rounded-lg border border-slate-300 py-1.5 pl-8 pr-3 text-xs focus:border-[#16A36A] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-[#101B2D] hover:bg-slate-50"
          >
            Search
          </button>
        </form>
      </div>

      {/* Posts Stream */}
      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading community posts...
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No community posts match the selected ward or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {posts.map((post) => {
            const showComments = Boolean(expandedComments[post.id]);
            return (
              <article
                key={post.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#101B2D] text-xs font-bold text-white">
                        {post.author_initials}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-[#101B2D]">{post.author_name}</p>
                        <p className="text-xs text-slate-500">
                          {post.author_role} · Ward {post.ward_number} {post.ward_name} ·{' '}
                          {post.created_at}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleReportPost(post.id)}
                      className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                      title="Report inappropriate content"
                      aria-label="Report post"
                    >
                      <Flag className="h-4 w-4" />
                    </button>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-bold text-[#101B2D]">
                    {post.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {post.description}
                  </p>

                  {post.hashtags.length > 0 && (
                    <p className="mt-2 text-xs font-medium text-[#116B45]">
                      {post.hashtags.join(' · ')}
                    </p>
                  )}

                  {post.image_url && (
                    <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-100 aspect-[4/3]">
                      <img
                        src={post.image_url}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  )}
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post.id)}
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                          post.liked_by_me
                            ? 'text-[#116B45]'
                            : 'text-slate-600 hover:text-[#101B2D]'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${post.liked_by_me ? 'fill-[#16A36A] text-[#16A36A]' : ''}`}
                        />
                        <span className="tabular-nums">{post.likes_count} Likes</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedComments((prev) => ({ ...prev, [post.id]: !showComments }))
                        }
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#101B2D]"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span className="tabular-nums">{post.comments.length} Comments</span>
                      </button>
                    </div>
                  </div>

                  {showComments && (
                    <div className="mt-3 space-y-2.5 border-t border-slate-100 pt-3">
                      {post.comments.map((cm) => (
                        <div key={cm.id} className="rounded-lg bg-[#F5F8F6] px-3 py-2 text-xs">
                          <p className="font-semibold text-[#101B2D]">
                            {cm.author_name}{' '}
                            <span className="font-normal text-slate-500">· {cm.created_at}</span>
                          </p>
                          <p className="mt-0.5 text-slate-700">{cm.content}</p>
                        </div>
                      ))}

                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) =>
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          placeholder={
                            user ? 'Write a comment...' : 'Sign in to join the discussion...'
                          }
                          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-[#16A36A] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddComment(post.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#116B45] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0d5436]"
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>Post</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
