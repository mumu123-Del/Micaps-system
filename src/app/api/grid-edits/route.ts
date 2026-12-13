import { desc } from 'drizzle-orm';
import { PRESSURE_IDS } from '@/lib/pressureLevels';
import { z } from 'zod';
import { db } from '@/db';
import { gridEdits } from '@/db/schema';

export const dynamic = 'force-dynamic';

const createGridEditSchema = z.object({
  title: z.string().trim().min(1, '请输入格点订正名称').max(140),
  forecaster: z.string().trim().min(1).max(60).optional().default('值班预报员'),
  status: z.enum(['draft', 'submitted']).optional().default('draft'),
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']),
  level: z.enum(PRESSURE_IDS),
  field: z.enum(['temp', 'primary', 'wind', 'rh', 'precip']),
  validTime: z.string().max(64).optional().default(''),
  forecastHour: z.number().int().min(0).max(168).default(0),
  lats: z.array(z.number()).min(2).max(120),
  lons: z.array(z.number()).min(2).max(120),
  values: z.array(z.number()).min(4).max(10000),
  baseline: z.array(z.number()).min(4).max(10000),
  editedCells: z.number().int().min(0),
  minDelta: z.number(),
  maxDelta: z.number(),
  notes: z.string().max(600).optional().default(''),
});

export async function GET() {
  try {
    const rows = await db
      .select()
      .from(gridEdits)
      .orderBy(desc(gridEdits.updatedAt))
      .limit(30);
    return Response.json({ gridEdits: rows });
  } catch (err) {
    console.error('GET /api/grid-edits error:', err);
    return Response.json({ error: '加载格点订正记录失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = createGridEditSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || '格点订正数据校验失败', issues: parsed.error.issues },
        { status: 400 }
      );
    }
    const [created] = await db.insert(gridEdits).values(parsed.data).returning();
    return Response.json({ gridEdit: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/grid-edits error:', err);
    return Response.json({ error: '保存格点订正失败' }, { status: 500 });
  }
}
