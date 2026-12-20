import { db } from "@/modules/operations/v3/db";
import { chatMessages } from "@/modules/operations/v3/db/schema";
import { formatRunLabel, getRegionDaySummary, MAX_DAYS, REGION_BY_ID } from "@/modules/operations/v3/lib/anvilcast";
import { getAnvilcastLatest, getSpaceWeather, getUsgsEarthquakes } from "@/modules/operations/v3/lib/live-feeds";
import { formatCoord, SPC_CATEGORIES } from "@/modules/operations/v3/lib/utils";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const postSchema = z.object({
  sessionId: z.string().min(1).max(64).optional().default("default"),
  message: z.string().min(1).max(1000),
});

function detectRegion(msg: string): string {
  if (/东亚|中国|日本|韩国|台湾|上海|北京|广州|东京/.test(msg)) return "eas";
  if (/南美|阿根廷|巴西|乌拉圭|巴拉圭|拉普拉塔/.test(msg)) return "sam";
  if (/欧洲|法国|德国|意大利|挪威|英国|西班牙/.test(msg)) return "eur";
  if (/澳洲|澳大利亚|悉尼|墨尔本|布里斯班/.test(msg)) return "aus";
  if (/新西兰|奥克兰/.test(msg)) return "nzl";
  if (/全球|全世界|世界|最强/.test(msg)) return "global";
  return "usa";
}

function detectDay(msg: string): number {
  const m = msg.match(/第?\s*(\d{1,2})\s*天|day\s*(\d{1,2})/i);
  if (m) return Math.max(1, Math.min(14, parseInt(m[1] || m[2], 10)));
  if (/明天/.test(msg)) return 2;
  if (/后天/.test(msg)) return 3;
  return 1;
}

