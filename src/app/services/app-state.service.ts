import { Injectable, signal } from "@angular/core";

export interface UiState {
  catalogSearch: string;
  catalogCategory: string;
  selectedVariants: Record<string, string>;
  couponInput: string;
  returnReason: string;
  supportSearch: string;
  supportSearched: boolean;
  supportResultIds: string[];
  selectedSupportOrderId: string;
  selectedFulfillmentOrderId: string;
  supportNoteDraft: string;
  inventoryDraft: Record<string, number>;
  exportedLog: string;
}

export interface Toast {
  id: string;
  message: string;
}

@Injectable({ providedIn: "root" })
export class AppStateService {
  readonly ui = signal<UiState>({
    catalogSearch: "",
    catalogCategory: "All",
    selectedVariants: {},
    couponInput: "",
    returnReason: "",
    supportSearch: "",
    supportSearched: false,
    supportResultIds: [],
    selectedSupportOrderId: "",
    selectedFulfillmentOrderId: "ORD-1002",
    supportNoteDraft: "",
    inventoryDraft: {},
    exportedLog: ""
  });

  readonly toasts = signal<Toast[]>([]);

  patchUi(patch: Partial<UiState>): void {
    this.ui.update((current) => ({ ...current, ...patch }));
  }

  patchSelectedVariant(productId: string, variant: string): void {
    this.ui.update((current) => ({
      ...current,
      selectedVariants: {
        ...current.selectedVariants,
        [productId]: variant
      }
    }));
  }

  patchInventoryDraft(key: string, quantity: number): void {
    this.ui.update((current) => ({
      ...current,
      inventoryDraft: {
        ...current.inventoryDraft,
        [key]: quantity
      }
    }));
  }

  showToast(message: string): void {
    const id = `toast-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    this.toasts.update((current) => [...current, { id, message }]);
    window.setTimeout(() => {
      this.toasts.update((current) => current.filter((toast) => toast.id !== id));
    }, 2000);
  }
}
