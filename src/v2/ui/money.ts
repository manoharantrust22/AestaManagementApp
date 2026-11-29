/** ₹ with Indian digit grouping, rounded to the rupee: 6900 → "₹6,900", 180000 → "₹1,80,000". */
export function inr(n: number): string {
  return "₹" + Math.round(n || 0).toLocaleString("en-IN");
}
