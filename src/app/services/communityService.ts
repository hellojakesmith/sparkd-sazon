import { apiClient } from './api';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CommunityMacros {
  protein:  number;
  carbs:    number;
  fat:      number;
  calories: number;
  fiber:    number;
}

export interface CommunityPost {
  _id:           string;
  userId:        string;
  userName:      string;
  userInitials:  string;
  userPhotoUrl:  string | null;
  userUsername:  string | null;
  caption:       string;
  tab:           'Posts' | 'Meals';
  mediaType:     'photo' | 'video' | null;
  mediaUrl:      string | null;
  mediaUrls?:    string[];
  thumbnailUrl:  string | null;
  mediaDuration: string | null;
  mealName:      string | null;
  servings:      number | null;
  macros:        CommunityMacros | null;
  mealItems?:    Array<{
    foodItem: {
      id?: string;
      name: string;
      brand?: string;
      calories: number;
      protein: number;
      carbs: number;
      fat: number;
      fiber?: number;
      servingSize: number;
      servingUnit: string;
    };
    quantity: number;
  }>;
  likeCount:     number;
  commentCount:  number;
  saveCount:     number;
  isLiked:       boolean;
  isSaved:       boolean;
  isOwn:         boolean;
  createdAt:     string;
}

export interface CommunityComment {
  _id:          string;
  postId:       string;
  userId:       string;
  userName:     string;
  userInitials: string;
  userPhotoUrl: string | null;
  userUsername: string | null;
  type:         'text' | 'voice';
  text:         string | null;
  voiceUrl:     string | null;
  voiceDuration:string | null;
  likeCount:    number;
  isLiked:      boolean;
  createdAt:    string;
}

export interface PollOption {
  _id:       string;
  label:     string;
  voteCount: number;
}

export interface CommunityPoll {
  _id:          string;
  userId:       string;
  userName:     string;
  userInitials: string;
  userPhotoUrl: string | null;
  userUsername: string | null;
  question:     string;
  options:      PollOption[];
  totalVotes:   number;
  endsAt:       string;
  isOpen:       boolean;
  isOwn:        boolean;
  votedOptionId:string | null;
  createdAt:    string;
}

export interface Pagination {
  page:  number;
  limit: number;
  total: number;
  pages: number;
}

function hasRenderableMedia(post: CommunityPost, mediaType: 'photo' | 'video'): boolean {
  if (mediaType === 'photo') {
    return Boolean(post.mediaUrl) || (post.mediaUrls?.length ?? 0) > 0;
  }
  return Boolean(post.mediaUrl) || Boolean(post.thumbnailUrl);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Convert a File or Blob to a base64 data-URL string */
export async function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Downsize/compress image files to keep multi-photo uploads under API limits. */
async function normalizeUploadFile(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }
  try {
    const maxEdge = 2048;
    const longestEdge = Math.max(bitmap.width, bitmap.height);
    const scale = longestEdge > maxEdge ? maxEdge / longestEdge : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', 0.82);
    });
    if (!blob) return file;

    const normalized = new File(
      [blob],
      file.name.replace(/\.[^.]+$/, '.jpg'),
      { type: 'image/jpeg', lastModified: Date.now() }
    );

    // Keep original if recompression does not save payload size.
    return normalized.size < file.size ? normalized : file;
  } finally {
    bitmap.close();
  }
}

// ─── Community Service ────────────────────────────────────────────────────────

