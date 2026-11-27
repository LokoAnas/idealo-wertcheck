// Surcharge normalization to €/month (SPEC §6.7).

export type SurchargePeriod = "month" | "week" | "day" | "percent";

export type NormalizedSurcharge =
  | { monthly: number; needs?: undefined }
  /** percentage given but base rent unknown: ask the user for the amount */
  | { monthly?: undefined; needs: "base_rent" };

export function normalizeSurcharge(input: {
  amount: number;
  period: SurchargePeriod;
  baseRent?: number;
}): NormalizedSurcharge {
  const { amount, period, baseRent } = input;
  switch (period) {
    case "month":
      return { monthly: amount };
    case "week":
      return { monthly: (amount * 52) / 12 };
    case "day":
      return { monthly: (amount * 365) / 12 };
    case "percent":
      return baseRent !== undefined && baseRent > 0
        ? { monthly: (amount / 100) * baseRent }
        : { needs: "base_rent" };
  }
}
