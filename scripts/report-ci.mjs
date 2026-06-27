import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function summary(env = process.env) {
  const results = [
    ["API", env.API_RESULT],
    ["Webhooks", env.WEBHOOKS_RESULT],
    ["Notify", env.NOTIFY_RESULT],
    ["Visual CV", env.VISUAL_RESULT],
    ["Appium", env.APPIUM_RESULT || "skipped"]
  ];
  const icon = results.every(([, result]) => ["success", "skipped"].includes(result)) ? "✅" : "❌";
  const runUrl = `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`;
  return [
    `${icon} CommerceOps multi-surface test run`,
    ...results.map(([name, result]) => `• ${name}: ${result}`),
    `Run and artifacts: ${runUrl}`,
    "Artifacts: visual-cv-evidence, playwright-artifacts, appium-artifacts"
  ].join("\n");
}

function post(urlString, payload) {
  const body = JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const req = https.request(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body)
      }
    }, (res) => {
      res.resume();
      res.on("end", () => res.statusCode >= 200 && res.statusCode < 300
        ? resolve()
        : reject(new Error(`${url.host} returned ${res.statusCode}`)));
    });
    req.on("error", reject);
    req.end(body);
  });
}

export async function report(env = process.env) {
  const text = summary(env);
  const posts = [];
  if (env.NOTIFY_SLACK_WEBHOOK) {
    posts.push(post(env.NOTIFY_SLACK_WEBHOOK, { text }));
  }
  if (env.NOTIFY_TELEGRAM_TOKEN && env.NOTIFY_TELEGRAM_CHAT) {
    posts.push(post(
      `https://api.telegram.org/bot${env.NOTIFY_TELEGRAM_TOKEN}/sendMessage`,
      { chat_id: env.NOTIFY_TELEGRAM_CHAT, text }
    ));
  }
  await Promise.all(posts);
  return posts.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const count = await report();
  console.log(count ? `Posted ${count} CI summaries.` : "Notification secrets absent; report skipped.");
}
