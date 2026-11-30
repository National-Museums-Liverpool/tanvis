import { createTemporalPhenologyChartAdapter } from '../adapters/temporalPhenologyChart.js';

const temporalPhenologyChartAdapter = createTemporalPhenologyChartAdapter();

export function renderTemporalPhenologyChart(element, config) {
  temporalPhenologyChartAdapter.render(element, config);
}
