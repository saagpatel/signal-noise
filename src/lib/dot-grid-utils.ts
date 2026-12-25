export type DotCategory =
	"truePositive" | "falseNegative" | "falsePositive" | "trueNegative";

export interface DotCounts {
	truePositives: number;
	falseNegatives: number;
	falsePositives: number;
	trueNegatives: number;
	sick: number;
	population: number;
}

export interface GridLayout {
	cols: number;
	rows: number;
	cellWidth: number;
	cellHeight: number;
	dotSize: number;
}

/** Classify a dot by its index into one of four categories based on count ranges. */
export function classifyDot(index: number, counts: DotCounts): DotCategory {
	if (index < counts.truePositives) return "truePositive";
	if (index < counts.sick) return "falseNegative";
	if (index < counts.sick + counts.falsePositives) return "falsePositive";
	return "trueNegative";
}

/** Compute grid dimensions and dot sizing for a given container and dot count. */
export function computeGridLayout(
	containerWidth: number,
	containerHeight: number,
	dotCount: number,
): GridLayout {
	const cols = Math.ceil(Math.sqrt(dotCount));
	const rows = Math.ceil(dotCount / cols);
	const cellWidth = containerWidth / cols;
	const cellHeight = containerHeight / rows;
	const dotSize = Math.max(
		1,
		Math.floor(Math.min(cellWidth, cellHeight) * 0.7),
	);
	return { cols, rows, cellWidth, cellHeight, dotSize };
}

/** Compute (x, y) positions for all dots as a flat Float32Array. */
export function computePositions(
	layout: GridLayout,
	dotCount: number,
): Float32Array {
	const positions = new Float32Array(dotCount * 2);
	for (let i = 0; i < dotCount; i++) {
		const col = i % layout.cols;
		const row = Math.floor(i / layout.cols);
		positions[i * 2] =
			col * layout.cellWidth + (layout.cellWidth - layout.dotSize) / 2;
		positions[i * 2 + 1] =
			row * layout.cellHeight + (layout.cellHeight - layout.dotSize) / 2;
	}
	return positions;
}

/**
 * Scale the four counts to any dot total. The sick group is rounded once, from
 * how common the illness is. Results are then rounded inside each group, so a
 * better test can never change how many dots are sick.
 */
export function scaleCounts(counts: DotCounts, total: number): DotCounts {
	if (counts.population === total) return { ...counts };
	const healthyPeople = counts.population - counts.sick;
	const share = (part: number, whole: number, dots: number) =>
		whole > 0 ? Math.round((part * dots) / whole) : 0;
	const sick = share(counts.sick, counts.population, total);
	const healthy = total - sick;
	const truePositives = share(counts.truePositives, counts.sick, sick);
	const falsePositives = share(counts.falsePositives, healthyPeople, healthy);
	return {
		truePositives,
		falseNegatives: sick - truePositives,
		falsePositives,
		trueNegatives: healthy - falsePositives,
		sick,
		population: total,
	};
}

/** What one dot stands for, or nothing when every person has a dot. */
export function dotsNote(population: number, total: number): string {
	if (population === total) return "";
	return `Each dot stands for about ${Math.round(population / total)} people, rounded to whole dots.`;
}

/**
 * The model's exact share of sick people among the positive results. When the
 * whole dots or people drawn show another share, the text says so.
 */
export function shareNote(
	exact: number,
	drawn: DotCounts,
	unit: "people" | "dots",
): string {
	const percent = (share: number) => `${(100 * share).toFixed(1)}%`;
	const text = `Of all positive results, ${percent(exact)} are sick.`;
	const positives = drawn.truePositives + drawn.falsePositives;
	if (positives === 0) return text;
	const shown = percent(drawn.truePositives / positives);
	if (shown === percent(exact)) return text;
	return `${text} The picture is rounded to whole ${unit}, so its share is ${shown}.`;
}

export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function shuffledOrder(n: number, seed: number): Uint32Array {
	const order = new Uint32Array(n);
	for (let i = 0; i < n; i++) order[i] = i;
	const rand = mulberry32(seed);
	for (let i = n - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		const t = order[i];
		order[i] = order[j];
		order[j] = t;
	}
	return order;
}

/**
 * Which walker the "pick"th person is. The picks run through a fixed shuffle
 * of all n walkers, so two picks in a row differ whenever n is at least 2,
 * and n picks in a row name everyone once.
 */
export function pickWalker(n: number, pick: number): number {
	if (n <= 0) return -1;
	return shuffledOrder(n, 4_242)[pick % n];
}

export const CATEGORY_CODES: DotCategory[] = [
	"truePositive",
	"falseNegative",
	"falsePositive",
	"trueNegative",
];

export function cellCategories(
	counts: DotCounts,
	order: Uint32Array,
): Uint8Array {
	const cats = new Uint8Array(order.length);
	for (let cell = 0; cell < order.length; cell++) {
		cats[cell] = CATEGORY_CODES.indexOf(classifyDot(order[cell], counts));
	}
	return cats;
}

export interface Box {
	x: number;
	y: number;
	w: number;
	h: number;
}

