import { apiClient } from './api';
import { FoodItem } from '../data/mockData';

export interface FoodPagination {
  totalHits: number;
  currentPage: number;
  totalPages: number;
  pageSize: number;
}

export interface FoodSearchResult {
  foods: FoodItem[];
  pagination: FoodPagination;
}

// The backend response shape for food search includes a top-level `pagination`
// field alongside `data`, so we cast to this extended type.
interface FoodSearchApiResponse {
  success: boolean;
  data: FoodItem[];
  pagination: FoodPagination;
}

/**
 * Search the USDA FoodData Central database via our backend proxy.
 */
export async function searchFoods(
  query: string,
  pageSize = 25,
  page = 1
): Promise<FoodSearchResult> {
  if (!query.trim()) {
    return {
      foods: [],
      pagination: { totalHits: 0, currentPage: 1, totalPages: 0, pageSize },
    };
  }

  const params = new URLSearchParams({
    q: query.trim(),
    pageSize: String(pageSize),
    page: String(page),
  });

  // Cast to the extended response that includes `pagination`
  const res = (await apiClient.get(`/foods/search?${params.toString()}`)) as unknown as FoodSearchApiResponse;

  return {
    foods: res.data ?? [],
    pagination: res.pagination ?? {
      totalHits: res.data?.length ?? 0,
      currentPage: page,
      totalPages: 1,
      pageSize,
    },
  };
}

/**
 * Fetch a single food item by its FDC ID.
 */
export async function getFoodById(fdcId: string): Promise<FoodItem> {
  const res = await apiClient.get<FoodItem>(`/foods/${fdcId}`);
  return res.data!;
}

/**
 * Look up a food item by UPC/EAN barcode.
 * Queries Open Food Facts then USDA as fallback.
 */
export async function getFoodByBarcode(upc: string): Promise<FoodItem> {
  const res = await apiClient.get<FoodItem>(`/foods/barcode/${upc}`);
  return res.data!;
}
