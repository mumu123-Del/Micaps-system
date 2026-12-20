const PLATFORM = 'http://127.0.0.1:8080';

export async function GET(request: Request) {
  const stem = new URL(request.url).searchParams.get('track');
  if (stem !== null && !/^track_[A-Za-z0-9_-]{1,120}$/.test(stem)) {
    return Response.json({ error: '无效的路径编号' }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${PLATFORM}${stem ? `/api/track/${stem}` : '/api/tracks'}`, {
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(5000),
    });
    if (upstream.status === 404) return Response.json({ error: '找不到该路径' }, { status: 404 });
    if (!upstream.ok) throw new Error();
    return Response.json(await upstream.json());
  } catch {
    return Response.json({ error: '无法连接本机 FPAI 台风平台（127.0.0.1:8080）' }, { status: 503 });
  }
}
