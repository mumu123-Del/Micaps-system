import { desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { forecastBulletins } from '@/db/schema';

export const dynamic = 'force-dynamic';

const createBulletinSchema = z.object({
  title: z.string().trim().min(2, '请输入会商简报标题').max(150),
  shiftType: z.enum(['早间会商', '午间订正', '晚间领班', '强天气加密']).default('早间会商'),
  forecaster: z.string().trim().min(1, '请输入签发预报员').max(60),
  severityLevel: z.enum(['常规', '关注', '重要', '重大']).default('重要'),
  validPeriod: z.string().trim().min(1).max(100),
  synopticSummary: z.string().trim().min(4, '请输入天气形势概要').max(2000),
  keyRegions: z.string().trim().min(1, '请输入重点影响区域').max(300),
  conclusion: z.string().trim().min(4, '请输入预报结论').max(2000),
  analysisId: z.number().int().positive().nullable().optional(),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(forecastBulletins)
      .orderBy(desc(forecastBulletins.createdAt));
    return Response.json({ bulletins: rows });
  } catch (err) {
    console.error('GET /api/bulletins error:', err);
    return Response.json({ error: '加载会商简报失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const body = await request.json().catch(() => null);
    const parsed = createBulletinSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || '简报参数校验失败', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(forecastBulletins)
      .values({
        ...parsed.data,
        analysisId: parsed.data.analysisId ?? null,
      })
      .returning();

    return Response.json({ bulletin: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/bulletins error:', err);
    return Response.json({ error: '签发会商简报失败' }, { status: 500 });
  }
}
