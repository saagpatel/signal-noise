import { expect, test } from "@playwright/test";

const slugs = ["the-test", "the-signal", "the-forecast", "the-update"];

test("the finale puts four dots on one straight line", async ({ page }) => {
	await page.goto("/chapter/the-convergence/");
	const slider = page.getByRole("slider", { name: "Shared Parameter" });
	for (const key of ["Home", "End", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) {
		await slider.focus();
		await slider.press(key);
		for (const slug of slugs) {
			const dot = page.getByTestId(`line-dot-${slug}`);
			const evidence = Number(await dot.getAttribute("data-evidence"));
			const shift = Number(await dot.getAttribute("data-shift"));
			expect(Math.abs(shift - evidence)).toBeLessThan(0.001);
		}
	}
	await expect(
		page.getByRole("img", { name: /Four models on one/ }),
	).toBeVisible();
});
