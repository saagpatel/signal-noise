"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCanvasSize } from "@/hooks/useCanvasSize";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
	cellCategories,
	computeGridLayout,
	computeStage,
	fitGrid,
	pickWalker,
	planWalk,
	scaleCounts,
	shuffledOrder,
	walkerSquare,
	type DotCounts,
	type FitGrid,
	type GridLayout,
	type Stage,
	type WalkPlan,
} from "@/lib/dot-grid-utils";
import type { ChapterModel } from "@/types/chapter";

// Index order follows CATEGORY_CODES: truePositive, falseNegative,
// falsePositive, trueNegative.
const COLORS = ["#ef4444", "#7f1d1d", "#f97316", "#3f3f46"];

const LEGEND = [
	{ key: "truePositive", label: "True Positive", color: "#ef4444" },
	{ key: "falsePositive", label: "False Positive", color: "#f97316" },
	{ key: "falseNegative", label: "False Negative", color: "#7f1d1d" },
	{ key: "trueNegative", label: "True Negative", color: "#3f3f46" },
];

type Phase = "before" | "walking" | "after";
type View = "crowd" | "room";

const UNKNOWN = "#fafafa";

const CROWD_SEED = 20_261_224;
const ROOM_SEED = 1_926;
const WALK_SEED = 7;
/** Share of the picture that must be visible before the walk plays itself. */
const ON_SCREEN = 0.6;

interface Scene {
	total: number;
	stage: Stage;
	layout: GridLayout | null;
	cats: Uint8Array;
	walkerCells: Uint32Array;
	room: FitGrid | null;
	slots: Uint32Array;
	markedK: number;
	revealed: boolean;
}

function cellCenter(scene: Scene, cell: number): [number, number] {
	const layout = scene.layout as GridLayout;
	const box = scene.stage.crowd as { x: number; y: number };
	const col = cell % layout.cols;
	const row = Math.floor(cell / layout.cols);
	return [
		box.x + col * layout.cellWidth + layout.cellWidth / 2,
		box.y + row * layout.cellHeight + layout.cellHeight / 2,
	];
}

function slotCenter(scene: Scene, k: number): [number, number] {
	const g = scene.room as FitGrid;
	const s = scene.slots[k];
	return [
		g.x + (s % g.cols) * g.cell + g.cell / 2,
		g.y + Math.floor(s / g.cols) * g.cell + g.cell / 2,
	];
}

function setupCanvas(
	canvas: HTMLCanvasElement,
	width: number,
	height: number,
	dpr: number,
): CanvasRenderingContext2D | null {
	const w = Math.round(width * dpr);
	const h = Math.round(height * dpr);
	if (canvas.width !== w) canvas.width = w;
	if (canvas.height !== h) canvas.height = h;
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
	ctx.clearRect(0, 0, width, height);
	return ctx;
}

type At = (i: number) => [number, number];

function fillDots(
	ctx: CanvasRenderingContext2D,
	color: string,
	ids: Iterable<number>,
	at: At,
	dot: number,
) {
	ctx.fillStyle = color;
	for (const i of ids) {
		const [x, y] = at(i);
		ctx.fillRect(x - dot / 2, y - dot / 2, dot, dot);
	}
}

/** Walker indexes of one positive category. */
function walkersOf(scene: Scene, code: number): number[] {
	const ids: number[] = [];
	for (let k = 0; k < scene.walkerCells.length; k++) {
		if (k !== scene.markedK && scene.cats[scene.walkerCells[k]] === code) {
			ids.push(k);
		}
	}
	return ids;
}

function crowdDot(scene: Scene): number {
	const l = scene.layout;
	return l ? Math.max(1, Math.min(l.cellWidth, l.cellHeight) * 0.72) : 2;
}

