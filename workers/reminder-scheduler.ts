interface SchedulerEnv {
  APP_URL: string;
  CRON_SECRET: string;
  REPLYGUARD_APP: {
    fetch(request: Request): Promise<Response>;
  };
}

async function runReminderScan(env: SchedulerEnv) {
  const response = await env.REPLYGUARD_APP.fetch(
    new Request(`${env.APP_URL.replace(/\/$/, "")}/api/reminders/scan`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.CRON_SECRET}`,
        "User-Agent": "ReplyGuard-Cloudflare-Scheduler/1.0",
      },
    }),
  );
  const body = await response.text();
  if (!response.ok) {
    throw new Error(`ReplyGuard scan failed (${response.status}): ${body.slice(0, 500)}`);
  }
  return body;
}

const scheduler = {
  async fetch(request: Request, env: SchedulerEnv) {
    const url = new URL(request.url);
    if (url.pathname === "/health") {
      return Response.json({ service: "replyguard-reminder-scheduler", status: "ok" });
    }
    if (url.pathname === "/run" && request.method === "POST") {
      const authorization = request.headers.get("authorization");
      if (authorization !== `Bearer ${env.CRON_SECRET}`) {
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response(await runReminderScan(env), {
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("Not found", { status: 404 });
  },
  async scheduled(
    _controller: { scheduledTime: number; cron: string },
    env: SchedulerEnv,
    context: { waitUntil(promise: Promise<unknown>): void },
  ) {
    context.waitUntil(runReminderScan(env));
  },
};

export default scheduler;
