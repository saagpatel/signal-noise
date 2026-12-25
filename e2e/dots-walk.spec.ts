import { expect, test } from "@playwright/test";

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

test("the second room can be viewed alone and one person followed", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	await page.getByRole("button", { name: "Second room" }).click();
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-view", "room");
	await page.getByRole("button", { name: "Follow one person" }).click();
	await expect(page.getByTestId("followed-person")).toContainText("positive");
	await page.getByRole("button", { name: "Show the answer" }).click();
	await expect(page.getByTestId("followed-person")).toContainText(
		/sick|healthy/,
	);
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
});
