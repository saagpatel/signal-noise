import { expect, test, type Page } from "@playwright/test";
import { chapters as configs, chapterSlugs } from "../src/chapters";

const chapters = [
	["the-test", "The Test"],
	["the-signal", "The Signal"],
	["the-forecast", "The Forecast"],
	["the-update", "The Update"],
	["the-market", "The Market"],
	["the-evidence", "The Evidence"],
	["the-convergence", "The Convergence"],
];

interface Focused {
	role: string | null;
	name: string;
}

const focused = (page: Page): Promise<Focused> =>
	page.evaluate(() => {
		const el = document.activeElement as HTMLElement | null;
		return {
			role: el?.getAttribute("role") ?? el?.tagName.toLowerCase() ?? null,
			name: el?.getAttribute("aria-label") ?? el?.textContent?.trim() ?? "",
		};
	});

/** Press Tab until the focused element matches. Fails if it never does. */
async function tabUntil(page: Page, match: (f: Focused) => boolean) {
	for (let i = 0; i < 80; i++) {
		await page.keyboard.press("Tab");
		const f = await focused(page);
		if (match(f)) return f;
	}
	throw new Error("Tab never reached the control");
}

test("the chapters walked here are the chapters the site has", () => {
	expect(chapters.map(([slug]) => slug)).toEqual(chapterSlugs);
});

test("all seven chapters can be completed with the keyboard", async ({
	page,
}) => {
	await page.goto("/");
	await tabUntil(page, (f) => f.name.includes("The Test"));
	await page.keyboard.press("Enter");

	for (const [i, [slug, title]] of chapters.entries()) {
		await expect(page).toHaveURL(new RegExp(`/chapter/${slug}/?$`));
		await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);

		// Every slider: reachable by Tab, moved by arrows, Home and End.
		await expect(page.getByRole("slider").first()).toBeVisible();
		// The sliders a chapter promises, from its configuration, not the page.
		const expected = configs[slug].sliders.map((s) => s.label);
		expect(expected.length).toBeGreaterThan(0);
		expect(new Set(expected).size).toBe(expected.length);
		await expect(page.getByRole("slider")).toHaveCount(expected.length);
		const reached: string[] = [];
		while (reached.length < expected.length) {
			const { name } = await tabUntil(page, (f) => f.role === "slider");
			// Coming round to one again means Tab skips another.
			expect(reached).not.toContain(name);
			reached.push(name);
			const slider = page.locator(":focus");
			const min = Number(await slider.getAttribute("aria-valuemin"));
			const max = Number(await slider.getAttribute("aria-valuemax"));
			await page.keyboard.press("End");
			expect(Number(await slider.getAttribute("aria-valuenow"))).toBe(max);
			await page.keyboard.press("Home");
			expect(Number(await slider.getAttribute("aria-valuenow"))).toBe(min);
			await page.keyboard.press("ArrowRight");
			expect(
				Number(await slider.getAttribute("aria-valuenow")),
			).toBeGreaterThan(min);
		}
		expect(reached.sort()).toEqual(expected.sort());

		if (slug === "the-test") {
			const stage = page.getByRole("img", {
				name: /^Dot grid of|^Second room/,
			});
			// The second room alone.
			await tabUntil(page, (f) => f.name === "Second room");
			await page.keyboard.press("Enter");
			await expect(stage).toHaveAttribute("data-view", "room");
			await expect(
				page.getByRole("button", { name: "Second room" }),
			).toHaveAttribute("aria-pressed", "true");
			// The walk starts from the keyboard and brings the whole crowd back.
			await tabUntil(page, (f) =>
				/^(Send the results|Replay the walk)$/.test(f.name),
			);
			await page.keyboard.press("Space");
			await expect(stage).toHaveAttribute("data-phase", "walking");
			await expect(stage).toHaveAttribute("data-view", "crowd");
			await expect(stage).toHaveAttribute("data-phase", "after", {
				timeout: 15_000,
			});
			// Follow one person, pick someone else, then show the answer.
			await tabUntil(page, (f) => f.name === "Follow one person");
			await page.keyboard.press("Enter");
			const person = page.getByTestId("followed-person");
			await expect(person).toContainText("Is this person sick?");
			const first = await person.getAttribute("data-walker");
			await tabUntil(page, (f) => f.name === "Someone else");
			await page.keyboard.press("Enter");
			await expect(person).not.toHaveAttribute("data-walker", first ?? "");
			await tabUntil(page, (f) => f.name === "Show the answer");
			await page.keyboard.press("Space");
			// The answer lands in a status region, and focus stays on the button.
			await expect(page.getByTestId("follow-answer")).toHaveText(
				/This person is (sick|healthy)/,
			);
			await expect(page.getByTestId("follow-answer")).toHaveAttribute(
				"role",
				"status",
			);
			await expect(person).not.toContainText("Is this person sick?");
			await expect(page.locator(":focus")).toHaveText("Hide the answer");
		}
		if (slug === "the-market") {
			await tabUntil(page, (f) => f.name === "None");
			await page.keyboard.press("Enter");
			await expect(page.getByTestId("century-result")).toBeVisible();
			await tabUntil(
				page,
				(f) => f.role === "switch" && /Rescale/.test(f.name),
			);
			await page.keyboard.press("Space");
			await expect(page.getByTestId("real-5")).toHaveText("50");
		}

		// The equation overlay switch: Space turns it on, Enter turns it off.
		await tabUntil(page, (f) => f.role === "switch" && /Equation/.test(f.name));
		await page.keyboard.press("Space");
		await expect(
			page.getByRole("switch", { name: "Hide Equation" }),
		).toBeVisible();
		await expect(page.locator('[data-testid="equation"] .katex')).toBeVisible();
		await page.keyboard.press("Enter");
		await expect(
			page.getByRole("switch", { name: "Show Equation" }),
		).toBeVisible();
		await expect(page.getByTestId("equation")).toHaveCount(0);

		// On to the next chapter by link.
		if (i < chapters.length - 1) {
			const next = chapters[i + 1][1];
			await tabUntil(page, (f) => f.name.startsWith(next));
			await page.keyboard.press("Enter");
		}
	}
});
