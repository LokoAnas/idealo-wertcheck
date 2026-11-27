import { RENT_BRAKE_FACTOR } from "./constants";

// Optional rent-brake panel (SPEC §6.7): rough check only.
//   allowedColdRent ≈ comparativeRentPerSqm × sizeSqm × 1.10 + allNew.fairMonthlyMax
export function allowedColdRent(rentPerSqm: number, sizeSqm: number, fairMonthlyMax: number): number | undefined {
  if (!(rentPerSqm > 0) || !(sizeSqm > 0)) return undefined;
  return rentPerSqm * sizeSqm * RENT_BRAKE_FACTOR + fairMonthlyMax;
}
