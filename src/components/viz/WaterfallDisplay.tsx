"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useCanvasSize } from "@/hooks/useCanvasSize";
import {
	type CellClassification,
	classifyCell,
	generateWaterfallData,
	paramSeed,
	SIGNAL_BIN_RANGE,
	WATERFALL_BINS,
	WATERFALL_ROWS,
} from "@/lib/waterfall-utils";
import type { ChapterModel } from "@/types/chapter";

const COLORS: Record<CellClassification, string> = {
	detection: "#22c55e",
	"false-alarm": "#f97316",
	missed: "#1e3a5f",
	quiet: "#0f0f12",
};

const LEGEND = [
	{ key: "detection", label: "True Detection", color: "#22c55e" },
	{ key: "false-alarm", label: "False Alarm", color: "#f97316" },
	{ key: "missed", label: "Missed Signal", color: "#1e3a5f" },
	{ key: "quiet", label: "Noise (quiet)", color: "#0f0f12" },
];

interface WaterfallDisplayProps {
	model: ChapterModel;
	className?: string;
	compact?: boolean;
}

/** The raw threshold is in the units of the signal. The noise sets the size of one deviation. */
function waterfallLabel(model: ChapterModel): string {
	const threshold = model.params.detectionThreshold ?? 2;
	const noise = model.params.noiseStd ?? 1;
	const rate = (v: number | undefined) => ((v ?? 0) * 100).toFixed(1);
	return `Waterfall display. Threshold ${threshold.toFixed(1)} at noise level ${noise.toFixed(1)}, which is ${(threshold / noise).toFixed(1)} noise deviations. Detection rate ${rate(model.derived.detectionRate)}%, false alarm rate ${rate(model.derived.falseAlarmRate)}%.`;
}

export function WaterfallDisplay({
	model,
	className,
	compact,
}: WaterfallDisplayProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const waterfallDataRef = useRef<number[][] | null>(null);
	const prevSeedRef = useRef<number>(0);
	const [canvasUnavailable, setCanvasUnavailable] = useState(false);
	const modelRef = useRef(model);
	const dprRef = useRef(1);

	const { width, height, dpr } = useCanvasSize(containerRef);

	// Keep model ref in sync + regenerate data when signal params change
	useEffect(() => {
		modelRef.current = model;
		const newSeed = paramSeed(
			model.params.signalStrength ?? 1.0,
			model.params.noiseStd ?? 1.0,
		);
		if (newSeed !== prevSeedRef.current) {
			waterfallDataRef.current = generateWaterfallData(
				model.params.signalStrength ?? 1.0,
				model.params.noiseStd ?? 1.0,
			);
			prevSeedRef.current = newSeed;
		}
	}, [model]);

	// Canvas sizing
	useEffect(() => {
		if (width === 0 || height === 0) return;
		const canvas = canvasRef.current;
		if (!canvas) return;

		canvas.width = width * dpr;
		canvas.height = height * dpr;

		dprRef.current = dpr;
	}, [width, height, dpr]);

	// Draw once for each model or canvas-size invalidation.
	const draw = useCallback(function draw() {
		const canvas = canvasRef.current;
		const data = waterfallDataRef.current;
		if (!canvas || !data) return;

		const ctx = canvas.getContext("2d");
		if (!ctx) {
			setCanvasUnavailable(true);
			return;
		}
		ctx.setTransform(dprRef.current, 0, 0, dprRef.current, 0, 0);

		const currentDpr = dprRef.current;
		const w = canvas.width / currentDpr;
		const h = canvas.height / currentDpr;
		ctx.clearRect(0, 0, w, h);

		const threshold = modelRef.current.params.detectionThreshold ?? 2.0;
		const cellW = w / WATERFALL_BINS;
		const cellH = h / WATERFALL_ROWS;

		for (let row = 0; row < WATERFALL_ROWS; row++) {
			for (let bin = 0; bin < WATERFALL_BINS; bin++) {
				const value = data[row][bin];
				const isSignalBin =
					bin >= SIGNAL_BIN_RANGE[0] && bin < SIGNAL_BIN_RANGE[1];
				const classification = classifyCell(value, threshold, isSignalBin);
				ctx.fillStyle = COLORS[classification];
				ctx.fillRect(bin * cellW, row * cellH, cellW + 0.5, cellH + 0.5);
			}
		}
	}, []);

	useEffect(() => {
		if (canvasUnavailable || width === 0 || height === 0) return;
		const frame = requestAnimationFrame(draw);
		return () => cancelAnimationFrame(frame);
	}, [draw, canvasUnavailable, width, height, dpr, model]);

	return (
		<div className={className}>
			<div
				ref={containerRef}
				className="aspect-2/1 w-full overflow-hidden rounded-lg bg-zinc-900"
				aria-label={canvasUnavailable ? undefined : waterfallLabel(model)}
				role={canvasUnavailable ? "status" : "img"}
			>
				{canvasUnavailable ? (
					<p className="p-4 text-sm text-zinc-300">
						This visualization is unavailable in your browser.
					</p>
				) : (
					<canvas ref={canvasRef} className="h-full w-full" />
				)}
			</div>
			{!compact && (
				<div className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
					{LEGEND.map((item) => (
						<div key={item.key} className="flex items-center gap-1.5">
							<div
								className="dot-legend-swatch"
								style={{ backgroundColor: item.color }}
							/>
							<span className="font-mono text-[10px] uppercase tracking-wider text-muted">
								{item.label}
							</span>
						</div>
					))}
				</div>
			)}
		</div>
	);
}
