import { expect, test } from "bun:test";
import { createVoterIdEncoder } from "./voter-id.server";

test("voter IDs use the full account string and stay stable across independent exports", () => {
	const first = createVoterIdEncoder("fixture");
	const second = createVoterIdEncoder("fixture");
	const account = "123456789012345678";
	const id = first(account);
	expect(id).toBe(276_399_116_227_134);
	expect(String(id)).toMatch(/^[1-9]\d{14}$/);
	expect(Number.isSafeInteger(id)).toBe(true);
	expect(first(account)).toBe(id);
	expect(second("123456789012345679")).not.toBe(id);
	expect(second(account)).toBe(id);
	expect(createVoterIdEncoder("other fixture")(account)).not.toBe(id);
});
