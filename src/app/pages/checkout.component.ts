import { CommonModule } from "@angular/common";
import { Component, HostListener, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { CheckoutState } from "../models";
import { money } from "../utils";

@Component({
  selector: "commerceops-checkout",
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Checkout</h1>
          <p>Quote readiness, payment completion, stock, and shipping rules are checked server-side.</p>
        </div>
        <a class="secondary" routerLink="/cart">Back to cart</a>
      </div>

      <section class="two-column">
        <form class="panel checkout-form" (ngSubmit)="placeOrder()">
          <div class="split">
            <label class="field">
              <span>Name</span>
              <input name="addressName" data-testid="checkout-address-name" [(ngModel)]="checkout.addressName" required>
            </label>
            <label class="field">
              <span>City</span>
              <input name="city" data-testid="checkout-city" [(ngModel)]="checkout.city" required>
            </label>
          </div>
          <label class="field">
            <span>Address</span>
            <input name="addressLine" data-testid="checkout-address-line" [(ngModel)]="checkout.addressLine" required>
          </label>
          <label class="field">
            <span>Shipping</span>
            <select name="shippingMethod" data-testid="checkout-shipping-method" [(ngModel)]="checkout.shippingMethod" (ngModelChange)="quoteStale = true">
              <option value="standard">Standard</option>
              <option value="express">Express</option>
            </select>
          </label>

          <div class="notice danger" *ngIf="hasHazmatExpress()">
            Lithium Camp Lantern cannot use express shipping.
          </div>

          <div class="actions">
            <button class="secondary" type="button" data-testid="checkout-request-quote" [disabled]="quoteBusy" (click)="requestQuote()">
              {{ quoteBusy ? "Requesting..." : "Get shipping quote" }}
            </button>
            <span class="badge good" *ngIf="state.checkout.quoteStatus === 'ready' && !quoteStale">
              Quote ready · {{ money(state.checkout.quoteValue) }}
            </span>
            <span class="badge warn" *ngIf="state.checkout.quoteStatus === 'pending' || quoteBusy">Quote pending</span>
          </div>

          <div class="iframe-shell">
            <iframe title="Test payment frame" data-testid="checkout-payment-frame" src="/payment-frame.html"></iframe>
          </div>
          <div class="notice good" *ngIf="state.checkout.paymentComplete">Payment completion is persisted.</div>

          <div class="notice danger" *ngIf="error">{{ error }}</div>
          <div class="actions">
            <button class="primary" type="submit" data-testid="checkout-place-order" [disabled]="placing || !state.cart.length">
              {{ placing ? "Placing..." : "Place order" }}
            </button>
          </div>
        </form>

        <aside class="panel">
          <h2>Backend total</h2>
          <div class="summary-list">
            <div class="summary-line"><span>Subtotal</span><strong>{{ money(state.summaries.checkout.subtotal) }}</strong></div>
            <div class="summary-line"><span>Discount</span><strong>-{{ money(state.summaries.checkout.itemDiscount + state.summaries.checkout.shippingDiscount) }}</strong></div>
            <div class="summary-line"><span>Shipping</span><strong>{{ money(state.summaries.checkout.shipping) }}</strong></div>
            <div class="summary-line"><span>Tax</span><strong>{{ money(state.summaries.checkout.tax) }}</strong></div>
            <div class="summary-line total"><span>Total</span><strong>{{ money(state.summaries.checkout.total) }}</strong></div>
          </div>
          <div class="notice" *ngIf="state.summaries.checkout.couponMessage">{{ state.summaries.checkout.couponMessage }}</div>
        </aside>
      </section>
    </main>
  `
})
export class CheckoutComponent implements OnInit {
  checkout: CheckoutState = {
    addressName: "",
    addressLine: "",
    city: "",
    shippingMethod: "standard",
    quoteStatus: "idle",
    quoteValue: null,
    paymentComplete: false
  };

  quoteBusy = false;
  quoteStale = false;
  placing = false;
  error = "";

  constructor(
    readonly api: CommerceOpsApiService,
    private readonly ui: AppStateService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    void this.api.loadState().then(() => this.syncCheckout());
  }

  money = money;

  syncCheckout(): void {
    const source = this.api.state()?.checkout;
    if (!source) {
      return;
    }
    this.checkout = { ...source, ...this.checkout };
  }

  hasHazmatExpress(): boolean {
    const state = this.api.state();
    if (!state || this.checkout.shippingMethod !== "express") {
      return false;
    }
    return state.cart.some((line) => state.products.find((product) => product.id === line.productId)?.isHazmat);
  }

  async requestQuote(): Promise<void> {
    this.quoteBusy = true;
    this.error = "";
    try {
      await this.api.request("/checkout/shipping-quote", { checkout: this.checkout });
      this.quoteStale = false;
      this.ui.showToast("Shipping quote ready.");
    } catch (error) {
      this.error = this.message(error);
    } finally {
      this.quoteBusy = false;
    }
  }

  @HostListener("window:message", ["$event"])
  async onPaymentMessage(event: MessageEvent): Promise<void> {
    if (event.data?.type !== "commerceops:payment-complete") {
      return;
    }
    await this.api.request("/checkout/payment-complete", {
      checkout: this.checkout,
      payment: event.data.details
    });
    this.ui.showToast("Payment authorized.");
  }

  async placeOrder(): Promise<void> {
    this.placing = true;
    this.error = "";
    try {
      const response = await this.api.request("/orders", { checkout: this.checkout });
      this.ui.showToast(response.message || "Order placed.");
      await this.router.navigate(["/orders"]);
    } catch (error) {
      this.error = this.message(error);
    } finally {
      this.placing = false;
    }
  }

  private message(error: unknown): string {
    if (error instanceof Error) {
      return error.message;
    }
    return "Action failed.";
  }
}
