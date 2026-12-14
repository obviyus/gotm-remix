// Fixed English month names. toLocaleString builds a new Intl formatter per
// call (slow on the 1-vCPU server for /history's 100 months) and "default"
// can resolve to different locales on the server and in the browser.
const MONTH_NAMES = [
	"January",
	"February",
	"March",
	"April",
	"May",
	"June",
	"July",
	"August",
	"September",
	"October",
	"November",
	"December",
] as const;

/** `month` is 1-based, as stored in the months table. */
export function monthName(month: number): string {
	return MONTH_NAMES[month - 1] ?? "";
}
