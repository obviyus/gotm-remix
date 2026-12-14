import { expect, test } from "bun:test";
import { monthName } from "./monthName";

test("monthName maps 1-based months", () => {
	expect(monthName(1)).toBe("January");
	expect(monthName(12)).toBe("December");
	expect(monthName(0)).toBe("");
	expect(monthName(13)).toBe("");
});
