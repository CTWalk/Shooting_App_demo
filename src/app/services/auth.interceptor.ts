import { HttpInterceptorFn } from "@angular/common/http";

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const route = location.hash.replace(/^#/, "") || location.pathname || "/";
  const cloned = request.clone({
    withCredentials: true,
    setHeaders: {
      "X-CommerceOps-Route": route
    }
  });
  return next(cloned);
};