export const communityService = {

  // ── Posts ──────────────────────────────────────────────────────────────────

  async getPosts(tab: 'Posts' | 'Meals', page = 1, limit = 20): Promise<{ posts: CommunityPost[]; pagination: Pagination }> {
    const res = await apiClient.get<{ posts: CommunityPost[]; pagination: Pagination }>(
      `/community/posts?tab=${tab}&page=${page}&limit=${limit}`
    );
    return res.data ?? { posts: [], pagination: { page, limit, total: 0, pages: 0 } };
  },

  async createPost(payload: {
    caption:        string;
    tab:            'Posts' | 'Meals';
    mediaType?:     'photo' | 'video';
    mediaFile?:     File | null;
    mediaFiles?:    File[];
    thumbnailBlob?: Blob | null;
    mediaDuration?: string;
    mealName?:      string;
    servings?:      number | null;
    macros?:        CommunityMacros;
    mealItems?:     CommunityPost['mealItems'];
    recipeId?:      string;
  }): Promise<CommunityPost> {

    const mediaFiles = payload.mediaFiles?.length ? payload.mediaFiles : (payload.mediaFile ? [payload.mediaFile] : []);
    const normalizedMediaFiles = await Promise.all(mediaFiles.map(normalizeUploadFile));

    if (normalizedMediaFiles.length > 0) {
      // ── Prefer binary multipart upload (no base64 overhead) ──────────────
      // Falls back gracefully if the server doesn't have multer installed yet.
      try {
        const form = new FormData();
        form.append('caption', payload.caption);
        form.append('tab',     payload.tab);
        if (payload.mediaType)     form.append('mediaType',     payload.mediaType);
        if (payload.mediaDuration) form.append('mediaDuration', payload.mediaDuration);
        if (payload.mealName)      form.append('mealName',      payload.mealName);
        if (payload.servings != null) form.append('servings',   String(payload.servings));
        if (payload.macros)        form.append('macros',        JSON.stringify(payload.macros));
        if (payload.mealItems)     form.append('mealItems',     JSON.stringify(payload.mealItems));
        if (payload.recipeId)      form.append('recipeId',      payload.recipeId);
        normalizedMediaFiles.forEach(file => form.append('media', file, file.name));
        if (payload.thumbnailBlob) {
          form.append('thumbnail', payload.thumbnailBlob, 'thumbnail.jpg');
        }
        const res = await apiClient.postForm<CommunityPost>('/community/posts', form);
        if (!res.data) throw new Error(res.message ?? 'Failed to create post');
        if (payload.mediaType && !hasRenderableMedia(res.data, payload.mediaType)) {
          throw new Error('Multipart upload succeeded but response had no media URLs');
        }
        return res.data;
      } catch (formErr) {
        // ── Fallback: base64 JSON (works without multer on the server) ──────
        console.warn('FormData upload failed, retrying as base64:', formErr);
        const mediaBase64Payload = await Promise.all(
          normalizedMediaFiles.map(file => fileToBase64(file))
        );
        const body: Record<string, unknown> = {
          caption:       payload.caption,
          tab:           payload.tab,
          mediaType:     payload.mediaType ?? null,
          mediaDuration: payload.mediaDuration ?? null,
          mealName:      payload.mealName ?? null,
          servings:      payload.servings ?? null,
          macros:        payload.macros ?? null,
          mealItems:     payload.mealItems ?? [],
          recipeId:      payload.recipeId ?? null,
          // Compatibility:
          // - newer API: mediaBase64List (multi-photo support)
          // - older API: mediaBase64 (single media)
          mediaBase64List: mediaBase64Payload,
          mediaBase64: mediaBase64Payload[0] ?? null,
        };
        if (payload.thumbnailBlob) {
          body.thumbnailBase64 = await fileToBase64(payload.thumbnailBlob);
        }
        const res = await apiClient.post<CommunityPost>('/community/posts', body);
        if (!res.data) throw new Error(res.message ?? 'Failed to create post');
        return res.data;
      }
    }

    // ── Text-only post — plain JSON ──────────────────────────────────────────
    const body: Record<string, unknown> = {
      caption:       payload.caption,
      tab:           payload.tab,
      mediaType:     null,
      mediaDuration: null,
      mealName:      payload.mealName ?? null,
      servings:      payload.servings ?? null,
      macros:        payload.macros ?? null,
      mealItems:     payload.mealItems ?? [],
      recipeId:      payload.recipeId ?? null,
    };
    const res = await apiClient.post<CommunityPost>('/community/posts', body);
    if (!res.data) throw new Error(res.message ?? 'Failed to create post');
    return res.data;
  },

  async updatePost(id: string, updates: {
    caption?:    string;
    tab?:        'Posts' | 'Meals';
    mealName?:   string | null;
    servings?:   number | null;
    macros?:     CommunityMacros | null;
    mealItems?:  CommunityPost['mealItems'];
    mediaFiles?: File[];
  }): Promise<CommunityPost> {
    const { mediaFiles, ...rest } = updates;
    const normalizedMediaFiles = mediaFiles?.length
      ? await Promise.all(mediaFiles.map(normalizeUploadFile))
      : [];

    if (normalizedMediaFiles.length > 0) {
      const form = new FormData();
      if (rest.caption   !== undefined) form.append('caption',   rest.caption);
      if (rest.tab       !== undefined) form.append('tab',       rest.tab);
      if (rest.mealName  !== undefined) form.append('mealName',  rest.mealName ?? '');
      if (rest.servings  !== undefined) form.append('servings',  rest.servings == null ? '' : String(rest.servings));
      if (rest.macros    !== undefined) form.append('macros',    JSON.stringify(rest.macros));
      if (rest.mealItems !== undefined) form.append('mealItems', JSON.stringify(rest.mealItems));
      normalizedMediaFiles.forEach(f => form.append('media', f, f.name));
      const res = await apiClient.patchForm<CommunityPost>(`/community/posts/${id}`, form);
      if (!res.data) throw new Error(res.message ?? 'Failed to update post');
      return res.data;
    }

    const body: Record<string, unknown> = { ...rest };
    if (rest.macros    !== undefined) body.macros    = rest.macros;
    if (rest.mealItems !== undefined) body.mealItems = rest.mealItems;
    const res = await apiClient.patch<CommunityPost>(`/community/posts/${id}`, body);
    if (!res.data) throw new Error(res.message ?? 'Failed to update post');
    return res.data;
  },

  async deletePost(id: string): Promise<void> {
    await apiClient.delete(`/community/posts/${id}`);
  },

  // ── Likes & Saves ──────────────────────────────────────────────────────────

  async toggleLike(postId: string): Promise<{ liked: boolean; likeCount: number }> {
    const res = await apiClient.post<{ liked: boolean; likeCount: number }>(`/community/posts/${postId}/like`);
    return res.data ?? { liked: false, likeCount: 0 };
  },

  async toggleSave(postId: string): Promise<{ saved: boolean; recipeId?: string | null }> {
    const res = await apiClient.post<{ saved: boolean; recipeId?: string | null }>(`/community/posts/${postId}/save`);
    return res.data ?? { saved: false, recipeId: null };
  },

  async savePostAsRecipe(postId: string, name?: string): Promise<{ _id: string; name: string }> {
    const res = await apiClient.post<{ _id: string; name: string }>(
      `/community/posts/${postId}/save-as-recipe`,
      name ? { name } : {}
    );
    if (!res.data) throw new Error(res.message ?? 'Failed to save recipe');
    return res.data;
  },

  // ── Comments ───────────────────────────────────────────────────────────────

  async getComments(postId: string, page = 1, limit = 30): Promise<{ comments: CommunityComment[]; pagination: Pagination }> {
    const res = await apiClient.get<{ comments: CommunityComment[]; pagination: Pagination }>(
      `/community/posts/${postId}/comments?page=${page}&limit=${limit}`
    );
    return res.data ?? { comments: [], pagination: { page, limit, total: 0, pages: 0 } };
  },

  async addTextComment(postId: string, text: string): Promise<CommunityComment> {
    const res = await apiClient.post<CommunityComment>(`/community/posts/${postId}/comments`, {
      type: 'text',
      text,
    });
    if (!res.data) throw new Error(res.message ?? 'Failed to add comment');
    return res.data;
  },

  async addVoiceComment(postId: string, audioBlob: Blob, duration: string): Promise<CommunityComment> {
    const voiceBase64 = await fileToBase64(audioBlob);
    const res = await apiClient.post<CommunityComment>(`/community/posts/${postId}/comments`, {
      type:         'voice',
      voiceBase64,
      voiceDuration: duration,
    });
    if (!res.data) throw new Error(res.message ?? 'Failed to add voice comment');
    return res.data;
  },

  async deleteComment(commentId: string): Promise<void> {
    await apiClient.delete(`/community/comments/${commentId}`);
  },

  async toggleCommentLike(commentId: string): Promise<{ liked: boolean; likeCount: number }> {
    const res = await apiClient.post<{ liked: boolean; likeCount: number }>(`/community/comments/${commentId}/like`);
    return res.data ?? { liked: false, likeCount: 0 };
  },

  // ── Polls ──────────────────────────────────────────────────────────────────

  async getPolls(page = 1, limit = 20): Promise<{ polls: CommunityPoll[]; pagination: Pagination }> {
    const res = await apiClient.get<{ polls: CommunityPoll[]; pagination: Pagination }>(
      `/community/polls?page=${page}&limit=${limit}`
    );
    return res.data ?? { polls: [], pagination: { page, limit, total: 0, pages: 0 } };
  },

  async createPoll(payload: { question: string; options: string[]; duration: '1d' | '3d' | '7d' }): Promise<CommunityPoll> {
    const res = await apiClient.post<CommunityPoll>('/community/polls', payload);
    if (!res.data) throw new Error(res.message ?? 'Failed to create poll');
    return res.data;
  },

  async votePoll(pollId: string, optionId: string): Promise<CommunityPoll> {
    const res = await apiClient.post<{ poll: CommunityPoll }>(`/community/polls/${pollId}/vote`, { optionId });
    if (!res.data?.poll) throw new Error(res.message ?? 'Failed to vote');
    return res.data.poll;
  },

  async deletePoll(pollId: string): Promise<void> {
    await apiClient.delete(`/community/polls/${pollId}`);
  },

  // ── Profile photo ──────────────────────────────────────────────────────────

  async uploadAvatar(file: File): Promise<string> {
    const photoBase64 = await fileToBase64(file);
    const res = await apiClient.post<{ profilePhotoUrl: string }>('/auth/avatar', { photoBase64 });
    if (!res.data?.profilePhotoUrl) throw new Error(res.message ?? 'Failed to upload photo');
    return res.data.profilePhotoUrl;
  },
};
