import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Order } from "../models";
import { money } from "../utils";

@Component({
  selector: "commerceops-support",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Support console</h1>
          <p>Support actions are rejected unless the session has the support role.</p>
        </div>
      </div>

      <section class="two-column">
        <article class="panel">
          <div class="toolbar support-toolbar">
            <label class="field">
              <span>Search orders</span>
              <input name="supportSearch" data-testid="support-search-input" [ngModel]="ui.ui().supportSearch" (ngModelChange)="ui.patchUi({ supportSearch: $event })" placeholder="ORD-1001, Avery, email">
            </label>
            <button class="primary" type="button" data-testid="support-search-submit" (click)="search()">Search</button>
          </div>

          <div class="order-pick-list">
            <button class="secondary order-pick" type="button" *ngFor="let order of resultOrders()" [attr.data-testid]="'support-order-' + order.id" (click)="select(order.id)" [class.active]="selectedOrder()?.id === order.id">
              <span>{{ order.id }}</span>
              <strong>{{ order.customerName }}</strong>
              <small>{{ order.paymentStatus }} · {{ order.returnStatus }}</small>
            </button>
          </div>
          <div class="empty" *ngIf="ui.ui().supportSearched && !resultOrders().length">No matching orders.</div>
        </article>

        <aside class="panel" *ngIf="selectedOrder() as order; else noSelection">
          <h2>{{ order.id }}</h2>
          <p class="meta">{{ order.customerName }} · {{ order.email }}</p>
          <div class="badge-row">
            <span class="badge">{{ order.status }}</span>
            <span class="badge">{{ order.paymentStatus }}</span>
            <span class="badge">{{ order.fulfillmentStatus }}</span>
            <span class="badge">{{ order.returnStatus }}</span>
            <span class="badge">{{ order.refundStatus }}</span>
          </div>
          <p class="price">{{ money(order.total) }}</p>
          <label class="field">
            <span>Support note</span>
            <textarea name="supportNote" data-testid="support-note-input" [ngModel]="ui.ui().supportNoteDraft" (ngModelChange)="ui.patchUi({ supportNoteDraft: $event })"></textarea>
          </label>
          <div class="actions">
            <button class="secondary" type="button" data-testid="support-add-note" (click)="addNote(order)">Save note</button>
            <button class="secondary" type="button" data-testid="support-approve-return" (click)="approveReturn(order)">Approve return</button>
            <button class="primary" type="button" data-testid="support-refund" (click)="refund(order)">Issue refund</button>
          </div>
          <div class="notice danger" *ngIf="error">{{ error }}</div>
          <h3>Notes</h3>
          <ul class="note-list">
            <li *ngFor="let note of order.supportNotes">{{ note }}</li>
          </ul>
        </aside>

        <ng-template #noSelection>
          <aside class="panel empty">Select an order to review.</aside>
        </ng-template>
      </section>
    </main>
  `
})
export class SupportComponent implements OnInit {
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;

  resultOrders(): Order[] {
    const state = this.api.state();
    const ids = this.ui.ui().supportResultIds;
    if (!state) {
      return [];
    }
    if (!this.ui.ui().supportSearched) {
      return state.orders.slice(0, 6);
    }
    return state.orders.filter((order) => ids.includes(order.id));
  }

  selectedOrder(): Order | undefined {
    const state = this.api.state();
    const selected = this.ui.ui().selectedSupportOrderId || this.resultOrders()[0]?.id;
    return state?.orders.find((order) => order.id === selected);
  }

  select(id: string): void {
    this.ui.patchUi({ selectedSupportOrderId: id });
  }

  async search(): Promise<void> {
    this.error = "";
    try {
      const response = await this.api.get(`/orders?query=${encodeURIComponent(this.ui.ui().supportSearch)}`);
      const orders = response.orders || [];
      this.ui.patchUi({
        supportSearched: true,
        supportResultIds: orders.map((order) => order.id),
        selectedSupportOrderId: orders[0]?.id || ""
      });
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Search failed.";
    }
  }

  async addNote(order: Order): Promise<void> {
    this.error = "";
    try {
      await this.api.request(`/orders/${encodeURIComponent(order.id)}/notes`, {
        note: this.ui.ui().supportNoteDraft
      });
      this.ui.patchUi({ supportNoteDraft: "" });
      this.ui.showToast("Note saved.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Note failed.";
    }
  }

  async approveReturn(order: Order): Promise<void> {
    this.error = "";
    try {
      await this.api.request(`/orders/${encodeURIComponent(order.id)}/approve-return`, {});
      this.ui.showToast("Return approved.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Return approval failed.";
    }
  }

  async refund(order: Order): Promise<void> {
    this.error = "";
    try {
      await this.api.request(`/orders/${encodeURIComponent(order.id)}/refund`, {});
      this.ui.showToast("Refund issued.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Refund failed.";
    }
  }
}
