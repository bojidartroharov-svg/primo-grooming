export type CategoryId = "barber" | "hair" | "nails" | "beauty" | "other";

export const CATEGORIES: { id: CategoryId; label: string; one: string; staff: string }[] = [
  { id: "barber", label: "Бръснарници", one: "Бръснарница", staff: "Бръснар" },
  { id: "hair", label: "Фризьори", one: "Фризьорски салон", staff: "Фризьор" },
  { id: "nails", label: "Маникюр", one: "Маникюр и педикюр", staff: "Маникюрист" },
  { id: "beauty", label: "Козметика", one: "Козметичен салон", staff: "Козметик" },
  { id: "other", label: "Други", one: "Салон", staff: "Специалист" },
];

export const isCategory = (v: unknown): v is CategoryId => CATEGORIES.some((c) => c.id === v);
export const categoryOf = (v: unknown) => CATEGORIES.find((c) => c.id === v) ?? CATEGORIES.find((c) => c.id === "other")!;
