// UI mirror of private.allowed() — the database enforces; this only hides what would be refused.
export const ROLES = ['owner','administrator','designer','technical_designer','production_manager','finance_manager','sales_manager','viewer'] as const;
export type Role = (typeof ROLES)[number];
const A: Role[] = ['owner','administrator'];
const AREAS: Record<string, Role[]> = {
  admin: A,
  brand: [...A,'designer'],
  design: [...A,'designer','technical_designer'],
  material: [...A,'designer','technical_designer','production_manager'],
  production: [...A,'production_manager'],
  quality: [...A,'production_manager','technical_designer'],
  finance: [...A,'finance_manager'],
  costing: [...A,'finance_manager','designer','technical_designer','production_manager'],
  sales: [...A,'sales_manager'],
  money_read: [...A,'finance_manager','sales_manager'],
  passport: [...A,'designer','technical_designer','production_manager'],
  work: ROLES.filter((r) => r !== 'viewer'),
  read: [...ROLES],
};
export const allowed = (role: Role | undefined, area: string) => !!role && AREAS[area]?.includes(role);
