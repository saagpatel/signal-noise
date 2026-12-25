import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { chapters, chapterSlugs } from "../src/chapters";

// One sentence of each chapter's own prose, so an empty or wrong page fails.
const prose: Record<string, string> = {
	"the-test": "You are a doctor.",
	"the-signal": "You are a SETI analyst.",
	"the-forecast": "You are a data journalist.",
	"the-update": "How much should that move your belief?",
	"the-market": "A stock in your portfolio jumped 3% today.",
	"the-evidence": "Your gut says guilty.",
	"the-convergence": "Start with a belief.",
};

const pages = [
	{
		path: "/",
		heading: "Signal & Noise",
		sentence:
			"Seven chapters on the math hiding inside every decision you make.",
	},
	...chapterSlugs.map((slug) => ({
		path: `/chapter/${slug}/`,
		heading: chapters[slug].title,
		sentence: prose[slug],
	})),
];

/** Opens a page and makes sure it is the real one, not an error page. */
async function open(page: Page, wanted: (typeof pages)[number]) {
	expect(wanted.sentence, `a sentence for ${wanted.path}`).toBeTruthy();
	const response = await page.goto(wanted.path);
	expect(response?.status(), wanted.path).toBe(200);
	await expect(page.getByRole("heading", { level: 1 })).toHaveText(
		wanted.heading,
	);
	await expect(page.getByText(wanted.sentence)).toBeVisible();
}

for (const wanted of pages) {
	test(`axe finds no violations on ${wanted.path}`, async ({ page }) => {
		await open(page, wanted);
		await page.waitForLoadState("networkidle");
		const results = await new AxeBuilder({ page }).analyze();
		const found = results.violations.map(
			(v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`,
		);
		expect(found).toEqual([]);
	});
}

test("axe still passes with the equation, guess and follow controls open", async ({
	page,
}) => {
	for (const wanted of pages.slice(1)) {
		const { path } = wanted;
		await open(page, wanted);
		await page.getByRole("switch", { name: "Show Equation" }).click();
		await expect(page.locator('[data-testid="equation"] .katex')).toBeVisible();
		if (path.includes("the-test")) {
			await page.getByRole("button", { name: "Follow one person" }).click();
			await page.getByRole("button", { name: "Show the answer" }).click();
		}
		if (path.includes("the-market")) {
			await page.getByRole("button", { name: "None" }).click();
			await page.getByRole("switch", { name: /Rescale/ }).click();
		}
		await page.waitForLoadState("networkidle");
		const results = await new AxeBuilder({ page }).analyze();
		expect(results.violations.map((v) => v.id)).toEqual([]);
	}
});

test("on a phone a long equation scrolls in its box, not the page", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	let long = 0;
	for (const wanted of pages.slice(1)) {
		await open(page, wanted);
		await page.getByRole("switch", { name: "Show Equation" }).click();
		const box = page.getByRole("region", { name: "Equation" });
		await expect(box.locator(".katex")).toBeVisible();
		const width = await page.evaluate(
			() => document.documentElement.scrollWidth,
		);
		expect(width, wanted.path).toBeLessThanOrEqual(390);
		if (await box.evaluate((el) => el.scrollWidth > el.clientWidth)) long++;
	}
	// Some formulas are wider than a phone, or this proves nothing.
	expect(long).toBeGreaterThan(0);
});

test("axe fails and names the element when a slider label is removed", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	await page
		.getByRole("slider", { name: "Base Rate" })
		.evaluate((el) => el.removeAttribute("aria-label"));
	const results = await new AxeBuilder({ page }).analyze();
	const hit = results.violations.find((v) => v.id === "aria-input-field-name");
	expect(hit).toBeDefined();
	expect(hit?.nodes[0].target.join(" ")).toContain("aria-valuetext");
});

test("the waterfall's name counts the threshold in noise deviations", async ({
	page,
}) => {
	await page.goto("/chapter/the-signal/");
	const picture = page.getByRole("img", { name: /^Waterfall display/ });
	await expect(picture).toHaveAccessibleName(
		/Threshold 2\.0 at noise level 1\.0, which is 2\.0 noise deviations\./,
	);
	// Noise level 2.0 with threshold 2.0 puts the cutoff one deviation above zero.
	await page.getByRole("slider", { name: "Noise Level" }).press("End");
	await expect(picture).toHaveAccessibleName(
		/Threshold 2\.0 at noise level 2\.0, which is 1\.0 noise deviations\. Detection rate [\d.]+%, false alarm rate 15\.9%\./,
	);
});

test("the market curve's name follows the daily move", async ({ page }) => {
	await page.goto("/chapter/the-market/");
	const curve = page.getByRole("img", {
		name: /^Distribution of daily returns/,
	});
	await expect(curve).toHaveAccessibleName(
		/Spread [\d.]+% a day\. Today's move 3\.0%, [\d.]+ deviations\./,
	);
	await page.getByRole("slider", { name: /Daily Move/ }).press("ArrowRight");
	await expect(curve).toHaveAccessibleName(/Today's move 3\.1%/);
});
