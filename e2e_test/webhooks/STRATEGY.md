# Webhook Test Strategy

The webhook suite verifies signed inbound and outbound webhook behavior using a local sink.

It checks bad signatures, valid state application, duplicate recording, outbound signatures, retry stability, and inert defaults.

Run with:

```bash
make -C e2e_test webhooks
```
