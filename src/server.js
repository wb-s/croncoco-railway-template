const http = require("node:http");
const { randomUUID } = require("node:crypto");

const PORT = Number(process.env.PORT || 3000);
const CRON_SECRET = process.env.CRON_SECRET || "";

const webhookJobs = new Map([
  [
    "/webhooks/hourly-sync",
    {
      name: "hourly-sync",
      description: "Run an hourly integration or database sync."
    }
  ],
  [
    "/webhooks/weekly-digest",
    {
      name: "weekly-digest",
      description: "Generate a weekly user or team digest."
    }
  ],
  [
    "/webhooks/cleanup-expired-sessions",
    {
      name: "cleanup-expired-sessions",
      description: "Clean up expired sessions, trials, or temporary records."
    }
  ]
]);

function sendJson(res, statusCode, body) {
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(JSON.stringify(body, null, 2));
}

function sendHtml(res, statusCode, body) {
  res.writeHead(statusCode, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store"
  });
  res.end(body);
}

function getPublicBaseUrl(req) {
  const host = req.headers.host || `localhost:${PORT}`;
  const protocol = host.includes("localhost") || host.startsWith("127.0.0.1") ? "http" : "https";
  return `${protocol}://${host}`;
}

function normalizePath(pathname) {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }

  return pathname;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";

    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("Payload too large"));
        req.destroy();
      }
    });

    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error("Request body must be valid JSON"));
      }
    });
  });
}

function isAuthorized(req) {
  if (!CRON_SECRET) {
    return true;
  }

  return req.headers["x-cron-secret"] === CRON_SECRET;
}

function renderHome(req) {
  const baseUrl = getPublicBaseUrl(req);
  const endpoints = Array.from(webhookJobs.entries())
    .map(([path, job]) => `<li><code>POST ${path}</code><span>${job.description}</span></li>`)
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>CronCoco Railway Webhook Starter</title>
  <style>
    :root { color-scheme: dark; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { margin: 0; background: #030712; color: #f9fafb; }
    main { max-width: 880px; margin: 0 auto; padding: 64px 24px; }
    h1 { font-size: clamp(2rem, 6vw, 4rem); line-height: 1; margin: 0 0 20px; letter-spacing: -0.03em; }
    p { color: #9ca3af; font-size: 1.05rem; line-height: 1.7; }
    a { color: #a5b4fc; }
    .panel { border: 1px solid #1f2937; background: #111827; border-radius: 12px; padding: 24px; margin-top: 28px; }
    ul { list-style: none; padding: 0; margin: 18px 0 0; display: grid; gap: 12px; }
    li { display: grid; gap: 4px; }
    code { background: #030712; border: 1px solid #1f2937; border-radius: 8px; padding: 3px 7px; color: #c7d2fe; width: fit-content; }
    pre { overflow-x: auto; background: #030712; border: 1px solid #1f2937; border-radius: 12px; padding: 18px; color: #d1d5db; }
    .ok { display: inline-flex; align-items: center; gap: 8px; color: #86efac; font-weight: 600; }
    .dot { width: 8px; height: 8px; border-radius: 999px; background: #22c55e; }
  </style>
</head>
<body>
  <main>
    <div class="ok"><span class="dot"></span> Railway webhook receiver is running</div>
    <h1>Schedule these webhooks with CronCoco.</h1>
    <p>This starter gives you real webhook endpoints on Railway. Create a CronCoco job that points at one of them, then watch the request arrive in your Railway logs.</p>

    <section class="panel">
      <strong>Available endpoints</strong>
      <ul>${endpoints}</ul>
    </section>

    <section class="panel">
      <strong>Example CronCoco job</strong>
      <pre>curl -X POST https://api.croncoco.io/jobs \\
  -H "Authorization: Bearer coco_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "hourly-sync",
    "cron_expression": "0 * * * *",
    "webhook_url": "${baseUrl}/webhooks/hourly-sync",
    "headers": {
      "x-cron-secret": "YOUR_CRON_SECRET"
    },
    "payload": {
      "source": "croncoco"
    }
  }'</pre>
    </section>

    <p>Need an API key? Start at <a href="https://croncoco.io/#get-started">croncoco.io</a>.</p>
  </main>
</body>
</html>`;
}

async function handleWebhook(req, res, job) {
  if (!isAuthorized(req)) {
    sendJson(res, 401, {
      ok: false,
      error: "Unauthorized",
      hint: "Set the x-cron-secret header to match CRON_SECRET."
    });
    return;
  }

  let payload;
  try {
    payload = await readJsonBody(req);
  } catch (error) {
    sendJson(res, 400, {
      ok: false,
      error: error.message
    });
    return;
  }

  const receivedAt = new Date().toISOString();
  const requestId = randomUUID();

  console.log(
    JSON.stringify({
      level: "info",
      event: "scheduled_webhook_received",
      requestId,
      job: job.name,
      receivedAt,
      payload
    })
  );

  sendJson(res, 200, {
    ok: true,
    requestId,
    job: job.name,
    description: job.description,
    receivedAt,
    payload
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = normalizePath(url.pathname);

  if (req.method === "GET" && pathname === "/") {
    sendHtml(res, 200, renderHome(req));
    return;
  }

  if (req.method === "GET" && pathname === "/health") {
    sendJson(res, 200, {
      ok: true,
      service: "croncoco-railway-template",
      secretConfigured: Boolean(CRON_SECRET),
      checkedAt: new Date().toISOString()
    });
    return;
  }

  const job = webhookJobs.get(pathname);
  if (req.method === "POST" && job) {
    await handleWebhook(req, res, job);
    return;
  }

  sendJson(res, 404, {
    ok: false,
    error: "Not found",
    method: req.method,
    requestedPath: url.pathname,
    availableWebhooks: Array.from(webhookJobs.keys())
  });
});

server.listen(PORT, () => {
  console.log(
    JSON.stringify({
      level: "info",
      event: "server_started",
      port: PORT,
      secretConfigured: Boolean(CRON_SECRET)
    })
  );
});
