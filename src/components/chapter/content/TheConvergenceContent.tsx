"use client";

import { NarrativeBlock } from "@/components/chapter/NarrativeBlock";

export default function TheConvergenceContent() {
	return (
		<div className="prose-section">
			<NarrativeBlock>
				<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
					The Pattern
				</h2>
				<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
					You have been a doctor, a radio astronomer, a data journalist and a
					person weighing a hunch. Four rooms and four different problems. Under
					each one sat the same sentence.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					Start with a belief. See some evidence. End with a new belief. In
					log-odds, the distance from the start to the end is the evidence.
					Nothing else enters.
				</p>
			</NarrativeBlock>

			<NarrativeBlock>
				<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
					One Line
				</h2>
				<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
					Drag the shared slider. It gives each of the four models more evidence
					at once. The picture shows one dot for each model.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					Read across the bottom to see how much evidence a model has seen, in
					log-odds. Read up the side to see how far its belief moved from where
					it started, also in log-odds. The four dots always sit on one straight
					line, because each one moves up exactly as far as it moves right.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					The number beside each dot is where that belief ended up.
				</p>
			</NarrativeBlock>

			<NarrativeBlock>
				<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
					Same Line, Different Verdicts
				</h2>
				<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
					The line is the same for all four. The verdicts are not. The models
					start in different places. The Test starts at 1 percent, The Signal at
					10 percent, and The Forecast and The Update at 50 percent.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					The same push in log-odds changes a 50 percent belief a lot and a 1
					percent belief a little. That is the base rate lesson from chapter 1,
					drawn as a distance.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					Each model also gets its own amount of evidence. At the right end of
					the slider, The Test has 2.94, The Signal has 3.61, The Forecast has
					2.56 and The Update has 2.30. That keeps the dots apart. At a few
					places on the slider two dots still come close, because their evidence
					happens to match.
				</p>
			</NarrativeBlock>

			<NarrativeBlock>
				<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
					What the Slider Moves
				</h2>
				<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
					At the left end, no one has seen anything, and every dot sits at zero.
					Moving right, the sensitivity and specificity of The Test rise
					together from 50 to 95 percent, with a base rate of 1 percent. The
					signal in The Signal rises from 0 to 3σ, with a threshold of 2σ, noise
					of 1 and a fixed prior of 10 percent. The poll average in The Forecast
					rises from 50 to 51 percent, with five polls and a margin of 3
					percent. The likelihood ratio in The Update rises from 1 to 10, with a
					prior of 50 percent and one piece of evidence.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					The Forecast takes one shortcut. A poll does not give a yes or a no.
					It gives a spread of vote shares that fit the data. Here every vote
					share starts out equally likely, so the starting chance of a win is 50
					percent, and the evidence is simply how much of the spread lies above
					50 percent compared with below it. Start with another belief and the
					line still holds, but some vote shares count for more when you add the
					spread up.
				</p>
			</NarrativeBlock>

			<NarrativeBlock>
				<h2 className="mb-4 font-serif text-2xl font-light tracking-tight text-white">
					Why It Matters
				</h2>
				<p className="font-serif text-lg font-light leading-relaxed text-zinc-300">
					This is not a formula to memorize. It is a way to question any claim.
					Where did the belief start? How much evidence came in? Where does that
					leave it?
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-300">
					The chapters showed you how people get fooled. They forget where the
					belief started, as the doctor did. They count noise as evidence, as
					the astronomer did. They trust a lead without asking about the noise
					around it, as the forecaster did. They move too far or too little, as
					the updater did.
				</p>
				<p className="mt-4 font-serif text-lg font-light leading-relaxed text-zinc-400">
					The next time someone tells you a test is 95 percent accurate, or a
					stock moved 3 percent, or two witnesses agree, you will know what to
					ask. Where did the belief start, and how much evidence is this?
				</p>
			</NarrativeBlock>
		</div>
	);
}
