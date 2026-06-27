import { inject } from "@angular/core";
import { Routes } from "@angular/router";
import { AuthService } from "./services/auth.service";
import { LoginComponent } from "./pages/login.component";
import { StoreComponent } from "./pages/store.component";
import { ProductComponent } from "./pages/product.component";
import { CartComponent } from "./pages/cart.component";
import { CheckoutComponent } from "./pages/checkout.component";
import { OrdersComponent } from "./pages/orders.component";
import { OrderDetailComponent } from "./pages/order-detail.component";
import { SupportComponent } from "./pages/support.component";
import { InventoryComponent } from "./pages/inventory.component";
import { FulfillmentComponent } from "./pages/fulfillment.component";
import { ReportsComponent } from "./pages/reports.component";
import { AccessDeniedComponent } from "./pages/access-denied.component";
import { Role } from "./models";

const roleGuard = (roles: Role[]) => () => inject(AuthService).requireRole(roles);

export const routes: Routes = [
  { path: "", pathMatch: "full", redirectTo: "store" },
  { path: "login", component: LoginComponent },
  { path: "access-denied", component: AccessDeniedComponent },
  { path: "store", component: StoreComponent, canActivate: [roleGuard(["customer"])] },
  { path: "product/:id", component: ProductComponent, canActivate: [roleGuard(["customer"])] },
  { path: "cart", component: CartComponent, canActivate: [roleGuard(["customer"])] },
  { path: "checkout", component: CheckoutComponent, canActivate: [roleGuard(["customer"])] },
  { path: "orders", component: OrdersComponent, canActivate: [roleGuard(["customer"])] },
  { path: "order/:id", component: OrderDetailComponent, canActivate: [roleGuard(["customer"])] },
  { path: "support", component: SupportComponent, canActivate: [roleGuard(["support"])] },
  { path: "ops/inventory", component: InventoryComponent, canActivate: [roleGuard(["operations"])] },
  { path: "ops/fulfillment", component: FulfillmentComponent, canActivate: [roleGuard(["operations"])] },
  { path: "reports", component: ReportsComponent, canActivate: [roleGuard(["operations"])] },
  { path: "**", redirectTo: "store" }
];
