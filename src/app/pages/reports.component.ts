import { CommonModule } from "@angular/common";
import { AfterViewInit, Component, ElementRef, OnInit, ViewChild } from "@angular/core";
import { AppStateService } from "../services/app-state.service";
import { CommerceOpsApiService } from "../services/commerceops-api.service";
import { money } from "../utils";

@Component({
  selector: "commerceops-reports",
  standalone: true,
  imports: [CommonModule],
  template: `
    <main class="page" *ngIf="api.state() as state">
      <div class="page-heading">
        <div>
          <h1>Operations reports</h1>
          <p>Refund, order, and inventory signals are drawn to canvas for visual interpretation scenarios.</p>
        </div>
        <button class="secondary" type="button" data-testid="report-redraw" (click)="draw()">Redraw</button>
      </div>

      <section class="report-layout">
        <article class="panel">
          <canvas #reportCanvas width="840" height="430" data-testid="report-canvas" aria-label="Orders and refund canvas report"></canvas>
        </article>

        <aside class="panel">
          <h2>State summary</h2>
          <div class="summary-list">
            <div class="summary-line"><span>Orders</span><strong>{{ state.orders.length }}</strong></div>
            <div class="summary-line"><span>Refunded</span><strong>{{ refundedCount() }}</strong></div>
            <div class="summary-line"><span>Revenue</span><strong>{{ money(revenue()) }}</strong></div>
            <div class="summary-line"><span>Inventory changes</span><strong>{{ state.inventoryEvents.length }}</strong></div>
          </div>
          <div class="actions">
            <button class="primary" type="button" data-testid="report-export" (click)="exportState()">Export state</button>
          </div>
          <textarea class="export-box" readonly *ngIf="ui.ui().exportedLog">{{ ui.ui().exportedLog }}</textarea>
        </aside>
      </section>
    </main>
  `
})
export class ReportsComponent implements OnInit, AfterViewInit {
  @ViewChild("reportCanvas") private reportCanvas?: ElementRef<HTMLCanvasElement>;

  constructor(
    readonly api: CommerceOpsApiService,
    readonly ui: AppStateService
  ) {}

  ngOnInit(): void {
    void this.api.get("/reports").then(() => this.draw());
  }

  ngAfterViewInit(): void {
    window.setTimeout(() => this.draw());
  }

  money = money;

  refundedCount(): number {
    return this.api.state()?.orders.filter((order) => order.refundStatus === "refunded").length ?? 0;
  }

  revenue(): number {
    return this.api.state()?.orders
      .filter((order) => order.paymentStatus === "paid" && order.refundStatus !== "refunded")
      .reduce((sum, order) => sum + order.total, 0) ?? 0;
  }

  async draw(): Promise<void> {
    const canvas = this.reportCanvas?.nativeElement;
    const state = this.api.state();
    if (!canvas || !state) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#172026";
    ctx.font = "700 24px Arial";
    ctx.fillText("CommerceOps backend report", 32, 46);
    ctx.font = "13px Arial";
    ctx.fillStyle = "#5b6d76";
    ctx.fillText("Bars show paid order totals; red markers are refunds or failed payments.", 32, 70);

    const orders = state.orders.slice(0, 8).reverse();
    const max = Math.max(...orders.map((order) => order.total), 1);
    orders.forEach((order, index) => {
      const x = 48 + index * 94;
      const height = Math.max(12, (order.total / max) * 240);
      const y = 340 - height;
      ctx.fillStyle = order.paymentStatus === "paid" ? "#126b63" : "#b42318";
      ctx.fillRect(x, y, 52, height);
      if (order.refundStatus === "refunded") {
        ctx.fillStyle = "#b42318";
        ctx.beginPath();
        ctx.arc(x + 26, y - 12, 7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "#172026";
      ctx.font = "700 11px Arial";
      ctx.fillText(order.id.replace("ORD-", ""), x, 365);
      ctx.font = "11px Arial";
      ctx.fillText(`$${Math.round(order.total)}`, x, 382);
    });

    ctx.strokeStyle = "#d7e0e4";
    ctx.beginPath();
    ctx.moveTo(32, 340);
    ctx.lineTo(810, 340);
    ctx.stroke();

    await this.api.logEvent("canvas_report_viewed", {
      entityType: "report",
      entityId: "operations-canvas",
      revenue: this.revenue(),
      refundedOrders: this.refundedCount()
    });
  }

  exportState(): void {
    this.ui.patchUi({
      exportedLog: JSON.stringify({
        user: this.api.user(),
        state: this.api.state(),
        events: this.api.state()?.events
      }, null, 2)
    });
  }
}
