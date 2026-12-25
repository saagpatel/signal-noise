import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = [
	"/",
	"/chapter/the-test/",
	"/chapter/the-signal/",
	"/chapter/the-forecast/",
	"/chapter/the-update/",
	"/chapter/the-market/",
	"/chapter/the-evidence/",
	"/chapter/the-convergence/",
];

for (const path of pages) {
	test(`axe finds no violations on ${path}`, async ({ page }) => {
		await page.goto(path);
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
	for (const path of pages.slice(1)) {
		await page.goto(path);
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
