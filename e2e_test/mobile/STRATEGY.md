# Mobile Test Strategy

The mobile suite is optional and runs only when Appium and a target simulator/emulator are available.

It checks that the hybrid app can complete representative customer flows and reach the same backend truth as the web app.

Run only when the mobile environment is prepared:

```bash
RUN_APPIUM=1 make -C e2e_test mobile
```
