import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, ensureAnonymousAuth } from '../firebase';
import {
  Bookmark,
  BookOpen,
  CornerUpLeft,
  Flag,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Pencil,
  Quote,
  Repeat2,
  Send,
  Share2,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { arSA as ar } from 'date-fns/locale';
import { User } from '../types';
import {
  FEED_PAGE_SIZE,
  MAX_COMMENT_LENGTH,
  MAX_POST_LENGTH,
  SahabaComment,
  SahabaFeedItem,
  SahabaLinkPreview,
  SahabaPost,
  SahabaProfile,
  SahabaReplyTarget,
  SahabaReportReason,
  addComment,
  createPost,
  currentUid,
  deleteComment,
  deletePost,
  displayNameFor,
  editPost,
  ensureProfile,
  fetchFollowingIds,
  fetchLinkPreview,
  firstLinkIn,
  hostOf,
  loadComments,
  loadFollowingFeed,
  loadLatestFeed,
  loadMyPosts,
  loadPostsByIds,
  loadProfile,
  loadSavedIds,
  loadTadabburFeed,
  reportContent,
  toggleFollow,
  toggleCommentLike,
  toggleLike,
  toggleRepost,
  toggleSaved,
} from '../utils/sahaba';

type SahabaTab = 'new' | 'following' | 'tadabbur' | 'mine' | 'saved';

const TABS: { id: SahabaTab; label: string }[] = [
  { id: 'new', label: 'الجديد' },
  { id: 'following', label: 'أتابعهم' },
  { id: 'tadabbur', label: 'تدبرات' },
  { id: 'mine', label: 'بوستاتي' },
  { id: 'saved', label: 'محفوظاتي' },
];

const REPORT_REASONS: { id: SahabaReportReason; label: string }[] = [
  { id: 'spam', label: 'سبام أو إعلانات' },
  { id: 'abuse', label: 'إساءة أو ألفاظ غير لائقة' },
  { id: 'harassment', label: 'تحرش أو تنمر' },
  { id: 'misinfo', label: 'معلومة دينية غلط' },
  { id: 'other', label: 'حاجة تانية' },
];

function timeAgo(date: Date | null): string {
  if (!date) return 'الآن';
  try {
    return formatDistanceToNow(date, { addSuffix: true, locale: ar });
  } catch {
    return '';
  }
}

interface SahabaPageProps {
  user: User | null;
}

/** الشيتات بتترسم على body مباشرة، عشان تخرج من أي stacking context جوه الصفحة. */
const SheetPortal: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  createPortal(children, document.body);

const SahabaPage: React.FC<SahabaPageProps> = ({ user }) => {
  const [uid, setUid] = useState<string | null>(() => currentUid());
  const [authError, setAuthError] = useState<string | null>(null);
  const [authAttempt, setAuthAttempt] = useState(0);

  useEffect(() => {
    return onAuthStateChanged(auth, (nextUser) => setUid(nextUser?.uid ?? null));
  }, []);

  // دخول صامت لصحبة: مفيش أي نافذة، بنجهز هوية الجهاز وبنفتح على طول.
  useEffect(() => {
    let cancelled = false;
    if (currentUid()) {
      setAuthError(null);
      return () => {
        cancelled = true;
      };
    }
    setAuthError(null);
    void ensureAnonymousAuth()
      .then(() => undefined)
      .catch(() => {
        if (!cancelled) setAuthError('مش عارفين نجهّز صحبة دلوقتي. جرّب تاني.');
      });
    return () => {
      cancelled = true;
    };
  }, [authAttempt]);
  const myName = useMemo(() => displayNameFor(user?.name, user?.email), [user?.name, user?.email]);

  const [tab, setTab] = useState<SahabaTab>('new');
  const [items, setItems] = useState<SahabaFeedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [detailPost, setDetailPost] = useState<SahabaPost | null>(null);
  const [profileTarget, setProfileTarget] = useState<{ uid: string; name: string } | null>(null);
  const [reportTarget, setReportTarget] = useState<{ type: 'post' | 'comment'; id: string } | null>(null);
  const [savedIds, setSavedIds] = useState<string[]>(() => loadSavedIds());
  const [followingIds, setFollowingIds] = useState<string[]>([]);
  const [online, setOnline] = useState<boolean>(typeof navigator === 'undefined' ? true : navigator.onLine);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const load = useCallback(
    async (target: SahabaTab) => {
      if (!uid) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        await ensureProfile(uid, myName);
        const [feed, following] = await Promise.all([
          target === 'new'
            ? loadLatestFeed(uid)
            : target === 'following'
              ? loadFollowingFeed(uid)
              : target === 'tadabbur'
                ? loadTadabburFeed(uid)
                : target === 'mine'
                  ? loadMyPosts(uid)
                  : loadPostsByIds(uid, loadSavedIds()),
          fetchFollowingIds(uid),
        ]);
        setItems(feed);
        setFollowingIds(following);
      } catch (err) {
        setError(
          err instanceof Error && err.message
            ? `مش عارفين نحمّل صحبة دلوقتي (${err.message})`
            : 'مش عارفين نحمّل صحبة دلوقتي'
        );
      } finally {
        setLoading(false);
      }
    },
    [uid, myName]
  );

  useEffect(() => {
    void load(tab);
  }, [load, tab]);

  const patchItem = (
    postId: string,
    patch: Partial<SahabaFeedItem['post']> &
      Partial<Pick<SahabaFeedItem, 'liked' | 'reposted' | 'commentCount'>>
  ) => {
    setItems((prev) =>
      prev.map((item) =>
        item.post.id === postId
          ? {
              ...item,
              liked: patch.liked ?? item.liked,
              reposted: patch.reposted ?? item.reposted,
              commentCount: patch.commentCount ?? item.commentCount,
              post: {
                ...item.post,
                likeCount: patch.likeCount ?? item.post.likeCount,
                repostCount: patch.repostCount ?? item.post.repostCount,
              },
            }
          : item
      )
    );
  };

  const handleLike = async (item: SahabaFeedItem) => {
    const nextLiked = !item.liked;
    patchItem(item.post.id, {
      liked: nextLiked,
      likeCount: Math.max(0, item.post.likeCount + (nextLiked ? 1 : -1)),
    });
    try {
      await toggleLike(item.post, item.liked, myName);
    } catch {
      patchItem(item.post.id, { liked: item.liked, likeCount: item.post.likeCount });
    }
  };

  const handleRepost = async (item: SahabaFeedItem) => {
    const nextReposted = !item.reposted;
    patchItem(item.post.id, {
      reposted: nextReposted,
      repostCount: Math.max(0, item.post.repostCount + (nextReposted ? 1 : -1)),
    });
    try {
      await toggleRepost(item.post, item.reposted, myName);
    } catch {
      patchItem(item.post.id, { reposted: item.reposted, repostCount: item.post.repostCount });
    }
  };

  const handleSaved = (postId: string) => {
    const next = toggleSaved(postId);
    setSavedIds(next);
    if (tab === 'saved') {
      setItems((prev) => prev.filter((item) => next.includes(item.post.id)));
    }
  };

  const handleDelete = async (post: SahabaPost) => {
    if (!window.confirm('تحذف البوست؟ مفيش رجوع بعد كده.')) return;
    const before = items;
    setItems((prev) => prev.filter((item) => item.post.id !== post.id));
    setDetailPost(null);
    try {
      await deletePost(post.id);
    } catch {
      setItems(before);
      setError('مش عارفين نحذف البوست، جرّب تاني');
    }
  };

  const handleEdit = async (post: SahabaPost, body: string) => {
    await editPost(post, body);
    const patch = { body: body.trim(), updatedAt: new Date() };
    patchItem(post.id, patch);
    setDetailPost((prev) => (prev && prev.id === post.id ? { ...prev, ...patch } : prev));
  };

  const handleFollow = async (targetUid: string) => {
    const isFollowing = followingIds.includes(targetUid);
    setFollowingIds((prev) =>
      isFollowing ? prev.filter((id) => id !== targetUid) : [...prev, targetUid]
    );
    try {
      await toggleFollow(targetUid, isFollowing);
    } catch {
      setFollowingIds((prev) =>
        isFollowing ? [...prev, targetUid] : prev.filter((id) => id !== targetUid)
      );
    }
  };

  const handlePublished = async () => {
    setComposerOpen(false);
    setTab('new');
    await load('new');
  };

  if (!uid) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-3">
        <Users className="w-8 h-8 text-emerald-600 mx-auto" />
        <p className="header-font font-black text-slate-800">صحبة بتجهّز…</p>
        {authError ? (
          <>
            <p className="text-[11px] font-bold text-rose-600">{authError}</p>
            <button
              type="button"
              onClick={() => setAuthAttempt((prev) => prev + 1)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full text-xs font-black header-font text-white bg-emerald-600 hover:bg-emerald-700"
            >
              جرّب تاني
            </button>
          </>
        ) : (
          <p className="text-xs text-slate-500 inline-flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            ثانية واحدة وبتفتح.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="bg-gradient-to-l from-emerald-700 to-teal-700 rounded-2xl p-4 text-white shadow-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="header-font font-black text-lg flex items-center gap-2">
              <Users className="w-5 h-5" /> صحبة
            </h2>
            <p className="text-[11px] text-emerald-50/90 mt-1">
              فايدة، تدبر، وخاطرة. شارك اللي انت فيه مع إخواتك.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setComposerOpen((prev) => !prev)}
            className="shrink-0 inline-flex items-center gap-1.5 bg-white/15 hover:bg-white/25 border border-white/25 rounded-full px-3 py-2 text-xs font-black header-font transition-colors"
          >
            <Plus className="w-4 h-4" /> اكتب بوست
          </button>
        </div>
      </div>

      {composerOpen && (
        <Composer
          myName={myName}
          onCancel={() => setComposerOpen(false)}
          onPublished={handlePublished}
        />
      )}

      <div className="flex gap-1 overflow-x-auto no-scrollbar">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            onClick={() => setTab(entry.id)}
            className={`shrink-0 px-3 py-2 rounded-full text-xs font-black header-font transition-colors ${
              tab === entry.id
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-slate-500 border border-slate-200'
            }`}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {!online && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-3 py-2 text-[11px] font-bold">
          انت أوفلاين دلوقتي، صحبة محتاجة نت. أول ما ترجع هيتحمّل تاني.
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-3 py-2 text-[11px] font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => void load(tab)} className="underline shrink-0">
            جرّب تاني
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((key) => (
            <div key={key} className="bg-white rounded-2xl border border-slate-200 p-4 animate-pulse">
              <div className="h-3 w-24 bg-slate-200 rounded mb-3" />
              <div className="h-3 w-full bg-slate-100 rounded mb-2" />
              <div className="h-3 w-2/3 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-2">
          <Sparkles className="w-7 h-7 text-emerald-500 mx-auto" />
          <p className="header-font font-black text-slate-800 text-sm">
            {tab === 'following'
              ? 'مش بتتابع حد لسه'
              : tab === 'mine'
                ? 'لسه مفيش بوستات ليك'
                : tab === 'saved'
                  ? 'مفيش محفوظات'
                  : 'لسه مفيش بوستات هنا'}
          </p>
          <p className="text-[11px] text-slate-500">
            {tab === 'following'
              ? 'افتح «الجديد» وادخل على أي اسم واضغط متابعة.'
              : 'ابدأ انت واكتب أول بوست.'}
          </p>
          {tab !== 'new' && (
            <button
              type="button"
              onClick={() => setTab('new')}
              className="text-[11px] font-black text-emerald-700 underline"
            >
              روح للجديد
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <PostCard
              key={`${item.post.id}-${item.repostedBy ?? ''}`}
              item={item}
              isMine={item.post.authorId === uid}
              saved={savedIds.includes(item.post.id)}
              onLike={() => void handleLike(item)}
              onRepost={() => void handleRepost(item)}
              onSave={() => handleSaved(item.post.id)}
              onOpen={() => setDetailPost(item.post)}
              onQuote={() => setComposerOpen(true)}
              onReport={() => setReportTarget({ type: 'post', id: item.post.id })}
              onDelete={() => void handleDelete(item.post)}
              onEdit={(body) => handleEdit(item.post, body)}
              onOpenProfile={() =>
                setProfileTarget({ uid: item.post.authorId, name: item.post.authorName })
              }
            />
          ))}
        </div>
      )}

      {detailPost && (
        <PostDetail
          post={detailPost}
          myName={myName}
          isMine={detailPost.authorId === uid}
          onClose={() => setDetailPost(null)}
          onDelete={() => void handleDelete(detailPost)}
          onEdit={(body) => handleEdit(detailPost, body)}
          onCommentCountChange={(count) => patchItem(detailPost.id, { commentCount: count })}
          onOpenProfile={() =>
            setProfileTarget({ uid: detailPost.authorId, name: detailPost.authorName })
          }
        />
      )}

      {profileTarget && (
        <ProfileSheet
          target={profileTarget}
          isFollowing={followingIds.includes(profileTarget.uid)}
          isMe={profileTarget.uid === uid}
          onToggleFollow={() => void handleFollow(profileTarget.uid)}
          onClose={() => setProfileTarget(null)}
        />
      )}

      {reportTarget && (
        <ReportSheet
          target={reportTarget}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* المحرر                                                              */
/* ------------------------------------------------------------------ */

const Composer: React.FC<{
  myName: string;
  onCancel: () => void;
  onPublished: () => Promise<void> | void;
}> = ({ myName, onCancel, onPublished }) => {
  const [body, setBody] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const link = firstLinkIn(body);
  const [preview, setPreview] = useState<SahabaLinkPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    if (!link) {
      setPreview(null);
      setPreviewLoading(false);
      return;
    }
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      void fetchLinkPreview(link).then((result) => {
        if (cancelled) return;
        setPreview(result);
        setPreviewLoading(false);
      });
    }, 500);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      setPreviewLoading(false);
    };
  }, [link]);

  const publish = async () => {
    if (sending) return;
    setSending(true);
    setMessage(null);
    try {
      await createPost({
        authorName: myName,
        body,
        status: isPrivate ? 'private' : 'active',
        linkPreview: preview,
      });
      setBody('');
      setPreview(null);
      await onPublished();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'مش عارفين ننشر، جرّب تاني');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="اكتب فايدة، خاطرة، أو تدبر… واللينك بيتحول لوحده."
        rows={4}
        maxLength={MAX_POST_LENGTH}
        className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
      />

      {link && (
        <div className="rounded-xl border border-slate-200 bg-slate-50 overflow-hidden">
          {preview?.imageUrl && (
            <img
              src={preview.imageUrl}
              alt=""
              loading="lazy"
              className="w-full h-36 object-cover bg-slate-100"
              onError={(event) => {
                (event.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
          <div className="px-3 py-2 space-y-1">
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span dir="ltr" className="text-[10px] font-bold text-slate-500 truncate">
                {preview?.domain ?? hostOf(link)}
              </span>
              {previewLoading && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
            </div>
            {preview?.title && (
              <p dir="auto" className="text-xs font-black text-slate-800 leading-snug line-clamp-2">{preview.title}</p>
            )}
            {preview?.description && (
              <p dir="auto" className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">{preview.description}</p>
            )}
          </div>
        </div>
      )}

      {message && <p className="text-[11px] font-bold text-rose-600">{message}</p>}

      <div className="flex items-center justify-between gap-2">
        <label className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
          <input
            type="checkbox"
            checked={isPrivate}
            onChange={(event) => setIsPrivate(event.target.checked)}
            className="accent-emerald-600"
          />
          خاص بيا بس
        </label>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-400">{body.length}/{MAX_POST_LENGTH}</span>
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-2 rounded-full text-xs font-black text-slate-500 hover:bg-slate-100"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={() => void publish()}
            disabled={sending || body.trim().length === 0}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-black header-font text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            انشر
          </button>
        </div>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* كارت البوست                                                         */
/* ------------------------------------------------------------------ */

const wasEdited = (post: SahabaPost): boolean =>
  !!post.createdAt && !!post.updatedAt && post.updatedAt.getTime() - post.createdAt.getTime() > 60000;

const PostCard: React.FC<{
  item: SahabaFeedItem;
  isMine: boolean;
  saved: boolean;
  onLike: () => void;
  onRepost: () => void;
  onSave: () => void;
  onOpen: () => void;
  onQuote: () => void;
  onReport: () => void;
  onDelete: () => void;
  onEdit: (body: string) => Promise<void>;
  onOpenProfile: () => void;
}> = ({ item, isMine, saved, onLike, onRepost, onSave, onOpen, onQuote, onReport, onDelete, onEdit, onOpenProfile }) => {
  const { post } = item;
  const [expanded, setExpanded] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const long = post.body.length > 380;

  const startEdit = () => {
    setMenuOpen(false);
    setDraft(post.body);
    setEditError(null);
    setEditing(true);
  };
  const cancelEdit = () => {
    setEditing(false);
    setEditError(null);
  };
  const saveEdit = async () => {
    if (savingEdit) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await onEdit(draft);
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'مش عارفين نعدّل البوست');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <article className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
      {item.repostedBy && (
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 mb-2">
          <Repeat2 className="w-3.5 h-3.5" />
          <span>{item.repostedBy} أعاد نشرها</span>
        </div>
      )}

      <header className="flex items-start justify-between gap-2">
        <button type="button" onClick={onOpenProfile} className="flex items-center gap-2 text-right">
          <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black header-font">
            {post.authorName.slice(0, 1)}
          </span>
          <span>
            <span className="block text-xs font-black header-font text-slate-800">{post.authorName}</span>
            <span className="block text-[10px] text-slate-400">
              {timeAgo(post.createdAt)}
              {wasEdited(post) ? ` · تم التعديل ${timeAgo(post.updatedAt)}` : ''}
              {post.kind !== 'post' ? ` · ${post.kind === 'tadabbur' ? 'تدبر' : 'ذكر'}` : ''}
            </span>
          </span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="خيارات"
            className="p-1.5 rounded-full text-slate-400 hover:bg-slate-100"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {menuOpen && (
            <div className="absolute left-0 top-8 z-20 w-36 rounded-xl border border-slate-200 bg-white shadow-lg overflow-hidden">
              {!isMine && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onReport();
                  }}
                  className="w-full text-right px-3 py-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Flag className="w-3.5 h-3.5" /> إبلاغ
                </button>
              )}
              {isMine && (
                <button
                  type="button"
                  onClick={startEdit}
                  className="w-full text-right px-3 py-2 text-[11px] font-bold text-slate-600 hover:bg-slate-50 flex items-center gap-2"
                >
                  <Pencil className="w-3.5 h-3.5" /> تعديل
                </button>
              )}
              {isMine && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onDelete();
                  }}
                  className="w-full text-right px-3 py-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
              )}
            </div>
          )}
        </div>
      </header>

      {post.quote && (
        <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <p className="text-[10px] font-black text-slate-500 mb-1 flex items-center gap-1">
            <Quote className="w-3 h-3" /> اقتباس من {post.quote.authorName}
          </p>
          <p className="text-[11px] text-slate-600 leading-relaxed whitespace-pre-wrap line-clamp-3">
            {post.quote.body}
          </p>
        </div>
      )}

      {editing ? (
        <div className="mt-2">
          <textarea
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={4}
            maxLength={MAX_POST_LENGTH}
            className="w-full rounded-xl border border-emerald-300 bg-white p-3 text-sm text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-200"
          />
          <div className="mt-1 flex items-center gap-2">
            <button
              type="button"
              onClick={() => void saveEdit()}
              disabled={savingEdit}
              className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-black disabled:opacity-60"
            >
              {savingEdit ? 'بيتحفظ…' : 'حفظ'}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="px-3 py-1.5 rounded-full border border-slate-200 text-[11px] font-black text-slate-500"
            >
              إلغاء
            </button>
            <span className="text-[10px] text-slate-400">{draft.trim().length}/{MAX_POST_LENGTH}</span>
            {editError && <span className="text-[10px] font-bold text-rose-600">{editError}</span>}
          </div>
        </div>
      ) : (
        <p
          className={`mt-2 text-sm text-slate-800 leading-relaxed whitespace-pre-wrap ${
            long && !expanded ? 'line-clamp-6' : ''
          }`}
        >
          {post.body}
        </p>
      )}
      {long && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="mt-1 text-[11px] font-black text-emerald-700"
        >
          {expanded ? 'أقل' : 'عرض المزيد'}
        </button>
      )}

      {post.source && (
        <div className="mt-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
          <p className="text-[10px] font-black text-emerald-800 mb-1">{post.source.title}</p>
          <p className="text-[11px] text-emerald-900/80 leading-relaxed line-clamp-4 quran-font">
            {post.source.text}
          </p>
        </div>
      )}

      {post.linkUrl && (
        <a
          href={post.linkUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="mt-2 block rounded-xl border border-slate-200 bg-slate-50 overflow-hidden hover:border-emerald-300"
        >
          {post.linkPreview?.imageUrl && (
            <img
              src={post.linkPreview.imageUrl}
              alt=""
              loading="lazy"
              className="w-full h-36 object-cover bg-slate-100"
              onError={(event) => {
                (event.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          )}
          <div className="px-3 py-2 space-y-1">
            <div className="flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span dir="ltr" className="text-[10px] font-bold text-slate-500 truncate">
                {post.linkPreview?.domain ?? hostOf(post.linkUrl)}
              </span>
            </div>
            {post.linkPreview?.title && (
              <p dir="auto" className="text-xs font-black text-slate-800 leading-snug line-clamp-2">
                {post.linkPreview.title}
              </p>
            )}
            {post.linkPreview?.description && (
              <p dir="auto" className="text-[11px] text-slate-600 leading-relaxed line-clamp-2">
                {post.linkPreview.description}
              </p>
            )}
          </div>
        </a>
      )}

      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
        <div className="flex items-center gap-1">
          <ActionButton
            active={item.liked}
            activeClass="text-rose-600"
            label={String(post.likeCount)}
            aria-label="إعجاب"
            onClick={onLike}
          >
            <Heart className={`w-4 h-4 ${item.liked ? 'fill-current' : ''}`} />
          </ActionButton>
          <ActionButton label={String(item.commentCount)} aria-label="التعليقات" onClick={onOpen}>
            <MessageCircle className="w-4 h-4" />
          </ActionButton>
          <ActionButton
            active={item.reposted}
            activeClass="text-emerald-700"
            label={String(post.repostCount)}
            aria-label="ريبوست"
            onClick={onRepost}
          >
            <Repeat2 className="w-4 h-4" />
          </ActionButton>
          <ActionButton label="" aria-label="اقتباس" onClick={onQuote}>
            <Quote className="w-4 h-4" />
          </ActionButton>
        </div>
        <div className="flex items-center gap-1">
          <ActionButton active={saved} activeClass="text-amber-600" label="" aria-label="حفظ" onClick={onSave}>
            <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
          </ActionButton>
          <ActionButton
            label=""
            aria-label="مشاركة"
            onClick={() => {
              const text = `${post.authorName} في صحبة:\n\n${post.body}`;
              if (navigator.share) {
                void navigator.share({ title: 'صحبة', text }).catch(() => undefined);
              } else if (navigator.clipboard) {
                void navigator.clipboard.writeText(text);
              }
            }}
          >
            <Share2 className="w-4 h-4" />
          </ActionButton>
        </div>
      </div>
    </article>
  );
};

const ActionButton: React.FC<{
  children: React.ReactNode;
  label: string;
  active?: boolean;
  activeClass?: string;
  'aria-label': string;
  onClick: () => void;
}> = ({ children, label, active, activeClass, onClick, ...rest }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={rest['aria-label']}
    className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-full text-[11px] font-black transition-colors hover:bg-slate-100 ${
      active ? activeClass ?? 'text-emerald-700' : 'text-slate-400'
    }`}
  >
    {children}
    {label ? <span>{label}</span> : null}
  </button>
);

/* ------------------------------------------------------------------ */
/* صف الكومنت                                                        */
/* ------------------------------------------------------------------ */

const CommentRow: React.FC<{
  comment: SahabaComment;
  isReply?: boolean;
  onLike: () => void;
  onReply: () => void;
  canDelete?: boolean;
  onDelete?: () => void;
}> = ({ comment, isReply, onLike, onReply, canDelete, onDelete }) => (
  <div className={`rounded-xl bg-slate-50 border border-slate-100 p-2.5 ${isReply ? 'mr-5 bg-white' : ''}`}>
    <p className="text-[10px] font-black text-slate-700">
      {comment.authorName}
      {comment.replyToName ? (
        <span className="font-bold text-emerald-700"> · ردًا على {comment.replyToName}</span>
      ) : null}
      <span className="font-normal text-slate-400"> · {timeAgo(comment.createdAt)}</span>
    </p>
    <p className="text-[11px] text-slate-700 leading-relaxed whitespace-pre-wrap mt-0.5">{comment.body}</p>
    <div className="mt-1 flex items-center gap-1">
      <button
        type="button"
        onClick={onLike}
        aria-label="إعجاب بالتعليق"
        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black transition-colors hover:bg-slate-200/60 ${
          comment.liked ? 'text-rose-600' : 'text-slate-400'
        }`}
      >
        <Heart className={`w-3.5 h-3.5 ${comment.liked ? 'fill-current' : ''}`} />
        <span>{comment.likeCount > 0 ? String(comment.likeCount) : 'لايك'}</span>
      </button>
      <button
        type="button"
        onClick={onReply}
        className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black text-slate-400 transition-colors hover:bg-slate-200/60"
      >
        <CornerUpLeft className="w-3.5 h-3.5" /> رد
      </button>
      {canDelete && onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          aria-label="حذف التعليق"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-black text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
        >
          <Trash2 className="w-3.5 h-3.5" /> حذف
        </button>
      ) : null}
    </div>
  </div>
);

/* ------------------------------------------------------------------ */
/* تفاصيل البوست والتعليقات                                            */
/* ------------------------------------------------------------------ */

const PostDetail: React.FC<{
  post: SahabaPost;
  myName: string;
  isMine: boolean;
  onClose: () => void;
  onDelete: () => void;
  onEdit: (body: string) => Promise<void>;
  onOpenProfile: () => void;
  onCommentCountChange: (count: number) => void;
}> = ({ post, myName, isMine, onClose, onDelete, onEdit, onOpenProfile, onCommentCountChange }) => {
  const [comments, setComments] = useState<SahabaComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<SahabaReplyTarget | null>(null);
  const [likeBusy, setLikeBusy] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState<string | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const countRef = useRef(onCommentCountChange);
  countRef.current = onCommentCountChange;
  const myUid = currentUid();

  const saveEdit = async () => {
    if (savingEdit) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await onEdit(draft);
      setEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'مش عارفين نعدّل البوست');
    } finally {
      setSavingEdit(false);
    }
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    loadComments(post.id)
      .then((list) => {
        if (!active) return;
        setComments(list);
        countRef.current(list.length);
      })
      .catch(() => {
        if (active) setError('مش عارفين نحمّل التعليقات');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [post.id]);

  const send = async () => {
    if (sending || !body.trim()) return;
    setSending(true);
    setError(null);
    try {
      await addComment(post, myName, body, replyTo);
      setBody('');
      setReplyTo(null);
      const list = await loadComments(post.id);
      setComments(list);
      countRef.current(list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'مش عارفين نبعت التعليق');
    } finally {
      setSending(false);
    }
  };

  const likeComment = async (comment: SahabaComment) => {
    if (likeBusy) return;
    setLikeBusy(comment.id);
    const before = comments;
    setComments((prev) =>
      prev.map((row) =>
        row.id === comment.id
          ? {
              ...row,
              liked: !row.liked,
              likeCount: Math.max(0, row.likeCount + (row.liked ? -1 : 1)),
            }
          : row
      )
    );
    try {
      await toggleCommentLike(post, comment, myName);
    } catch {
      setComments(before);
      setError('مش عارفين نسجّل اللايك، جرّب تاني');
    } finally {
      setLikeBusy(null);
    }
  };

  // حذف التعليق: صاحبه بس، والكومنت الأصلي بياخد ردوده معاه.
  const deleteCommentRow = async (comment: SahabaComment) => {
    if (deletingComment) return;
    const question = comment.parentId
      ? 'تحذف الرد؟'
      : 'تحذف التعليق؟ هيمسح معاه كل الردود عليه.';
    if (!window.confirm(`${question} مفيش رجوع بعد كده.`)) return;
    setDeletingComment(comment.id);
    setError(null);
    const before = comments;
    const gone = new Set([comment.id]);
    if (!comment.parentId) {
      comments.forEach((row) => {
        if (row.parentId === comment.id) gone.add(row.id);
      });
    }
    const next = comments.filter((row) => !gone.has(row.id));
    setComments(next);
    countRef.current(next.length);
    try {
      await deleteComment(post.id, comment);
    } catch {
      setComments(before);
      countRef.current(before.length);
      setError('مش عارفين نحذف التعليق، جرّب تاني');
    } finally {
      setDeletingComment(null);
    }
  };

  const startReply = (parent: SahabaComment, target?: SahabaComment) => {
    setReplyTo({
      parentId: parent.id,
      parentAuthorId: parent.authorId,
      parentAuthorName: (target ?? parent).authorName,
    });
    inputRef.current?.focus();
  };

  // الردود مستوى واحد: كل رد بيظهر تحت الكومنت الأصلي اللي بيرد عليه.
  const roots = comments.filter((comment) => !comment.parentId);
  const rootIds = new Set(roots.map((comment) => comment.id));
  const repliesByParent = new Map<string, SahabaComment[]>();
  comments.forEach((comment) => {
    if (!comment.parentId) return;
    const bucket = repliesByParent.get(comment.parentId) ?? [];
    bucket.push(comment);
    repliesByParent.set(comment.parentId, bucket);
  });
  // رد كومنته الأصلي مش موجود (اتشال مثلًا) بيظهر لوحده عشان ما يختفيش.
  const orphans = comments.filter((comment) => comment.parentId && !rootIds.has(comment.parentId));

  return (
    <SheetPortal>
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl h-[90dvh] sm:h-auto sm:max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-slate-100">
          <p className="header-font font-black text-sm text-slate-800">البوست والتعليقات</p>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-1.5 rounded-full hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3">
          <button type="button" onClick={onOpenProfile} className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-black header-font">
              {post.authorName.slice(0, 1)}
            </span>
            <span className="text-xs font-black header-font text-slate-800">{post.authorName}</span>
            <span className="text-[10px] text-slate-400">{timeAgo(post.createdAt)}</span>
          </button>

          {editing ? (
            <div>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                rows={5}
                maxLength={MAX_POST_LENGTH}
                className="w-full rounded-xl border border-emerald-300 bg-white p-3 text-sm text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-200"
              />
              <div className="mt-1 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void saveEdit()}
                  disabled={savingEdit}
                  className="px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[11px] font-black disabled:opacity-60"
                >
                  {savingEdit ? 'بيتحفظ…' : 'حفظ'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(post.body);
                    setEditError(null);
                  }}
                  className="px-3 py-1.5 rounded-full border border-slate-200 text-[11px] font-black text-slate-500"
                >
                  إلغاء
                </button>
                <span className="text-[10px] text-slate-400">{draft.trim().length}/{MAX_POST_LENGTH}</span>
                {editError && <span className="text-[10px] font-bold text-rose-600">{editError}</span>}
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{post.body}</p>
          )}
          {wasEdited(post) && !editing && (
            <p className="text-[10px] text-slate-400">تم التعديل {timeAgo(post.updatedAt)}</p>
          )}

          {post.source && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-[10px] font-black text-emerald-800 mb-1">{post.source.title}</p>
              <p className="text-[11px] text-emerald-900/80 leading-relaxed quran-font">{post.source.text}</p>
            </div>
          )}

          {isMine && (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setDraft(post.body);
                  setEditError(null);
                  setEditing(true);
                }}
                className="text-[11px] font-black text-slate-600 inline-flex items-center gap-1"
              >
                <Pencil className="w-3.5 h-3.5" /> تعديل البوست
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="text-[11px] font-black text-rose-600 inline-flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> حذف البوست
              </button>
            </div>
          )}

          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-black text-slate-500 mb-2">
              {loading ? 'بيتحمّل…' : `${comments.length} تعليق`}
            </p>

            {!loading && comments.length === 0 && (
              <p className="text-[11px] text-slate-400 mb-2">لسه مفيش تعليقات، كن أول واحد.</p>
            )}

            <div className="space-y-2">
              {roots.map((comment) => (
                <div key={comment.id} className="space-y-2">
                  <CommentRow
                    comment={comment}
                    onLike={() => void likeComment(comment)}
                    onReply={() => startReply(comment)}
                    canDelete={comment.authorId === myUid}
                    onDelete={() => void deleteCommentRow(comment)}
                  />
                  {(repliesByParent.get(comment.id) ?? []).map((reply) => (
                    <CommentRow
                      key={reply.id}
                      comment={reply}
                      isReply
                      onLike={() => void likeComment(reply)}
                      onReply={() => startReply(comment, reply)}
                      canDelete={reply.authorId === myUid}
                      onDelete={() => void deleteCommentRow(reply)}
                    />
                  ))}
                </div>
              ))}
              {orphans.map((comment) => (
                <CommentRow
                  key={comment.id}
                  comment={comment}
                  onLike={() => void likeComment(comment)}
                  onReply={() => startReply(comment)}
                  canDelete={comment.authorId === myUid}
                  onDelete={() => void deleteCommentRow(comment)}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] border-t border-slate-100">
          {error && <p className="text-[10px] font-bold text-rose-600 mb-1">{error}</p>}
          {replyTo && (
            <div className="mb-1 flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-100 px-2 py-1">
              <span className="text-[10px] font-black text-emerald-800">
                بترد على {replyTo.parentAuthorName}
              </span>
              <button
                type="button"
                onClick={() => setReplyTo(null)}
                aria-label="إلغاء الرد"
                className="p-0.5 rounded-full text-emerald-700 hover:bg-emerald-100"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <textarea
              ref={inputRef}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder={replyTo ? `رد على ${replyTo.parentAuthorName}…` : 'اكتب تعليق…'}
              rows={1}
              maxLength={MAX_COMMENT_LENGTH}
              className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={sending || !body.trim()}
              aria-label="إرسال التعليق"
              className="p-2.5 rounded-full bg-emerald-600 text-white disabled:opacity-40"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>
    </SheetPortal>
  );
};

/* ------------------------------------------------------------------ */
/* البروفايل                                                           */
/* ------------------------------------------------------------------ */

const ProfileSheet: React.FC<{
  target: { uid: string; name: string };
  isFollowing: boolean;
  isMe: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
}> = ({ target, isFollowing, isMe, onToggleFollow, onClose }) => {
  const [profile, setProfile] = useState<SahabaProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    loadProfile(target.uid)
      .then((result) => {
        if (active) setProfile(result);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [target.uid]);

  return (
    <SheetPortal>
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3">
        <div className="flex items-start justify-between">
          <span className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-lg font-black header-font">
            {(profile?.displayName ?? target.name).slice(0, 1)}
          </span>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-1.5 rounded-full hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        <div>
          <p className="header-font font-black text-base text-slate-800">
            {profile?.displayName ?? target.name}
          </p>
          <p className="text-[11px] text-slate-500">
            {loading ? 'بيتحمّل…' : `${profile?.followers ?? 0} متابع · ${profile?.following ?? 0} بيتابع`}
          </p>
        </div>

        {!isMe && (
          <button
            type="button"
            onClick={onToggleFollow}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-xs font-black header-font ${
              isFollowing
                ? 'bg-slate-100 text-slate-600'
                : 'bg-emerald-600 text-white hover:bg-emerald-700'
            }`}
          >
            {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            {isFollowing ? 'بتتابعه' : 'متابعة'}
          </button>
        )}
      </div>
    </div>
    </SheetPortal>
  );
};

/* ------------------------------------------------------------------ */
/* الإبلاغ                                                             */
/* ------------------------------------------------------------------ */

const ReportSheet: React.FC<{
  target: { type: 'post' | 'comment'; id: string };
  onClose: () => void;
}> = ({ target, onClose }) => {
  const [reason, setReason] = useState<SahabaReportReason>('spam');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [already, setAlready] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setSending(true);
    setError(null);
    try {
      const result = await reportContent({ targetType: target.type, targetId: target.id, reason, note });
      setAlready(result === 'already');
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'مش عارفين نبعت البلاغ');
    } finally {
      setSending(false);
    }
  };

  return (
    <SheetPortal>
    <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-3xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <p className="header-font font-black text-sm text-slate-800">إبلاغ</p>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="p-1.5 rounded-full hover:bg-slate-100">
            <X className="w-4 h-4 text-slate-500" />
          </button>
        </div>

        {done ? (
          <>
            <p className="text-xs text-slate-600">
              {already ? 'سبق أبلغت عن المحتوى ده، وهنراجعه.' : 'وصلنا البلاغ، شكرًا لك. هنراجعه.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-full bg-emerald-600 text-white py-2.5 text-xs font-black"
            >
              تمام
            </button>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              {REPORT_REASONS.map((entry) => (
                <label
                  key={entry.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] font-bold cursor-pointer ${
                    reason === entry.id ? 'border-emerald-400 bg-emerald-50 text-emerald-800' : 'border-slate-200 text-slate-600'
                  }`}
                >
                  <input
                    type="radio"
                    name="report-reason"
                    checked={reason === entry.id}
                    onChange={() => setReason(entry.id)}
                    className="accent-emerald-600"
                  />
                  {entry.label}
                </label>
              ))}
            </div>

            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="تفاصيل زيادة (اختياري)"
              rows={2}
              maxLength={500}
              className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 focus:outline-none"
            />

            {error && <p className="text-[10px] font-bold text-rose-600">{error}</p>}

            <button
              type="button"
              onClick={() => void submit()}
              disabled={sending}
              className="w-full rounded-full bg-rose-600 text-white py-2.5 text-xs font-black disabled:opacity-50"
            >
              {sending ? 'بيبعت…' : 'ابعت البلاغ'}
            </button>
          </>
        )}
      </div>
    </div>
    </SheetPortal>
  );
};

export default SahabaPage;
