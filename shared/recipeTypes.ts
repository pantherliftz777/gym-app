/**
 * Shared Type Definitions for Recipe Studio, Recipe Vault & Product Barcode Scanner
 */

export interface RecipeIngredient {
  name: string;
  quantity: number;
  unit: string;
  rawText?: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export interface RecipeMacros {
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
}

export interface RecipeVaultItem {
  id: string;
  title: string;
  author: string;
  createdAt: string;
  servings: number;
  prepTimeMinutes: number;
  cookTimeMinutes: number;
  timerText?: string;
  rawText: string;
  ingredients: RecipeIngredient[];
  macros: RecipeMacros;
  steps: string[];
  tips?: string[];
  deepLinkUrl?: string;
}

export interface ProductInspectionDetails {
  barcode: string;
  name: string;
  brand: string;
  servingSize: string;
  mfgDate: string;
  expiryDate: string;
  calories: number;
  protein: number;
  carbs: number;
  fats: number;
  sugar: number;
  sodium: number;
  ingredients: string;
  allergens: string[];
  imageUrl?: string | null;
}
