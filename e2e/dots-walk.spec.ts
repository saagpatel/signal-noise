import { expect, test, type Locator } from "@playwright/test";

/** Where a layer has red or orange dots, and where it has gray ones. */
const painted = (stage: Locator, layer: "still" | "walk") =>
	stage.locator(`canvas[data-layer="${layer}"]`).evaluate((el) => {
		const canvas = el as HTMLCanvasElement;
		const { data } = canvas
			.getContext("2d")!
			.getImageData(0, 0, canvas.width, canvas.height);
		const seen = { red: 0, orange: 0, firstResult: Infinity, lastGray: -1 };
		for (let i = 0; i < data.length; i += 4) {
			const x = (i / 4) % canvas.width;
			const red = data[i] === 239 && data[i + 1] === 68;
			const orange = data[i] === 249 && data[i + 1] === 115;
			if (red) seen.red++;
			if (orange) seen.orange++;
			if (red || orange) seen.firstResult = Math.min(seen.firstResult, x);
			if (data[i] === 63 && data[i + 1] === 63)
				seen.lastGray = Math.max(seen.lastGray, x);
		}
		return seen;
	});

test("the crowd walks and the second room shows the model's counts", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "walking", {
		timeout: 15_000,
	});
	await expect
		.poll(async () => (await painted(stage, "walk")).red, { intervals: [50] })
		.toBeGreaterThan(0);
	expect((await painted(stage, "walk")).orange).toBeGreaterThan(0);
	await expect(stage).toHaveAttribute("data-phase", "after", {
		timeout: 15_000,
	});
	const settled = await painted(stage, "still");
	expect(settled.red).toBeGreaterThan(0);
	expect(settled.orange).toBeGreaterThan(0);
	expect(settled.firstResult).toBeGreaterThan(settled.lastGray);
	const walkers = await painted(stage, "walk");
	expect(walkers.red + walkers.orange).toBe(0);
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
	const room = page.getByRole("img", { name: /^Second room/ });
	await expect(room).toHaveAttribute("data-view", "room");
	await expect(room).toHaveAccessibleName(
		"Second room of the dot grid. 590 people with a positive result. 95 sick, 495 healthy.",
	);
	await page.getByRole("button", { name: "Follow one person" }).click();
	await expect(page.getByTestId("followed-person")).toContainText("positive");
	const person = page.getByTestId("followed-person");
	const walkers = page.getByRole("img", { name: /^Second room/ });
	// Until the answer is shown, the one person is white: no red or orange.
	const hidden = await painted(walkers, "walk");
	expect(hidden.red + hidden.orange).toBe(0);
	await page.getByRole("button", { name: "Show the answer" }).click();
	await expect(page.getByTestId("follow-answer")).toContainText(
		/This person is (sick|healthy)/,
	);
	// The dot takes its true colour, and the words say the same thing.
	const shown = await painted(walkers, "walk");
	const sick = /This person is sick/.test(
		(await page.getByTestId("follow-answer").textContent()) ?? "",
	);
	expect(shown.red > 0).toBe(sick);
	expect(shown.orange > 0).toBe(!sick);
	// A slider move changes who tests positive, so the question is open again.
	await page.getByRole("slider", { name: /Base Rate/ }).press("ArrowRight");
	await expect(person).toContainText("Is this person sick?");
	await expect(page.getByTestId("follow-answer")).toHaveText("");
	// Moving it back asks again. The old answer does not return by itself.
	await page.getByRole("slider", { name: /Base Rate/ }).press("ArrowLeft");
	await expect(person).toContainText("16.1% of people are sick");
	await expect(person).toContainText("Is this person sick?");
	await page.getByRole("button", { name: "Whole crowd" }).click();
	await expect(page.getByRole("img", { name: /^Dot grid of/ })).toBeVisible();
});

test("the share in the followed person's room is the share of the dots drawn", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto("/chapter/the-test/");
	await page.getByRole("button", { name: "Follow one person" }).click();
	await page.getByRole("slider", { name: /Base Rate/ }).press("Home");
	await page.getByRole("slider", { name: /Sensitivity/ }).press("Home");
	await page.getByRole("slider", { name: /Specificity/ }).press("End");
	// The model says 33.4%. The picture has two red dots and two orange ones.
	await expect(page.getByTestId("room-summary")).toContainText(
		"Positive results: 4 dots. 2 sick (red). 2 healthy (orange).",
	);
	await expect(page.getByTestId("followed-person")).toContainText(
		"50.0% of dots are sick",
	);
	await expect(page.getByTestId("followed-person")).toContainText(
		"one dot picked from the room",
	);
	await expect(page.getByTestId("followed-person")).toContainText(
		"Is this dot sick?",
	);
});

