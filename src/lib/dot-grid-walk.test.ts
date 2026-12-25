import { describe, expect, it } from "vitest";
import theTest from "@/chapters/the-test";
import {
	cellCategories,
	walkerSquare,
	computeGridLayout,
	computeStage,
	fitGrid,
	pickWalker,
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

	it("never lets the test change who is sick, and a better test never looks worse", () => {
		const at = (specificity: number) =>
			scaleCounts(
				modelCounts({ baseRate: 0.3, sensitivity: 95, specificity }),
				2_500,
			);
		const [worse, better] = [at(95.1), at(95.2)];
		expect(better.sick).toBe(worse.sick);
		expect(better.truePositives).toBe(worse.truePositives);
		expect(better.falsePositives).toBeLessThan(worse.falsePositives);
		for (const baseRate of [0.1, 0.3, 1, 7.7, 20]) {
			let last = { sick: -1, truePositives: 0, falsePositives: Infinity };
			for (let step = 500; step <= 999; step++) {
				const c = scaleCounts(
					modelCounts({ baseRate, sensitivity: 95, specificity: step / 10 }),
					2_500,
				);
				if (last.sick >= 0) {
					expect(c.sick).toBe(last.sick);
					expect(c.truePositives).toBe(last.truePositives);
				}
				expect(c.falsePositives).toBeLessThanOrEqual(last.falsePositives);
				last = c;
			}
		}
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

	it("keeps every square inside the picture, small in the crowd and full size in the room", () => {
		const [width, height] = [420, 260];
		const counts = scaleCounts(modelCounts(defaults), 10_000);
		const stage = computeStage(width, height, "crowd", true);
		const crowd = stage.crowd!;
		const layout = computeGridLayout(crowd.w, crowd.h, 10_000);
		const cats = cellCategories(counts, shuffledOrder(10_000, 7));
		const cells = [...cats.keys()].filter(
			(i) => cats[i] === 0 || cats[i] === 2,
		);
		const room = fitGrid(stage.room!, cells.length);
		const at = (f: (k: number) => number) =>
			Float32Array.from(cells.keys(), (k) => f(k));
		const plan = planWalk(
			at((k) => ((cells[k] % layout.cols) + 0.5) * layout.cellWidth),
			at((k) => (Math.floor(cells[k] / layout.cols) + 0.5) * layout.cellHeight),
			at((k) => room.x + ((k % room.cols) + 0.5) * room.cell),
			at((k) => room.y + (Math.floor(k / room.cols) + 0.5) * room.cell),
			{ x: crowd.x + crowd.w, y: crowd.h / 2 },
			7,
			crowd.h * 0.16,
		);
		const size = { crowd: 1.87, room: room.dot, width, height };
		const out = [0, 0, 0];
		for (let t = 0; t <= plan.total + 50; t += 50) {
			for (let k = 0; k < cells.length; k++) {
				walkerSquare(plan, k, t, size, out);
				const [x, y, side] = out;
				expect(Math.min(x, y) - side / 2).toBeGreaterThanOrEqual(-1e-6);
				expect(x + side / 2).toBeLessThanOrEqual(width + 1e-6);
				expect(y + side / 2).toBeLessThanOrEqual(height + 1e-6);
				if (t === 0) expect(side).toBeCloseTo(size.crowd, 5);
				if (t > plan.total) expect(side).toBeCloseTo(size.room, 5);
			}
		}
	});
});

describe("pickWalker", () => {
	it("names a different person each time, and everyone once in a full cycle", () => {
		const c = scaleCounts(
			modelCounts({ baseRate: 0.1, sensitivity: 50, specificity: 99.9 }),
			10_000,
		);
		const room = c.truePositives + c.falsePositives;
		expect(room).toBe(15);
		for (const n of [2, 3, 15, 148, 590]) {
			const seen = new Set<number>();
			for (let pick = 0; pick < 3 * n; pick++) {
				const now = pickWalker(n, pick);
				expect(now).toBeGreaterThanOrEqual(0);
				expect(now).toBeLessThan(n);
				expect(now).not.toBe(pickWalker(n, pick + 1));
				if (pick < n) seen.add(now);
				expect(now).toBe(pickWalker(n, pick + n));
			}
			expect(seen.size).toBe(n);
		}
		expect(pickWalker(1, 7)).toBe(0);
		expect(pickWalker(0, 3)).toBe(-1);
	});
});
