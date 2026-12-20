import { desc } from 'drizzle-orm';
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

const layerEntrySchema = z.object({
  visible: z.boolean(),
  opacity: z.number().min(0).max(1),
});

const createAnalysisSchema = z.object({
  title: z.string().trim().min(1, '请输入分析图标题').max(120),
  description: z.string().max(800).optional().default(''),
  analyst: z.string().trim().min(1).max(60).optional().default('值班预报员'),
  baseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().default('2025-05-18'),
  forecastHour: z.number().int().min(0).max(168).optional().default(0),
  pressureLevel: z.enum(PRESSURE_IDS).optional().default('surface'),
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']).optional().default('OBS'),
  shadedField: z.string().max(40).optional().default('temp'),
  basemap: z.enum(['dark', 'slate', 'satellite', 'light', 'none-dark', 'none-light']).optional().default('dark'),
  centerLat: z.number().min(-80).max(80).optional().default(34.0),
  centerLon: z.number().min(-180).max(180).optional().default(111.0),
  zoom: z.number().int().min(2).max(12).optional().default(4),
  layerState: z.record(z.string(), layerEntrySchema),
  annotations: z.array(annotationSchema).max(300),
});

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(synopticAnalyses)
      .orderBy(desc(synopticAnalyses.updatedAt));
    return Response.json({ analyses: rows });
  } catch (err) {
    console.error('GET /api/analyses error:', err);
    return Response.json({ error: '加载分析方案失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureSeeded();
    const body = await request.json().catch(() => null);
    const parsed = createAnalysisSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: parsed.error.issues[0]?.message || '分析方案数据校验失败', issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(synopticAnalyses)
      .values({
        ...parsed.data,
        isPreset: false,
      })
      .returning();

    return Response.json({ analysis: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/analyses error:', err);
    return Response.json({ error: '保存分析方案失败' }, { status: 500 });
  }
}
