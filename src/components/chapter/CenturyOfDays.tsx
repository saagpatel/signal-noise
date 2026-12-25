"use client";

import { useState } from "react";
import { Toggle } from "@/components/ui/Toggle";
import {
	bucketOf,
	formatCount,
	GUESS_BUCKETS,
	fallShare,
	MARKET,
	monthOf,
	tailRows,
} from "@/lib/market-tails";

const FIVE = 1; // index of the 5 deviation row
const NAMED_DAYS = [
	{
		day: "October 28, 1929",
		what: "The Dow fell nearly 13 percent.",
		source: "Stock Market Crash of 1929",
		href: "https://www.federalreservehistory.org/essays/stock_market_crash_of_1929",
	},
	{
		day: "October 29, 1929",
		what: "The Dow fell nearly 12 percent the next day.",
		source: "Stock Market Crash of 1929",
		href: "https://www.federalreservehistory.org/essays/stock_market_crash_of_1929",
	},
	{
		day: "October 19, 1987",
		what: "The Dow fell 22.6 percent.",
		source: "Stock Market Crash of 1987",
		href: "https://www.federalreservehistory.org/essays/stock_market_crash_of_1987",
	},
];

/** Bar length on a log scale from 0.001 to 1,000. */
function barWidth(n: number): string {
	const share = (Math.log10(Math.max(n, 1e-3)) + 3) / 6;
	return `${Math.max(1.5, share * 100)}%`;
}

export function CenturyOfDays() {
	const [guess, setGuess] = useState<number | null>(null);
	const [rescaled, setRescaled] = useState(false);

	const rows = tailRows(rescaled);
	const real5 = MARKET.whole.real[FIVE];
	const share = Math.round(fallShare() * 100);
	const left = MARKET.rescaled.real[FIVE];
	const days = MARKET.days.toLocaleString("en-US");

	return (
		<div>
			<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
				A Century of Days
			</h2>
			<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
				The bell curve says a day beyond 5 deviations should come about once in
				6,900 years. The record has {days} trading days, from{" "}
				{monthOf(MARKET.firstDay)} to {monthOf(MARKET.lastDay)}. A deviation
				here is one standard deviation of the whole record, and every move is
				measured from zero. Before you look: how many days do you think landed
				beyond 5 deviations?
			</p>
			<div
				role="group"
				aria-label="Your guess"
				className="mt-4 flex flex-wrap gap-2"
			>
				{GUESS_BUCKETS.map((b, i) => (
					<button
						key={b.label}
						type="button"
						aria-pressed={guess === i}
						onClick={() => setGuess(i)}
						className="rounded-md border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-wider text-zinc-300 hover:border-zinc-500 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent aria-pressed:border-accent aria-pressed:text-white"
					>
						{b.label}
					</button>
				))}
			</div>
			{/* Always on the page, so a screen reader hears the answer arrive. */}
			<p
				role="status"
				className={`font-serif text-lg font-light leading-relaxed text-zinc-300 ${guess === null ? "" : "mt-6"}`}
			>
				{guess !== null && (
					<>
						{guess === bucketOf(real5)
							? "Your guess holds."
							: `You guessed ${GUESS_BUCKETS[guess].label.toLowerCase()}.`}{" "}
						The bell curve expects{" "}
						<strong className="text-white">
							{formatCount(MARKET.whole.expected[FIVE])}
						</strong>{" "}
						such days. The real record has{" "}
						<strong className="text-white">{real5}</strong>.
					</>
				)}
			</p>
			{guess !== null && (
				<div data-testid="century-result">
					<div className="mt-4 flex flex-col gap-4">
						{rows.map((row) => (
							<div
								key={row.k}
								data-testid={`century-row-${row.k}`}
								className="font-mono text-xs text-zinc-300"
							>
								<div className="mb-1 uppercase tracking-wider text-muted">
									Beyond {row.k} deviations
								</div>
								{(
									[
										["Expected", row.expected, "bg-zinc-500"],
										["Real", row.real, "bg-accent"],
									] as const
								).map(([name, n, color]) => (
									<div key={name} className="mb-1 flex items-center gap-2">
										<span className="w-16 shrink-0">{name}</span>
										<div className="h-3 flex-1 rounded-sm bg-zinc-900">
											<div
												className={`h-3 rounded-sm ${color}`}
												style={{ width: barWidth(n) }}
											/>
										</div>
										<span
											data-testid={`${name.toLowerCase()}-${row.k}`}
											className="w-24 shrink-0 text-right tabular-nums text-white"
										>
											{formatCount(n)}
										</span>
									</div>
								))}
							</div>
						))}
					</div>
					<p className="mt-1 font-mono text-[10px] text-muted">
						Counts of days, on a log scale from 0.001 to 1,000.
					</p>
					<div className="mt-4">
						<Toggle
							checked={rescaled}
							onChange={setRescaled}
							label="Rescale by recent volatility"
						/>
					</div>
					{rescaled && (
						<p className="mt-2 font-mono text-[10px] text-muted">
							Each day is divided by the standard deviation of the 21 trading
							days before it. The first 21 days only supply that swing, which
							leaves {MARKET.rescaled.days.toLocaleString("en-US")} to count.
							Expected counts allow for judging the swing from only 21 days, so
							they run above the plain bell curve.
						</p>
					)}
					<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
						Now judge each day against the swing of the 21 trading days before
						it, still from zero. The count beyond 5 deviations falls by {share}{" "}
						percent, from {real5} to {left}. They are mostly different days:
						only {MARKET.rescaled.alsoInWhole[FIVE]} are in both counts. A big
						day in the middle of a wild stretch stops standing out, and a
						smaller one after a calm stretch starts to. Still, {left} is far
						above the {formatCount(MARKET.rescaled.expected[FIVE])} you would
						expect from a bell curve whose swing never changed. The counts do
						not say where the rest comes from. The swing may have jumped before
						21 days could show it.
					</p>
					<p className="mt-4 font-serif text-base font-light leading-relaxed text-zinc-400">
						Some of these days have names. The Dow moves below are not the
						series counted above, but they show what a tail looks like.
					</p>
					<ul className="mt-2 space-y-1 font-serif text-base font-light text-zinc-400">
						{NAMED_DAYS.map((d) => (
							<li key={d.day}>
								{d.day}. {d.what} Source:{" "}
								<a
									href={d.href}
									rel="noreferrer"
									className="text-zinc-300 underline underline-offset-2 hover:text-white"
								>
									Federal Reserve History, {d.source}
								</a>
								.
							</li>
						))}
					</ul>
					<p className="mt-4 font-mono text-[10px] text-muted">
						Counts built from the Kenneth R. French Data Library, daily US
						market return. Only the counts are kept here.
					</p>
				</div>
			)}
		</div>
	);
}
