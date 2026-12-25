"use client";

import { scaleLinear } from "d3-scale";
import { evidenceLine } from "@/lib/convergence-map";

const W = 420;
const H = 300;
const M = { top: 16, right: 20, bottom: 44, left: 48 };
const MAX = 4;

const STYLE: Record<string, { color: string; short: string }> = {
	"the-test": { color: "#ef4444", short: "Test" },
	"the-signal": { color: "#22c55e", short: "Signal" },
	"the-forecast": { color: "#e879f9", short: "Forecast" },
	"the-update": { color: "#3b82f6", short: "Update" },
};

/** Label rows below and right of each dot, stacked up from the bottom so none overlap. */
function labelRows(ys: number[]): number[] {
	const rows = new Array<number>(ys.length);
	let floor = H - M.bottom - 4;
	[...ys.keys()]
		.sort((a, b) => ys[b] - ys[a])
		.forEach((i) => {
			rows[i] = Math.min(ys[i] + 16, floor);
			floor = rows[i] - 15;
		});
	return rows;
}

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0)}%`;

export function EvidenceLine({
	t,
	className,
}: {
	t: number;
	className?: string;
}) {
	const points = evidenceLine(t);
	const x = scaleLinear([0, MAX], [M.left, W - M.right]);
	const y = scaleLinear([0, MAX], [H - M.bottom, M.top]);
	const ticks = [0, 1, 2, 3, 4];
	const summary = points
		.map(
			(p) =>
				`${STYLE[p.slug].short}: ${p.evidence.toFixed(2)} of evidence, from ${pct(p.prior)} to ${pct(p.posterior)}`,
		)
		.join(". ");

	return (
		<div className={className}>
			<svg
				viewBox={`0 0 ${W} ${H}`}
				className="w-full rounded-lg bg-zinc-900"
				role="img"
				aria-label={`Four models on one straight line. ${summary}.`}
			>
				{ticks.map((v) => (
					<g
						key={v}
						fontFamily="var(--font-jetbrains), monospace"
						fontSize={11}
					>
						<line
							x1={x(v)}
							x2={x(v)}
							y1={M.top}
							y2={H - M.bottom}
							stroke="#27272a"
						/>
						<line
							x1={M.left}
							x2={W - M.right}
							y1={y(v)}
							y2={y(v)}
							stroke="#27272a"
						/>
						<text
							x={x(v)}
							y={H - M.bottom + 16}
							textAnchor="middle"
							fill="#a1a1aa"
						>
							{v}
						</text>
						<text x={M.left - 8} y={y(v) + 4} textAnchor="end" fill="#a1a1aa">
							{v}
						</text>
					</g>
				))}
				<line
					x1={x(0)}
					y1={y(0)}
					x2={x(MAX)}
					y2={y(MAX)}
					stroke="#71717a"
					strokeWidth={2}
				/>
				<text
					x={(M.left + W - M.right) / 2}
					y={H - 8}
					textAnchor="middle"
					fill="#a1a1aa"
					fontSize={12}
					fontFamily="var(--font-jetbrains), monospace"
				>
					Evidence (log-odds)
				</text>
				<text
					transform={`translate(14 ${(M.top + H - M.bottom) / 2}) rotate(-90)`}
					textAnchor="middle"
					fill="#a1a1aa"
					fontSize={12}
					fontFamily="var(--font-jetbrains), monospace"
				>
					Moved from start (log-odds)
				</text>
				{labelRows(points.map((p) => y(p.shift))).map((row, i) => {
					const p = points[i];
					const cx = x(p.evidence);
					const cy = y(p.shift);
					const style = STYLE[p.slug];
					const dir = cx > W - 130 ? -1 : 1;
					return (
						<g key={p.slug}>
							<line
								x1={cx}
								y1={cy}
								x2={cx + 12 * dir}
								y2={row - 4}
								stroke={style.color}
								strokeWidth={1}
							/>
							<text
								x={cx + 14 * dir}
								textAnchor={dir < 0 ? "end" : "start"}
								y={row}
								fill={style.color}
								fontSize={12}
								fontWeight={700}
								fontFamily="var(--font-jetbrains), monospace"
								stroke="#18181b"
								strokeWidth={3}
								paintOrder="stroke"
							>
								{style.short} {pct(p.posterior)}
							</text>
							<circle
								cx={cx}
								cy={cy}
								r={6}
								fill={style.color}
								stroke="#fafafa"
								strokeWidth={1.5}
								data-testid={`line-dot-${p.slug}`}
								data-evidence={p.evidence.toFixed(4)}
								data-shift={p.shift.toFixed(4)}
							/>
						</g>
					);
				})}
			</svg>
			<ul className="mt-3 space-y-1 font-mono text-[11px] text-zinc-400">
				{points.map((p) => (
					<li key={p.slug}>
						<span style={{ color: STYLE[p.slug].color }}>{p.label}</span>:{" "}
						{pct(p.prior)} to {pct(p.posterior)} on {p.evidence.toFixed(2)} of
						evidence
					</li>
				))}
			</ul>
		</div>
	);
}
