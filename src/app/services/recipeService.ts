import { apiClient } from './api';
import { Recipe, FoodItem } from '../data/mockData';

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

interface BackendRecipe {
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
  totalNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  perServingNutrition: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    fiber?: number;
  };
  photoFileIds?: string[];
  photoUrls?: string[];
}

const toRecipe = (r: BackendRecipe): Recipe => ({
  id: r._id,
  name: r.name,
  description: r.description,
  instructions: r.instructions,
  category: r.category,
  servings: r.servings,
  ingredients: r.ingredients,
  totalNutrition: r.totalNutrition,
  perServingNutrition: r.perServingNutrition,
  // Store base photo URLs without token — token is appended at render time via recipePhotoUrl()
  photoUrls: r.photoUrls ?? (r.photoFileIds?.map((_, idx) =>
    `${API_BASE_URL}/recipes/${r._id}/photos/${idx}`
  ) ?? []),
});

/** Return a photo URL with a fresh auth token appended. Call at render time. */
export const recipePhotoUrl = (url: string): string => withAuthToken(url);

/** Convert a File or Blob to a base64 data-URL string */
async function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Downsize/compress image files before upload */
async function normalizePhoto(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return file; }
  try {
    const maxEdge = 2048;
    const scale = Math.max(bitmap.width, bitmap.height) > maxEdge
      ? maxEdge / Math.max(bitmap.width, bitmap.height) : 1;
    const canvas = document.createElement('canvas');
    canvas.width  = Math.max(1, Math.round(bitmap.width  * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.82));
    if (!blob) return file;
    const normalized = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' });
    return normalized.size < file.size ? normalized : file;
  } finally { bitmap.close(); }
}

export const recipeService = {
  async getRecipes(): Promise<Recipe[]> {
    const response = await apiClient.get<BackendRecipe[]>('/recipes');
    return (response.data ?? []).map(toRecipe);
  },

  async createRecipe(recipe: Omit<Recipe, 'id'>): Promise<Recipe> {
    const response = await apiClient.post<BackendRecipe>('/recipes', recipe);
    return toRecipe(response.data!);
  },

  async saveExternalRecipe(sourceRecipeId: string, payload?: {
    name?: string;
    fallbackPhotoUrls?: string[];
  }): Promise<Recipe> {
    const response = await apiClient.post<BackendRecipe>(`/recipes/${sourceRecipeId}/save`, payload ?? {});
    return toRecipe(response.data!);
  },

  async deleteRecipe(recipeId: string): Promise<void> {
    await apiClient.delete(`/recipes/${recipeId}`);
  },

  async updateRecipe(recipeId: string, updates: Partial<Omit<Recipe, 'id'>>): Promise<Recipe> {
    const response = await apiClient.put<BackendRecipe>(`/recipes/${recipeId}`, updates);
    return toRecipe(response.data!);
  },

  /** Upload one or more photos to a recipe. Returns the updated recipe. */
  async uploadPhotos(recipeId: string, files: File[]): Promise<Recipe> {
    const normalized = await Promise.all(files.map(normalizePhoto));

    try {
      const form = new FormData();
      normalized.forEach(f => form.append('photos', f, f.name));
      const res = await apiClient.postForm<BackendRecipe>(`/recipes/${recipeId}/photos`, form);
      if (!res.data) throw new Error('Upload failed');
      return toRecipe(res.data);
    } catch {
      // Fallback: base64 JSON
      const photoBase64List = await Promise.all(normalized.map(fileToBase64));
      const res = await apiClient.post<BackendRecipe>(`/recipes/${recipeId}/photos`, { photoBase64List });
      if (!res.data) throw new Error('Upload failed');
      return toRecipe(res.data);
    }
  },

  /** Delete a photo by its index position. Returns the updated recipe. */
  async deletePhoto(recipeId: string, index: number): Promise<Recipe> {
    const res = await apiClient.delete<BackendRecipe>(`/recipes/${recipeId}/photos/${index}`);
    if (!res.data) throw new Error('Delete failed');
    return toRecipe(res.data);
  },

  /** Returns a URL for a specific recipe photo index. */
  photoUrl(recipeId: string, index: number): string {
    return withAuthToken(`${API_BASE_URL}/recipes/${recipeId}/photos/${index}`);
  },
};
