# Visual CV Test Strategy

The visual suite verifies the canvas report by reading rendered pixels.

It checks fixed capture dimensions, baseline image similarity, refund markers, and paid/failed bar semantics.

Run with:

```bash
make -C e2e_test visual
```
