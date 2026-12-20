import { NextRequest } from 'next/server';
import { operationGuard } from '@/modules/operations/server/guard';
export const dynamic = 'force-dynamic';
export async function POST(request: NextRequest) {
  const denied = operationGuard(request);
  if (denied) return denied;
  try {
    const api = await import('@/modules/operations/satellite/api/download/zip/route');
    return await api.POST(request);
  } catch { return Response.json({ error: '业务服务暂不可用，请检查数据库和资料配置。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
export async function GET(request: NextRequest) {
  const denied = operationGuard(request);
  if (denied) return denied;
  try {
    const api = await import('@/modules/operations/satellite/api/download/zip/route');
    return await api.GET(request);
  } catch { return Response.json({ error: '业务服务暂不可用，请检查数据库和资料配置。' }, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
