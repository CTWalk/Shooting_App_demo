# Notify Test Strategy

The notify suite verifies the optional notification receiver.

It checks signed inbound delivery, exact Slack/Telegram-style payloads, refund messaging, and inert behavior when targets are unset.

Run with:

```bash
make -C e2e_test notify
```
