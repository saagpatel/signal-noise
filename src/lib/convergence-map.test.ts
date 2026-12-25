import { describe, expect, it } from "vitest";
import theForecast from "@/chapters/the-forecast";
import theSignal from "@/chapters/the-signal";
import theTest from "@/chapters/the-test";
import theUpdate from "@/chapters/the-update";
import {
	CONVERGENCE_SLUGS,
	evidenceLine,
	mapConvergenceParam,
} from "./convergence-map";
import { integrateNormal, normalCDF, toLogOdds } from "./math";

const configs = [theTest, theSignal, theForecast, theUpdate];

describe("mapConvergenceParam", () => {
	it("returns the four models in order", () => {
		expect(mapConvergenceParam(0.5).map((e) => e.slug)).toEqual(
			CONVERGENCE_SLUGS,
		);
	});

	it("stays inside every chapter's own slider ranges", () => {
		for (const t of [0, 0.25, 0.5, 1]) {
			mapConvergenceParam(t).forEach((entry, i) => {
				for (const slider of configs[i].sliders) {
					const v = entry.params[slider.id];
					if (v === undefined) continue;
					expect(v).toBeGreaterThanOrEqual(slider.min - 1e-9);
					expect(v).toBeLessThanOrEqual(slider.max + 1e-9);
				}
			});
		}
	});

	it("ends at the evidence each chapter can reach", () => {
		const end = evidenceLine(1).map((p) => p.evidence);
		const start = evidenceLine(0).map((p) => p.evidence);
		expect(start.every((e) => Math.abs(e) < 1e-6)).toBe(true);
		[2.94, 3.61, 2.56, 2.3].forEach((want, i) => {
			expect(end[i]).toBeCloseTo(want, 2);
		});
	});
});

describe("evidence is log-odds shift", () => {
	// The posterior comes from each chapter's compute(): ppv algebra, normalCDF,
	// and the log-odds update. The evidence is computed another way: the log of
	// a likelihood ratio, with the two likelihoods found by integrating the
	// density (never the CDF, never the posterior). They agree only if the
	// model really is "end log-odds minus start log-odds equals evidence".
	it("holds at 1,000 slider positions for all four models", () => {
		let worst = 0;
		for (let i = 0; i < 1000; i++) {
			for (const pt of evidenceLine(i / 999)) {
				const gap = Math.abs(
					toLogOdds(pt.posterior) - toLogOdds(pt.prior) - pt.evidence,
				);
				worst = Math.max(worst, gap);
				expect(gap).toBeLessThan(0.001);
			}
		}
		expect(worst).toBeLessThan(0.001);
	});

	it("fails when the starting belief is wrong, so the check has teeth", () => {
		const signal = evidenceLine(0.5)[1];
		const gap = Math.abs(
			toLogOdds(signal.posterior) - toLogOdds(0.5) - signal.evidence,
		);
		expect(gap).toBeGreaterThan(1);
	});

	it("keeps the four dots apart at the default position", () => {
		const xs = evidenceLine(0.5)
			.map((p) => p.evidence)
			.sort((a, b) => a - b);
		for (let k = 1; k < 4; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(0.2);
	});

	it("gives the published verdicts at the default position", () => {
		const [test, signal, forecast, update] = evidenceLine(0.5);
		expect(test.posterior * 100).toBeCloseTo(2.6, 1);
		expect(signal.posterior * 100).toBeCloseTo(60.1, 1);
		expect(forecast.posterior * 100).toBeCloseTo(76.7, 1);
		expect(update.posterior * 100).toBeCloseTo(84.6, 1);
	});

	it("The Signal's default detection is real 43.7 percent of the time", () => {
		const m = theSignal.compute({
			detectionThreshold: 2,
			signalStrength: 1,
			noiseStd: 1,
		});
		expect(m.derived.realGivenFlag * 100).toBeCloseTo(43.7, 1);
	});
});

describe("integrateNormal", () => {
	it("agrees with the CDF where both are right", () => {
		expect(integrateNormal(0, 1, -1.96, 1.96)).toBeCloseTo(
			normalCDF(1.96, 0, 1) - normalCDF(-1.96, 0, 1),
			6,
		);
	});
});
