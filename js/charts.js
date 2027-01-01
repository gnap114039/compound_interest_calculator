import { escapeHtml, formatAxisTick, formatCurrency, formatPercent } from './format.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function computeNiceScale(maxValue, tickCount = 5) {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 100000;
  const roughStep = safeMax / tickCount;
  const magnitude = Math.pow(10, Math.floor(Math.log10(roughStep)));
  const residual = roughStep / magnitude;

  let niceStep;
  if (residual <= 1) niceStep = 1 * magnitude;
  else if (residual <= 2) niceStep = 2 * magnitude;
  else if (residual <= 2.5) niceStep = 2.5 * magnitude;
  else if (residual <= 5) niceStep = 5 * magnitude;
  else niceStep = 10 * magnitude;

  const niceMax = Math.ceil(safeMax / niceStep) * niceStep;
  const ticks = [];
  for (let v = 0; v <= niceMax + niceStep * 0.01; v += niceStep) {
    ticks.push(v);
  }
  return { niceMax, ticks };
}

function getYearTickStep(totalYears) {
  if (totalYears <= 10) return 1;
  if (totalYears <= 20) return 2;
  if (totalYears <= 35) return 5;
  return 10;
}

function isDockedTooltipMode() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(max-width: 768px), (hover: none)').matches;
}

function positionTooltip(stageEl, tooltipEl, pointerX, pointerY) {
  if (isDockedTooltipMode()) {
    tooltipEl.style.left = '';
    tooltipEl.style.top = '';
    return;
  }

  const stageRect = stageEl.getBoundingClientRect();
  const tipWidth = tooltipEl.offsetWidth || 230;
  const tipHeight = tooltipEl.offsetHeight || 160;
  const offset = 16;

  let left = pointerX + offset;
  if (left + tipWidth > stageRect.width - 8) {
    left = Math.max(8, pointerX - tipWidth - offset);
  }
  let top = pointerY - tipHeight * 0.35;
  top = Math.max(8, Math.min(stageRect.height - tipHeight - 8, top));

  tooltipEl.style.left = `${left}px`;
  tooltipEl.style.top = `${top}px`;
}

function bindChartInteractions({ container, stageEl, overlay, hoverLayer, tooltipEl, onPoint }) {
  if (container._chartAbortController) {
    container._chartAbortController.abort();
  }
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  container._chartAbortController = controller;
  const signalOpt = controller ? { signal: controller.signal } : undefined;

  let lastTouchAt = 0;

  const hideHover = () => {
    hoverLayer.style.display = 'none';
    tooltipEl.classList.remove('visible');
  };

  // Clear stale tooltip when chart re-renders
  hideHover();

  overlay.addEventListener(
    'mousemove',
    (e) => {
      if (Date.now() - lastTouchAt < 500) return;
      onPoint(e.clientX, e.clientY);
    },
    signalOpt,
  );

  overlay.addEventListener(
    'touchstart',
    (e) => {
      lastTouchAt = Date.now();
      if (e.touches[0]) onPoint(e.touches[0].clientX, e.touches[0].clientY);
    },
    controller ? { passive: true, signal: controller.signal } : { passive: true },
  );

  overlay.addEventListener(
    'touchmove',
    (e) => {
      lastTouchAt = Date.now();
      if (e.touches[0]) onPoint(e.touches[0].clientX, e.touches[0].clientY);
    },
    controller ? { passive: true, signal: controller.signal } : { passive: true },
  );

  overlay.addEventListener('mouseleave', hideHover, signalOpt);

  tooltipEl.addEventListener(
    'click',
    (e) => {
      if (e.target && e.target.closest && e.target.closest('.tooltip-close')) {
        hideHover();
      }
    },
    signalOpt,
  );

  if (typeof document !== 'undefined' && document.addEventListener) {
    const dismissOnOutside = (e) => {
      if (stageEl.contains && !stageEl.contains(e.target)) {
        hideHover();
      }
    };
    document.addEventListener('pointerdown', dismissOnOutside, signalOpt);
  }
}

/**
 * Renders the main calculator interactive SVG chart (Stacked Area or Stacked Bar).
 */
