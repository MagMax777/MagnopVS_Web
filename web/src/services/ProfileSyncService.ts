import { auth } from '../firebase';
export interface ProfileSyncPayload {
  display_name?: string;
  username?: string;
  avatar?: string;
  newsletter?: boolean;
}
export async function syncAuthenticatedProfile(
  extra: ProfileSyncPayload = {}
): Promise<void> {
  if (typeof window === 'undefined') return;
  const hostname = window.location.hostname;
  const isLocal =
    hostname === 'localhost' ||
    hostname === '127.0.0.1';
  // No conectar al localhost del visitante en producción.
  if (!isLocal) return;
  const user = auth.currentUser;
  if (!user) return;
  const payload: ProfileSyncPayload = {};
  const displayName = extra.display_name ?? user.displayName;
  if (displayName) {
    payload.display_name = displayName;
  }
  if (extra.username !== undefined) {
    payload.username = extra.username;
  }
  if (extra.newsletter !== undefined) {
    payload.newsletter = extra.newsletter;
  }
  const avatar = extra.avatar ?? user.photoURL;
  if (avatar) {
    try {
      const avatarUrl = new URL(avatar);
      if (avatarUrl.protocol === 'https:') {
        payload.avatar = avatarUrl.toString();
      }
    } catch {
      // No enviar URLs inválidas ni imágenes Base64.
    }
  }
  const token = await user.getIdToken();
  const response = await fetch(
    'http://127.0.0.1:3001/api/profile/sync',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }
  );
  if (!response.ok) {
    let errorCode = 'profile_sync_failed';
    try {
      const result = await response.json();
      if (typeof result.error === 'string') {
        errorCode = result.error;
      }
    } catch {
      // Mantener el código genérico.
    }
    throw new Error(errorCode);
  }
}
