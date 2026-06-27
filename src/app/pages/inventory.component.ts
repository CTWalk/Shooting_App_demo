import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Product } from "../models";
import { money } from "../utils";

@Component({
  selector: "commerceops-inventory",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Inventory</h1>
          <p>Operations stock updates change later customer availability.</p>
        </div>
      </div>

      <section class="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Price</th>
              <th>Variant</th>
              <th>Current</th>
              <th>New stock</th>
            </tr>
          </thead>
          <tbody>
            <ng-container *ngFor="let product of state.products">
              <tr *ngFor="let variant of product.variants">
                <td>
                  <strong>{{ product.name }}</strong>
                  <div class="meta">{{ product.category }}</div>
                </td>
                <td>{{ money(product.price) }}</td>
                <td>{{ variant }}</td>
                <td>
                  <span class="badge" [class.danger]="product.stockByVariant[variant] === 0">{{ product.stockByVariant[variant] || 0 }}</span>
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    [attr.data-testid]="'inventory-stock-' + product.id + '-' + variant"
                    [ngModel]="draft(product, variant)"
                    (ngModelChange)="setDraft(product, variant, $event)">
                </td>
              </tr>
            </ng-container>
          </tbody>
        </table>
      </section>

      <div class="actions">
        <button class="primary" type="button" data-testid="inventory-save" (click)="save()">Save inventory</button>
        <button class="secondary" type="button" data-testid="inventory-reload" (click)="api.loadState()">Refresh</button>
      </div>
      <div class="notice danger" *ngIf="error">{{ error }}</div>

      <section class="panel" *ngIf="state.inventoryEvents.length">
        <h2>Recent inventory events</h2>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Time</th><th>Product</th><th>Variant</th><th>Before</th><th>After</th></tr></thead>
            <tbody>
              <tr *ngFor="let event of state.inventoryEvents.slice().reverse()">
                <td>{{ event.timestamp }}</td>
                <td>{{ event.productId }}</td>
                <td>{{ event.variant }}</td>
                <td>{{ event.quantityBefore }}</td>
                <td>{{ event.quantityAfter }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  `
})
export class InventoryComponent implements OnInit {
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;

  key(product: Product, variant: string): string {
    return `${product.id}::${variant}`;
  }

  draft(product: Product, variant: string): number {
    const key = this.key(product, variant);
    return this.ui.ui().inventoryDraft[key] ?? Number(product.stockByVariant[variant] || 0);
  }

  setDraft(product: Product, variant: string, value: number | string): void {
    this.ui.patchInventoryDraft(this.key(product, variant), Number(value));
  }

  async save(): Promise<void> {
    const state = this.api.state();
    if (!state) {
      return;
    }
    const updates = state.products.flatMap((product) => product.variants.map((variant) => ({
      productId: product.id,
      variant,
      quantity: this.draft(product, variant)
    })));

    this.error = "";
    try {
      await this.api.request("/inventory", { updates }, "PATCH");
      this.ui.showToast("Inventory saved.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Inventory save failed.";
    }
  }
}
