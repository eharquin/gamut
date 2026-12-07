/**
 * The algebra as the selector names it: `PGA` for `PGA · 2D`. The dimension
 * will be chosen apart from the algebra, once there is more than one.
 */
export function algebraShortName(badge: string): string {
  return badge.split(' · ')[0]
}
