import type { Kind } from "../types/file";

export const KIND_LABELS: Record<Kind, string> = {
  buyers: "خریداران",
  sellers: "فروشندگان",
  vip: "VIP",
};

export const STATUS_FIELDS: Record<Kind, string[]> = {
  buyers: ["storyContentCreated", "formFilled", "transferredToFilesChannel", "purchaseConsultation"],
  sellers: ["storyContentCreated", "formFilled", "transferredToFilesChannel", "divarAd"],
  vip: ["storyContentCreated", "formFilled", "transferredToFilesChannel", "purchaseConsultation", "divarAd"],
};

export const STATUS_LABELS: Record<string, string> = {
  storyContentCreated: "استوری",
  formFilled: "فرم",
  transferredToFilesChannel: "کانال",
  purchaseConsultation: "مشاوره",
  divarAd: "دیوار",
};

export const CLOSE_REASON_LABELS: Record<string, string> = {
  contract: "قرارداد بسته شد",
  cancelled: "کنسل کرد",
  unresponsive: "پاسخگو نبود",
};

export const KIND_FIELDS: Record<Kind, string[]> = {
  buyers: ["requestCar", "yearFrom", "yearTo", "budgetFrom", "budgetTo"],
  sellers: ["saleCar", "saleYear", "mileage", "salePriceFrom", "salePriceTo"],
  vip: ["requestCar", "saleCar", "yearFrom", "yearTo", "saleYear", "budgetFrom", "budgetTo", "salePriceFrom", "salePriceTo"],
};
