import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { weatherWarnings } from '@/db/schema';
import { wrapLongitude } from '@/lib/monitoringRegion';

export const dynamic = 'force-dynamic';

const createWarningSchema = z.object({
  title: z.string().trim().min(2, '请输入预警标题').max(120),
  warningType: z.enum(['rainstorm', 'gale', 'coldwave', 'thunderstorm', 'typhoon', 'heatwave', 'fog']),
  severity: z.enum(['blue', 'yellow', 'orange', 'red']),
  region: z.string().trim().min(1, '请输入影响区域').max(200),
  centerLat: z.number().min(-90).max(90),
  centerLon: z.number().min(-180).max(180),
  radiusDeg: z.number().min(0.8).max(8).optional().default(2.6),
  polygon: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(3).max(60).optional(),
  description: z.string().trim().min(2, '请输入实况与预报说明').max(600),
  guideline: z.string().max(600).optional().default('请相关地区与部门按职责做好防御应急准备。'),
  issuedBy: z.string().trim().min(1).max(60).optional().default('值班分析台'),
  status: z.enum(['draft', 'review', 'active', 'cancelled']).optional().default('draft'),
  validHours: z.number().int().min(1).max(120).optional().default(24),
});

function buildEllipsePolygon(cLat: number, cLon: number, rLat: number): [number, number][] {
  const pts: [number, number][] = [];
  const rLon = rLat * 1.32;
  const count = 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const jitter = 0.88 + ((i * 37) % 10) * 0.025;
    pts.push([
      Math.max(-90, Math.min(90, Math.round((cLat + Math.sin(a) * rLat * jitter) * 100) / 100)),
      wrapLongitude(Math.round((cLon + Math.cos(a) * rLon * jitter) * 100) / 100),
    ]);
  }
  return pts;
}

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(weatherWarnings)
      .orderBy(desc(weatherWarnings.active), desc(weatherWarnings.issuedAt));
    return Response.json({ warnings: rows });
  } catch (err) {
    console.error('GET /api/warnings error:', err);
    return Response.json({ error: '加载预警信号失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const body = await request.json().catch(() => null);
    const parsed = createWarningSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || '预警参数校验失败', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { radiusDeg, polygon, ...rest } = parsed.data;
    const finalPolygon = polygon ?? buildEllipsePolygon(rest.centerLat, rest.centerLon, radiusDeg);

    const [created] = await db
      .insert(weatherWarnings)
      .values({
        ...rest,
        polygon: finalPolygon,
        active: rest.status !== 'cancelled',
      })
      .returning();

    return Response.json({ warning: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/warnings error:', err);
    return Response.json({ error: '发布预警信号失败' }, { status: 500 });
  }
}
