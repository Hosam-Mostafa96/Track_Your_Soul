import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit as limitTo,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';

/**
 * مجتمع «صحبة» — طبقة البيانات.
 * كل القراءات والكتابات هنا، والقواعد في firestore.rules هي الحارس الأخير.
 */

const POSTS = 'sahabaPosts';
const PROFILES = 'sahabaProfiles';
const FOLLOWS = 'sahabaFollows';
const REPOSTS = 'sahabaReposts';
const REPORTS = 'sahabaReports';
const NOTIFICATIONS = 'sahabaNotifications';

export const FEED_PAGE_SIZE = 10;
export const NOTIFICATIONS_PAGE_SIZE = 40;
export const MAX_POST_LENGTH = 5000;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_NAME_LENGTH = 40;
export const COMMENTS_PAGE_SIZE = 50;
export const SAVED_POSTS_KEY = 'worship_sahaba_saved';

export type SahabaKind = 'post' | 'tadabbur' | 'dhikr';
export type SahabaStatus = 'active' | 'private' | 'hidden' | 'removed';
export type SahabaReportReason = 'spam' | 'abuse' | 'harassment' | 'misinfo' | 'other';
export type SahabaNotificationType =
  | 'like'
  | 'comment'
  | 'repost'
  | 'quote'
  | 'comment_like'
  | 'comment_reply';

export interface SahabaSource {
  kind: 'ayah' | 'dhikr';
  title: string;
  text: string;
  reference?: string;
}

export interface SahabaQuote {
  postId: string;
  authorName: string;
  body: string;
}

export interface SahabaPost {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  kind: SahabaKind;
  status: SahabaStatus;
  likeCount: number;
  repostCount: number;
  createdAt: Date | null;
  updatedAt: Date | null;
  linkUrl?: string;
  linkPreview?: SahabaLinkPreview;
  source?: SahabaSource;
  quote?: SahabaQuote;
  originalPostId?: string;
  originalAuthorId?: string;
}

export interface SahabaLinkPreview {
  title?: string;
  description?: string;
  siteName?: string;
  imageUrl?: string;
  domain?: string;
}

export interface SahabaComment {
  id: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: Date | null;
  likeCount: number;
  /** أنا عامل لايك على الكومنت ده ولا لأ. */
  liked: boolean;
  /** كومنت أصلي بيرد عليه الرد ده. الردود مستوى واحد بس. */
  parentId?: string;
  /** اسم اللي بيتقال عليه «ردًا على…». */
  replyToName?: string;
}

/** الرد بيتربط بكومنت أصلي، وبنتذكر صاحبه عشان التنبيه يوصله. */
export interface SahabaReplyTarget {
  parentId: string;
  parentAuthorId: string;
  parentAuthorName: string;
}

export interface SahabaNotification {
  id: string;
  type: SahabaNotificationType;
  actorId: string;
  actorName: string;
  postId: string;
  postExcerpt: string;
  commentText?: string;
  read: boolean;
  createdAt: Date | null;
}

/** جملة التنبيه زي ما بتظهر في القائمة. */
export const NOTIFICATION_LABEL: Record<SahabaNotificationType, string> = {
  like: 'عمل لايك على بوستك',
  comment: 'علّق على بوستك',
  repost: 'أعاد نشر بوستك',
  quote: 'اقتبس بوستك',
  comment_like: 'عمل لايك على تعليقك',
  comment_reply: 'رد على تعليقك',
};

export interface SahabaFeedItem {
  post: SahabaPost;
  liked: boolean;
  reposted: boolean;
  /** عدد التعليقات والردود النشطة — بيتحسب من السيرفر، مش عدّاد بنكتبه بإيدينا. */
  commentCount: number;
  /** الاسم اللي أعاد النشر، لو البوست ظاهر بسبب ريبوست في تاب «أتابعهم». */
  repostedBy?: string;
}

export interface SahabaProfile {
  uid: string;
  displayName: string;
  followers: number;
  following: number;
}

type DocData = Record<string, unknown>;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  const maybe = value as { toDate?: () => Date };
  return typeof maybe.toDate === 'function' ? maybe.toDate() : null;
}

