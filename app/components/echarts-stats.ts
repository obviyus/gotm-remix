// Only what /stats renders; loaded lazily when the first chart nears the viewport.
// Registration lives inside init: package.json declares sideEffects:false, so a
// top-level use() call would be dropped when the bundler hoists the re-export.
import { BarChart, LineChart, PieChart } from "echarts/charts";
import {
	DatasetComponent,
	GridComponent,
	LegendComponent,
	TitleComponent,
	TooltipComponent,
	TransformComponent,
} from "echarts/components";
import { init as echartsInit, use } from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

let registered = false;

export function init(...args: Parameters<typeof echartsInit>) {
	if (!registered) {
		use([
			BarChart,
			PieChart,
			LineChart,
			TitleComponent,
			TooltipComponent,
			GridComponent,
			DatasetComponent,
			TransformComponent,
			LegendComponent,
			CanvasRenderer,
		]);
		registered = true;
	}
	return echartsInit(...args);
}
