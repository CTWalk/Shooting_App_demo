import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { CartLine } from "../models";
import { lineTotal, money, productForLine } from "../utils";

@Component({
  selector: "commerceops-cart",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Cart</h1>
          <p>Cart, coupon, and totals are durable backend state.</p>
        </div>
        <a class="secondary" routerLink="/store">Continue shopping</a>
      </div>

      <section class="two-column">
        <div class="panel">
          <div class="empty" *ngIf="!state.cart.length">Your cart is empty.</div>
          <div class="cart-line" *ngFor="let line of state.cart">
            <div>
              <h3>{{ productName(line) }}</h3>
              <p class="meta">{{ line.variant }} · {{ money(lineTotal(state, line)) }}</p>
            </div>
            <div class="qty">
              <button class="secondary" type="button" [attr.data-testid]="'cart-qty-decrement-' + line.lineId" (click)="updateQty(line, line.quantity - 1)">−</button>
              <strong>{{ line.quantity }}</strong>
              <button class="secondary" type="button" [attr.data-testid]="'cart-qty-increment-' + line.lineId" (click)="updateQty(line, line.quantity + 1)">+</button>
            </div>
            <button class="danger" type="button" [attr.data-testid]="'cart-remove-' + line.lineId" (click)="remove(line)">Remove</button>
          </div>
        </div>

        <aside class="panel">
          <h2>Order summary</h2>
          <label class="field coupon-field">
            <span>Coupon</span>
            <input name="coupon" data-testid="cart-coupon-input" [ngModel]="ui.ui().couponInput" (ngModelChange)="ui.patchUi({ couponInput: $event })" placeholder="SAVE10, FREESHIP, WELCOME20">
          </label>
          <div class="actions">
            <button class="secondary" type="button" data-testid="cart-coupon-apply" (click)="applyCoupon()">Apply coupon</button>
          </div>
          <div class="notice warn" *ngIf="state.coupon?.code === 'WELCOME20'">
            Coupon received. Eligibility check completed.
          </div>
          <div class="notice" *ngIf="state.summaries.cart.couponMessage">
            {{ state.summaries.cart.couponMessage }}
          </div>

          <div class="summary-list">
            <div class="summary-line"><span>Subtotal</span><strong>{{ money(state.summaries.cart.subtotal) }}</strong></div>
            <div class="summary-line"><span>Discount</span><strong>-{{ money(state.summaries.cart.itemDiscount + state.summaries.cart.shippingDiscount) }}</strong></div>
            <div class="summary-line"><span>Estimated shipping</span><strong>{{ money(state.summaries.cart.shipping) }}</strong></div>
            <div class="summary-line total"><span>Total</span><strong>{{ money(state.summaries.cart.total) }}</strong></div>
          </div>

          <div class="actions">
            <button class="primary" type="button" data-testid="cart-checkout" [disabled]="!state.cart.length" (click)="checkout()">Checkout</button>
          </div>
        </aside>
      </section>
    </main>
  `
})
export class CartComponent implements OnInit {
  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    void this.api.loadState();
  }

  money = money;
  lineTotal = lineTotal;

  productName(line: CartLine): string {
    return productForLine(this.api.state(), line)?.name || line.productId;
  }

  async updateQty(line: CartLine, quantity: number): Promise<void> {
    await this.api.request(`/cart/items/${encodeURIComponent(line.lineId)}`, { quantity }, "PATCH");
  }

  async remove(line: CartLine): Promise<void> {
    await this.api.request(`/cart/items/${encodeURIComponent(line.lineId)}`, {}, "DELETE");
  }

  async applyCoupon(): Promise<void> {
    const response = await this.api.request("/coupons/apply", { code: this.ui.ui().couponInput });
    this.ui.showToast(response.message || "Coupon checked.");
  }

  async checkout(): Promise<void> {
    await this.api.request("/checkout/start", {});
    await this.router.navigate(["/checkout"]);
  }
}