function toPost(id: string, data: DocData): SahabaPost {
  return {
    id,
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'عضو في أوراد'),
    body: String(data.body ?? ''),
    kind: (data.kind as SahabaKind) ?? 'post',
    status: (data.status as SahabaStatus) ?? 'active',
    likeCount: Number(data.likeCount ?? 0),
    repostCount: Number(data.repostCount ?? 0),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
    linkUrl: typeof data.linkUrl === 'string' ? data.linkUrl : undefined,
    linkPreview: isLinkPreview(data.linkPreview) ? data.linkPreview : undefined,
    source: (data.source as SahabaSource | undefined) ?? undefined,
    quote: (data.quote as SahabaQuote | undefined) ?? undefined,
    originalPostId: typeof data.originalPostId === 'string' ? data.originalPostId : undefined,
    originalAuthorId: typeof data.originalAuthorId === 'string' ? data.originalAuthorId : undefined,
  };
}

function isLinkPreview(value: unknown): value is SahabaLinkPreview {
  if (!value || typeof value !== 'object') return false;
  const raw = value as Record<string, unknown>;
  const fields = ['title', 'description', 'siteName', 'imageUrl', 'domain'];
  return fields.every((key) => raw[key] === undefined || typeof raw[key] === 'string');
}

/** بنجيب معاينة اللينك من الـ endpoint بتاعنا، مش من المتصفح مباشرة. */
export async function fetchLinkPreview(url: string): Promise<SahabaLinkPreview | null> {
  try {
    const response = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`);
    if (!response.ok) return null;
    const data = (await response.json()) as SahabaLinkPreview;
    const preview: SahabaLinkPreview = {};
    if (typeof data.title === 'string' && data.title.trim()) preview.title = data.title.trim();
    if (typeof data.description === 'string' && data.description.trim()) preview.description = data.description.trim();
    if (typeof data.siteName === 'string' && data.siteName.trim()) preview.siteName = data.siteName.trim();
    if (typeof data.imageUrl === 'string' && /^https?:\/\//.test(data.imageUrl)) preview.imageUrl = data.imageUrl;
    if (typeof data.domain === 'string' && data.domain.trim()) preview.domain = data.domain.trim();
    if (!preview.title && !preview.description && !preview.imageUrl && !preview.domain) return null;
    return preview;
  } catch {
    return null;
  }
}

export function currentUid(): string | null {
  return auth.currentUser?.uid ?? null;
}

/** اسم العرض: الاسم اللي كتبه، وإلا أول جزء من الإيميل، وإلا اسم عام. */
export function displayNameFor(name?: string | null, email?: string | null): string {
  const trimmed = (name ?? '').trim();
  if (trimmed) return trimmed.slice(0, MAX_NAME_LENGTH);
  const prefix = (email ?? '').split('@')[0].trim();
  if (prefix) return prefix.slice(0, MAX_NAME_LENGTH);
  return 'عضو في أوراد';
}

/** أول لينك في النص، من غير علامات الترقيم اللي في آخره. */
export function firstLinkIn(text: string): string | null {
  const match = /\bhttps?:\/\/[^\s<>"'`]+/i.exec(text || '');
  if (!match) return null;
  const candidate = match[0].replace(/[.,;:!?»«"')…،؛؟\]]+$/, '');
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/** يضمن وجود ملف باسم العرض، ويحدّثه لو الاسم اتغير. */
export async function ensureProfile(uid: string, displayName: string): Promise<void> {
  const ref = doc(db, PROFILES, uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, {
      displayName,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  if (String(snap.data().displayName ?? '') !== displayName) {
    await updateDoc(ref, { displayName, updatedAt: serverTimestamp() });
  }
}

async function myStateFor(posts: SahabaPost[], uid: string) {
  const entries = await Promise.all(
    posts.map(async (post) => {
      const [like, repost] = await Promise.all([
        getDoc(doc(db, POSTS, post.id, 'likes', uid)),
        getDoc(doc(db, REPOSTS, `${uid}_${post.id}`)),
      ]);
      return [post.id, { liked: like.exists(), reposted: repost.exists() }] as const;
    })
  );
  return new Map(entries);
}

async function withMyState(posts: SahabaPost[], uid: string): Promise<SahabaFeedItem[]> {
  const [state, counts] = await Promise.all([myStateFor(posts, uid), commentCountsFor(posts)]);
  return posts.map((post) => ({
    post,
    liked: state.get(post.id)?.liked ?? false,
    reposted: state.get(post.id)?.reposted ?? false,
    commentCount: counts.get(post.id) ?? 0,
  }));
}

/**
 * عدد التعليقات النشطة لكل بوست.
 * بنحسبه من السيرفر (count aggregation) بدل ما نخزّن عدّاد في مستند البوست،
 * عشان محدش يقدر يزوّده بنفسه ولا يبقى فيه عدّاد بيضيع لما تعليق يتمسح.
 */
async function commentCountsFor(posts: SahabaPost[]): Promise<Map<string, number>> {
  const entries = await Promise.all(
    posts.map(async (post) => {
      try {
        const snap = await getCountFromServer(
          query(collection(db, POSTS, post.id, 'comments'), where('status', '==', 'active'))
        );
        return [post.id, snap.data().count] as const;
      } catch {
        return [post.id, 0] as const;
      }
    })
  );
  return new Map(entries);
}

async function fetchPosts(constraints: Parameters<typeof query>[1][]): Promise<SahabaPost[]> {
  const snap = await getDocs(query(collection(db, POSTS), ...constraints));
  return snap.docs.map((entry) => toPost(entry.id, entry.data() as DocData));
}

/** فيد «الجديد»: كل البوستات النشطة، الأحدث الأول. */
export async function loadLatestFeed(uid: string): Promise<SahabaFeedItem[]> {
  const posts = await fetchPosts([
    where('status', '==', 'active'),
    orderBy('createdAt', 'desc'),
    limitTo(FEED_PAGE_SIZE),
  ]);
  return withMyState(posts, uid);
}

/** فيد «تدبرات»: التدبرات والذكر بس. */
export async function loadTadabburFeed(uid: string): Promise<SahabaFeedItem[]> {
  const posts = await fetchPosts([
    where('status', '==', 'active'),
    where('kind', 'in', ['tadabbur', 'dhikr']),
    orderBy('createdAt', 'desc'),
    limitTo(FEED_PAGE_SIZE),
  ]);
  return withMyState(posts, uid);
}

export async function loadMyPosts(uid: string): Promise<SahabaFeedItem[]> {
  const posts = await fetchPosts([
    where('authorId', '==', uid),
    orderBy('createdAt', 'desc'),
    limitTo(FEED_PAGE_SIZE),
  ]);
  return withMyState(posts, uid);
}

export async function fetchFollowingIds(uid: string): Promise<string[]> {
  const snap = await getDocs(query(collection(db, FOLLOWS), where('followerId', '==', uid)));
  return snap.docs.map((entry) => String(entry.data().followingId ?? '')).filter(Boolean);
}

/**
 * فيد «أتابعهم»: بوستات اللي بتتابعهم + اللي أعادوا نشره.
 * الريبوست بيظهر باسم اللي عمله، زي رفيق.
 */
export async function loadFollowingFeed(uid: string): Promise<SahabaFeedItem[]> {
  const ids = (await fetchFollowingIds(uid)).slice(0, 10);
  if (ids.length === 0) return [];

  const [authorPosts, repostSnap] = await Promise.all([
    fetchPosts([
      where('authorId', 'in', ids),
      where('status', '==', 'active'),
      orderBy('createdAt', 'desc'),
      limitTo(FEED_PAGE_SIZE),
    ]),
    getDocs(
      query(
        collection(db, REPOSTS),
        where('uid', 'in', ids),
        orderBy('createdAt', 'desc'),
        limitTo(FEED_PAGE_SIZE)
      )
    ),
  ]);

  const repostRows = repostSnap.docs.map((entry) => ({
    uid: String(entry.data().uid ?? ''),
    postId: String(entry.data().postId ?? ''),
    createdAt: toDate(entry.data().createdAt),
  }));

  const names = await namesForUids(repostRows.map((row) => row.uid));
  const repostedPosts = await Promise.all(
    repostRows.map(async (row) => {
      const snap = await getDoc(doc(db, POSTS, row.postId));
      if (!snap.exists()) return null;
      const post = toPost(snap.id, snap.data() as DocData);
      if (post.status !== 'active') return null;
      return { post, repostedBy: names.get(row.uid) ?? 'عضو في أوراد', at: row.createdAt };
    })
  );

  const seen = new Set<string>();
  const merged: { post: SahabaPost; repostedBy?: string; at: Date | null }[] = [];
  for (const row of repostedPosts) {
    if (!row || seen.has(row.post.id)) continue;
    seen.add(row.post.id);
    merged.push(row);
  }
  for (const post of authorPosts) {
    if (seen.has(post.id)) continue;
    seen.add(post.id);
    merged.push({ post, at: post.createdAt });
  }
  merged.sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));

  const items = await withMyState(
    merged.slice(0, FEED_PAGE_SIZE).map((row) => row.post),
    uid
  );
  const reposterByPost = new Map(merged.map((row) => [row.post.id, row.repostedBy]));
  return items.map((item) => ({ ...item, repostedBy: reposterByPost.get(item.post.id) }));
}

async function namesForUids(uids: string[]): Promise<Map<string, string>> {
  const unique = Array.from(new Set(uids.filter(Boolean)));
  const pairs = await Promise.all(
    unique.map(async (uid) => {
      const snap = await getDoc(doc(db, PROFILES, uid));
      const name = snap.exists() ? String(snap.data().displayName ?? '') : '';
      return [uid, name || 'عضو في أوراد'] as const;
    })
  );
  return new Map(pairs);
}

export interface CreatePostInput {
  authorName: string;
  body: string;
  kind?: SahabaKind;
  status?: 'active' | 'private';
  source?: SahabaSource;
  quote?: SahabaQuote;
  originalPostId?: string;
  originalAuthorId?: string;
  linkPreview?: SahabaLinkPreview | null;
}

export async function createPost(input: CreatePostInput): Promise<string> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const body = input.body.trim();
  if (!body) throw new Error('البوست فاضي');
  if (body.length > MAX_POST_LENGTH) throw new Error('البوست أطول من المسموح');

  const link = firstLinkIn(body);
  const payload: DocData = {
    authorId: uid,
    authorName: displayNameFor(input.authorName),
    body,
    kind: input.kind ?? 'post',
    status: input.status ?? 'active',
    likeCount: 0,
    repostCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (link) payload.linkUrl = link;
  if (link && input.linkPreview) {
    const preview = input.linkPreview;
    const stored: DocData = {};
    if (preview.title) stored.title = preview.title.slice(0, 200);
    if (preview.description) stored.description = preview.description.slice(0, 400);
    if (preview.siteName) stored.siteName = preview.siteName.slice(0, 60);
    if (preview.imageUrl) stored.imageUrl = preview.imageUrl.slice(0, 500);
    if (preview.domain) stored.domain = preview.domain.slice(0, 120);
    if (Object.keys(stored).length > 0) payload.linkPreview = stored;
  }
  if (input.source) payload.source = input.source;
  if (input.quote) payload.quote = input.quote;
  if (input.originalPostId && input.originalAuthorId) {
    payload.originalPostId = input.originalPostId;
    payload.originalAuthorId = input.originalAuthorId;
  }

  const created = await addDoc(collection(db, POSTS), payload);
  if (input.quote && input.originalPostId && input.originalAuthorId && input.originalAuthorId !== uid) {
    try {
      await setDoc(
        notificationRef(
          input.originalAuthorId,
          notificationId('quote', uid, input.originalPostId)
        ),
        notificationPayload({
          recipientId: input.originalAuthorId,
          postId: input.originalPostId,
          postExcerpt: input.quote.body,
          type: 'quote',
          actorId: uid,
          actorName: input.authorName,
          quotePostId: created.id,
        })
      );
    } catch {
      /* الاقتباس اتنشر خلاص؛ التنبيه لو فشل مش هنوقف المستخدم */
    }
  }
  return created.id;
}

/** إعجاب أو إلغاؤه: مستند الإعجاب وعدّاد البوست في نفس الدفعة. */
/** تعديل نص البوست — النص بس، والمصدر/الاقتباس بيفضلوا زي ما هما. */
export async function editPost(post: SahabaPost, body: string): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  if (post.authorId !== uid) throw new Error('مش من حقك تعدل البوست ده');
  const text = body.trim();
  if (!text) throw new Error('البوست فاضي');
  if (text.length > MAX_POST_LENGTH) throw new Error('البوست أطول من المسموح');
  await updateDoc(doc(db, POSTS, post.id), {
    body: text,
    updatedAt: serverTimestamp(),
  });
}

function notificationId(type: SahabaNotificationType, actorId: string, targetId: string): string {
  return `${type}_${actorId}_${targetId}`;
}

function notificationRef(recipientId: string, id: string) {
  return doc(db, NOTIFICATIONS, recipientId, 'items', id);
}

/** تنبيه واحد لكل (نوع + متفاعل + الهدف)، فإعادة اللايك بتحدّث نفس التنبيه بدل ما تكرره. */
function notificationPayload(input: {
  recipientId: string;
  postId: string;
  postExcerpt: string;
  type: SahabaNotificationType;
  actorId: string;
  actorName: string;
  commentText?: string;
  commentId?: string;
  replyCommentId?: string;
  quotePostId?: string;
}): DocData {
  const payload: DocData = {
    recipientId: input.recipientId,
    actorId: input.actorId,
    actorName: displayNameFor(input.actorName),
    type: input.type,
    postId: input.postId,
    postExcerpt: input.postExcerpt.trim().slice(0, 120),
    read: false,
    createdAt: serverTimestamp(),
  };
  const commentText = (input.commentText ?? '').trim();
  if (commentText) payload.commentText = commentText.slice(0, MAX_COMMENT_LENGTH);
  if (input.commentId) payload.commentId = input.commentId;
  if (input.replyCommentId) payload.replyCommentId = input.replyCommentId;
  if (input.quotePostId) payload.quotePostId = input.quotePostId;
  return payload;
}

export async function toggleLike(post: SahabaPost, liked: boolean, actorName: string): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const postRef = doc(db, POSTS, post.id);
  const likeRef = doc(db, POSTS, post.id, 'likes', uid);
  const batch = writeBatch(db);
  if (liked) {
    batch.delete(likeRef);
    batch.update(postRef, { likeCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(likeRef, { uid, createdAt: serverTimestamp() });
    batch.update(postRef, { likeCount: increment(1), updatedAt: serverTimestamp() });
  }
  await batch.commit();
  // التنبيه بيتكتب بره الدفعة: لو القواعد رفضته، اللايك نفسه يفضل محفوظ.
  const notifyRef =
    post.authorId && post.authorId !== uid
      ? notificationRef(post.authorId, notificationId('like', uid, post.id))
      : null;
  if (!notifyRef) return;
  try {
    if (liked) {
      await deleteDoc(notifyRef);
    } else {
      await setDoc(
        notifyRef,
        notificationPayload({
          recipientId: post.authorId,
          postId: post.id,
          postExcerpt: post.body,
          type: 'like',
          actorId: uid,
          actorName,
        })
      );
    }
  } catch {
    /* اللايك اتحفظ خلاص؛ التنبيه لو فشل مش هنوقف المستخدم */
  }
}

/** ريبوست أو إلغاؤه، بنفس نمط الإعجاب. */
export async function toggleRepost(post: SahabaPost, reposted: boolean, actorName: string): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const postRef = doc(db, POSTS, post.id);
  const repostRef = doc(db, REPOSTS, `${uid}_${post.id}`);
  const batch = writeBatch(db);
  if (reposted) {
    batch.delete(repostRef);
    batch.update(postRef, { repostCount: increment(-1), updatedAt: serverTimestamp() });
  } else {
    batch.set(repostRef, {
      uid,
      postId: post.id,
      authorId: post.authorId,
      createdAt: serverTimestamp(),
    });
    batch.update(postRef, { repostCount: increment(1), updatedAt: serverTimestamp() });
  }
  await batch.commit();
  // التنبيه بره الدفعة، بنفس سبب اللايك.
  const notifyRef =
    post.authorId && post.authorId !== uid
      ? notificationRef(post.authorId, notificationId('repost', uid, post.id))
      : null;
  if (!notifyRef) return;
  try {
    if (reposted) {
      await deleteDoc(notifyRef);
    } else {
      await setDoc(
        notifyRef,
        notificationPayload({
          recipientId: post.authorId,
          postId: post.id,
          postExcerpt: post.body,
          type: 'repost',
          actorId: uid,
          actorName,
        })
      );
    }
  } catch {
    /* الريبوست اتحفظ خلاص؛ التنبيه لو فشل مش هنوقف المستخدم */
  }
}

export async function addComment(
  post: SahabaPost,
  authorName: string,
  body: string,
  replyTo?: SahabaReplyTarget | null
): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const text = body.trim();
  if (!text) throw new Error('التعليق فاضي');
  if (text.length > MAX_COMMENT_LENGTH) throw new Error('التعليق أطول من المسموح');
  const commentRef = doc(collection(db, POSTS, post.id, 'comments'));
  const payload: DocData = {
    authorId: uid,
    authorName: displayNameFor(authorName),
    body: text,
    status: 'active',
    likeCount: 0,
    createdAt: serverTimestamp(),
  };
  // الردود مستوى واحد: الرد بيتربط بالكومنت الأصلي، ومابيتعملش رد على رد.
  if (replyTo) {
    payload.parentId = replyTo.parentId;
    payload.replyToName = displayNameFor(replyTo.parentAuthorName);
  }
  await setDoc(commentRef, payload);

  // الرد بيروح لصاحب الكومنت اللي اترد عليه، والتعليق الجديد بيروح لصاحب البوست.
  const recipientId = replyTo ? replyTo.parentAuthorId : post.authorId;
  if (!recipientId || recipientId === uid) return;
  const type: SahabaNotificationType = replyTo ? 'comment_reply' : 'comment';
  const targetId = replyTo ? commentRef.id : post.id;
  try {
    await setDoc(
      notificationRef(recipientId, notificationId(type, uid, targetId)),
      notificationPayload({
        recipientId,
        postId: post.id,
        postExcerpt: post.body,
        type,
        actorId: uid,
        actorName: authorName,
        commentText: text,
        commentId: replyTo ? replyTo.parentId : commentRef.id,
        replyCommentId: replyTo ? commentRef.id : undefined,
      })
    );
  } catch {
    /* التعليق اتنشر خلاص؛ التنبيه لو فشل مش هنوقف المستخدم */
  }
}

/** لايك على كومنت: مستند الإعجاب وعدّاد الكومنت في نفس الدفعة، والتنبيه لصاحب الكومنت. */
export async function toggleCommentLike(
  post: SahabaPost,
  comment: SahabaComment,
  actorName: string
): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const commentRef = doc(db, POSTS, post.id, 'comments', comment.id);
  const likeRef = doc(db, POSTS, post.id, 'comments', comment.id, 'likes', uid);
  const batch = writeBatch(db);
  if (comment.liked) {
    batch.delete(likeRef);
    batch.update(commentRef, { likeCount: increment(-1) });
  } else {
    batch.set(likeRef, { uid, createdAt: serverTimestamp() });
    batch.update(commentRef, { likeCount: increment(1) });
  }
  await batch.commit();

  // التنبيه بره الدفعة: لو القواعد رفضته، اللايك نفسه يفضل محفوظ.
  const recipientId = comment.authorId;
  const notifyRef =
    recipientId && recipientId !== uid
      ? notificationRef(recipientId, notificationId('comment_like', uid, comment.id))
      : null;
  if (!notifyRef) return;
  try {
    if (comment.liked) {
      await deleteDoc(notifyRef);
    } else {
      await setDoc(
        notifyRef,
        notificationPayload({
          recipientId,
          postId: post.id,
          postExcerpt: comment.body,
          type: 'comment_like',
          actorId: uid,
          actorName,
          commentId: comment.id,
        })
      );
    }
  } catch {
    /* اللايك اتحفظ خلاص؛ التنبيه لو فشل مش هنوقف المستخدم */
  }
}

