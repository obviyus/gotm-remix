// Timelapse frames are large (up to ~200 KB per month) and only needed when a
// visitor presses Play, so pages link to them instead of embedding them.
export type TimelapseAvailability = { long: boolean; short: boolean };

export function timelapseUrl(monthId: number, short: boolean): string {
	return `/history/${monthId}/timelapse?short=${short ? 1 : 0}`;
}