test("Someone else always picks a different person, through a full cycle of a 15-person room", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	await page.getByRole("button", { name: "Follow one person" }).click();
	await page.getByRole("slider", { name: /Base Rate/ }).press("Home");
	await page.getByRole("slider", { name: /Sensitivity/ }).press("Home");
	await page.getByRole("slider", { name: /Specificity/ }).press("End");
	await expect(page.getByTestId("room-summary")).toContainText(
		/Positive results: 15 people\./,
	);
	const person = page.getByTestId("followed-person");
	const seen: string[] = [(await person.getAttribute("data-walker")) ?? ""];
	for (let i = 0; i < 15; i++) {
		await page.getByRole("button", { name: "Someone else" }).click();
		const now = (await person.getAttribute("data-walker")) ?? "";
		expect(now).not.toBe(seen[seen.length - 1]);
		seen.push(now);
	}
	expect(new Set(seen.slice(0, 15)).size).toBe(15);
	expect(seen[15]).toBe(seen[0]);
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

test("the small picture in the last chapter keeps its red and orange dots with reduced motion", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/chapter/the-convergence/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "before");
	await expect
		.poll(async () => (await painted(stage, "still")).red)
		.toBeGreaterThan(0);
	expect((await painted(stage, "still")).orange).toBeGreaterThan(0);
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

test("without a canvas for the walkers the picture still switches both ways", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			...args: unknown[]
		) {
			if (this.dataset.layer === "walk") return null;
			return Reflect.apply(real, this, args);
		} as typeof real;
	});
	await page.goto("/chapter/the-test/");
	const stage = page.getByRole("img", { name: /^Dot grid of/ });
	await expect(stage).toHaveAttribute("data-phase", "after");
	expect((await painted(stage, "still")).red).toBeGreaterThan(0);
	await page.getByRole("button", { name: "Show before" }).click();
	await expect(stage).toHaveAttribute("data-phase", "before");
	await expect(page.getByRole("button", { name: "Show after" })).toBeEnabled();
	// With nowhere to draw the person, the follow controls are not offered.
	await expect(
		page.getByRole("button", { name: "Follow one person" }),
	).toHaveCount(0);
});

test("with reduced motion one person can be followed in the second room", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.goto("/chapter/the-test/");
	await page.getByRole("button", { name: "Second room" }).click();
	await page.getByRole("button", { name: "Follow one person" }).click();
	const person = page.getByTestId("followed-person");
	await expect(person).toContainText("Is this person sick?");
	await page.getByRole("button", { name: "Show the answer" }).click();
	await expect(page.getByTestId("follow-answer")).toContainText(
		/This person is (sick|healthy)/,
	);
	const room = page.getByRole("img", { name: /^Second room/ });
	const shown = await painted(room, "walk");
	expect(shown.red + shown.orange).toBeGreaterThan(0);
});

test("with reduced motion from load and no walk canvas, the follow controls are not offered", async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			...args: unknown[]
		) {
			if (this.dataset.layer === "walk") return null;
			return Reflect.apply(real, this, args);
		} as typeof real;
	});
	await page.goto("/chapter/the-test/");
	await expect(page.getByRole("button", { name: "Show before" })).toBeVisible();
	await expect(
		page.getByRole("button", { name: "Follow one person" }),
	).toHaveCount(0);
	await expect(page.getByTestId("followed-person")).toHaveCount(0);
});

test("the answer to Follow one person arrives in a status region that was already there", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const answer = page.getByTestId("follow-answer");
	await expect(answer).toHaveAttribute("role", "status");
	await expect(answer).toHaveText("");
	await page.getByRole("button", { name: "Follow one person" }).click();
	await expect(answer).toHaveText("");
	await page.getByRole("button", { name: "Show the answer" }).click();
	await expect(answer).toHaveText(/This person is (sick|healthy)/);
	await expect(
		page.getByRole("button", { name: "Hide the answer" }),
	).toBeFocused();
	await page.getByRole("button", { name: "Hide the answer" }).click();
	await expect(answer).toHaveText("");
});

test("each key press in the dot grid is said in a status region", async ({
	page,
}) => {
	await page.goto("/chapter/the-test/");
	const status = page.getByTestId("dots-status");
	await expect(status).toHaveAttribute("role", "status");
	await page.getByRole("button", { name: "Second room" }).click();
	await expect(status).toHaveText("Showing the second room alone.");
	await page.getByRole("button", { name: "Replay the walk" }).click();
	await expect(status).toHaveText(/walking to the second room/);
	await expect(status).toHaveText(/The walk is over/, { timeout: 15_000 });
	await page.getByRole("button", { name: "Follow one person" }).click();
	await expect(status).toHaveText(/Following one person/);
	await page.getByRole("button", { name: "Someone else" }).click();
	await expect(status).toHaveText("Picked a different person.");
	await page.getByRole("button", { name: "Whole crowd" }).click();
	await expect(status).toHaveText("Showing the whole crowd.");
});

test("with no still canvas the controls that would change nothing are not offered", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (
			this: HTMLCanvasElement,
			...args: unknown[]
		) {
			if (this.dataset.layer === "still") return null;
			return Reflect.apply(real, this, args);
		} as typeof real;
	});
	await page.goto("/chapter/the-test/");
	await expect(page.getByTestId("room-summary")).toContainText("590 people");
	for (const name of ["Second room", "Whole crowd", "Follow one person"]) {
		await expect(page.getByRole("button", { name })).toHaveCount(0);
	}
});
