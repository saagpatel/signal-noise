import { evidenceLine } from "@/lib/convergence-map";
import type { ChapterConfig, ChapterModel } from "@/types/chapter";

const config: ChapterConfig = {
	slug: "the-convergence",
	number: 7,
	title: "The Convergence",
	subtitle: "One Pattern, Four Disguises",
	hook: "You\u2019ve seen this equation four times in four disguises. Now watch all four move together.",
	sliders: [
		{
			id: "convergenceParam",
			label: "Shared Parameter",
			min: 0,
			max: 1,
			step: 0.01,
			defaultValue: 0.5,
			description:
				"Moves all four models from no evidence to the most their own sliders allow",
		},
	],
	equationLatex: String.raw`\log\frac{P(H|E)}{P(\neg H|E)} - \log\frac{P(H)}{P(\neg H)} = \htmlClass{term-convergenceParam}{\log\frac{P(E|H)}{P(E|\neg H)}}`,
	equationTerms: [
		{ id: "convergenceParam", latexClass: "term-convergenceParam" },
	],
	compute: (params: Record<string, number>): ChapterModel => {
		const derived: Record<string, number> = {};
		evidenceLine(params.convergenceParam ?? 0.5).forEach((pt, i) => {
			derived[`prior${i + 1}`] = pt.prior;
			derived[`posterior${i + 1}`] = pt.posterior;
			derived[`evidence${i + 1}`] = pt.evidence;
			derived[`shift${i + 1}`] = pt.shift;
		});
		return { params, derived };
	},
	annotation: (model: ChapterModel): string => {
		const d = model.derived;
		const part = (name: string, i: number) =>
			`${name}: **${d[`evidence${i}`].toFixed(2)}** of evidence, ${(d[`prior${i}`] * 100).toFixed(0)}% to **${(d[`posterior${i}`] * 100).toFixed(1)}%**`;
		return `${part("Test", 1)} | ${part("Signal", 2)} | ${part("Forecast", 3)} | ${part("Update", 4)}. Same line, four verdicts.`;
	},
};

export default config;
