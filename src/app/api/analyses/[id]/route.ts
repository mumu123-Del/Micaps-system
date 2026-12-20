import { eq } from 'drizzle-orm';
import { PRESSURE_IDS, ANNOTATION_PRESSURE_IDS } from '@/lib/pressureLevels';
import { z } from 'zod';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { synopticAnalyses } from '@/db/schema';

export const dynamic = 'force-dynamic';

const annotationSchema = z.object({
  id: z.string().min(1).max(80),
  kind: z.enum([
    'cold-front',
    'warm-front',
    'occluded-front',
    'stationary-front',
    'trough',
    'ridge',
    'shear-line',
    'jet',
    'zone',
    'typhoon-track',
    'high',
    'low',
    'warm-center',
    'cold-center',
    'text',
  ]),
  points: z.array(z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)])).min(1).max(200),
  label: z.string().max(120).optional(),
  level: z.enum(ANNOTATION_PRESSURE_IDS).optional(),
  color: z.string().max(40).optional(),
  fillColor: z.string().max(60).optional(),
  zoneCategory: z.enum(['rain', 'heavy-rain', 'gale', 'convection', 'fog', 'heat', 'cold']).optional(),
  lineWidth: z.number().min(0.5).max(8).optional(),
  createdAt: z.string().max(64),
});

const patchAnalysisSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().max(800).optional(),
  analyst: z.string().trim().min(1).max(60).optional(),
  baseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  forecastHour: z.number().int().min(0).max(168).optional(),
  pressureLevel: z.enum(PRESSURE_IDS).optional(),
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']).optional(),
  shadedField: z.string().max(40).optional(),
  basemap: z.enum(['dark', 'slate', 'satellite', 'light', 'none-dark', 'none-light']).optional(),
  centerLat: z.number().min(-80).max(80).optional(),
  centerLon: z.number().min(-180).max(180).optional(),
  zoom: z.number().int().min(2).max(12).optional(),
  layerState: z.record(z.string(), z.object({ visible: z.boolean(), opacity: z.number().min(0).max(1) })).optional(),
  annotations: z.array(annotationSchema).max(300).optional(),
});

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的分析图ID' }, { status: 400 });

    const [row] = await db
      .select()
      .from(synopticAnalyses)
      .where(eq(synopticAnalyses.id, numId))
      .limit(1);

    if (!row) return Response.json({ error: '分析图不存在' }, { status: 404 });
    return Response.json({ analysis: row });
  } catch (err) {
    console.error('GET /api/analyses/[id] error:', err);
    return Response.json({ error: '查询分析图失败' }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的分析图ID' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const parsed = patchAnalysisSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: '更新参数无效', issues: parsed.error.issues }, { status: 400 });
    }

    const [updated] = await db
      .update(synopticAnalyses)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(synopticAnalyses.id, numId))
      .returning();

    if (!updated) return Response.json({ error: '分析图不存在' }, { status: 404 });
    return Response.json({ analysis: updated });
  } catch (err) {
    console.error('PATCH /api/analyses/[id] error:', err);
    return Response.json({ error: '更新分析图失败' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的分析图ID' }, { status: 400 });

    const [deleted] = await db
      .delete(synopticAnalyses)
      .where(eq(synopticAnalyses.id, numId))
      .returning({ id: synopticAnalyses.id });

    if (!deleted) return Response.json({ error: '分析图不存在' }, { status: 404 });
    return Response.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error('DELETE /api/analyses/[id] error:', err);
    return Response.json({ error: '删除分析图失败' }, { status: 500 });
  }
}
