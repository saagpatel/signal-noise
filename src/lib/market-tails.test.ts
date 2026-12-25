import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
	bucketOf,
	formatCount,
	GUESS_BUCKETS,
	fallShare,
	MARKET,
	monthOf,
	tailRows,
} from "./market-tails";

// Two-tailed normal probabilities from published tables.
const TABLE = [
	{ k: 3, p: 0.0026998 },
	{ k: 5, p: 5.733e-7 },
	{ k: 8, p: 1.244e-15 },
];

describe("market tail counts", () => {
	it("expected counts for the whole record match the normal tables", () => {
		tailRows(false).forEach((row, i) => {
			const want = MARKET.days * TABLE[i].p;
			expect(Math.abs(row.expected - want) / want).toBeLessThan(0.001);
		});
	});

	it("plain normal expectation for the rescaled days matches the tables too", () => {
		MARKET.rescaled.expectedNormal.forEach((v, i) => {
			const want = MARKET.rescaled.days * TABLE[i].p;
			expect(Math.abs(v - want) / want).toBeLessThan(0.001);
		});
	});

	it("rescaled expectation uses Student t with 20 degrees of freedom", () => {
		// Published t table: P(|T| > 3) = 0.00707 for 20 degrees of freedom.
		const p3 = MARKET.rescaled.expected[0] / MARKET.rescaled.days;
		expect(p3).toBeCloseTo(0.00707, 4);
	});

	it("counts fall as the bar rises and rescaling removes some extremes", () => {
		for (const set of [MARKET.whole, MARKET.rescaled]) {
			expect(set.real[0]).toBeGreaterThan(set.real[1]);
			expect(set.real[1]).toBeGreaterThan(set.real[2]);
		}
		expect(MARKET.rescaled.real[1]).toBeLessThan(MARKET.whole.real[1]);
		expect(fallShare()).toBeGreaterThan(0);
	});

	it("keeps real days far above the bell curve beyond five deviations", () => {
		const [, five] = tailRows(false);
		expect(five.real / five.expected).toBeGreaterThan(1000);
	});

	it("ships only counts: no dated returns in the JSON", () => {
		const raw = readFileSync("src/data/market-tails.json", "utf8");
		expect(raw.length).toBeLessThan(2000);
		expect(raw.match(/"\d{8}"/g)?.length).toBe(2); // first and last day only
	});

	it("puts the real five-deviation count in the top guess bucket", () => {
		expect(bucketOf(MARKET.whole.real[1])).toBe(GUESS_BUCKETS.length - 1);
		expect(bucketOf(0)).toBe(0);
	});

	it("names the month a record starts and ends", () => {
		expect(monthOf("19260701")).toBe("July 1926");
		expect(monthOf("20261030")).toBe("October 2026");
	});

	it("formats counts for readers", () => {
		expect(formatCount(450)).toBe("450");
		expect(formatCount(7)).toBe("7");
		expect(formatCount(0.0151123)).toBe("0.015");
		expect(formatCount(1.81029)).toBe("1.8");
		expect(formatCount(3.3e-11)).toBe("under 0.001");
	});
});

describe("the counting script", () => {
	// Counts the same made-up returns a second way, from the chapter's words.
	const deviation = (xs: number[]) => {
		const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
		return Math.sqrt(
			xs.reduce((a, x) => a + (x - mean) ** 2, 0) / (xs.length - 1),
		);
	};
	const beyond = (scores: number[]) =>
		[3, 5, 8].map((k) => scores.filter((z) => Math.abs(z) > k).length);

	it("measures from zero in both modes, so only the size of a deviation differs", () => {
		const calm = Array.from({ length: 300 }, (_, i) => (i % 2 ? 1 : -1));
		const jumpy = calm.map((x, i) => (i % 60 === 59 ? x * 9 : x));
		const drifting = jumpy.map((x) => x + 2);
		for (const returns of [calm, jumpy, drifting]) {
			const run = spawnSync(
				"python3",
				[
					"-c",
					"import json,runpy,sys; build=runpy.run_path('scripts/market-counts.py')['build']; print(json.dumps(build([(str(i),x) for i,x in enumerate(json.load(sys.stdin))])))",
				],
				{ input: JSON.stringify(returns), encoding: "utf8" },
			);
			expect(run.stderr).toBe("");
			const got = JSON.parse(run.stdout);
			const all = deviation(returns);
			expect(got.whole.real).toEqual(beyond(returns.map((x) => x / all)));
			const scaled = returns
				.slice(21)
				.map((x, i) => x / deviation(returns.slice(i, i + 21)));
			expect(got.rescaled.alsoInWhole).toEqual(
				[3, 5, 8].map(
					(k) =>
						scaled.filter(
							(z, i) => Math.abs(z) > k && Math.abs(returns[i + 21] / all) > k,
						).length,
				),
			);
			expect(got.rescaled.real).toEqual(
				beyond(
					returns
						.slice(21)
						.map((x, i) => x / deviation(returns.slice(i, i + 21))),
				),
			);
		}
	}, 30_000);

	it("keeps the old download when a new one is not the archive", () => {
		const run = spawnSync(
			"python3",
			[
				"-c",
				`import io,runpy,tempfile,zipfile
from pathlib import Path
m = runpy.run_path("scripts/market-counts.py")
load = m["load_returns"]
with tempfile.TemporaryDirectory() as home:
    old = Path(home) / "F-F_Research_Data_Factors_daily_CSV.zip"
    with zipfile.ZipFile(old, "w") as z:
        z.writestr("a.csv", "".join(f"200001{d:02d},1,0,0,0.1\\n" for d in range(1, 31)))
    before = old.read_bytes()
    load.__globals__["urllib"].request.urlopen = lambda *a, **k: io.BytesIO(b"<html>busy</html>")
    try:
        load(Path(home), True)
        print("accepted")
    except zipfile.BadZipFile:
        for col in (1, 4):
            for bad in ("-99.99", "-999", "nan", "NaN", "inf", "-inf"):
                gap = io.BytesIO()
                with zipfile.ZipFile(gap, "w") as z:
                    z.writestr("a.csv", "".join("200001%02d,%s,0,0,%s\\n" % (d, bad if d == 9 and col == 1 else 1, bad if d == 9 and col == 4 else 0.1) for d in range(1, 31)))
                load.__globals__["urllib"].request.urlopen = lambda *a, **k: io.BytesIO(gap.getvalue())
                try:
                    load(Path(home), True)
                    print("took", col, bad)
                except ValueError:
                    pass
        print("refused", old.read_bytes() == before, len(load(Path(home), False)), len(list(Path(home).iterdir())))`,
			],
			{ encoding: "utf8" },
		);
		expect(run.stderr).toBe("");
		expect(run.stdout.trim()).toBe("refused True 30 1");
	});
});
