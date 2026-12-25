import { describe, expect, it } from "vitest";
import theTest from "@/chapters/the-test";
import {
	cellCategories,
	computeStage,
	fitGrid,
	planWalk,
	scaleCounts,
	shuffledOrder,
	walkerAt,
	WALK_MAX_MS,
	type DotCounts,
} from "./dot-grid-utils";

function modelCounts(params: Record<string, number>): DotCounts {
	const d = theTest.compute(params).derived;
	return {
		truePositives: d.truePositives,
		falseNegatives: d.falseNegatives,
		falsePositives: d.falsePositives,
		trueNegatives: d.trueNegatives,
		sick: d.sick,
		population: d.population,
	};
}

const defaults = { baseRate: 1, sensitivity: 95, specificity: 95 };

function sum(c: DotCounts) {
	return (
		c.truePositives + c.falseNegatives + c.falsePositives + c.trueNegatives
	);
}

describe("scaleCounts", () => {
	it("keeps the default counts at 10,000 dots", () => {
		const c = scaleCounts(modelCounts(defaults), 10_000);
		expect([c.truePositives, c.falseNegatives, c.falsePositives]).toEqual([
			95, 5, 495,
		]);
		expect(c.trueNegatives).toBe(9405);
	});

	it("scales the default counts to 2,500 dots", () => {
		const c = scaleCounts(modelCounts(defaults), 2_500);
		expect(c.truePositives).toBe(24);
		expect(c.falseNegatives).toBe(1);
		expect(c.falsePositives).toBe(124);
		expect(c.trueNegatives).toBe(2351);
		expect(c.truePositives + c.falsePositives).toBe(148);
	});

	it("always sums to the dot count, for every slider position and total", () => {
		for (const total of [100, 999, 2_500, 10_000]) {
			for (let br = 0.1; br <= 10; br += 0.7) {
				for (let s = 50; s <= 99.9; s += 7.3) {
					for (let sp = 50; sp <= 99.9; sp += 6.1) {
						const params = { baseRate: br, sensitivity: s, specificity: sp };
						const c = scaleCounts(modelCounts(params), total);
						expect(sum(c)).toBe(total);
						expect(c.sick).toBe(c.truePositives + c.falseNegatives);
						expect(
							[c.truePositives, c.falseNegatives, c.falsePositives].every(
								(v) => Number.isInteger(v) && v >= 0,
							),
						).toBe(true);
					}
				}
			}
		}
	});

	it("equals the chapter model at 10,000 for every slider position", () => {
		for (let baseRate = 0.1; baseRate <= 10; baseRate += 0.3) {
			for (let s = 50; s <= 99.9; s += 5.1) {
				const counts = modelCounts({
					baseRate: Math.round(baseRate * 10) / 10,
					sensitivity: Math.round(s * 10) / 10,
					specificity: 95,
				});
				expect(scaleCounts(counts, 10_000)).toEqual(counts);
			}
		}
	});
});

describe("cellCategories", () => {
	it("gives each category exactly its count, scattered by the shuffle", () => {
		const counts = scaleCounts(modelCounts(defaults), 10_000);
		const cats = cellCategories(counts, shuffledOrder(10_000, 7));
		const tally = [0, 0, 0, 0];
		for (const c of cats) tally[c]++;
		expect(tally).toEqual([95, 5, 495, 9405]);
		// The sick are not packed into the first row.
		const sickInFirstRow = cats.slice(0, 100).filter((c) => c <= 1).length;
		expect(sickInFirstRow).toBeLessThan(10);
	});
});

describe("stage and walk", () => {
	it("fits every walker into the second room", () => {
		const room = computeStage(420, 260, "crowd", true).room!;
		for (const n of [1, 148, 590, 5_500]) {
			const g = fitGrid(room, n);
			expect(g.cols * g.rows).toBeGreaterThanOrEqual(n);
			expect(g.cell * g.rows).toBeLessThanOrEqual(room.h + 0.001);
		}
	});

	it("gives the whole stage to the second room when viewed alone", () => {
		const stage = computeStage(420, 260, "room", true);
		expect(stage.crowd).toBeNull();
		expect(stage.room).toEqual({ x: 0, y: 0, w: 420, h: 260 });
	});

	it("starts at the origin, ends exactly on the target, and stays under four seconds", () => {
		const n = 590;
		const fromX = new Float32Array(n);
		const fromY = new Float32Array(n);
		const toX = new Float32Array(n);
		const toY = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			fromX[i] = (i % 25) * 10;
			fromY[i] = Math.floor(i / 25) * 10;
			toX[i] = 300 + (i % 20) * 6;
			toY[i] = Math.floor(i / 20) * 6;
		}
		const plan = planWalk(fromX, fromY, toX, toY, { x: 260, y: 130 }, 11);
		expect(plan.total).toBeLessThan(WALK_MAX_MS);
		expect(WALK_MAX_MS).toBeLessThanOrEqual(4000);
		const out = [0, 0];
		for (const k of [0, 589]) {
			walkerAt(plan, k, 0, out);
			expect(out).toEqual([fromX[k], fromY[k]]);
			walkerAt(plan, k, plan.total + 1, out);
			expect(out).toEqual([toX[k], toY[k]]);
		}
		// Walkers differ in pace and path, so the crowd is not a slide.
		const delays = new Set(Array.from(plan.delay, (v) => Math.round(v)));
		expect(delays.size).toBeGreaterThan(50);
	});
});
