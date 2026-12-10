import http from 'node:http';

/**
 * Render.com (Web Service) portni tekshirib turadi, shuning uchun bot bilan birga
 * oddiy HTTP server ishga tushiriladi. `/` va `/health` — 200 OK qaytaradi
 * (UptimeRobot / Render Health Check uchun ham mos).
 */
export function startHttpServer() {
  const port = Number(process.env.PORT) || 3000;
  const startedAt = Date.now();

  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if ((req.method === 'GET' || req.method === 'HEAD') && (url === '/' || url === '/health')) {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        req.method === 'HEAD'
          ? undefined
          : JSON.stringify({
              status: 'ok',
              service: 'togrivoytv-bot',
              uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
            })
      );
      return;
    }
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => {
      console.log(`🌐 HTTP server ${port}-portda ishlamoqda.`);
      resolve(server);
    });
  });
}

/**
 * Ixtiyoriy: Render bepul rejasida servis 15 daqiqa so'rovsiz qolsa uxlab qoladi.
 * SELF_PING=true bo'lsa, bot o'z manziliga har 10 daqiqada so'rov yuboradi.
 * (Ishonchliroq yo'l — tashqi monitoring, masalan UptimeRobot.)
 */
export function startSelfPing() {
  const url = process.env.RENDER_EXTERNAL_URL;
  if (process.env.SELF_PING !== 'true' || !url) return null;

  const timer = setInterval(() => {
    fetch(`${url}/health`).catch((err) => console.error('Self-ping xatoligi:', err.message));
  }, 10 * 60 * 1000);
  timer.unref();
  return timer;
}
