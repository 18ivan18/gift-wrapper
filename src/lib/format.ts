/** A length for people: at most one decimal, none when it is whole. */
export const cm = (n: number): string => String(Math.round(n * 10) / 10);
/** Paper to cut is never rounded down. */
export const cmUp = (n: number): string => String(Math.ceil(n * 10 - 1e-6) / 10);
