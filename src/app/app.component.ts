import { CommonModule } from "@angular/common";
import { Component, OnInit } from "@angular/core";
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from "@angular/router";
import { AppStateService } from "./services/app-state.service";
import { CommerceOpsApiService } from "./services/commerceops-api.service";
import { AuthService } from "./services/auth.service";
import { cartCount } from "./utils";

@Component({
  selector: "co-root",
  standalone: true,
  imports: [CommonModule, RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <div class="app-shell">
      <header class="topbar" *ngIf="!isLoginRoute()">
        <div class="topbar-inner">
          <a class="brand" [routerLink]="homeRoute()">
            <strong>CommerceOps</strong>
            <span>Backend-verified QA demo</span>
          </a>

          <nav class="nav" *ngIf="api.user() as user">
            <a *ngIf="user.role === 'customer'" routerLink="/store" routerLinkActive="active">Store</a>
            <a *ngIf="user.role === 'customer'" routerLink="/orders" routerLinkActive="active">Orders</a>
            <a *ngIf="user.role === 'customer'" routerLink="/cart" routerLinkActive="active">Cart ({{ cartCount() }})</a>
            <a *ngIf="user.role === 'support'" routerLink="/support" routerLinkActive="active">Support</a>
            <a *ngIf="user.role === 'operations'" routerLink="/ops/inventory" routerLinkActive="active">Inventory</a>
            <a *ngIf="user.role === 'operations'" routerLink="/ops/fulfillment" routerLinkActive="active">Fulfillment</a>
            <a *ngIf="user.role === 'operations'" routerLink="/reports" routerLinkActive="active">Reports</a>
          </nav>

          <div class="session-chip" *ngIf="api.user() as user">
            <span>{{ user.name }}</span>
            <strong>{{ user.role }}</strong>
            <button class="secondary" type="button" (click)="reset()">Reset</button>
            <button class="secondary" type="button" (click)="logout()">Logout</button>
          </div>
        </div>
      </header>

      <router-outlet></router-outlet>

      <div class="toast-stack" aria-live="polite">
        <div class="toast" *ngFor="let toast of ui.toasts()">{{ toast.message }}</div>
      </div>
    </div>
  `
})
export class AppComponent implements OnInit {
  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService,
    private readonly auth: AuthService,
    private readonly router: Router
  ) {}

  ngOnInit(): void {
    void this.api.loadSession().catch(() => undefined);
  }

  cartCount(): number {
    return cartCount(this.api.state());
  }

  homeRoute(): string {
    const user = this.api.user();
    return user ? this.auth.defaultRoute(user.role) : "/login";
  }

  isLoginRoute(): boolean {
    return this.router.url.startsWith("/login");
  }

  async logout(): Promise<void> {
    await this.api.logout();
    this.ui.showToast("Logged out.");
    await this.router.navigate(["/login"]);
  }

  async reset(): Promise<void> {
    await this.api.reset();
    this.ui.showToast("QA demo state reset.");
    await this.router.navigate(["/login"]);
  }
}