export function renderMainChart({
  container,
  stageEl,
  tooltipEl,
  series,
  rows,
  chartType,
  showRealLine,
  showGrossLine,
  currency,
  crossoverYear,
}) {
  const W = 860;
  const H = 370;
  const pad = { top: 28, right: 24, bottom: 44, left: 74 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const data = chartType === 'bar' ? rows : series;
  if (!data || data.length === 0) {
    container.innerHTML = '';
    return;
  }

  let rawMax = 0;
  for (const pt of data) {
    rawMax = Math.max(rawMax, pt.nominalBalance, pt.cumulativePrincipal);
    if (showRealLine) rawMax = Math.max(rawMax, pt.realBalance);
    if (showGrossLine) rawMax = Math.max(rawMax, pt.grossNominalBalance);
  }

  const { niceMax, ticks } = computeNiceScale(rawMax, 5);
  const yScale = (val) => pad.top + plotH - (Math.max(0, val) / niceMax) * plotH;

  const count = data.length;
  const xForIndex = (idx) => {
    if (chartType === 'bar') {
      const slot = plotW / count;
      return pad.left + slot * (idx + 0.5);
    }
    if (count === 1) return pad.left + plotW / 2;
    return pad.left + (idx / (count - 1)) * plotW;
  };

  const maxYear = data[data.length - 1].year;
  const yearStep = getYearTickStep(maxYear);

  // Build SVG markup
  const parts = [];
  parts.push(
    `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="資產成長曲線圖">`,
  );

  // Gradients
  parts.push(`
    <defs>
      <linearGradient id="gradPrincipal" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#6366f1" stop-opacity="0.58" />
        <stop offset="100%" stop-color="#6366f1" stop-opacity="0.12" />
      </linearGradient>
      <linearGradient id="gradInterest" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#10b981" stop-opacity="0.55" />
        <stop offset="100%" stop-color="#10b981" stop-opacity="0.10" />
      </linearGradient>
    </defs>
  `);

  // Horizontal grid lines & Y axis labels
  for (const tick of ticks) {
    const y = yScale(tick);
    parts.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="var(--grid-line)" stroke-dasharray="${tick === 0 ? '' : '4 4'}" />`,
    );
    parts.push(
      `<text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11.5" font-weight="500">${escapeHtml(formatAxisTick(tick, currency))}</text>`,
    );
  }

  // X axis labels
  data.forEach((pt, idx) => {
    const isLast = idx === count - 1;
    const isStart = idx === 0;
    const shouldShow =
      isLast ||
      (chartType === 'area' && isStart) ||
      (pt.year > 0 && pt.year % yearStep === 0 && maxYear - pt.year >= Math.ceil(yearStep * 0.45));
    if (shouldShow) {
      const x = xForIndex(idx);
      parts.push(
        `<text x="${x.toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="var(--text-muted)" font-size="11.5" font-weight="500">第 ${pt.year} 年</text>`,
      );
    }
  });

  // Main series visualization
  if (chartType === 'area') {
    const bottomY = yScale(0);
    const principalTopPts = data.map((pt, i) => `${xForIndex(i).toFixed(1)},${yScale(pt.cumulativePrincipal).toFixed(1)}`);
    const nominalTopPts = data.map((pt, i) => `${xForIndex(i).toFixed(1)},${yScale(pt.nominalBalance).toFixed(1)}`);

    // Area 1: Principal (0 -> cumulativePrincipal)
    const principalAreaPath = [
      `M ${xForIndex(0).toFixed(1)},${bottomY.toFixed(1)}`,
      ...principalTopPts.map((p) => `L ${p}`),
      `L ${xForIndex(count - 1).toFixed(1)},${bottomY.toFixed(1)}`,
      'Z',
    ].join(' ');

    // Area 2: Interest stacked above principal (cumulativePrincipal -> nominalBalance)
    const interestAreaPath = [
      `M ${nominalTopPts[0]}`,
      ...nominalTopPts.slice(1).map((p) => `L ${p}`),
      ...[...principalTopPts].reverse().map((p) => `L ${p}`),
      'Z',
    ].join(' ');

    parts.push(`<path d="${principalAreaPath}" fill="url(#gradPrincipal)" />`);
    parts.push(`<path d="${interestAreaPath}" fill="url(#gradInterest)" />`);

    // Stroke lines
    parts.push(
      `<polyline fill="none" stroke="#6366f1" stroke-width="2" points="${principalTopPts.join(' ')}" />`,
    );
    parts.push(
      `<polyline fill="none" stroke="#10b981" stroke-width="2.6" points="${nominalTopPts.join(' ')}" />`,
    );
  } else {
    // Stacked vertical bars
    const slot = plotW / count;
    const barW = Math.max(4, Math.min(34, slot * 0.68));
    const baseY = yScale(0);

    data.forEach((pt, idx) => {
      const cx = xForIndex(idx);
      const x = cx - barW / 2;
      const yPrin = yScale(pt.cumulativePrincipal);
      const yNom = yScale(pt.nominalBalance);
      const hPrin = Math.max(0, baseY - yPrin);
      const hInt = Math.max(0, yPrin - yNom);

      parts.push(
        `<rect x="${x.toFixed(1)}" y="${yPrin.toFixed(1)}" width="${barW.toFixed(1)}" height="${hPrin.toFixed(1)}" rx="2" fill="#6366f1" opacity="0.88" />`,
      );
      if (hInt > 0.5) {
        parts.push(
          `<rect x="${x.toFixed(1)}" y="${yNom.toFixed(1)}" width="${barW.toFixed(1)}" height="${hInt.toFixed(1)}" rx="2" fill="#10b981" opacity="0.92" />`,
        );
      }
    });
  }

  // Optional Gross (zero-fee) dashed reference line
  if (showGrossLine) {
    const grossPts = data
      .map((pt, i) => `${xForIndex(i).toFixed(1)},${yScale(pt.grossNominalBalance).toFixed(1)}`)
      .join(' ');
    parts.push(
      `<polyline fill="none" stroke="#f43f5e" stroke-width="1.8" stroke-dasharray="3 4" points="${grossPts}" />`,
    );
  }

  // Optional Real purchasing power dashed line
  if (showRealLine) {
    const realPts = data
      .map((pt, i) => `${xForIndex(i).toFixed(1)},${yScale(pt.realBalance).toFixed(1)}`)
      .join(' ');
    parts.push(
      `<polyline fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="6 4" points="${realPts}" />`,
    );
  }

  // Golden crossover vertical marker
  if (crossoverYear !== null) {
    const crossIdx = data.findIndex((pt) => pt.year === crossoverYear);
    if (crossIdx !== -1) {
      const cx = xForIndex(crossIdx);
      const cy = yScale(data[crossIdx].nominalBalance);
      parts.push(
        `<line x1="${cx.toFixed(1)}" y1="${pad.top}" x2="${cx.toFixed(1)}" y2="${pad.top + plotH}" stroke="#10b981" stroke-width="1.2" stroke-dasharray="3 3" opacity="0.55" />`,
      );
      parts.push(
        `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="4.5" fill="#10b981" stroke="var(--bg-surface)" stroke-width="2" />`,
      );
      const labelAnchor = cx > W - 150 ? 'end' : 'start';
      const labelDx = labelAnchor === 'end' ? -8 : 8;
      parts.push(
        `<text x="${(cx + labelDx).toFixed(1)}" y="${pad.top + 13}" text-anchor="${labelAnchor}" fill="#10b981" font-size="11" font-weight="700">★ 第 ${crossoverYear} 年複利黃金交叉</text>`,
      );
    }
  }

  // Hover indicator layer (hidden by default)
  parts.push(`<g id="mainHoverLayer" style="display:none">`);
  parts.push(
    `<line id="mainCrosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" />`,
  );
  parts.push(
    `<circle id="dotNominal" r="5" fill="#10b981" stroke="var(--bg-surface)" stroke-width="2" />`,
  );
  parts.push(
    `<circle id="dotPrincipal" r="4.5" fill="#6366f1" stroke="var(--bg-surface)" stroke-width="2" />`,
  );
  if (showRealLine) {
    parts.push(
      `<circle id="dotReal" r="4.5" fill="#f59e0b" stroke="var(--bg-surface)" stroke-width="2" />`,
    );
  }
  if (showGrossLine) {
    parts.push(
      `<circle id="dotGross" r="4" fill="#f43f5e" stroke="var(--bg-surface)" stroke-width="2" />`,
    );
  }
  parts.push(`</g>`);

  // Legend row at top-left
  const legendItems = [
    { label: '名目總資產', color: '#10b981' },
    { label: '累計本金', color: '#6366f1' },
  ];
  if (showRealLine) legendItems.push({ label: '實質購買力', color: '#f59e0b', dashed: true });
  if (showGrossLine) legendItems.push({ label: '零費用對照', color: '#f43f5e', dashed: true });

  let lx = pad.left;
  for (const item of legendItems) {
    if (item.dashed) {
      parts.push(
        `<line x1="${lx}" y1="12" x2="${lx + 14}" y2="12" stroke="${item.color}" stroke-width="2.5" stroke-dasharray="4 2" />`,
      );
    } else {
      parts.push(
        `<rect x="${lx}" y="7" width="10" height="10" rx="2.5" fill="${item.color}" />`,
      );
    }
    parts.push(
      `<text x="${lx + (item.dashed ? 20 : 15)}" y="16" fill="var(--text-secondary)" font-size="11.5" font-weight="600">${escapeHtml(item.label)}</text>`,
    );
    lx += item.label.length * 12 + 38;
  }

  // Transparent pointer capture overlay
  parts.push(
    `<rect id="mainOverlay" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor: crosshair" />`,
  );
  parts.push('</svg>');

  container.innerHTML = parts.join('');

  const svg = container.querySelector('svg');
  const overlay = svg.querySelector('#mainOverlay');
  const hoverLayer = svg.querySelector('#mainHoverLayer');
  const crosshair = svg.querySelector('#mainCrosshair');
  const dotNominal = svg.querySelector('#dotNominal');
  const dotPrincipal = svg.querySelector('#dotPrincipal');
  const dotReal = svg.querySelector('#dotReal');
  const dotGross = svg.querySelector('#dotGross');

  function handlePointer(clientX, clientY) {
    const svgRect = svg.getBoundingClientRect();
    const scaleX = W / svgRect.width;
    const svgX = (clientX - svgRect.left) * scaleX;

    let idx;
    if (chartType === 'bar') {
      const slot = plotW / count;
      idx = Math.floor((svgX - pad.left) / slot);
    } else {
      const ratio = (svgX - pad.left) / plotW;
      idx = Math.round(ratio * (count - 1));
    }
    idx = Math.max(0, Math.min(count - 1, idx));

    const pt = data[idx];
    const x = xForIndex(idx);

    hoverLayer.style.display = 'block';
    crosshair.setAttribute('x1', x.toFixed(1));
    crosshair.setAttribute('x2', x.toFixed(1));

    dotNominal.setAttribute('cx', x.toFixed(1));
    dotNominal.setAttribute('cy', yScale(pt.nominalBalance).toFixed(1));
    dotPrincipal.setAttribute('cx', x.toFixed(1));
    dotPrincipal.setAttribute('cy', yScale(pt.cumulativePrincipal).toFixed(1));
    if (dotReal) {
      dotReal.setAttribute('cx', x.toFixed(1));
      dotReal.setAttribute('cy', yScale(pt.realBalance).toFixed(1));
    }
    if (dotGross) {
      dotGross.setAttribute('cx', x.toFixed(1));
      dotGross.setAttribute('cy', yScale(pt.grossNominalBalance).toFixed(1));
    }

    const crossTag = pt.isCrossover
      ? `<span class="pill pill-emerald" style="font-size:0.65rem">黃金交叉</span>`
      : '';
    tooltipEl.innerHTML = `
      <div class="tooltip-title">
        <span>第 ${pt.year} 年 ${crossTag}</span>
        <button type="button" class="tooltip-close" aria-label="關閉數值檢視">✕</button>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-key"><span class="legend-dot" style="background:#10b981"></span>名目總資產</span>
        <span class="tooltip-val">${escapeHtml(formatCurrency(pt.nominalBalance, currency))}</span>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-key"><span class="legend-dot" style="background:#6366f1"></span>累計投入本金</span>
        <span class="tooltip-val">${escapeHtml(formatCurrency(pt.cumulativePrincipal, currency))}</span>
      </div>
      <div class="tooltip-row">
        <span class="tooltip-key"><span class="legend-dot" style="background:#34d399"></span>累計複利收益</span>
        <span class="tooltip-val">${escapeHtml(formatCurrency(pt.cumulativeInterest, currency))} (${formatPercent(pt.compoundShare, 1)})</span>
      </div>
      ${
        showRealLine
          ? `<div class="tooltip-row">
              <span class="tooltip-key"><span class="legend-dot" style="background:#f59e0b"></span>實質購買力</span>
              <span class="tooltip-val">${escapeHtml(formatCurrency(pt.realBalance, currency))}</span>
            </div>`
          : ''
      }
      ${
        showGrossLine && pt.feeDrag > 0
          ? `<div class="tooltip-row">
              <span class="tooltip-key"><span class="legend-dot" style="background:#f43f5e"></span>累計費用損耗</span>
              <span class="tooltip-val">-${escapeHtml(formatCurrency(pt.feeDrag, currency))}</span>
            </div>`
          : ''
      }
    `;
    tooltipEl.classList.add('visible');

    const stageRect = stageEl.getBoundingClientRect();
    positionTooltip(stageEl, tooltipEl, clientX - stageRect.left, clientY - stageRect.top);
  }

  bindChartInteractions({
    container,
    stageEl,
    overlay,
    hoverLayer,
    tooltipEl,
    onPoint: handlePointer,
  });
}

