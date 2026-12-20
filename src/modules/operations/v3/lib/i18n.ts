export type Lang = import('../../BusinessLanguage').BusinessLanguage;
import { businessText } from '../../BusinessText';

export const NAV_ITEMS = [
  { href: "/", zh: "总览", en: "Overview" },
  { href: "/operations/forecast", zh: "14天展望", en: "Forecasts" },
  { href: "/operations/spot", zh: "点位预报", en: "Spot" },
  { href: "/operations/geohazard", zh: "地灾报告", en: "Geohazard" },
  { href: "/operations/china", zh: "中国监测", en: "China" },
  { href: "/regional-monitor", zh: "世界区域监测", en: "Regional Monitor" },
  { href: "/operations/simulations", zh: "空间模拟", en: "Simulations" },
  { href: "/operations/storm-center", zh: "风暴中心AI", en: "Storm AI" },
  { href: "/operations/developers", zh: "开发者API", en: "API" },
] as const;

export function t(lang: Lang, zh: string, en: string): string {
  return businessText(lang, lang === "zh" ? zh : en);
}
