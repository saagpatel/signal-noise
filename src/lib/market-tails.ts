import tails from "@/data/market-tails.json";

export interface TailRow {
	/** Deviations from the middle. */
	k: number;
	real: number;
	expected: number;
}

export const MARKET = tails;

/** Counts of days beyond 3, 5 and 8 deviations, for the whole record or rescaled. */
export function tailRows(rescaled: boolean): TailRow[] {
	const set = rescaled ? tails.rescaled : tails.whole;
	return tails.thresholds.map((k, i) => ({
		k,
		real: set.real[i],
		expected: set.expected[i],
	}));
}

/** Guess buckets for the days beyond five deviations. */
export const GUESS_BUCKETS = [
	{ label: "None", min: 0, max: 0 },
	{ label: "1 to 3", min: 1, max: 3 },
	{ label: "4 to 20", min: 4, max: 20 },
	{ label: "21 to 60", min: 21, max: 60 },
	{ label: "More than 60", min: 61, max: Infinity },
] as const;

export function bucketOf(count: number): number {
	return GUESS_BUCKETS.findIndex((b) => count >= b.min && count <= b.max);
}

/** A count the way a reader wants it: whole days when large, short decimals when small. */
export function formatCount(n: number): string {
	if (n < 0.001) return "under 0.001";
	if (Number.isInteger(n)) return n.toLocaleString("en-US");
	if (n >= 10) return Math.round(n).toLocaleString("en-US");
	if (n >= 1) return n.toFixed(1);
	return Number(n.toPrecision(2)).toString();
}

/** Share of the whole record's days beyond five deviations that rescaling removes. */
export function removedShare(): number {
	const whole = tails.whole.real[1];
	return (whole - tails.rescaled.real[1]) / whole;
}

export function formatDay(yyyymmdd: string): string {
	const months = [
		"January",
		"February",
		"March",
		"April",
		"May",
		"June",
		"July",
		"August",
		"September",
		"October",
		"November",
		"December",
	];
	return `${months[Number(yyyymmdd.slice(4, 6)) - 1]} ${Number(yyyymmdd.slice(6))}, ${yyyymmdd.slice(0, 4)}`;
}
