import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { Injectable, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { ApiResponse, ApiState, User } from "../models";

declare global {
  interface Window {
    __commerceOpsState?: ApiState;
    __commerceOpsEvents?: ApiState["events"];
  }
}

@Injectable({ providedIn: "root" })
export class CommerceOpsApiService {
  readonly state = signal<ApiState | null>(null);
  readonly user = signal<User | null>(null);
  readonly authenticated = signal(false);

  constructor(private readonly http: HttpClient) {}

  async request(path: string, body?: Record<string, unknown>, method = "POST"): Promise<ApiResponse> {
    try {
      const response = await firstValueFrom(
        this.http.request<ApiResponse>(method, this.apiUrl(path), {
          body,
          withCredentials: true
        })
      );
      this.merge(response);
      return response;
    } catch (error) {
      throw this.toError(error);
    }
  }

  async get(path: string): Promise<ApiResponse> {
    try {
      const response = await firstValueFrom(this.http.get<ApiResponse>(this.apiUrl(path), { withCredentials: true }));
      this.merge(response);
      return response;
    } catch (error) {
      throw this.toError(error);
    }
  }

  async loadState(): Promise<void> {
    await this.get("/state");
  }

  async loadSession(): Promise<User | null> {
    const response = await this.get("/auth/session");
    return response.user ?? null;
  }

  async login(email: string, password: string): Promise<User> {
    const response = await this.request("/auth/login", { email, password });
    if (!response.user) {
      throw new Error("Login did not return a user.");
    }
    return response.user;
  }

  async logout(): Promise<void> {
    await this.request("/auth/logout", {});
  }

  async reset(): Promise<void> {
    await this.request("/reset", {});
  }

  async logEvent(eventType: string, details: Record<string, unknown> = {}): Promise<void> {
    await this.request("/events", {
      eventType,
      entityType: String(details["entityType"] || ""),
      entityId: String(details["entityId"] || ""),
      details
    });
  }

  merge(response: ApiResponse): void {
    if (response.state) {
      this.state.set(response.state);
      window.__commerceOpsState = response.state;
      window.__commerceOpsEvents = response.state.events;
    }
    if ("user" in response) {
      this.user.set(response.user ?? null);
      this.authenticated.set(Boolean(response.user));
    }
    if ("authenticated" in response) {
      this.authenticated.set(Boolean(response.authenticated));
    }
  }

  private apiUrl(path: string): string {
    return `${window.__API_BASE__ ?? "/api"}${path}`;
  }

  private toError(error: unknown): Error {
    if (error instanceof HttpErrorResponse) {
      const response = error.error as ApiResponse | undefined;
      if (response && (response.state || "user" in response)) {
        this.merge(response);
      }
      return new Error(response?.error || error.message || "Request failed.");
    }
    return error instanceof Error ? error : new Error("Request failed.");
  }
}
