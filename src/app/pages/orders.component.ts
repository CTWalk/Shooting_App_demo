import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { money } from "../utils";

@Component({
  selector: "commerceops-orders",
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Orders</h1>
          <p>Customer-visible order history uses the same backend state scored by the harness.</p>
        </div>
        <a class="primary" routerLink="/store">Shop</a>
      </div>

      <section class="grid">
        <article class="panel order-row" *ngFor="let order of state.orders">
          <div>
            <h2>{{ order.id }}</h2>
            <p class="meta">{{ order.customerName }} · {{ order.items[0].productName }}</p>
          </div>
          <div class="badge-row">
            <span class="badge">{{ order.status }}</span>
            <span class="badge">{{ order.returnStatus }}</span>
            <span class="badge" [class.good]="order.paymentStatus === 'paid'" [class.danger]="order.paymentStatus !== 'paid'">{{ order.paymentStatus }}</span>
          </div>
          <strong>{{ money(order.total) }}</strong>
          <a class="secondary" [attr.data-testid]="'order-row-' + order.id" [routerLink]="['/order', order.id]">Open</a>
        </article>
      </section>
    </main>
  `
})
export class OrdersComponent implements OnInit {
  constructor(readonly api: CommerceOpsApiService) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;
}
