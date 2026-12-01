const range = (start, count) => Object.freeze(Array.from({ length: count }, (_, i) => start + i));
/** Provisional school profile; verify against authorized guideline before real data. */
export const VF50_GROUPS = Object.freeze({ longmaytrai: range(0, 5), longmayphai: range(5, 5), songmui: range(10, 4), mattrai: range(14, 8), matphai: range(22, 8), moingoai: range(30, 12), moitrong: range(42, 8) });
export const PROFILE_IDS = Object.freeze({ vf50: range(0, 50) });