function drawStill(ctx: CanvasRenderingContext2D, scene: Scene, phase: Phase) {
	const { stage, cats, total } = scene;
	const markedCell = scene.markedK >= 0 ? scene.walkerCells[scene.markedK] : -1;
	if (stage.room && scene.room) {
		ctx.strokeStyle = "#27272a";
		ctx.lineWidth = 1;
		const r = stage.room;
		ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
	}
	if (stage.crowd) {
		for (let c = 0; c < 4; c++) {
			// The positives leave the crowd only when there is a room to go to.
			if (phase !== "before" && scene.room && (c === 0 || c === 2)) continue;
			const ids: number[] = [];
			for (let i = 0; i < total; i++) {
				if (cats[i] === c && i !== markedCell) ids.push(i);
			}
			fillDots(
				ctx,
				COLORS[c],
				ids,
				(i) => cellCenter(scene, i),
				crowdDot(scene),
			);
		}
	}
	if (phase === "after" && scene.room) {
		for (const c of [0, 2]) {
			const at = (k: number) => slotCenter(scene, k);
			fillDots(ctx, COLORS[c], walkersOf(scene, c), at, scene.room.dot);
		}
	}
}

function drawWalkers(
	ctx: CanvasRenderingContext2D,
	scene: Scene,
	plan: WalkPlan,
	t: number,
	width: number,
	height: number,
) {
	if (!scene.room) return;
	const out = [0, 0, 0];
	const size = {
		crowd: crowdDot(scene),
		room: scene.room.dot,
		width,
		height,
	};
	for (const c of [0, 2]) {
		ctx.fillStyle = COLORS[c];
		for (const k of walkersOf(scene, c)) {
			walkerSquare(plan, k, t, size, out);
			const [x, y, side] = out;
			ctx.fillRect(x - side / 2, y - side / 2, side, side);
		}
	}
}

/** The followed person: white until the answer is shown, with a ring. */
function drawMarker(
	ctx: CanvasRenderingContext2D,
	scene: Scene,
	phase: Phase,
	plan: WalkPlan | null,
	t: number,
	width: number,
	height: number,
) {
	const m = scene.markedK;
	if (m < 0 || !scene.room) return;
	const size = {
		crowd: crowdDot(scene),
		room: scene.room.dot,
		width,
		height,
	};
	let at: [number, number];
	let side: number;
	if (phase === "walking" && plan) {
		const out = [0, 0, 0];
		walkerSquare(plan, m, t, size, out);
		at = [out[0], out[1]];
		side = out[2];
	} else if (phase === "before") {
		at = cellCenter(scene, scene.walkerCells[m]);
		side = size.crowd;
	} else {
		at = slotCenter(scene, m);
		side = size.room;
	}
	const dot = Math.max(side, 3);
	const color = scene.revealed
		? COLORS[scene.cats[scene.walkerCells[m]]]
		: UNKNOWN;
	fillDots(ctx, color, [m], () => at, dot);
	ctx.strokeStyle = UNKNOWN;
	ctx.lineWidth = 1.5;
	ctx.beginPath();
	ctx.arc(at[0], at[1], Math.max(6, dot * 1.1), 0, Math.PI * 2);
	ctx.stroke();
}

const BUTTON =
	"rounded-md border border-border px-3 py-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-300 hover:border-zinc-500 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas aria-pressed:border-accent aria-pressed:text-white";

function Btn(props: {
	label: string;
	onClick: () => void;
	pressed?: boolean;
	disabled?: boolean;
}) {
	return (
		<button
			type="button"
			className={BUTTON}
			aria-pressed={props.pressed}
			disabled={props.disabled}
			onClick={props.onClick}
		>
			{props.label}
		</button>
	);
}

interface DotGridProps {
	model: ChapterModel;
	className?: string;
	compact?: boolean;
}

