import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Order } from "../models";
import { money } from "../utils";

@Component({
  selector: "commerceops-fulfillment",
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Fulfillment</h1>
          <p>Hazmat orders cannot ship until shipping is corrected by operations.</p>
        </div>
      </div>

      <section class="two-column">
        <article class="panel">
          <button
            class="secondary fulfillment-row"
            type="button"
            *ngFor="let order of actionableOrders()"
            [attr.data-testid]="'fulfillment-order-' + order.id"
            [class.active]="selectedOrder()?.id === order.id"
            (click)="select(order.id)">
            <span>{{ order.id }}</span>
            <strong>{{ order.items[0].productName }}</strong>
            <small>{{ order.shippingMethod }} · {{ order.fulfillmentStatus }}</small>
          </button>
        </article>

        <aside class="panel" *ngIf="selectedOrder() as order">
          <h2>{{ order.id }}</h2>
          <p class="meta">{{ order.customerName }} · {{ money(order.total) }}</p>
          <div class="badge-row">
            <span class="badge">{{ order.shippingMethod }}</span>
            <span class="badge" [class.danger]="isBlocked(order)">{{ order.fulfillmentStatus }}</span>
            <span class="badge warn" *ngIf="isBlocked(order)">Blocked</span>
          </div>
          <ul class="note-list">
            <li *ngFor="let item of order.items">{{ item.quantity }} × {{ item.productName }} ({{ item.variant }})</li>
          </ul>
          <div class="actions">
            <button class="secondary" type="button" data-testid="fulfillment-pack" (click)="act(order, 'packed')">Mark packed</button>
            <button class="primary" type="button" data-testid="fulfillment-ship" (click)="act(order, 'shipped')">Ship</button>
            <button class="secondary" type="button" data-testid="fulfillment-fix-shipping" *ngIf="isBlocked(order)" (click)="act(order, 'fix-shipping')">Fix shipping</button>
          </div>
          <div class="notice danger" *ngIf="error">{{ error }}</div>
        </aside>
      </section>
    </main>
  `
})
export class FulfillmentComponent implements OnInit {
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;

  actionableOrders(): Order[] {
    const state = this.api.state();
    if (!state) {
      return [];
    }
    return state.orders.filter((order) => ["paid", "pending", "partial", "packed", "blocked"].includes(order.fulfillmentStatus));
  }

  selectedOrder(): Order | undefined {
    const selected = this.ui.ui().selectedFulfillmentOrderId || this.actionableOrders()[0]?.id;
    return this.api.state()?.orders.find((order) => order.id === selected);
  }

  select(id: string): void {
    this.ui.patchUi({ selectedFulfillmentOrderId: id });
  }

  isBlocked(order: Order): boolean {
    const state = this.api.state();
    if (!state) {
      return false;
    }
    const hazmat = order.items.some((item) => state.products.find((product) => product.id === item.productId)?.isHazmat);
    return hazmat && order.shippingMethod !== "standard";
  }

  async act(order: Order, action: "packed" | "shipped" | "fix-shipping"): Promise<void> {
    this.error = "";
    try {
      await this.api.request(`/orders/${encodeURIComponent(order.id)}/fulfillment`, { action });
      this.ui.showToast(action === "fix-shipping" ? "Shipping fixed." : "Fulfillment updated.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Fulfillment action failed.";
    }
  }
}
