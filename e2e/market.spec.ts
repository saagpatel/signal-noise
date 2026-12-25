import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const tails = JSON.parse(readFileSync("src/data/market-tails.json", "utf8"));

test("the market chapter guesses first, then shows the counts in the JSON", async ({
	page,
}) => {
	await page.goto("/chapter/the-market/");
	await expect(page.getByTestId("century-result")).toHaveCount(0);
	await page.getByRole("button", { name: "None" }).click();
	await expect(
		page.getByRole("status").filter({ hasText: "The bell curve expects" }),
	).toContainText(`The real record has ${tails.whole.real[1]}.`);
	for (const [i, k] of tails.thresholds.entries()) {
		await expect(page.getByTestId(`real-${k}`)).toHaveText(
			tails.whole.real[i].toLocaleString("en-US"),
		);
	}
	await page
		.getByRole("switch", { name: "Rescale by recent volatility" })
		.click();
	for (const [i, k] of tails.thresholds.entries()) {
		await expect(page.getByTestId(`real-${k}`)).toHaveText(
			tails.rescaled.real[i].toLocaleString("en-US"),
		);
	}
});
