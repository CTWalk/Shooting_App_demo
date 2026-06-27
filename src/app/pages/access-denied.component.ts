import { CommonModule } from "@angular/common";
import { Component } from "@angular/core";
import { RouterLink } from "@angular/router";
import { CommerceOpsApiService } from "../services/commerceops-api.service";

@Component({
  selector: "commerceops-access-denied",
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <main class="page">
      <section class="panel access-panel">
        <h1>Access denied</h1>
        <p class="meta">This session cannot open that workspace.</p>
        <div class="actions">
          <a class="secondary" routerLink="/login">Use another account</a>
          <a class="primary" *ngIf="api.user()?.role === 'customer'" routerLink="/store">Go to store</a>
          <a class="primary" *ngIf="api.user()?.role === 'support'" routerLink="/support">Go to support</a>
          <a class="primary" *ngIf="api.user()?.role === 'operations'" routerLink="/ops/inventory">Go to inventory</a>
        </div>
      </section>
    </main>
  `
})
export class AccessDeniedComponent {
  constructor(readonly api: CommerceOpsApiService) {}
}
