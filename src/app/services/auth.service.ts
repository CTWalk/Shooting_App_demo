import { Injectable } from "@angular/core";
import { Router, UrlTree } from "@angular/router";
import { CommerceOpsApiService } from "./commerceops-api.service";
import { Role, User } from "../models";

@Injectable({ providedIn: "root" })
export class AuthService {
  constructor(
    private readonly api: CommerceOpsApiService,
    private readonly router: Router
  ) {}

  async ensureSession(): Promise<User | null> {
    if (this.api.user()) {
      return this.api.user();
    }
    return this.api.loadSession();
  }

  async requireRole(roles: Role[]): Promise<boolean | UrlTree> {
    const user = await this.ensureSession();
    if (!user) {
      return this.router.createUrlTree(["/login"]);
    }
    if (!roles.includes(user.role)) {
      return this.router.createUrlTree(["/access-denied"]);
    }
    return true;
  }

  defaultRoute(role: Role): string {
    if (role === "support") {
      return "/support";
    }
    if (role === "operations") {
      return "/ops/inventory";
    }
    return "/store";
  }
}