export async function loadComments(postId: string): Promise<SahabaComment[]> {
  const uid = currentUid();
  const snap = await getDocs(
    query(
      collection(db, POSTS, postId, 'comments'),
      orderBy('createdAt', 'asc'),
      limitTo(COMMENTS_PAGE_SIZE)
    )
  );
  const rows = snap.docs
    .map((entry) => {
      const data = entry.data() as DocData;
      return {
        id: entry.id,
        authorId: String(data.authorId ?? ''),
        authorName: String(data.authorName ?? 'عضو في أوراد'),
        body: String(data.body ?? ''),
        createdAt: toDate(data.createdAt),
        likeCount: Number(data.likeCount ?? 0),
        parentId: typeof data.parentId === 'string' ? data.parentId : undefined,
        replyToName: typeof data.replyToName === 'string' ? data.replyToName : undefined,
        status: String(data.status ?? 'active'),
      };
    })
    .filter((comment) => comment.status === 'active');

  // حالة اللايك بتاعت الكومنتات بتتحمّل معاها، عشان القلب يبان ملوّن من الأول.
  return Promise.all(
    rows.map(async (comment) => {
      let liked = false;
      if (uid) {
        try {
          liked = (await getDoc(doc(db, POSTS, postId, 'comments', comment.id, 'likes', uid))).exists();
        } catch {
          liked = false;
        }
      }
      return {
        id: comment.id,
        authorId: comment.authorId,
        authorName: comment.authorName,
        body: comment.body,
        createdAt: comment.createdAt,
        likeCount: comment.likeCount,
        parentId: comment.parentId,
        replyToName: comment.replyToName,
        liked,
      };
    })
  );
}

