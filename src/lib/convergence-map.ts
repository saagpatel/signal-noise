import theForecast from "@/chapters/the-forecast";
import theSignal, { SIGNAL_PRIOR } from "@/chapters/the-signal";
import theTest from "@/chapters/the-test";
import theUpdate from "@/chapters/the-update";
import { integrateNormal, toLogOdds } from "@/lib/math";

/**
 * One shared slider t, from 0 to 1, moves four models along their own
 * evidence ranges. Every range sits inside that chapter's own sliders.
 */
interface Mapping {
	slug: string;
	label: string;
	prior: number;
	params: (t: number) => Record<string, number>;
	/** The model's own answer, read from the chapter's compute(). */
	posterior: (params: Record<string, number>) => number;
	/** The evidence, from the likelihoods alone. It never reads the posterior. */
	evidence: (params: Record<string, number>) => number;
}

const WIDTH = 12;

const MAPPINGS: Mapping[] = [
	{
		slug: "the-test",
		label: "The Test",
		prior: 0.01,
		params: (t) => {
			const accuracy = 50 + 45 * t;
			return { baseRate: 1, sensitivity: accuracy, specificity: accuracy };
		},
		posterior: (p) => theTest.compute(p).derived.ppv,
		evidence: (p) => Math.log(p.sensitivity / 100 / (1 - p.specificity / 100)),
	},
	{
		slug: "the-signal",
		label: "The Signal",
		prior: SIGNAL_PRIOR,
		params: (t) => ({
			detectionThreshold: 2,
			signalStrength: 3 * t,
			noiseStd: 1,
		}),
		posterior: (p) => theSignal.compute(p).derived.realGivenFlag,
		evidence: (p) => {
			const { detectionThreshold: cut, signalStrength: mu, noiseStd: s } = p;
			const hi = Math.max(cut, mu) + WIDTH * s;
			const hit = integrateNormal(mu, s, cut, hi);
			const alarm = integrateNormal(0, s, cut, hi);
			return Math.log(hit / alarm);
		},
	},
	{
		slug: "the-forecast",
		label: "The Forecast",
		prior: 0.5,
		params: (t) => ({
			pollAverage: 50 + t,
			marginOfError: 3,
			numberOfPolls: 5,
			systematicBias: 0,
		}),
		posterior: (p) => theForecast.compute(p).derived.winProbability,
		// A flat starting belief over the true vote share makes the likelihood
		// of the poll, read as a function of the share, a bell curve centered
		// on the poll. Evidence is how much of it sits above 50 against below.
		evidence: (p) => {
			const x = p.pollAverage + p.systematicBias;
			const s = p.marginOfError / 1.96 / Math.sqrt(p.numberOfPolls);
			const above = integrateNormal(x, s, 50, Math.max(50, x) + WIDTH * s);
			const below = integrateNormal(x, s, Math.min(50, x) - WIDTH * s, 50);
			return Math.log(above / below);
		},
	},
	{
		slug: "the-update",
		label: "The Update",
		prior: 0.5,
		params: (t) => ({
			prior: 50,
			evidenceStrength: 1 + 9 * t,
			numberOfPieces: 1,
		}),
		posterior: (p) => theUpdate.compute(p).derived.posterior,
		evidence: (p) => p.numberOfPieces * Math.log(p.evidenceStrength),
	},
];

export const CONVERGENCE_SLUGS = MAPPINGS.map((m) => m.slug);

/** Map the shared parameter (0 to 1) to the four chapters' slider values. */
export function mapConvergenceParam(
	t: number,
): { slug: string; params: Record<string, number> }[] {
	return MAPPINGS.map((m) => ({ slug: m.slug, params: m.params(t) }));
}

export interface LinePoint {
	slug: string;
	label: string;
	params: Record<string, number>;
	/** Belief before the evidence, 0 to 1. */
	prior: number;
	/** Belief after the evidence, from the chapter's own model, 0 to 1. */
	posterior: number;
	/** Posterior log-odds minus prior log-odds. */
	shift: number;
	/** Evidence from the likelihoods alone, in log-odds. */
	evidence: number;
}

/** Integration noise around nothing is nothing, so no text can read "-0.00". */
const settle = (evidence: number) => (Math.abs(evidence) < 1e-9 ? 0 : evidence);

/** The four points for one shared parameter. `shift` should equal `evidence`. */
export function evidenceLine(t: number): LinePoint[] {
	return MAPPINGS.map((m) => {
		const params = m.params(t);
		const posterior = m.posterior(params);
		return {
			slug: m.slug,
			label: m.label,
			params,
			prior: m.prior,
			posterior,
			shift: toLogOdds(posterior) - toLogOdds(m.prior),
			evidence: settle(m.evidence(params)),
		};
	});
}
