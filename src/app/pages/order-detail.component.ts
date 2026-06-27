import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Order } from "../models";
import { money } from "../utils";

@Component({
  selector: "commerceops-order-detail",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="page" *ngIf="order() as order">
      <div class="page-heading">
        <div>
          <h1>{{ order.id }}</h1>
          <p>{{ order.customerName }} · {{ order.email }}</p>
        </div>
        <a class="secondary" routerLink="/orders">Back to orders</a>
      </div>

      <section class="two-column">
        <article class="panel">
          <h2>Items</h2>
          <table>
            <thead>
              <tr><th>Product</th><th>Variant</th><th>Qty</th><th>Price</th></tr>
            </thead>
            <tbody>
              <tr *ngFor="let item of order.items">
                <td>{{ item.productName }}</td>
                <td>{{ item.variant }}</td>
                <td>{{ item.quantity }}</td>
                <td>{{ money(item.price) }}</td>
              </tr>
            </tbody>
          </table>
          <div class="badge-row status-row">
            <span class="badge">{{ order.status }}</span>
            <span class="badge">{{ order.fulfillmentStatus }}</span>
            <span class="badge">{{ order.returnStatus }}</span>
            <span class="badge">{{ order.refundStatus }}</span>
          </div>
        </article>

        <aside class="panel">
          <h2>Total {{ money(order.total) }}</h2>
          <label class="field">
            <span>Return reason</span>
            <textarea name="returnReason" data-testid="order-return-reason" [ngModel]="ui.ui().returnReason" (ngModelChange)="ui.patchUi({ returnReason: $event })"></textarea>
          </label>
          <div class="actions">
            <button class="primary" type="button" data-testid="order-request-return" [disabled]="order.returnStatus !== 'none'" (click)="requestReturn(order)">Request return</button>
          </div>
          <div class="notice danger" *ngIf="error">{{ error }}</div>
          <div class="notice good" *ngIf="order.returnStatus === 'requested'">Return request is recorded in backend state.</div>
        </aside>
      </section>
    </main>
  `
})
export class OrderDetailComponent implements OnInit {
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService,
    private readonly route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;

  order(): Order | undefined {
    const id = this.route.snapshot.paramMap.get("id");
    return this.api.state()?.orders.find((order) => order.id === id);
  }

  async requestReturn(order: Order): Promise<void> {
    this.error = "";
    try {
      await this.api.request(`/orders/${encodeURIComponent(order.id)}/return-request`, {
        reason: this.ui.ui().returnReason
      });
      this.ui.showToast("Return request saved.");
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Return request failed.";
    }
  }
}
