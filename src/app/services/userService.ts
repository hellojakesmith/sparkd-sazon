import { apiClient } from './api';
import type { FoodItem } from '../data/mockData';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api/v1';

const withAuthToken = (url: string): string => {
  const token = localStorage.getItem('accessToken');
  if (!token) return url;
  if (url.startsWith('blob:') || url.startsWith('data:')) return url;

  const [withoutHash, hashFragment] = url.split('#');
  const [path, queryString = ''] = withoutHash.split('?');
  const params = new URLSearchParams(queryString);
  params.set('token', token);
  const query = params.toString();

  return `${path}${query ? `?${query}` : ''}${hashFragment ? `#${hashFragment}` : ''}`;
};

export interface PublicUser {
  _id: string;
  username: string;
  profilePhotoUrl?: string | null;
  createdAt?: string;
  isFollowing?: boolean;
  followerCount?: number;
  socialLinks?: {
    instagram?: string | null;
    tiktok?: string | null;
    facebook?: string | null;
  } | null;
}

export interface SocialCounts {
  followers: number;
  following: number;
  friends: number;
}

export interface Relationship {
  isFollowing: boolean;
  followsYou: boolean;
  isFriend: boolean;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export type PublicProfilePost = PublicProfile['posts'][0];
export type PublicProfileRecipe = PublicProfile['recipes'][0];

export interface PublicProfile {
  user: PublicUser;
  streak: StreakData;
  social?: SocialCounts;
  relationship?: Relationship;
  friends?: PublicUser[];
    posts: Array<{
    _id: string;
    caption: string;
    tab: 'Posts' | 'Meals';
    mediaType: 'photo' | 'video' | null;
    mediaUrl: string | null;
    mediaUrls?: string[];
    thumbnailUrl: string | null;
    mealName: string | null;
    macros: { calories: number; protein: number; carbs: number; fat: number; fiber?: number } | null;
    likeCount: number;
    commentCount: number;
    createdAt: string;
  }>;
  recipes: Array<{
    _id: string;
    name: string;
    description?: string;
    instructions?: string;
    category?: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    servings: number;
    ingredients: Array<{
      foodItem: FoodItem;
      quantity: number;
    }>;
    totalNutrition: { calories: number; protein: number; carbs: number; fat: number; fiber?: number };
    perServingNutrition: { calories: number; protein: number; carbs: number; fat: number; fiber?: number };
    photoFileIds?: string[];
    photoUrl?: string;
    photoUrls?: string[];
    createdAt: string;
  }>;
  postsPagination?: Pagination;
  recipesPagination?: Pagination;
}

export interface StreakData {
  currentStreak: number;
  longestStreak: number;
  lastActivityDate: string | null;
}

export const streakService = {
  async getMyStreak(): Promise<StreakData> {
    const res = await apiClient.get<StreakData>('/auth/streak');
    return res.data ?? { currentStreak: 0, longestStreak: 0, lastActivityDate: null };
  },
};

export const userService = {
  async searchUsers(query: string, limit = 20): Promise<PublicUser[]> {
    if (!query.trim()) return [];
    const res = await apiClient.get<PublicUser[]>(
      `/users/search?q=${encodeURIComponent(query.trim())}&limit=${limit}`
    );
    return res.data ?? [];
  },

  normalizePost(post: PublicProfilePost): PublicProfilePost {
    const mediaFileIds = ((post as PublicProfilePost & { mediaFileIds?: string[]; photoFileIds?: string[] }).mediaFileIds
      ?? (post as PublicProfilePost & { mediaFileIds?: string[]; photoFileIds?: string[] }).photoFileIds
      ?? []);
    const normalizedMediaUrls = (post.mediaUrls?.length ? post.mediaUrls : mediaFileIds.map((_, idx) =>
      `${API_BASE_URL}/community/posts/${post._id}/media/${idx}`
    ));
    const normalizedMediaUrl = post.mediaUrl
      ?? normalizedMediaUrls[0]
      ?? null;
    const normalizedThumbnailUrl = post.thumbnailUrl
      ?? (post.mediaType === 'video' ? `${API_BASE_URL}/community/posts/${post._id}/thumbnail` : null);

    return {
      ...post,
      mediaUrl: normalizedMediaUrl,
      mediaUrls: normalizedMediaUrls,
      thumbnailUrl: normalizedThumbnailUrl,
    };
  },

  normalizeRecipe(recipe: PublicProfileRecipe): PublicProfileRecipe {
    const normalizedPhotoUrls = (
      recipe.photoUrls?.length
        ? recipe.photoUrls
        : recipe.photoUrl
          ? [recipe.photoUrl]
          : (recipe.photoFileIds?.map((_, idx) =>
              `${API_BASE_URL}/recipes/${recipe._id}/photos/${idx}`
            ) ?? [])
    ).map(withAuthToken);
    return {
      ...recipe,
      photoUrls: normalizedPhotoUrls,
    };
  },

  async getProfile(
    username: string,
    options?: {
      postsPage?: number;
      postsLimit?: number;
      recipesPage?: number;
      recipesLimit?: number;
      recipeSearch?: string;
      recipeFilter?: string;
    }
  ): Promise<PublicProfile> {
    const params = new URLSearchParams();
    if (options?.postsPage) params.set('postsPage', String(options.postsPage));
    if (options?.postsLimit) params.set('postsLimit', String(options.postsLimit));
    if (options?.recipesPage) params.set('recipesPage', String(options.recipesPage));
    if (options?.recipesLimit) params.set('recipesLimit', String(options.recipesLimit));
    if (options?.recipeSearch?.trim()) params.set('recipeSearch', options.recipeSearch.trim());
    if (options?.recipeFilter && options.recipeFilter !== 'all') params.set('recipeFilter', options.recipeFilter);
    const qs = params.toString();

    const res = await apiClient.get<PublicProfile>(`/users/${encodeURIComponent(username)}${qs ? `?${qs}` : ''}`);
    if (!res.data) throw new Error(res.message ?? 'User not found');

    const posts = (res.data.posts ?? []).map((post) => userService.normalizePost(post));
    const recipes = (res.data.recipes ?? []).map((recipe) => userService.normalizeRecipe(recipe));

    return {
      ...res.data,
      streak: res.data.streak ?? { currentStreak: 0, longestStreak: 0, lastActivityDate: null },
      social: res.data.social ?? { followers: 0, following: 0, friends: 0 },
      relationship: res.data.relationship ?? { isFollowing: false, followsYou: false, isFriend: false },
      friends: res.data.friends ?? [],
      posts,
      recipes,
    };
  },

  async followUser(username: string): Promise<{ relationship: Relationship; counts: SocialCounts }> {
    const res = await apiClient.post<{ relationship: Relationship; counts: SocialCounts }>(
      `/users/${encodeURIComponent(username)}/follow`
    );
    if (!res.data) throw new Error(res.message ?? 'Failed to follow user');
    return res.data;
  },

  async unfollowUser(username: string): Promise<{ relationship: Relationship; counts: SocialCounts }> {
    const res = await apiClient.delete<{ relationship: Relationship; counts: SocialCounts }>(
      `/users/${encodeURIComponent(username)}/follow`
    );
    if (!res.data) throw new Error(res.message ?? 'Failed to unfollow user');
    return res.data;
  },

  async getFriends(username: string, limit = 20): Promise<PublicUser[]> {
    const res = await apiClient.get<PublicUser[]>(
      `/users/${encodeURIComponent(username)}/friends?limit=${limit}`
    );
    return res.data ?? [];
  },
};
