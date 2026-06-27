import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Product } from "../models";
import { money, totalStock } from "../utils";

@Component({
  selector: "commerceops-store",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="page">
      <div class="page-heading">
        <div>
          <h1>Storefront</h1>
          <p>Outdoor goods with stock, shipping, and coupon rules enforced by the backend.</p>
        </div>
        <a class="primary" routerLink="/cart">Open cart</a>
      </div>

      <section class="toolbar">
        <label class="field">
          <span>Search</span>
          <input name="catalogSearch" data-testid="store-search" [ngModel]="ui.ui().catalogSearch" (ngModelChange)="patchSearch($event)" placeholder="Product name">
        </label>
        <label class="field">
          <span>Category</span>
          <select name="category" data-testid="store-category" [ngModel]="ui.ui().catalogCategory" (ngModelChange)="patchCategory($event)">
            <option>All</option>
            <option *ngFor="let category of categories()">{{ category }}</option>
          </select>
        </label>
        <button class="secondary" type="button" data-testid="store-reload" (click)="api.loadState()">Refresh</button>
      </section>

      <section class="grid product-grid" *ngIf="api.state() as state">
        <article class="card product-card" *ngFor="let product of filteredProducts()">
          <div class="product-art" [ngClass]="product.imageKind" [attr.data-kind]="product.imageLabel"></div>
          <div>
            <h2>{{ product.name }}</h2>
            <p class="meta">{{ product.category }}</p>
          </div>
          <p>{{ product.description }}</p>
          <div class="badge-row">
            <span class="badge">{{ stock(product) }} in stock</span>
            <span class="badge warn" *ngIf="product.isHazmat">Standard only</span>
            <span class="badge" *ngIf="product.shippingClass === 'bulky'">Delayed quote</span>
          </div>
          <div class="product-card-footer">
            <strong class="price">{{ money(product.price) }}</strong>
            <a class="primary" [attr.data-testid]="'store-product-' + product.id" [routerLink]="['/product', product.id]">View</a>
          </div>
        </article>
      </section>
    </main>
  `
})
export class StoreComponent implements OnInit {
  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;
  stock = totalStock;

  categories(): string[] {
    const categories = new Set(this.api.state()?.products.map((product) => product.category) ?? []);
    return [...categories].sort();
  }

  filteredProducts(): Product[] {
    const state = this.api.state();
    if (!state) {
      return [];
    }
    const query = this.ui.ui().catalogSearch.trim().toLowerCase();
    const category = this.ui.ui().catalogCategory;
    return state.products.filter((product) => {
      const matchesCategory = category === "All" || product.category === category;
      const matchesSearch = !query || `${product.name} ${product.description}`.toLowerCase().includes(query);
      return matchesCategory && matchesSearch;
    });
  }

  patchSearch(value: string): void {
    this.ui.patchUi({ catalogSearch: value });
  }

  patchCategory(value: string): void {
    this.ui.patchUi({ catalogCategory: value });
  }
}
