import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EvidenceLine } from "./EvidenceLine";

describe("EvidenceLine", () => {
	it("shows no evidence as 0.00 in the picture's name and the list", () => {
		const html = renderToStaticMarkup(createElement(EvidenceLine, { t: 0 }));
		expect(html).not.toMatch(/-0\.0/);
		// Four models, each once in the name and once in the list.
		expect(html.match(/\b0\.00(?= of evidence)/g)).toHaveLength(8);
	});
});
