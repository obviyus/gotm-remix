import { createHmac, hkdfSync } from "node:crypto";

// Keep this derivation stable across exports. Rotating the root secret changes voter IDs.
export function createVoterIdEncoder(secret: string) {
	const key = Buffer.from(hkdfSync("sha256", secret, "pg-gotm", "top-export/voter-id/v1", 32));
	const owners = new Map<number, string>();
	return (discordId: string) => {
		const digest = createHmac("sha256", key).update(discordId).digest("hex");
		// Exactly 15 decimal digits, no leading zeros, within spreadsheet precision.
		const id = Number(100_000_000_000_000n + (BigInt(`0x${digest}`) % 900_000_000_000_000n));
		const owner = owners.get(id);
		if (owner !== undefined && owner !== discordId)
			throw new Error("Voter ID collision; export cancelled");
		owners.set(id, discordId);
		return id;
	};
}
