export const ROUNDS_PER_GAME = 5;
export const DECADES = [1980, 1990, 2000, 2010] as const;
export type Decade = (typeof DECADES)[number];
