import { expect, test, type Locator } from "@playwright/test";

test("the crowd walks and the second room shows the model's counts", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "after", {
		timeout: 15_000,
	});
	const summary = page.getByTestId("room-summary");
	await expect(summary).toContainText("590 people");
	await expect(summary).toContainText("95 sick (red)");
	await expect(summary).toContainText("495 healthy (orange)");
	await expect(summary).toContainText("stayed behind: 5");
});

test("with reduced motion the still picture shows the same counts", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "after");
	await expect(page.getByTestId("room-summary")).toContainText("590 people");
	await page.getByRole("button", { name: "Show before" }).click();
	await expect(stage).toHaveAttribute("data-phase", "before");
});

test("phones draw 2,500 dots with scaled counts", async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/chapter/the-test/");
	const summary = page.getByTestId("room-summary");
	await expect(summary).toContainText("148 dots");
	await expect(summary).toContainText("24 sick (red)");
	await expect(summary).toContainText("124 healthy (orange)");
	await expect(summary).toContainText("Sick dots that tested negative");
});

/** Colors painted on a picture's still layer. */
const painted = (stage: Locator) =>
	stage.locator('canvas[data-layer="still"]').evaluate((el) => {
		const canvas = el as HTMLCanvasElement;
		const { data } = canvas
			.getContext("2d")!
			.getImageData(0, 0, canvas.width, canvas.height);
		const seen = { red: 0, orange: 0 };
		for (let i = 0; i < data.length; i += 4) {
			if (data[i] === 239 && data[i + 1] === 68) seen.red++;
			if (data[i] === 249 && data[i + 1] === 115) seen.orange++;
		}
		return seen;
	});

test("the small picture in the last chapter keeps its red and orange dots with reduced motion", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/chapter/the-convergence/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "before");
	await expect.poll(async () => (await painted(stage)).red).toBeGreaterThan(0);
	expect((await painted(stage)).orange).toBeGreaterThan(0);
});

test("a slider move ends the walk for good, even when the counts stay the same", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	const slider = page.getByRole("slider", { name: /Sensitivity/ });
	await slider.focus();
	await expect(stage).toHaveAttribute("data-phase", "walking", {
		timeout: 15_000,
	});
	await slider.press("ArrowRight");
	await expect(stage).toHaveAttribute("data-phase", "after", { timeout: 400 });
	await slider.press("ArrowLeft");
	await page.waitForTimeout(300);
	await expect(stage).toHaveAttribute("data-phase", "after");
});

test("turning on reduced motion during the walk settles it", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "walking", {
		timeout: 15_000,
	});
	await page.emulateMedia({ reducedMotion: "reduce" });
	await expect(stage).toHaveAttribute("data-phase", "after", { timeout: 400 });
	await expect(page.getByRole("button", { name: "Show before" })).toBeEnabled();
});
