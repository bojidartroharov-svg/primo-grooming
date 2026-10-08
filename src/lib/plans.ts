export type PlanId = "starter" | "pro" | "premium";

export const PLANS: { id: PlanId; name: string; monthly: number; maxStaff: number; popular?: boolean; tagline: string; features: string[] }[] = [
  { id: "starter", name: "Старт", monthly: 10, maxStaff: 1, tagline: "За самостоятелни бръснари",
    features: ["1 бръснар", "Маркер на картата", "Онлайн резервации"] },
  { id: "pro", name: "Про", monthly: 20, maxStaff: 5, popular: true, tagline: "За растящи салони",
    features: ["До 5 бръснаря", "Качване на снимки и аватари", "Открояващ се маркер на картата", "Статистики в панела"] },
  { id: "premium", name: "Премиум", monthly: 35, maxStaff: Infinity, tagline: "За водещи салони",
    features: ["Неограничен брой бръснари", "Най-отгоре на картата", "Приоритетна поддръжка", "Пълни персонализации"] },
];

/** Annual = 10 months (2 months free). */
export const yearlyPrice = (monthly: number) => monthly * 10;
export const formatEUR = (n: number) => `€${n}`;

export const isPlanId = (v: unknown): v is PlanId => v === "starter" || v === "pro" || v === "premium";
export const planOf = (v: unknown) => PLANS.find((p) => p.id === (isPlanId(v) ? v : "starter"))!;

export function canAddStaff(plan: unknown, currentCount: number) {
  return currentCount < planOf(plan).maxStaff;
}

export const PENDING_PLAN_KEY = "pending_shop_plan";