export async function deletePost(postId: string): Promise<void> {
  await deleteDoc(doc(db, POSTS, postId));
}

/**
 * حذف تعليق: صاحبه بس. لو الكومنت أصلي، ردوده بتمسح معاه في نفس الدفعة.
 * القواعد بتسمح لصاحب الكومنت الأصلي يمسح الردود اللي تحته.
 */
export async function deleteComment(postId: string, comment: SahabaComment): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  if (comment.authorId !== uid) throw new Error('مش من حقك تمسح تعليق مش بتاعك');

  const batch = writeBatch(db);
  batch.delete(doc(db, POSTS, postId, 'comments', comment.id));

  // الردود مستوى واحد، فمسح الكومنت الأصلي بياخد كل ردوده معاه.
  if (!comment.parentId) {
    const replies = await getDocs(
      query(collection(db, POSTS, postId, 'comments'), where('parentId', '==', comment.id))
    );
    replies.docs.forEach((entry) => batch.delete(entry.ref));
  }

  await batch.commit();
}

export async function toggleFollow(targetUid: string, following: boolean): Promise<void> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const ref = doc(db, FOLLOWS, `${uid}_${targetUid}`);
  if (following) {
    await deleteDoc(ref);
  } else {
    await setDoc(ref, { followerId: uid, followingId: targetUid, createdAt: serverTimestamp() });
  }
}