/**
 * Renders the Multi-Scenario Comparison interactive SVG line chart.
 */
export function renderCompareChart({
  container,
  stageEl,
  tooltipEl,
  scenariosWithResults,
  metric,
  currency,
}) {
  const W = 900;
  const H = 360;
  const pad = { top: 34, right: 24, bottom: 44, left: 76 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxYears = Math.max(1, ...scenariosWithResults.map((item) => item.result.params.years));
  const valKey = metric === 'real' ? 'realBalance' : 'nominalBalance';

  let rawMax = 0;
  for (const item of scenariosWithResults) {
    for (const pt of item.result.series) {
      rawMax = Math.max(rawMax, pt[valKey]);
    }
  }

  const { niceMax, ticks } = computeNiceScale(rawMax, 5);
  const yScale = (val) => pad.top + plotH - (Math.max(0, val) / niceMax) * plotH;
  const xScale = (year) => pad.left + (year / maxYears) * plotW;
  const yearStep = getYearTickStep(maxYears);

  const parts = [];
  parts.push(
    `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="多方案比較曲線圖">`,
  );

  // Horizontal grid & Y axis
  for (const tick of ticks) {
    const y = yScale(tick);
    parts.push(
      `<line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="var(--grid-line)" stroke-dasharray="${tick === 0 ? '' : '4 4'}" />`,
    );
    parts.push(
      `<text x="${pad.left - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="11.5" font-weight="500">${escapeHtml(formatAxisTick(tick, currency))}</text>`,
    );
  }

  // X axis labels
  for (let y = 0; y <= maxYears; y++) {
    if (y === 0 || y === maxYears || (y % yearStep === 0 && maxYears - y >= Math.ceil(yearStep * 0.45))) {
      parts.push(
        `<text x="${xScale(y).toFixed(1)}" y="${H - 14}" text-anchor="middle" fill="var(--text-muted)" font-size="11.5" font-weight="500">第 ${y} 年</text>`,
      );
    }
  }

  // Top legend
  let lx = pad.left;
  for (const item of scenariosWithResults) {
    parts.push(
      `<rect x="${lx}" y="9" width="12" height="10" rx="3" fill="${item.scenario.color}" />`,
    );
    parts.push(
      `<text x="${lx + 18}" y="18" fill="var(--text-secondary)" font-size="12" font-weight="600">${escapeHtml(item.scenario.name)}</text>`,
    );
    lx += Math.max(120, item.scenario.name.length * 13 + 36);
  }

  // Scenario polylines & endpoints
  scenariosWithResults.forEach((item) => {
    const pts = item.result.series
      .map((pt) => `${xScale(pt.year).toFixed(1)},${yScale(pt[valKey]).toFixed(1)}`)
      .join(' ');
    parts.push(
      `<polyline fill="none" stroke="${item.scenario.color}" stroke-width="2.8" stroke-linejoin="round" points="${pts}" />`,
    );
    const last = item.result.series[item.result.series.length - 1];
    parts.push(
      `<circle cx="${xScale(last.year).toFixed(1)}" cy="${yScale(last[valKey]).toFixed(1)}" r="4.5" fill="${item.scenario.color}" stroke="var(--bg-surface)" stroke-width="2" />`,
    );
  });

  // Hover layer
  parts.push(`<g id="compareHoverLayer" style="display:none">`);
  parts.push(
    `<line id="compareCrosshair" x1="0" y1="${pad.top}" x2="0" y2="${pad.top + plotH}" stroke="var(--text-muted)" stroke-width="1.2" stroke-dasharray="3 3" />`,
  );
  scenariosWithResults.forEach((item, i) => {
    parts.push(
      `<circle id="compareDot-${i}" r="5" fill="${item.scenario.color}" stroke="var(--bg-surface)" stroke-width="2" />`,
    );
  });
  parts.push(`</g>`);

  parts.push(
    `<rect id="compareOverlay" x="${pad.left}" y="${pad.top}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor: crosshair" />`,
  );
  parts.push('</svg>');

  container.innerHTML = parts.join('');

  const svg = container.querySelector('svg');
  const overlay = svg.querySelector('#compareOverlay');
  const hoverLayer = svg.querySelector('#compareHoverLayer');
  const crosshair = svg.querySelector('#compareCrosshair');

  function handlePointer(clientX, clientY) {
    const svgRect = svg.getBoundingClientRect();
    const scaleX = W / svgRect.width;
    const svgX = (clientX - svgRect.left) * scaleX;
    const ratio = (svgX - pad.left) / plotW;
    const year = Math.max(0, Math.min(maxYears, Math.round(ratio * maxYears)));

    const x = xScale(year);
    hoverLayer.style.display = 'block';
    crosshair.setAttribute('x1', x.toFixed(1));
    crosshair.setAttribute('x2', x.toFixed(1));

    const rowsHtml = scenariosWithResults
      .map((item, i) => {
        const dot = svg.querySelector(`#compareDot-${i}`);
        const pt = item.result.series[year];
        if (!pt) {
          dot.style.display = 'none';
          return `<div class="tooltip-row">
            <span class="tooltip-key"><span class="legend-dot" style="background:${item.scenario.color}"></span>${escapeHtml(item.scenario.name)}</span>
            <span class="tooltip-val" style="color:var(--text-muted)">已到期</span>
          </div>`;
        }
        dot.style.display = 'block';
        dot.setAttribute('cx', x.toFixed(1));
        dot.setAttribute('cy', yScale(pt[valKey]).toFixed(1));
        return `<div class="tooltip-row">
          <span class="tooltip-key"><span class="legend-dot" style="background:${item.scenario.color}"></span>${escapeHtml(item.scenario.name)}</span>
          <span class="tooltip-val">${escapeHtml(formatCurrency(pt[valKey], currency))}</span>
        </div>`;
      })
      .join('');

    tooltipEl.innerHTML = `
      <div class="tooltip-title">
        <span>第 ${year} 年（${metric === 'real' ? '實質購買力' : '名目資產'}）</span>
        <button type="button" class="tooltip-close" aria-label="關閉數值檢視">✕</button>
      </div>
      ${rowsHtml}
    `;
    tooltipEl.classList.add('visible');

    const stageRect = stageEl.getBoundingClientRect();
    positionTooltip(stageEl, tooltipEl, clientX - stageRect.left, clientY - stageRect.top);
  }

  bindChartInteractions({
    container,
    stageEl,
    overlay,
    hoverLayer,
    tooltipEl,
    onPoint: handlePointer,
  });
}

// Keep unused namespace export reference safe for future custom DOM SVG helpers
export { SVG_NS };
