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
			await expect(dot).toHaveAttribute("data-evidence", /\d/);
			await expect(dot).toHaveAttribute("data-shift", /\d/);
			const evidence = Number(await dot.getAttribute("data-evidence"));
			const shift = Number(await dot.getAttribute("data-shift"));
			expect(Math.abs(shift - evidence)).toBeLessThan(0.001);
		}
	}
	await expect(
		page.getByRole("img", { name: /Four models on one/ }),
	).toBeVisible();

	// The circles themselves, not only their labels: together at the start,
	// then each at its own place on the drawn diagonal.
	const drawn = async () => {
		const at: Record<string, [number, number]> = {};
		for (const slug of slugs) {
			const dot = page.getByTestId(`line-dot-${slug}`);
			at[slug] = [
				Number(await dot.getAttribute("cx")),
				Number(await dot.getAttribute("cy")),
			];
		}
		return at;
	};
	const [left, right, top, bottom, most] = [48, 400, 16, 256, 4];
	await slider.press("Home");
	for (const [cx, cy] of Object.values(await drawn())) {
		expect(cx).toBeCloseTo(left, 1);
		expect(cy).toBeCloseTo(bottom, 1);
	}
	await slider.press("End");
	const end = await drawn();
	const evidence = [2.944, 3.611, 2.557, 2.303];
	slugs.forEach((slug, i) => {
		const share = evidence[i] / most;
		expect(end[slug][0]).toBeCloseTo(left + share * (right - left), 0);
		expect(end[slug][1]).toBeCloseTo(bottom - share * (bottom - top), 0);
	});
});