export async function loadProfile(uid: string): Promise<SahabaProfile | null> {
  const [profileSnap, followers, following] = await Promise.all([
    getDoc(doc(db, PROFILES, uid)),
    getCountFromServer(query(collection(db, FOLLOWS), where('followingId', '==', uid))),
    getCountFromServer(query(collection(db, FOLLOWS), where('followerId', '==', uid))),
  ]);
  if (!profileSnap.exists()) return null;
  return {
    uid,
    displayName: String(profileSnap.data().displayName ?? 'عضو في أوراد'),
    followers: followers.data().count,
    following: following.data().count,
  };
}

export async function reportContent(input: {
  targetType: 'post' | 'comment' | 'profile';
  targetId: string;
  reason: SahabaReportReason;
  note?: string;
}): Promise<'sent' | 'already'> {
  const uid = currentUid();
  if (!uid) throw new Error('لازم تسجل دخول الأول');
  const payload: DocData = {
    reporterId: uid,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason,
    status: 'pending',
    createdAt: serverTimestamp(),
  };
  const note = (input.note ?? '').trim();
  if (note) payload.note = note.slice(0, 500);
  // بلاغ واحد لكل (مستخدم + محتوى): الـid ثابت، والتاني بيترفض في القواعد.
  try {
    await setDoc(doc(db, REPORTS, `${uid}_${input.targetType}_${input.targetId}`), payload);
    return 'sent';
  } catch (err) {
    if ((err as { code?: string }).code === 'permission-denied') return 'already';
    throw err;
  }
}

