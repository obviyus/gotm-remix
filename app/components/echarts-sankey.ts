// Only what the voting results sankey needs; loaded lazily by VotingResultsChart.
// Registration lives inside init: package.json declares sideEffects:false, so a
// top-level use() call would be dropped when the bundler hoists the re-export.
import { SankeyChart } from "echarts/charts";
import { TooltipComponent } from "echarts/components";
import { init as echartsInit, use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

let registered = false;

export function init(...args: Parameters<typeof echartsInit>) {
	if (!registered) {
		use([SankeyChart, TooltipComponent, CanvasRenderer]);
		registered = true;
	}
	return echartsInit(...args);
}