export function DotGrid({ model, className, compact }: DotGridProps) {
	const containerRef = useRef<HTMLDivElement>(null);
	const stillRef = useRef<HTMLCanvasElement>(null);
	const walkRef = useRef<HTMLCanvasElement>(null);
	const { width, height, dpr } = useCanvasSize(containerRef);

	const small = useMediaQuery("(max-width: 640px)");
	const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
	const total = compact || small ? 2_500 : 10_000;
	const [view, setView] = useState<View>("crowd");
	const [follow, setFollow] = useState(false);
	const [pick, setPick] = useState(0);
	// What a screen reader hears after a key press. A new id says it again.
	const [note, setNote] = useState({ id: 0, text: "" });
	const say = useCallback(
		(text: string) => setNote((n) => ({ id: n.id + 1, text })),
		[],
	);
	const [revealedFor, setRevealedFor] = useState<string | null>(null);
	const [chosen, setChosen] = useState<{ phase: Phase; sig: string } | null>(
		null,
	);
	const [canvasUnavailable, setCanvasUnavailable] = useState(false);
	const [walkUnavailable, setWalkUnavailable] = useState(false);
	// Without motion the picture only switches between before and after.
	const still = reduced || walkUnavailable;

	// A slider move or "Someone else" picks a new person, so the answer hides again.
	const settings = JSON.stringify(model.params);
	const person = `${pick}|${settings}|${total}`;
	const revealed = revealedFor === person;
	// Forget an old answer for good, so moving a slider back does not show it again.
	if (revealedFor !== null && !revealed) setRevealedFor(null);

	const withRoom = !compact;
	const sceneRef = useRef<Scene | null>(null);
	const autoplayed = useRef(false);
	const phaseRef = useRef<Phase>("before");
	const sigRef = useRef<(v: View) => string>(() => "");

	const d = model.derived;
	const counts: DotCounts = useMemo(
		() =>
			scaleCounts(
				{
					truePositives: d.truePositives,
					falseNegatives: d.falseNegatives,
					falsePositives: d.falsePositives,
					trueNegatives: d.trueNegatives,
					sick: d.sick,
					population: d.population,
				},
				total,
			),
		[
			d.truePositives,
			d.falseNegatives,
			d.falsePositives,
			d.trueNegatives,
			d.sick,
			d.population,
			total,
		],
	);

	const order = useMemo(() => shuffledOrder(total, CROWD_SEED), [total]);

	const scene: Scene | null = useMemo(() => {
		if (width === 0 || height === 0) return null;
		const stage = computeStage(width, height, view, withRoom);
		const cats = cellCategories(counts, order);
		const cells: number[] = [];
		for (let i = 0; i < total; i++) {
			if (cats[i] === 0 || cats[i] === 2) cells.push(i);
		}
		const walkerCells = Uint32Array.from(cells);
		const n = walkerCells.length;
		const room =
			withRoom && stage.room && n > 0 ? fitGrid(stage.room, n) : null;
		const markedK =
			withRoom && follow && !walkUnavailable && n > 0
				? pickWalker(n, pick)
				: -1;
		return {
			total,
			stage,
			layout: stage.crowd
				? computeGridLayout(stage.crowd.w, stage.crowd.h, total)
				: null,
			cats,
			walkerCells,
			room,
			slots: shuffledOrder(n, ROOM_SEED),
			markedK,
			revealed,
		};
	}, [
		width,
		height,
		view,
		withRoom,
		counts,
		order,
		total,
		follow,
		walkUnavailable,
		pick,
		revealed,
	]);

	useEffect(() => {
		sceneRef.current = scene;
	}, [scene]);

	// Any slider move, a resize, a new view or a switch to reduced motion ends a
	// walk for good, even when the rounded counts stay the same or come back.
	const sigFor = (v: View) => `${total}|${settings}|${v}|${width}x${height}`;
	const sig = sigFor(view);
	const settled: Phase = still && withRoom ? "after" : "before";
	let phase: Phase = chosen ? chosen.phase : settled;
	if (phase === "walking" && (chosen?.sig !== sig || !scene?.room || still)) {
		phase = "after";
		setChosen({ phase: "after", sig: "" });
	}

	useEffect(() => {
		phaseRef.current = phase;
		sigRef.current = sigFor;
	});

	const startWalk = useCallback(() => {
		setView("crowd");
		setChosen({ phase: "walking", sig: sigRef.current("crowd") });
		say("The people who tested positive are walking to the second room.");
	}, [say]);

	const showRoomOnly = useCallback(() => {
		setView("room");
		setChosen({ phase: "after", sig: "" });
		say("Showing the second room alone.");
	}, [say]);

	// Draw the still crowd and room whenever anything about them changes.
	useEffect(() => {
		const canvas = stillRef.current;
		if (!canvas || !scene || canvasUnavailable) return;
		const ctx = setupCanvas(canvas, width, height, dpr);
		if (!ctx) {
			setCanvasUnavailable(true);
			return;
		}
		drawStill(ctx, scene, phase);
	}, [scene, phase, width, height, dpr, canvasUnavailable]);

	// Walkers move on their own canvas so the still crowd is not redrawn.
	useEffect(() => {
		const canvas = walkRef.current;
		const live = sceneRef.current;
		if (!canvas || !scene || canvasUnavailable) return;
		const ctx = setupCanvas(canvas, width, height, dpr);
		if (!ctx) {
			setWalkUnavailable(true);
			return;
		}
		if (phase !== "walking" || !live?.stage.crowd || !live.room) return;
		const crowd = live.stage.crowd;
		const n = live.walkerCells.length;
		const fromX = new Float32Array(n);
		const fromY = new Float32Array(n);
		const toX = new Float32Array(n);
		const toY = new Float32Array(n);
		for (let k = 0; k < n; k++) {
			[fromX[k], fromY[k]] = cellCenter(live, live.walkerCells[k]);
			[toX[k], toY[k]] = slotCenter(live, k);
		}
		const plan = planWalk(
			fromX,
			fromY,
			toX,
			toY,
			{ x: crowd.x + crowd.w, y: crowd.y + crowd.h / 2 },
			WALK_SEED,
			crowd.h * 0.16,
		);
		const t0 = performance.now();
		let raf = 0;
		const step = (now: number) => {
			const t = now - t0;
			const frame = sceneRef.current;
			if (!frame) return;
			ctx.clearRect(0, 0, width, height);
			drawWalkers(ctx, frame, plan, t, width, height);
			drawMarker(ctx, frame, "walking", plan, t, width, height);
			if (t >= plan.total) {
				setChosen({ phase: "after", sig: "" });
				say(
					"The walk is over. Everyone who tested positive is in the second room.",
				);
				return;
			}
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => cancelAnimationFrame(raf);
		// The walk restarts only when the phase changes.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [phase]);

	// The followed person is drawn on the walkers' canvas when nobody is walking.
	useEffect(() => {
		const canvas = walkRef.current;
		if (!canvas || !scene || phase === "walking" || canvasUnavailable) return;
		const ctx = setupCanvas(canvas, width, height, dpr);
		if (!ctx) {
			setWalkUnavailable(true);
			return;
		}
		drawMarker(ctx, scene, phase, null, 0, width, height);
	}, [scene, phase, width, height, dpr, canvasUnavailable]);

	// Results arrive the first time most of the picture is on screen.
	useEffect(() => {
		const el = containerRef.current;
		if (!el || compact || still || autoplayed.current) return;
		let timer: ReturnType<typeof setTimeout> | undefined;
		const cancel = () => {
			if (timer) clearTimeout(timer);
			timer = undefined;
		};
		const io = new IntersectionObserver(
			(entries) => {
				const seen = entries[entries.length - 1].intersectionRatio;
				if (seen < ON_SCREEN) return cancel();
				if (timer || autoplayed.current) return;
				timer = setTimeout(() => {
					autoplayed.current = true;
					if (phaseRef.current === "before") startWalk();
				}, 900);
			},
			{ threshold: [0, ON_SCREEN] },
		);
		io.observe(el);
		return () => {
			io.disconnect();
			cancel();
		};
	}, [compact, still, startWalk]);

	const unit = total === 10_000 ? "people" : "dots";
	const positives = counts.truePositives + counts.falsePositives;
	const crowdLabel = `Dot grid of ${total.toLocaleString("en-US")} ${unit}. ${counts.truePositives} sick and positive, ${counts.falsePositives} healthy and positive, ${counts.falseNegatives} sick and negative, ${counts.trueNegatives.toLocaleString("en-US")} healthy and negative.`;
	const roomLabel = `Second room of the dot grid. ${positives.toLocaleString("en-US")} ${unit} with a positive result. ${counts.truePositives} sick, ${counts.falsePositives.toLocaleString("en-US")} healthy.`;
	const label = view === "room" ? roomLabel : crowdLabel;
	const noun = unit === "people" ? "person" : "dot";
	const following = follow && !walkUnavailable && !canvasUnavailable;
	const answer =
		following && positives > 0 && revealed && scene && scene.markedK >= 0
			? scene.cats[scene.walkerCells[scene.markedK]] === 0
				? `This ${noun} is sick.`
				: `This ${noun} is healthy. It was a false alarm.`
			: "";
	// The share of the dots drawn, which is who the followed person is picked from.
	const sickShare = ((100 * counts.truePositives) / positives).toFixed(1);
	let actionLabel = "Send the results";
	if (still) actionLabel = phase === "before" ? "Show after" : "Show before";
	else if (phase === "walking") actionLabel = "Walking";
	else if (phase === "after") actionLabel = "Replay the walk";

	const onAction = () => {
		if (still) {
			setView("crowd");
			setChosen({ phase: phase === "before" ? "after" : "before", sig: "" });
			say(phase === "before" ? "Showing after." : "Showing before.");
		} else if (phase !== "walking") {
			startWalk();
		}
	};

	return (
		<div className={className}>
			<div
				ref={containerRef}
				data-phase={phase}
				data-view={view}
				className="relative w-full overflow-hidden rounded-lg bg-zinc-900"
				style={{ aspectRatio: compact ? "1 / 1" : "100 / 62" }}
				aria-label={canvasUnavailable ? undefined : label}
				role={canvasUnavailable ? "status" : "img"}
			>
				{canvasUnavailable ? (
					<p className="p-4 text-sm text-zinc-300">
						This visualization is unavailable in your browser.
					</p>
				) : (
					<>
						<canvas
							ref={stillRef}
							data-layer="still"
							className="absolute inset-0 h-full w-full"
						/>
						<canvas
							ref={walkRef}
							data-layer="walk"
							className="pointer-events-none absolute inset-0 h-full w-full"
						/>
					</>
				)}
			</div>
			{!compact && (
				<>
					<p
						data-testid="room-summary"
						className="mt-3 font-mono text-[11px] leading-relaxed text-zinc-400"
					>
						Positive results: {positives.toLocaleString("en-US")} {unit}.{" "}
						{counts.truePositives} sick (red).{" "}
						{counts.falsePositives.toLocaleString("en-US")} healthy (orange).{" "}
						Sick {unit} that tested negative and stayed behind:{" "}
						{counts.falseNegatives}.
						{total !== 10_000 ? " Each dot stands for 4 people." : ""}
					</p>
					{!canvasUnavailable && (
						<div className="mt-3 flex flex-wrap items-center gap-2">
							<Btn
								label="Whole crowd"
								pressed={view === "crowd"}
								onClick={() => {
									setView("crowd");
									say("Showing the whole crowd.");
								}}
							/>
							<Btn
								label="Second room"
								pressed={view === "room"}
								onClick={showRoomOnly}
							/>
							<Btn
								label={actionLabel}
								onClick={onAction}
								disabled={phase === "walking"}
							/>
							{!walkUnavailable && !canvasUnavailable && (
								<Btn
									label="Follow one person"
									pressed={follow}
									onClick={() => {
										setFollow((f) => !f);
										setRevealedFor(null);
										say(
											follow
												? "Stopped following."
												: "Following one person who tested positive.",
										);
									}}
								/>
							)}
							{following && positives > 0 && (
								<>
									<Btn
										label="Someone else"
										onClick={() => {
											setPick((p) => p + 1);
											say("Picked a different person.");
										}}
									/>
									<Btn
										label={revealed ? "Hide the answer" : "Show the answer"}
										onClick={() => setRevealedFor(revealed ? null : person)}
									/>
								</>
							)}
						</div>
					)}
					{following && positives === 0 && (
						<p className="mt-2 font-mono text-[11px] leading-relaxed text-zinc-300">
							Nobody here tested positive, so there is no one to follow.
						</p>
					)}
					{following && positives > 0 && (
						<p
							data-testid="followed-person"
							data-walker={scene?.markedK}
							className="mt-2 font-mono text-[11px] leading-relaxed text-zinc-300"
						>
							The white dot with a ring is one {noun} picked from the room. The
							test came back positive. In the room, {sickShare}% of {unit} are
							sick.
							{revealed ? "" : ` Is this ${noun} sick?`}
						</p>
					)}
					<p role="status" data-testid="dots-status" className="sr-only">
						<span key={note.id}>{note.text}</span>
					</p>
					{/* Always on the page, so a screen reader hears the answer arrive. */}
					<p
						role="status"
						data-testid="follow-answer"
						className={`font-mono text-[11px] leading-relaxed text-zinc-300 ${answer ? "mt-2" : ""}`}
					>
						{answer}
					</p>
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
				</>
			)}
		</div>
	);
}
