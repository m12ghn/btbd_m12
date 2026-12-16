// TẠM: kiểm tra Vercel có kết nối được GTalk không (không token, không gửi tin). Sẽ xoá.
export default async function handler(req, res) {
  const t = Date.now();
  try {
    const r = await fetch('https://mbff.ghn.vn/api/gtalk/send-message', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(8000),
    });
    res.json({ region: process.env.VERCEL_REGION, status: r.status, ms: Date.now() - t });
  } catch (e) {
    res.json({ region: process.env.VERCEL_REGION, error: e.cause?.code || e.name, ms: Date.now() - t });
  }
}
