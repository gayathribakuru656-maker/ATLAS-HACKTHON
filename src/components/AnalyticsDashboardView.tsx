import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Clock,
  IndianRupee,
  Route,
  ScanEye,
  UploadCloud,
} from 'lucide-react';
import {
  ASR_DEPARTMENTS,
  ASR_MANDALS,
  BOTTLENECK_MAP,
  DEPT_MAP,
} from '../constants/district';
import type { TranslationDict } from '../i18n/translations';
import type { EngineeringWork, Language } from '../types/atlas';
import {
  computeDelayDays,
  computeDoliGapMetrics,
  formatCroresOrLakhs,
  safePct,
} from '../utils/geo';

interface AnalyticsDashboardViewProps {
  works: EngineeringWork[];
  t: TranslationDict;
  lang: Language;
  onInspectWork: (work: EngineeringWork) => void;
  onOpenImport: () => void;
}

export const AnalyticsDashboardView: React.FC<AnalyticsDashboardViewProps> = ({
  works,
  t,
  lang,
  onInspectWork,
  onOpenImport,
}) => {
  const deptChartRef = useRef<HTMLDivElement>(null);
  const doliChartRef = useRef<HTMLDivElement>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; html: string } | null>(null);

  const kpis = useMemo(() => {
    const total = works.length;
    const sanctioned = works.reduce((acc, w) => acc + w.sanctionedCostLakhs, 0);
    const exp = works.reduce((acc, w) => acc + w.expenditureLakhs, 0);
    const avgPhy = total > 0 ? works.reduce((acc, w) => acc + w.physicalPct, 0) / total : 0;
    const avgFin = safePct(exp, sanctioned);
    const delayed = works.filter(
      (w) => w.status === 'Delayed / Bottleneck' || computeDelayDays(w) > 0
    ).length;
    const doli = works.filter((w) => w.layerType === 'doli_habitation').length;
    const aiStalled = works.filter((w) => w.aiReport?.isAnomalyStalled).length;
    return { total, sanctioned, exp, avgPhy, avgFin, delayed, doli, aiStalled };
  }, [works]);

  const deptStats = useMemo(() => {
    return ASR_DEPARTMENTS.map((d) => {
      const subset = works.filter((w) => w.department === d.id);
      const sanctioned = subset.reduce((s, w) => s + w.sanctionedCostLakhs, 0);
      const exp = subset.reduce((s, w) => s + w.expenditureLakhs, 0);
      const physicalPct =
        subset.length > 0
          ? Number((subset.reduce((s, w) => s + w.physicalPct, 0) / subset.length).toFixed(1))
          : 0;
      const financialPct = safePct(exp, sanctioned);
      return {
        dept: d.id,
        label: lang === 'te' ? d.nameTe.split(' ')[0] : d.shortEn,
        fullLabel: lang === 'te' ? d.nameTe : d.nameEn,
        count: subset.length,
        physicalPct,
        financialPct,
        sanctioned,
        exp,
      };
    });
  }, [works, lang]);

  const mandalDoliStats = useMemo(() => {
    return ASR_MANDALS.map((m) => {
      const subset = works.filter(
        (w) => w.mandal === m.id && w.layerType === 'doli_habitation'
      );
      let covered5km = 0;
      let gapOutside5km = 0;
      subset.forEach((h) => {
        const g = computeDoliGapMetrics(h, works);
        if (g.isWithin5kmRoad) covered5km++;
        else gapOutside5km++;
      });
      return {
        mandal: m.id,
        label: lang === 'te' ? m.nameTe : m.nameEn,
        covered5km,
        gapOutside5km,
        total: subset.length,
      };
    }).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label));
  }, [works, lang]);

  const escalations = useMemo(() => {
    return works
      .map((w) => ({
        work: w,
        delayDays: computeDelayDays(w),
        isAiStalled: Boolean(w.aiReport?.isAnomalyStalled),
        hasBottlenecks: w.bottlenecks.length > 0,
      }))
      .filter(
        (r) =>
          r.delayDays > 0 ||
          r.isAiStalled ||
          r.work.status === 'Delayed / Bottleneck' ||
          r.hasBottlenecks
      )
      .sort((a, b) => {
        const scoreA = (a.isAiStalled ? 1000 : 0) + a.delayDays + a.work.bottlenecks.length * 20;
        const scoreB = (b.isAiStalled ? 1000 : 0) + b.delayDays + b.work.bottlenecks.length * 20;
        return scoreB - scoreA;
      });
  }, [works]);

  // Chart 1: D3 Grouped Bar — Department Physical vs Financial Progress
  useEffect(() => {
    const container = deptChartRef.current;
    if (!container || works.length === 0) return;

    const render = () => {
      d3.select(container).selectAll('*').remove();
      const width = container.clientWidth || 520;
      const height = 290;
      const margin = { top: 24, right: 20, bottom: 52, left: 46 };
      const innerW = Math.max(120, width - margin.left - margin.right);
      const innerH = height - margin.top - margin.bottom;

      const svg = d3
        .select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', height);

      const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

      const x0 = d3
        .scaleBand()
        .domain(deptStats.map((d) => d.label))
        .rangeRound([0, innerW])
        .paddingInner(0.24);

      const x1 = d3
        .scaleBand()
        .domain(['physicalPct', 'financialPct'])
        .rangeRound([0, x0.bandwidth()])
        .padding(0.1);

      const y = d3.scaleLinear().domain([0, 100]).nice().rangeRound([innerH, 0]);

      // Horizontal gridlines
      g.append('g')
        .call(d3.axisLeft(y).ticks(5).tickSize(-innerW).tickFormat(() => ''))
        .selectAll('line')
        .attr('stroke', '#e2e8f0')
        .attr('stroke-dasharray', '3,3');
      g.select('.domain').remove();

      const colorMap: Record<string, string> = {
        physicalPct: '#047857',
        financialPct: '#f59e0b',
      };

      const groups = g
        .selectAll('g.dept-group')
        .data(deptStats)
        .join('g')
        .attr('class', 'dept-group')
        .attr('transform', (d) => `translate(${x0(d.label) ?? 0},0)`);

      groups
        .selectAll('rect')
        .data((d) => [
          { key: 'physicalPct', label: t.physicalSeries, value: d.physicalPct, parent: d },
          { key: 'financialPct', label: t.financialSeries, value: d.financialPct, parent: d },
        ])
        .join('rect')
        .attr('x', (d) => x1(d.key) ?? 0)
        .attr('y', (d) => y(d.value))
        .attr('width', x1.bandwidth())
        .attr('height', (d) => Math.max(0, innerH - y(d.value)))
        .attr('rx', 4)
        .attr('fill', (d) => colorMap[d.key])
        .style('cursor', 'pointer')
        .on('mousemove', (event, d) => {
          setTooltip({
            x: event.clientX + 12,
            y: event.clientY - 12,
            html: `<div style="font-weight:800;color:#fde68a;">${d.parent.fullLabel}</div>
              <div>${d.label}: <strong>${d.value}%</strong></div>
              <div>Works: <strong>${d.parent.count}</strong> · Sanctioned: <strong>${formatCroresOrLakhs(d.parent.sanctioned)}</strong></div>`,
          });
        })
        .on('mouseleave', () => setTooltip(null));

      // Value labels
      groups
        .selectAll('text.val')
        .data((d) => [
          { key: 'physicalPct', value: d.physicalPct },
          { key: 'financialPct', value: d.financialPct },
        ])
        .join('text')
        .attr('class', 'val')
        .attr('x', (d) => (x1(d.key) ?? 0) + x1.bandwidth() / 2)
        .attr('y', (d) => y(d.value) - 4)
        .attr('text-anchor', 'middle')
        .attr('font-size', 9)
        .attr('font-weight', 700)
        .attr('fill', '#334155')
        .text((d) => (d.value > 0 ? `${Math.round(d.value)}%` : ''));

      // Axes
      g.append('g')
        .attr('transform', `translate(0,${innerH})`)
        .call(d3.axisBottom(x0))
        .selectAll('text')
        .attr('font-size', 10.5)
        .attr('font-weight', 600)
        .attr('fill', '#334155');

      g.append('g')
        .call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${v}%`))
        .selectAll('text')
        .attr('font-size', 10)
        .attr('fill', '#64748b');

      // Legend
      const legend = svg.append('g').attr('transform', `translate(${margin.left}, 8)`);
      [
        { label: t.physicalSeries, color: '#047857', x: 0 },
        { label: t.financialSeries, color: '#f59e0b', x: 115 },
      ].forEach((item) => {
        legend.append('rect').attr('x', item.x).attr('y', 0).attr('width', 10).attr('height', 10).attr('rx', 2).attr('fill', item.color);
        legend
          .append('text')
          .attr('x', item.x + 15)
          .attr('y', 9)
          .attr('font-size', 10.5)
          .attr('font-weight', 700)
          .attr('fill', '#334155')
          .text(item.label);
      });
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(container);
    return () => ro.disconnect();
  }, [deptStats, works.length, t.physicalSeries, t.financialSeries]);

  // Chart 2: D3 Horizontal Stacked Bar — Mandal-Wise Doli Saturation
  useEffect(() => {
    const container = doliChartRef.current;
    if (!container || works.length === 0) return;

    const render = () => {
      d3.select(container).selectAll('*').remove();
      const width = container.clientWidth || 520;
      const height = 310;
      const margin = { top: 26, right: 26, bottom: 30, left: 108 };
      const innerW = Math.max(100, width - margin.left - margin.right);
      const innerH = height - margin.top - margin.bottom;

      const svg = d3
        .select(container)
        .append('svg')
        .attr('width', width)
        .attr('height', height);

      const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

      const maxTotal = Math.max(1, d3.max(mandalDoliStats, (d) => d.total) ?? 1);
      const y = d3
        .scaleBand()
        .domain(mandalDoliStats.map((d) => d.label))
        .range([0, innerH])
        .padding(0.24);

      const x = d3.scaleLinear().domain([0, maxTotal]).nice().range([0, innerW]);

      g.append('g')
        .attr('transform', `translate(0,${innerH})`)
        .call(d3.axisBottom(x).ticks(Math.min(6, maxTotal)).tickFormat(d3.format('d')))
        .selectAll('text')
        .attr('font-size', 10)
        .attr('fill', '#64748b');

      g.append('g')
        .call(d3.axisLeft(y).tickSize(0))
        .selectAll('text')
        .attr('font-size', 10)
        .attr('font-weight', 600)
        .attr('fill', '#334155');
      g.select('.domain').remove();

      const rows = g.selectAll('g.m-row').data(mandalDoliStats).join('g').attr('class', 'm-row');

      // Background subtle track
      rows
        .append('rect')
        .attr('x', 0)
        .attr('y', (d) => y(d.label) ?? 0)
        .attr('width', innerW)
        .attr('height', y.bandwidth())
        .attr('rx', 4)
        .attr('fill', '#f1f5f9');

      // <= 5km covered
      rows
        .append('rect')
        .attr('x', 0)
        .attr('y', (d) => y(d.label) ?? 0)
        .attr('width', (d) => x(d.covered5km))
        .attr('height', y.bandwidth())
        .attr('rx', 3)
        .attr('fill', '#f59e0b')
        .on('mousemove', (event, d) => {
          setTooltip({
            x: event.clientX + 12,
            y: event.clientY - 12,
            html: `<div style="font-weight:800;color:#fde68a;">${d.label}</div>
              <div>${t.covered5km}: <strong>${d.covered5km}</strong></div>
              <div>${t.unconnectedGap}: <strong>${d.gapOutside5km}</strong></div>`,
          });
        })
        .on('mouseleave', () => setTooltip(null));

      // > 5km Doli gap
      rows
        .append('rect')
        .attr('x', (d) => x(d.covered5km))
        .attr('y', (d) => y(d.label) ?? 0)
        .attr('width', (d) => x(d.gapOutside5km))
        .attr('height', y.bandwidth())
        .attr('rx', 3)
        .attr('fill', '#dc2626')
        .on('mousemove', (event, d) => {
          setTooltip({
            x: event.clientX + 12,
            y: event.clientY - 12,
            html: `<div style="font-weight:800;color:#fde68a;">${d.label}</div>
              <div>${t.unconnectedGap}: <strong>${d.gapOutside5km}</strong></div>
              <div>${t.covered5km}: <strong>${d.covered5km}</strong></div>`,
          });
        })
        .on('mouseleave', () => setTooltip(null));

      // Count label
      rows
        .append('text')
        .attr('x', (d) => x(d.total) + 6)
        .attr('y', (d) => (y(d.label) ?? 0) + y.bandwidth() / 2 + 3.5)
        .attr('font-size', 9.5)
        .attr('font-weight', 700)
        .attr('fill', '#475569')
        .text((d) => (d.total > 0 ? String(d.total) : '0'));

      // Legend
      const legend = svg.append('g').attr('transform', `translate(${margin.left}, 8)`);
      [
        { label: t.covered5km, color: '#f59e0b', x: 0 },
        { label: t.unconnectedGap, color: '#dc2626', x: 118 },
      ].forEach((item) => {
        legend.append('rect').attr('x', item.x).attr('y', 0).attr('width', 10).attr('height', 10).attr('rx', 2).attr('fill', item.color);
        legend
          .append('text')
          .attr('x', item.x + 15)
          .attr('y', 9)
          .attr('font-size', 10)
          .attr('font-weight', 700)
          .attr('fill', '#334155')
          .text(item.label);
      });
    };

    render();
    const ro = new ResizeObserver(render);
    ro.observe(container);
    return () => ro.disconnect();
  }, [mandalDoliStats, works.length, t.covered5km, t.unconnectedGap]);

  if (works.length === 0) {
    return (
      <div className="mx-auto max-w-4xl p-6">
        <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-12 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-950 text-amber-400">
            <BarChart3 className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-extrabold text-emerald-950">{t.emptyDashTitle}</h2>
          <p className="mx-auto mt-1.5 max-w-lg text-xs text-slate-600">{t.emptyDashDesc}</p>
          <button
            onClick={onOpenImport}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-950 px-5 py-2.5 text-xs font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
          >
            <UploadCloud className="h-4 w-4" />
            <span>{t.importDataset}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-extrabold text-emerald-950 sm:text-xl">{t.dashTitle}</h2>
        <p className="text-xs text-slate-600">{t.dashSubtitle}</p>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-4 xl:grid-cols-8">
        {[
          { label: t.kpiTotalWorks, value: String(kpis.total), icon: <BarChart3 className="h-4 w-4 text-emerald-700" />, accent: 'border-emerald-200' },
          { label: t.kpiSanctioned, value: formatCroresOrLakhs(kpis.sanctioned), icon: <IndianRupee className="h-4 w-4 text-amber-600" />, accent: 'border-amber-200' },
          { label: t.kpiExpenditure, value: formatCroresOrLakhs(kpis.exp), icon: <IndianRupee className="h-4 w-4 text-emerald-700" />, accent: 'border-emerald-200' },
          { label: t.kpiAvgPhysical, value: `${kpis.avgPhy.toFixed(1)}%`, icon: <Activity className="h-4 w-4 text-emerald-700" />, accent: 'border-emerald-200' },
          { label: t.kpiAvgFinancial, value: `${kpis.avgFin.toFixed(1)}%`, icon: <Activity className="h-4 w-4 text-amber-600" />, accent: 'border-amber-200' },
          { label: t.kpiDelayed, value: String(kpis.delayed), icon: <Clock className="h-4 w-4 text-red-600" />, accent: 'border-red-200' },
          { label: t.kpiDoli, value: String(kpis.doli), icon: <Route className="h-4 w-4 text-red-600" />, accent: 'border-red-200' },
          { label: t.kpiAiStalled, value: String(kpis.aiStalled), icon: <AlertOctagon className="h-4 w-4 text-red-700" />, accent: 'border-red-300' },
        ].map((card) => (
          <div key={card.label} className={`atlas-card rounded-xl border ${card.accent} p-3`}>
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 line-clamp-1">
                {card.label}
              </span>
              {card.icon}
            </div>
            <div className="mt-1.5 font-mono text-lg font-extrabold text-emerald-950">
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* D3 Charts Row */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="atlas-card rounded-2xl p-4">
          <h3 className="text-sm font-extrabold text-emerald-950">{t.chartDeptTitle}</h3>
          <p className="text-[11px] text-slate-500">{t.chartDeptSub}</p>
          <div ref={deptChartRef} className="mt-3 w-full" />
        </div>

        <div className="atlas-card rounded-2xl p-4">
          <h3 className="text-sm font-extrabold text-emerald-950">{t.chartMandalDoliTitle}</h3>
          <p className="text-[11px] text-slate-500">{t.chartMandalDoliSub}</p>
          <div ref={doliChartRef} className="mt-3 w-full" />
        </div>
      </div>

      {/* Escalation Matrix */}
      <div className="atlas-card rounded-2xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-emerald-950">
              <AlertTriangle className="h-4 w-4 text-red-600" />
              {t.chartEscalationTitle}
            </h3>
            <p className="text-[11px] text-slate-500">{t.chartEscalationSub}</p>
          </div>
          <span className="rounded-full bg-red-100 px-2.5 py-0.5 font-mono text-xs font-bold text-red-800">
            {escalations.length}
          </span>
        </div>

        {escalations.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">{t.noEscalations}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">{t.colWork}</th>
                  <th className="px-3 py-2">{t.mandalLabel}</th>
                  <th className="px-3 py-2">{t.deptLabel}</th>
                  <th className="px-3 py-2">{t.physicalProgress}</th>
                  <th className="px-3 py-2">{t.colReason}</th>
                  <th className="px-3 py-2 text-right">{t.colAction}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {escalations.slice(0, 25).map(({ work, delayDays, isAiStalled }) => (
                  <tr key={work.id} className="hover:bg-red-50/40">
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-[10px] font-bold text-emerald-900">{work.id}</div>
                      <div className="font-semibold text-slate-900 line-clamp-1">{work.name}</div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{work.mandal}</td>
                    <td className="px-3 py-2.5 text-slate-700">{DEPT_MAP[work.department]?.shortEn ?? work.department}</td>
                    <td className="px-3 py-2.5 font-mono font-bold text-slate-800">{work.physicalPct}%</td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {isAiStalled && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            <ScanEye className="h-3 w-3" />
                            AI &lt; 3%
                          </span>
                        )}
                        {delayDays > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-900">
                            +{delayDays}d
                          </span>
                        )}
                        {work.bottlenecks.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-semibold text-red-800"
                          >
                            {lang === 'te' ? BOTTLENECK_MAP[tag]?.labelTe : tag}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      <button
                        onClick={() => onInspectWork(work)}
                        className="rounded-lg bg-emerald-950 px-3 py-1 text-[11px] font-bold text-amber-300 hover:bg-emerald-900 cursor-pointer"
                      >
                        {t.inspectAction}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Floating D3 tooltip */}
      {tooltip && (
        <div
          className="d3-tooltip rounded-xl border border-amber-400/50 bg-emerald-950/95 px-3 py-2 text-[11px] text-white shadow-xl"
          style={{ left: tooltip.x, top: tooltip.y }}
          dangerouslySetInnerHTML={{ __html: tooltip.html }}
        />
      )}
    </div>
  );
};