async function generateStormReply(msg: string) {
  const latest = await getAnvilcastLatest();
  const run = latest.currentRun;
  const runLabel = formatRunLabel(run);
  const regionId = detectRegion(msg);
  const region = REGION_BY_ID[regionId];
  const day = detectDay(msg);
  const s = getRegionDaySummary(run, regionId, day);
  const cat = SPC_CATEGORIES[s.category];

  if (/开发者|作者|抖音|小红书|你是谁|谁做的/.test(msg)) {
    return {
      content: `本平台由 **风暴观察AI机器人🤖** 开发者开发与维护——*「热爱中尺度的每一寸风暴、」*\n\n• 抖音 · 火山号：\`75405936146\`\n• 小红书号：\`27481685988\` · IP：日本\n\n点击页面上方「开发者 · Developer」卡片即可一键前往抖音或小红书搜索关注！\n\n*实验性资料来自于风暴观察AI机器人🤖*`,
      meta: { category: "TSTM", tag: "开发者信息" },
    };
  }

  if (/地震|震级|usgs/i.test(msg)) {
    const wantsSpace = /地磁|太阳|极光|kp|空间天气/i.test(msg);
    const [eq, sw] = await Promise.all([
      getUsgsEarthquakes("day", "2.5"),
      wantsSpace ? getSpaceWeather() : Promise.resolve(null),
    ]);
    const top = [...eq.quakes].sort((a, b) => b.mag - a.mag).slice(0, 4);
    const lines = top.map((q, i) => `${i + 1}. **M${q.mag}** — ${q.place}（深度 ${q.depthKm} km，${formatCoord(q.lat, q.lon)}）`).join("\n");
    const spacePart = sw
      ? `\n\n【实时空间天气 · NOAA SWPC】\n• 当前 Kp：**${sw.currentKp}**（**${sw.gScale} · ${sw.gLabelZh}**）· 太阳风 **${sw.solarWindSpeed} km/s** · Bz **${sw.bzNt} nT**`
      : "";
    return {
      content: `【实时地震速报 · USGS】过去 24 小时全球共监测到 **${eq.quakes.length}** 次 M2.5+ 地震：\n\n${lines || "暂无显著记录"}${spacePart}\n\n💡 如需查看中国 34 省 30 天地震散点图，请前往「中国监测」；如需 3D 地震球与 Kp 曲线，请前往「空间模拟」。`,
      meta: { category: "MRGL", tag: wantsSpace ? "USGS + NOAA" : "USGS 实时" },
    };
  }

  if (/地磁|太阳|极光|kp|空间天气/i.test(msg)) {
    const sw = await getSpaceWeather();
    return {
      content: `【实时空间天气 · NOAA SWPC】\n• 当前行星 Kp 指数：**${sw.currentKp}**（**${sw.gScale} · ${sw.gLabelZh}**）\n• 太阳风速度：**${sw.solarWindSpeed} km/s** · 密度：**${sw.solarWindDensity} p/cm³**\n• 行星际磁场 Bz：**${sw.bzNt} nT**\n• 极光可见最低磁纬估算：约 **${sw.auroraMinLat}°**\n\n${sw.currentKp >= 5 ? "⚠️ 当前处于地磁暴状态，高纬电网与 GNSS 导航需留意扰动。" : "✅ 当前地磁环境总体平静，卫星与电网影响极低。"}`,
      meta: { category: sw.currentKp >= 5 ? "ENH" : "TSTM", tag: `NOAA ${sw.gScale}` },
    };
  }

  if (/cig|条件强度|纹理|斜线|交叉|点纹/i.test(msg)) {
    return {
      content: `【条件强度等级 · CIG 解读】\nCIG（Conditional Intensity Group）是**第二个概率**——前提是强天气确实发生，它有多大可能达到显著甚至极端强度：\n\n• **一般 · Notable（稀疏点纹）**：强度略高于气候平均。\n• **显著 · Significant（斜线纹）**：存在 EF2+ 龙卷风、2 英寸（~5 cm）以上大冰雹或 65 节（~120 km/h）以上破坏性大风信号。\n• **极端 · Extreme（交叉线纹）**：高端天气尺度配置，强对流爆发级环境。\n\n这就是“零星几个弱龙卷”与“强而长路径龙卷”之间的区别。`,
      meta: { category: "ENH", tag: "CIG 科普" },
    };
  }

  if (/避险|安全|怎么办|保护|躲|防御/.test(msg)) {
    return {
      content: `【强天气安全避险指南】\n\n🌪️ **龙卷风**：立刻进入坚固建筑最低层、远离窗户的内间（卫生间/楼梯间），用厚毯或头盔护住头颈。**切勿**躲在车里或高架桥洞下。\n🧊 **冰雹**：留在室内远离窗户和天窗；驾车请找坚固室内遮蔽处停靠，切勿停在桥下阻塞交通或站在树下。\n💨 **破坏性大风**：提前固定室外杂物；远离广告牌、大树、电线杆与玻璃幕墙，勿在空旷水域停留。\n\n⚠️ *生命安全请务必以当地官方气象部门发布的预警为准！*`,
      meta: { category: "MDT", tag: "安全提醒" },
    };
  }

  if (/14\s*天|未来|走势|一周|两周/.test(msg)) {
    const all = Array.from({ length: MAX_DAYS }, (_, i) => getRegionDaySummary(run, regionId, i + 1));
    const strongest = [...all].sort(
      (a, b) =>
        b.peaks.tornado.value * 3 + b.peaks.hail.value + b.peaks.wind.value -
        (a.peaks.tornado.value * 3 + a.peaks.hail.value + a.peaks.wind.value)
    )[0];
    const table = all
      .slice(0, 14)
      .map((d) => `D${String(d.day).padStart(2, "0")} [${d.category.padEnd(4)}] 龙卷 ${d.peaks.tornado.value}% · 冰雹 ${d.peaks.hail.value}% · 大风 ${d.peaks.wind.value}%`)
      .join("\n");
    return {
      content: `【${region.zh} · 未来 14 天逐日展望】（起报 ${runLabel}）\n\n最强信号日：**第 ${strongest.day} 天（${strongest.category} · ${SPC_CATEGORIES[strongest.category].zh}）**，峰值位于 ${strongest.peaks.hail.placeZh}。\n\n\`\`\`\n${table}\n\`\`\`\n\n*实验性资料来自于风暴观察AI机器人🤖 · 仅供参考。*`,
      meta: {
        category: strongest.category,
        tag: `${region.zh} 14天`,
        probs: { tornado: strongest.peaks.tornado.value, hail: strongest.peaks.hail.value, wind: strongest.peaks.wind.value, lightning: strongest.peaks.lightning.value },
      },
    };
  }

  if (/龙卷/.test(msg)) {
    return {
      content: `【${region.zh} · 第 ${day} 天龙卷风展望】（起报 ${runLabel}）\n• 综合等级：**${cat.code}（${cat.zh}）** · CIG：**${s.cig}**\n• 龙卷风峰值概率：**${s.peaks.tornado.value}%**\n• 峰值位置：${formatCoord(s.peaks.tornado.lat, s.peaks.tornado.lon)} · ${s.peaks.tornado.placeZh}\n• 伴随闪电峰值：${s.peaks.lightning.value}%\n\n${s.peaks.tornado.value >= 10 ? "⚠️ 龙卷概率达到 10%+ 显著门槛，请密切留意官方龙卷监视与警报！" : s.peaks.tornado.value >= 2 ? "提示：局地存在孤立龙卷可能，关注超级单体演变。" : "提示：当前龙卷信号偏弱，但雷暴临近时仍需室内躲避。"}\n\n*实验性资料来自于风暴观察AI机器人🤖*`,
      meta: {
        category: s.category,
        tag: `${region.zh} D${day} 龙卷`,
        probs: { tornado: s.peaks.tornado.value, hail: s.peaks.hail.value, wind: s.peaks.wind.value, lightning: s.peaks.lightning.value },
      },
    };
  }

  if (/冰雹/.test(msg)) {
    return {
      content: `【${region.zh} · 第 ${day} 天冰雹展望】（起报 ${runLabel}）\n• 综合等级：**${cat.code}（${cat.zh}）** · CIG：**${s.cig}**\n• 冰雹峰值概率：**${s.peaks.hail.value}%**\n• 峰值位置：${formatCoord(s.peaks.hail.lat, s.peaks.hail.lon)} · ${s.peaks.hail.placeZh}\n\n${s.peaks.hail.value >= 30 ? "⚠️ 存在显著大冰雹（≥2 英寸 / 5 cm）环境信号，请提前将车辆移入室内车库。" : "提示：留意强雷暴核心区伴随的局地冰雹，远离窗户和天窗。"}\n\n*实验性资料来自于风暴观察AI机器人🤖*`,
      meta: {
        category: s.category,
        tag: `${region.zh} D${day} 冰雹`,
        probs: { tornado: s.peaks.tornado.value, hail: s.peaks.hail.value, wind: s.peaks.wind.value, lightning: s.peaks.lightning.value },
      },
    };
  }

  if (/大风|阵风|风/.test(msg)) {
    return {
      content: `【${region.zh} · 第 ${day} 天破坏性大风展望】（起报 ${runLabel}）\n• 综合等级：**${cat.code}（${cat.zh}）** · CIG：**${s.cig}**\n• 破坏性大风峰值：**${s.peaks.wind.value}%**（90+ km/h 强阵风试验层：${s.peaks.gusts.value}%）\n• 峰值位置：${formatCoord(s.peaks.wind.lat, s.peaks.wind.lon)} · ${s.peaks.wind.placeZh}\n\n安全提醒：提前固定户外杂物，强风来临时远离广告牌、树木与电线。\n\n*实验性资料来自于风暴观察AI机器人🤖*`,
      meta: {
        category: s.category,
        tag: `${region.zh} D${day} 大风`,
        probs: { tornado: s.peaks.tornado.value, hail: s.peaks.hail.value, wind: s.peaks.wind.value, lightning: s.peaks.lightning.value },
      },
    };
  }

  return {
    content: `【${region.zh} · 第 ${day} 天综合强天气展望】（起报 ${runLabel}）\n• 风险等级：**${cat.code}（${cat.zh}）** · 条件强度 CIG：**${s.cig}**\n• 🌪️ 龙卷风峰值：**${s.peaks.tornado.value}%**（${s.peaks.tornado.placeZh}）\n• 🧊 冰雹峰值：**${s.peaks.hail.value}%**（${s.peaks.hail.placeZh}）\n• 💨 大风峰值：**${s.peaks.wind.value}%**（${s.peaks.wind.placeZh}）\n• ⚡ 闪电峰值：**${s.peaks.lightning.value}%**（${s.peaks.lightning.placeZh}）\n\n${s.tipZh}\n\n*实验性资料来自于风暴观察AI机器人🤖 · 生命安全请以官方预警为准。*`,
    meta: {
      category: s.category,
      tag: `${region.zh} D${day}`,
      probs: { tornado: s.peaks.tornado.value, hail: s.peaks.hail.value, wind: s.peaks.wind.value, lightning: s.peaks.lightning.value },
    },
  };
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId") || "default";
  const messages = await db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(asc(chatMessages.createdAt))
    .limit(100);
  return Response.json({ messages });
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = postSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.flatten() }, { status: 400 });

  const { sessionId, message } = parsed.data;
  const [userMsg] = await db
    .insert(chatMessages)
    .values({ sessionId, role: "user", content: message })
    .returning();

  const reply = await generateStormReply(message);
  const [botMsg] = await db
    .insert(chatMessages)
    .values({ sessionId, role: "assistant", content: reply.content, metaJson: reply.meta })
    .returning();

  return Response.json({ user: userMsg, assistant: botMsg });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId") || "default";
  await db.delete(chatMessages).where(eq(chatMessages.sessionId, sessionId));
  return Response.json({ ok: true });
}
