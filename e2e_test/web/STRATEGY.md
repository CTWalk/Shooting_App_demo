# Web Test Strategy

The web suite verifies browser behavior that lower-level tests cannot cover.

It covers login/logout, route guards, browser journeys, Shadow DOM interaction, iframe payment entry, canvas reachability, deterministic state reset, and shared `data-testid` coverage.

Run with:

```bash
make -C e2e_test web
```
