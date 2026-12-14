import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '../firebase';

export interface PublicSocialProfile {
  uid: string;
  name: string;
  avatarUrl: string;
  title: string;
  faction: string;
  bio?: string;
  guildName?: string;
  level: number;
}

export interface SocialConnection {
  id: string;
  requesterId: string;
  recipientId: string;
  memberIds: string[];
  status: 'pending' | 'accepted';
}

export interface CommunityPost {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string;
  authorTitle: string;
  authorLevel: number;
  authorFaction: string;
  content: string;
  mediaUrl?: string;
  tags: string[];
  resonances: number;
  isResonated: boolean;
  commentsCount: number;
  comments: Array<{ id: string; authorName: string; authorAvatar: string; text: string; timestamp: string }>;
  timestamp: string;
  createdAt?: unknown;
  postType: 'status';
}

const profileCollection = collection(db, 'public_profiles');
const requestCollection = collection(db, 'friend_requests');
const postCollection = collection(db, 'social_posts');

export async function publishPublicProfile(profile: PublicSocialProfile): Promise<void> {
  await setDoc(doc(profileCollection, profile.uid), {
    ...profile,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function getPublicProfiles(): Promise<PublicSocialProfile[]> {
  const snapshot = await getDocs(query(profileCollection, orderBy('name'), limit(100)));
  return snapshot.docs.map((item) => item.data() as PublicSocialProfile);
}

export async function getUserConnections(uid: string): Promise<SocialConnection[]> {
  const snapshot = await getDocs(query(requestCollection, where('memberIds', 'array-contains', uid)));
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as SocialConnection));
}

export async function sendFriendRequest(requesterId: string, recipientId: string): Promise<void> {
  const id = [requesterId, recipientId].sort().join('_');
  await setDoc(doc(requestCollection, id), {
    requesterId,
    recipientId,
    memberIds: [requesterId, recipientId],
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function respondToFriendRequest(request: SocialConnection, accept: boolean): Promise<void> {
  if (accept) {
    await setDoc(doc(requestCollection, request.id), { status: 'accepted', updatedAt: serverTimestamp() }, { merge: true });
  } else {
    await deleteDoc(doc(requestCollection, request.id));
  }
}

export async function getCommunityPosts(uid: string): Promise<CommunityPost[]> {
  const snapshot = await getDocs(query(postCollection, orderBy('createdAt', 'desc'), limit(50)));
  return Promise.all(snapshot.docs.map(async (item) => {
    const post = item.data();
    const [reactions, comments] = await Promise.all([
      getDocs(collection(postCollection, item.id, 'reactions')),
      getDocs(query(collection(postCollection, item.id, 'comments'), orderBy('createdAt'))),
    ]);
    return {
      id: item.id,
      authorId: String(post.authorId || ''),
      authorName: String(post.authorName || 'Explorador'),
      authorAvatar: String(post.authorAvatar || ''),
      authorTitle: String(post.authorTitle || ''),
      authorLevel: Number(post.authorLevel || 1),
      authorFaction: String(post.authorFaction || ''),
      content: String(post.content || ''),
      mediaUrl: typeof post.mediaUrl === 'string' ? post.mediaUrl : undefined,
      tags: Array.isArray(post.tags) ? post.tags : [],
      resonances: reactions.size,
      isResonated: reactions.docs.some((reaction) => reaction.id === uid),
      commentsCount: comments.size,
      comments: comments.docs.map((comment) => {
        const data = comment.data();
        return {
          id: comment.id,
          authorName: String(data.authorName || 'Explorador'),
          authorAvatar: String(data.authorAvatar || ''),
          text: String(data.text || ''),
          timestamp: 'Reciente',
        };
      }),
      timestamp: 'Reciente',
      createdAt: post.createdAt,
      postType: 'status' as const,
    };
  }));
}

export async function createCommunityPost(post: Omit<CommunityPost, 'id' | 'resonances' | 'isResonated' | 'commentsCount' | 'comments' | 'createdAt' | 'timestamp'>): Promise<void> {
  await addDoc(postCollection, { ...post, createdAt: serverTimestamp() });
}

export async function togglePostReaction(postId: string, uid: string, isResonated: boolean): Promise<void> {
  const reactionRef = doc(postCollection, postId, 'reactions', uid);
  if (isResonated) await deleteDoc(reactionRef);
  else await setDoc(reactionRef, { uid, createdAt: serverTimestamp() });
}

export async function addCommunityComment(postId: string, author: { uid: string; name: string; avatarUrl: string }, text: string): Promise<void> {
  await addDoc(collection(postCollection, postId, 'comments'), {
    authorId: author.uid,
    authorName: author.name,
    authorAvatar: author.avatarUrl,
    text: text.trim(),
    createdAt: serverTimestamp(),
  });
}
