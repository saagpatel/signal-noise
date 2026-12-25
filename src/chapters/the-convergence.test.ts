import { describe, expect, it } from "vitest";
import config from "./the-convergence";

describe("the-convergence config", () => {
	describe("sliders", () => {
		it("defines exactly 1 slider", () => {
			expect(config.sliders).toHaveLength(1);
		});

		it("has convergenceParam with correct range", () => {
			const s = config.sliders[0];
			expect(s.id).toBe("convergenceParam");
			expect(s.min).toBe(0);
			expect(s.max).toBe(1);
			expect(s.step).toBe(0.01);
			expect(s.defaultValue).toBe(0.5);
		});
	});

	describe("compute", () => {
		it("starts with no evidence and every dot at its start", () => {
			const m = config.compute({ convergenceParam: 0 });
			for (const i of [1, 2, 3, 4]) {
				expect(m.derived[`evidence${i}`]).toBeCloseTo(0, 6);
				expect(m.derived[`posterior${i}`]).toBeCloseTo(
					m.derived[`prior${i}`],
					6,
				);
			}
		});

		it("ends with the most evidence each chapter allows", () => {
			const m = config.compute({ convergenceParam: 1 });
			expect(m.derived.evidence1).toBeCloseTo(2.94, 2);
			expect(m.derived.evidence2).toBeCloseTo(3.61, 2);
			expect(m.derived.evidence3).toBeCloseTo(2.56, 2);
			expect(m.derived.evidence4).toBeCloseTo(2.3, 2);
		});

		it("all derived values are finite", () => {
			const m = config.compute({ convergenceParam: 0.5 });
			for (const [, val] of Object.entries(m.derived)) {
				expect(Number.isFinite(val)).toBe(true);
			}
		});
	});

	describe("equation", () => {
		it("has non-empty equationLatex", () => {
			expect(config.equationLatex.length).toBeGreaterThan(0);
		});

		it("has 1 equation term matching slider id", () => {
			expect(config.equationTerms).toHaveLength(1);
			expect(config.equationTerms[0].id).toBe("convergenceParam");
		});

		it("equation term has latexClass starting with term-", () => {
			expect(config.equationTerms[0].latexClass).toMatch(/^term-/);
		});
	});

	describe("annotation", () => {
		it("returns string with bold markers", () => {
			const m = config.compute({ convergenceParam: 0.5 });
			expect(config.annotation(m)).toContain("**");
		});

		it("shows no evidence as 0.00, never as minus zero", () => {
			const text = config.annotation(config.compute({ convergenceParam: 0 }));
			expect(text).not.toContain("-0.00");
			expect(text.match(/\*\*0\.00\*\* of evidence/g)).toHaveLength(4);
		});

		it("names all four models", () => {
			const m = config.compute({ convergenceParam: 0.5 });
			const text = config.annotation(m);
			for (const name of ["Test", "Signal", "Forecast", "Update"]) {
				expect(text).toContain(name);
			}
			expect(text).toContain("Same line");
		});
	});
});
