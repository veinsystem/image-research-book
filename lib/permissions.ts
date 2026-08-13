import type { RequestScope } from "./request-scope.ts";

export function canManageLibrary(scope: RequestScope) {
  return scope.mode === "owner";
}

export function requireOwner(scope: RequestScope | null) {
  return scope !== null && canManageLibrary(scope);
}