export interface Stage {
	crowd: Box | null;
	room: Box | null;
}

const ROOM_GAP = 10;

export function computeStage(
	width: number,
	height: number,
	view: "crowd" | "room",
	withRoom: boolean,
): Stage {
	if (!withRoom) {
		const side = Math.min(width, height);
		return { crowd: { x: 0, y: 0, w: side, h: side }, room: null };
	}
	if (view === "room") {
		return { crowd: null, room: { x: 0, y: 0, w: width, h: height } };
	}
	const side = Math.min(height, width * 0.62);
	return {
		crowd: { x: 0, y: 0, w: side, h: side },
		room: {
			x: side + ROOM_GAP,
			y: 0,
			w: Math.max(1, width - side - ROOM_GAP),
			h: side,
		},
	};
}

export interface FitGrid {
	cols: number;
	rows: number;
	cell: number;
	dot: number;
	x: number;
	y: number;
}

export function fitGrid(box: Box, n: number): FitGrid {
	let cols = Math.max(1, Math.round(Math.sqrt((n * box.w) / box.h)));
	while (Math.ceil(n / cols) * (box.w / cols) > box.h) cols++;
	const cell = box.w / cols;
	return {
		cols,
		rows: Math.ceil(n / cols),
		cell,
		dot: Math.max(1, cell * 0.72),
		x: box.x,
		y: box.y,
	};
}

export const WALK_MAX_MS = 3600;

export interface WalkPlan {
	count: number;
	fromX: Float32Array;
	fromY: Float32Array;
	toX: Float32Array;
	toY: Float32Array;
	doorX: number;
	doorY: Float32Array;
	delay: Float32Array;
	dur: Float32Array;
	sway: Float32Array;
	phase: Float32Array;
	total: number;
}

export function planWalk(
	fromX: Float32Array,
	fromY: Float32Array,
	toX: Float32Array,
	toY: Float32Array,
	door: { x: number; y: number },
	seed: number,
	spread = 40,
): WalkPlan {
	const count = fromX.length;
	const rand = mulberry32(seed);
	const delay = new Float32Array(count);
	const dur = new Float32Array(count);
	const sway = new Float32Array(count);
	const phase = new Float32Array(count);
	const doorY = new Float32Array(count);
	let far = 1;
	for (let k = 0; k < count; k++) {
		far = Math.max(far, Math.hypot(door.x - fromX[k], door.y - fromY[k]));
	}
	let total = 0;
	for (let k = 0; k < count; k++) {
		const near = Math.hypot(door.x - fromX[k], door.y - fromY[k]) / far;
		delay[k] = 650 * near + rand() * 250;
		dur[k] = 1700 + rand() * 800;
		sway[k] = (rand() - 0.5) * 2 * spread * 0.25;
		phase[k] = rand() * Math.PI * 2;
		doorY[k] = door.y + (rand() - 0.5) * spread;
		total = Math.max(total, delay[k] + dur[k]);
	}
	return {
		count,
		fromX,
		fromY,
		toX,
		toY,
		doorX: door.x,
		doorY,
		delay,
		dur,
		sway,
		phase,
		total,
	};
}

export function walkerAt(
	plan: WalkPlan,
	k: number,
	t: number,
	out: number[],
): void {
	const p = Math.min(1, Math.max(0, (t - plan.delay[k]) / plan.dur[k]));
	if (p >= 1) {
		out[0] = plan.toX[k];
		out[1] = plan.toY[k];
		return;
	}
	const eased = p * p * (3 - 2 * p);
	const x0 = plan.fromX[k];
	const y0 = plan.fromY[k];
	const x2 = plan.toX[k];
	const y2 = plan.toY[k];
	const cx = 2 * plan.doorX - (x0 + x2) / 2;
	const cy = 2 * plan.doorY[k] - (y0 + y2) / 2;
	const u = 1 - eased;
	let x = u * u * x0 + 2 * u * eased * cx + eased * eased * x2;
	let y = u * u * y0 + 2 * u * eased * cy + eased * eased * y2;
	const wob =
		plan.sway[k] * Math.sin(p * Math.PI * 3 + plan.phase[k]) * (1 - p) * p * 4;
	x += wob * 0.4;
	y += wob;
	out[0] = x;
	out[1] = y;
}

/**
 * One walker's square at a moment of the walk, as center x, center y, side.
 * It keeps its crowd size until the doorway, then grows to its size in the
 * second room, and the whole square stays inside the picture.
 */
export function walkerSquare(
	plan: WalkPlan,
	k: number,
	t: number,
	size: { crowd: number; room: number; width: number; height: number },
	out: number[],
): void {
	walkerAt(plan, k, t, out);
	const far = Math.max(1e-6, plan.toX[k] - plan.doorX);
	const inside = Math.min(1, Math.max(0, (out[0] - plan.doorX) / far));
	const side = size.crowd + (size.room - size.crowd) * inside;
	const half = side / 2;
	out[0] = Math.min(size.width - half, Math.max(half, out[0]));
	out[1] = Math.min(size.height - half, Math.max(half, out[1]));
	out[2] = side;
}
