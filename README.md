# CronCoco Railway Webhook Starter

Deploy a tiny webhook receiver on Railway, then schedule it with CronCoco.

This template is useful when you want recurring product workflows without running your own scheduler infrastructure: hourly syncs, weekly digests, cleanup jobs, report generation, and other scheduled API work.

## Deploy

After this template is published on Railway, replace `YOUR_TEMPLATE_CODE` with the Railway template slug:

```md
[![Deploy on Railway](https://railway.com/button.svg)](https://railway.com/deploy/YOUR_TEMPLATE_CODE?utm_medium=integration&utm_source=template&utm_campaign=croncoco-webhook-starter)
```

Until then, you can deploy this repository directly from Railway by creating a new project from GitHub.

## Environment variables

Set this variable in Railway:

| Variable | Required | Description |
| --- | --- | --- |
| `CRON_SECRET` | Recommended | Shared secret expected in the `x-cron-secret` header. Use a long random value. |

Railway provides `PORT` automatically.

## Endpoints

The app exposes:

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/` | Status page with example CronCoco command. |
| `GET` | `/health` | Railway health check endpoint. |
| `POST` | `/webhooks/hourly-sync` | Example hourly sync job. |
| `POST` | `/webhooks/weekly-digest` | Example weekly digest job. |
| `POST` | `/webhooks/cleanup-expired-sessions` | Example cleanup job. |

Webhook routes accept JSON and return a JSON response. If `CRON_SECRET` is set, requests must include:

```http
x-cron-secret: YOUR_CRON_SECRET
```

## Create a CronCoco job

After deploying to Railway, copy your public Railway domain and create a CronCoco job:

```bash
curl -X POST https://api.croncoco.io/jobs \
  -H "Authorization: Bearer coco_YOUR_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "hourly-sync",
    "cron_expression": "0 * * * *",
    "webhook_url": "https://YOUR-RAILWAY-DOMAIN/webhooks/hourly-sync",
    "headers": {
      "x-cron-secret": "YOUR_CRON_SECRET"
    },
    "payload": {
      "source": "croncoco"
    }
  }'
```

CronCoco will POST to the Railway endpoint on schedule. Open the Railway logs to see structured `scheduled_webhook_received` events.

## Run locally

```bash
cp .env.example .env
npm start
```

Then test a webhook:

```bash
curl -X POST http://localhost:3000/webhooks/hourly-sync \
  -H "Content-Type: application/json" \
  -H "x-cron-secret: replace-with-a-long-random-secret" \
  -d '{"source":"local-test"}'
```

## How to customize

Edit `src/server.js` and replace the example job bodies with your own product workflow logic.

Good scheduled jobs should be:

- idempotent, so retries are safe
- authenticated, usually with a secret header
- fast enough to complete within your CronCoco plan timeout
- observable in logs

## Learn more

- CronCoco: <https://croncoco.io>
- CronCoco API docs: <https://croncoco.io/docs.html>
- Serverless cron guide: <https://croncoco.io/guides/serverless-cron-jobs.html>
