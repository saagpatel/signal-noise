import { expect, test, type Page } from "@playwright/test";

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
		const expected = await page
			.getByRole("slider")
			.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
		expect(expected.length).toBeGreaterThan(0);
		expect(new Set(expected).size).toBe(expected.length);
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
			await tabUntil(page, (f) =>
				/^(Send the results|Replay the walk|Walking)$/.test(f.name),
			);
			await page.keyboard.press("Space");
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
		await page.keyboard.press("Enter");
		await expect(
			page.getByRole("switch", { name: "Show Equation" }),
		).toBeVisible();

		// On to the next chapter by link.
		if (i < chapters.length - 1) {
			const next = chapters[i + 1][1];
			await tabUntil(page, (f) => f.name.startsWith(next));
			await page.keyboard.press("Enter");
		}
	}
});
