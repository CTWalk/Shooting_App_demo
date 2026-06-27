import { CommonModule } from "@angular/common";
import { Component, CUSTOM_ELEMENTS_SCHEMA, OnInit } from "@angular/core";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Product } from "../models";
import { money, totalStock, variantAvailable } from "../utils";

@Component({
  selector: "commerceops-product",
  standalone: true,
  imports: [CommonModule, RouterLink],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main class="page" *ngIf="product() as product">
      <div class="page-heading">
        <div>
          <h1>{{ product.name }}</h1>
          <p>{{ product.description }}</p>
        </div>
        <a class="secondary" data-testid="product-back" routerLink="/store">Back to store</a>
      </div>

      <section class="two-column">
        <article class="panel">
          <div class="product-art hero-art" [ngClass]="product.imageKind" [attr.data-kind]="product.imageLabel"></div>
          <div class="badge-row product-detail-badges">
            <span class="badge">{{ product.category }}</span>
            <span class="badge">{{ totalStock(product) }} available</span>
            <span class="badge warn" *ngIf="product.shippingClass === 'bulky'">Quote required</span>
            <span class="badge danger" *ngIf="product.isHazmat">No express shipping</span>
          </div>
        </article>

        <aside class="panel">
          <p class="price">{{ money(product.price) }}</p>
          <div class="field">
            <span>{{ product.requiresSizePicker ? "Size" : "Variant" }}</span>
            <size-picker
              *ngIf="product.requiresSizePicker; else nativeVariants"
              data-testid="product-size-picker"
              [attr.variants]="json(product.variants)"
              [attr.stock]="json(product.stockByVariant)"
              [attr.selected]="selectedVariant(product)"
              (variantchange)="onSizePicker(product, $event)">
            </size-picker>
            <ng-template #nativeVariants>
              <div class="variant-row">
                <button
                  type="button"
                  *ngFor="let variant of product.variants"
                  [attr.data-testid]="'product-variant-' + variant"
                  [class.active]="selectedVariant(product) === variant"
                  [disabled]="!variantAvailable(product, variant)"
                  (click)="selectVariant(product, variant)">
                  {{ variant }} · {{ product.stockByVariant[variant] || 0 }}
                </button>
              </div>
            </ng-template>
          </div>
          <div class="notice" *ngIf="selectedVariant(product)">
            Selected {{ selectedVariant(product) }}
          </div>
          <div class="actions">
            <button class="primary" type="button" data-testid="product-add-to-cart" [disabled]="busy || !selectedVariant(product)" (click)="addToCart(product)">
              Add to cart
            </button>
            <a class="secondary" routerLink="/cart">Cart</a>
          </div>
          <div class="notice danger" *ngIf="error">{{ error }}</div>
        </aside>
      </section>
    </main>
  `
})
export class ProductComponent implements OnInit {
  busy = false;
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService,
    private readonly route: ActivatedRoute,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;
  totalStock = totalStock;
  variantAvailable = variantAvailable;

  product(): Product | undefined {
    const id = this.route.snapshot.paramMap.get("id");
    return this.api.state()?.products.find((product) => product.id === id);
  }

  selectedVariant(product: Product): string {
    return this.ui.ui().selectedVariants[product.id] || "";
  }

  json(value: unknown): string {
    return JSON.stringify(value);
  }

  onSizePicker(product: Product, event: Event): void {
    const detail = (event as CustomEvent<{ variant?: string }>).detail;
    if (detail?.variant) {
      this.selectVariant(product, detail.variant);
    }
  }

  selectVariant(product: Product, variant: string): void {
    this.ui.patchSelectedVariant(product.id, variant);
    void this.api.logEvent("variant_selected", {
      entityType: "product",
      entityId: product.id,
      variant
    });
  }

  async addToCart(product: Product): Promise<void> {
    this.busy = true;
    this.error = "";
    try {
      const response = await this.api.request("/cart/items", {
        productId: product.id,
        variant: this.selectedVariant(product)
      });
      this.ui.showToast(response.message || "Added to cart.");
      await this.router.navigate(["/cart"]);
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Could not add item.";
    } finally {
      this.busy = false;
    }
  }
}
