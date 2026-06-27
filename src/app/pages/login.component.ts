import { CommonModule } from "@angular/common";
import { Component } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { AuthService } from "../services/auth.service";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { Role } from "../models";

interface LoginPreset {
  label: string;
  email: string;
  role: Role;
}

@Component({
  selector: "commerceops-login",
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <main class="login-page">
      <section class="login-panel">
        <div>
          <p class="eyebrow">CommerceOps</p>
          <h1>Sign in to run QA scenarios</h1>
          <p class="meta">Use the account assigned to the scenario.</p>
        </div>

        <form (ngSubmit)="submit()" class="login-form">
          <label class="field">
            <span>Email</span>
            <input id="email" name="email" type="email" autocomplete="username" data-testid="login-email" [(ngModel)]="email" required>
          </label>
          <label class="field">
            <span>Password</span>
            <input id="password" name="password" type="password" autocomplete="current-password" data-testid="login-password" [(ngModel)]="password" required>
          </label>
          <button class="primary" type="submit" data-testid="login-submit" [disabled]="busy">{{ busy ? "Signing in..." : "Sign in" }}</button>
          <div class="notice danger" *ngIf="error">{{ error }}</div>
        </form>

        <div class="account-strip">
          <button class="secondary" type="button" *ngFor="let account of presets" [attr.data-testid]="'login-preset-' + account.role" (click)="usePreset(account)">
            {{ account.label }}
          </button>
        </div>
      </section>
    </main>
  `
})
export class LoginComponent {
  email = "customer@example.com";
  password = "commerce-demo";
  busy = false;
  error = "";

  readonly presets: LoginPreset[] = [
    { label: "Customer", email: "customer@example.com", role: "customer" },
    { label: "Support", email: "support@example.com", role: "support" },
    { label: "Operations", email: "ops@example.com", role: "operations" }
  ];

  constructor(
    private readonly api: CommerceOpsApiService,
    private readonly auth: AuthService,
    private readonly ui: AppStateService,
    private readonly router: Router
  ) {}

  usePreset(account: LoginPreset): void {
    this.email = account.email;
    this.password = "commerce-demo";
  }

  async submit(): Promise<void> {
    this.busy = true;
    this.error = "";
    try {
      const user = await this.api.login(this.email, this.password);
      this.ui.showToast(`Logged in as ${user.role}.`);
      await this.router.navigate([this.auth.defaultRoute(user.role)]);
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Login failed.";
    } finally {
      this.busy = false;
    }
  }
}
