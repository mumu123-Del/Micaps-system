import { NextRequest, NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import { channelPresets } from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { and, asc, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();
    const presets = await db
      .select()
      .from(channelPresets)
      .orderBy(desc(channelPresets.isBuiltin), asc(channelPresets.id));
    return NextResponse.json({ presets });
  } catch (error) {
    console.error("[GET /api/operations/satellite/presets] Error:", error);
    return NextResponse.json(
      { error: "Failed to load presets" },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const description =
      typeof body.description === "string" && body.description.trim()
        ? body.description.trim()
        : "用户自定义多波段联合检索通道预设方案";
    const channelKeys = Array.isArray(body.channelKeys)
      ? body.channelKeys.filter((k: unknown) => typeof k === "string" && k)
      : [];
    const recommendedFormat = body.recommendedFormat || "PNG_QUANT";

    if (!name || channelKeys.length === 0) {
      return NextResponse.json(
        { error: "请输入预设方案名称并至少勾选1个波段通道" },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(channelPresets)
      .values({
        name: name.slice(0, 80),
        description,
        channelKeys,
        recommendedFormat,
        isBuiltin: false,
      })
      .returning();

    return NextResponse.json({ preset: created }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/operations/satellite/presets] Error:", error);
    return NextResponse.json(
      { error: "保存自定义通道预设失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureSeeded();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (Number.isNaN(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid preset id" }, { status: 400 });
    }
    // Protect built-in presets from accidental deletion
    await db
      .delete(channelPresets)
      .where(
        and(eq(channelPresets.id, id), eq(channelPresets.isBuiltin, false))
      );
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/operations/satellite/presets] Error:", error);
    return NextResponse.json({ error: "删除预设失败" }, { status: 500 });
  }
}