export function loadSavedIds(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_POSTS_KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function toggleSaved(postId: string): string[] {
  const current = loadSavedIds();
  const next = current.includes(postId)
    ? current.filter((id) => id !== postId)
    : [postId, ...current].slice(0, 100);
  try {
    localStorage.setItem(SAVED_POSTS_KEY, JSON.stringify(next));
  } catch {
    /* التخزين ممتلئ أو ممنوع: الحفظ على الجهاز بس، مش هنوقف الصفحة */
  }
  return next;
}

export async function loadPostsByIds(uid: string, ids: string[]): Promise<SahabaFeedItem[]> {
  if (ids.length === 0) return [];
  const posts = await Promise.all(
    ids.map(async (id) => {
      const snap = await getDoc(doc(db, POSTS, id));
      if (!snap.exists()) return null;
      const post = toPost(snap.id, snap.data() as DocData);
      return post.status === 'active' ? post : null;
    })
  );
  const found = posts.filter((post): post is SahabaPost => post !== null);
  return withMyState(found, uid);
}

/* ---------------------------------------------------------------------------
 * إشعارات التفاعل: لايك/تعليق/ريبوست/اقتباس على بوستاتك.
 * كل مستخدم عنده مجموعته الخاصة (sahabaNotifications/{uid}/items)، والقواعد
 * بتسمح لصاحب البوست بس يقرأ، وللمتفاعل يكتب تنبيه واحد لكل بوست.
 * ------------------------------------------------------------------------- */

export async function loadNotifications(uid: string): Promise<SahabaNotification[]> {
  const snap = await getDocs(
    query(
      collection(db, NOTIFICATIONS, uid, 'items'),
      orderBy('createdAt', 'desc'),
      limitTo(NOTIFICATIONS_PAGE_SIZE)
    )
  );
  return snap.docs.map((entry) => {
    const data = entry.data() as DocData;
    return {
      id: entry.id,
      type: (data.type as SahabaNotificationType) ?? 'like',
      actorId: String(data.actorId ?? ''),
      actorName: String(data.actorName ?? 'عضو في أوراد'),
      postId: String(data.postId ?? ''),
      postExcerpt: String(data.postExcerpt ?? ''),
      commentText: typeof data.commentText === 'string' ? data.commentText : undefined,
      read: data.read === true,
      createdAt: toDate(data.createdAt),
    };
  });
}

/** بيستنى استرجاع جلسة الدخول لو لسه بتحصل، عشان عدّاد الجرس ميطلعش صفر غلط. */
async function waitForUid(): Promise<string | null> {
  if (auth.currentUser) return auth.currentUser.uid;
  return new Promise((resolve) => {
    let done = false;
    const finish = (uid: string | null) => {
      if (done) return;
      done = true;
      unsubscribe();
      resolve(uid);
    };
    const unsubscribe = onAuthStateChanged(auth, (user) => finish(user ? user.uid : null));
    setTimeout(() => finish(auth.currentUser?.uid ?? null), 4000);
  });
}

/** عدد التنبيهات اللي لسه ما اتقرتش — بيتنادى من جرس الإشعارات. */
export async function countUnreadNotifications(): Promise<number> {
  const uid = await waitForUid();
  if (!uid) return 0;
  try {
    const snap = await getCountFromServer(
      query(collection(db, NOTIFICATIONS, uid, 'items'), where('read', '==', false))
    );
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function markNotificationsRead(uid: string, ids: string[]): Promise<void> {
  const targets = ids.slice(0, 50);
  if (targets.length === 0) return;
  const batch = writeBatch(db);
  targets.forEach((id) => batch.update(doc(db, NOTIFICATIONS, uid, 'items', id), { read: true }));
  await batch.commit();
}
