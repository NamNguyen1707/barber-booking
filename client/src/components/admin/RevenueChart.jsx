import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fmtDate, fmtMoney } from '../../utils/format';

const WD_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const WD_FULL = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];

const NICE_STEPS = [
  5e4, 1e5, 2e5, 2.5e5, 5e5,
  1e6, 2e6, 2.5e6, 5e6, 10e6, 20e6, 50e6, 100e6, 200e6,
];

function dowOf(dateStr) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function dmOf(dateStr) {
  return `${String(dateStr).slice(8, 10)}/${String(dateStr).slice(5, 7)}`;
}

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function formatCompactMoney(v) {
  const num = Number(v) || 0;
  if (num === 0) return '0';
  if (num < 1e6) return `${Math.round(num / 1000)}k`;
  return `${(num / 1e6).toFixed(1).replace('.', ',')}tr`;
}

function niceScale(maxVal) {
  let step = NICE_STEPS[NICE_STEPS.length - 1];
  for (let i = 0; i < NICE_STEPS.length; i += 1) {
    if ((maxVal * 1.06) / NICE_STEPS[i] <= 5) {
      step = NICE_STEPS[i];
      break;
    }
  }
  return {
    step,
    top: Math.max(step, Math.ceil((maxVal * 1.06) / step) * step),
  };
}

function tickLabel(v, step) {
  if (v === 0) return '0';
  if (v < 1e6) return `${Math.round(v / 1000)}k`;
  const m = v / 1e6;
  const text =
    step >= 1e6 && Math.abs(m - Math.round(m)) < 1e-9
      ? String(Math.round(m))
      : String(m).replace('.', ',');
  return `${text}tr`;
}

export default function RevenueChart({ days, from, to, loading }) {
  const chartRef = useRef(null);
  const svgRef = useRef(null);
  const tipRef = useRef(null);

  const [chartWidth, setChartWidth] = useState(820);
  const [hoverIdx, setHoverIdx] = useState(null);

  const summary = useMemo(() => {
    const n = days.length;
    if (!n) {
      return {
        n: 0,
        mode: 'bar',
        maxRev: 0,
        maxIdx: 0,
        totalRev: 0,
        totalKept: 0,
        avgRev: 0,
        allZero: true,
      };
    }
    let maxRev = 0;
    let maxIdx = 0;
    let totalRev = 0;
    let totalKept = 0;
    for (let i = 0; i < n; i += 1) {
      const rev = Number(days[i].rev) || 0;
      const kept = Number(days[i].keptDeposit) || 0;
      totalRev += rev;
      totalKept += kept;
      if (rev > maxRev) {
        maxRev = rev;
        maxIdx = i;
      }
    }
    const mode = n <= 10 ? 'bar' : 'line';
    const avgRev = Math.round(totalRev / n / 500) * 500;
    return {
      n,
      mode,
      maxRev,
      maxIdx,
      totalRev,
      totalKept,
      avgRev,
      allZero: maxRev === 0 && totalKept === 0,
    };
  }, [days]);

  const hasChart = summary.n > 0 && !summary.allZero;

  useEffect(() => {
    if (!hasChart) return undefined;
    const el = chartRef.current;
    if (!el) return undefined;

    const measure = () => {
      const next = Math.max(300, Math.floor(el.clientWidth - 16));
      setChartWidth((prev) => (Math.abs(prev - next) >= 2 ? next : prev));
    };

    measure();

    let rafId = 0;
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(measure);
      });
      observer.observe(el);
      return () => {
        cancelAnimationFrame(rafId);
        observer.disconnect();
      };
    }

    const onResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(measure);
    };
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, [hasChart]);

  const geo = useMemo(() => {
    const { n, mode, maxRev } = summary;
    if (!n) return null;
    const W = chartWidth;
    const H = mode === 'bar' ? 360 : 340;
    const m = { l: 60, r: 22, t: 36, b: mode === 'bar' ? 54 : 40 };
    const pw = W - m.l - m.r;
    const ph = H - m.t - m.b;
    const sc = niceScale(maxRev || 1e6);
    const yFn = (v) => m.t + (1 - v / sc.top) * ph;
    const band = pw / n;
    const x0 = m.l + 10;
    const xs = n > 1 ? (pw - 20) / (n - 1) : 0;
    const xFn = (i) => (mode === 'bar' ? m.l + band * (i + 0.5) : x0 + xs * i);
    const ticks = [];
    for (let v = 0; v <= sc.top + 1; v += sc.step) {
      ticks.push(v);
    }

    return {
      n,
      mode,
      W,
      H,
      m,
      pw,
      ph,
      sc,
      band,
      x0,
      xs,
      X: xFn,
      y: yFn,
      ticks,
    };
  }, [summary, chartWidth]);

  const safeHoverIdx =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < days.length
      ? hoverIdx
      : null;

  // Định vị tooltip trước khi paint sau khi tính được kích thước thực tế, tránh nháy/tràn thẻ
  useLayoutEffect(() => {
    const tipEl = tipRef.current;
    const boxEl = chartRef.current;
    if (safeHoverIdx === null || !tipEl || !boxEl || !geo) return;

    const d = days[safeHoverIdx];
    const cx = geo.X(safeHoverIdx);
    const cy = geo.y(Number(d.rev) || 0);
    const tw = tipEl.offsetWidth || 220;
    const th = tipEl.offsetHeight || 96;
    const cw = boxEl.clientWidth;

    const px = cx + 8 + 14;
    const rawLeft = cx > geo.W * 0.55 ? px - tw - 28 : px;
    const left = clamp(rawLeft, 4, Math.max(4, cw - tw - 4));
    const top = clamp(cy - th / 2 + 8, 8, Math.max(8, geo.H - th - 8));

    tipEl.style.left = `${left}px`;
    tipEl.style.top = `${top}px`;
  }, [safeHoverIdx, days, geo]);

  const idxFromPointer = useCallback(
    (e) => {
      if (!svgRef.current || !geo) return null;
      const r = svgRef.current.getBoundingClientRect();
      if (!r.width) return null;
      const px = (e.clientX - r.left) * (geo.W / r.width);
      const rawIdx =
        geo.mode === 'bar'
          ? Math.floor((px - geo.m.l) / geo.band)
          : geo.xs > 0
            ? Math.round((px - geo.x0) / geo.xs)
            : 0;
      return clamp(rawIdx, 0, geo.n - 1);
    },
    [geo]
  );

  const handlePointer = (e) => {
    const nextIdx = idxFromPointer(e);
    if (nextIdx !== null) setHoverIdx(nextIdx);
  };

  const handleKeyDown = (e) => {
    if (!geo || geo.n === 0) return;
    let next = safeHoverIdx === null ? geo.n - 1 : safeHoverIdx;
    if (e.key === 'ArrowRight') next = Math.min(geo.n - 1, next + 1);
    else if (e.key === 'ArrowLeft') next = Math.max(0, next - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = geo.n - 1;
    else if (e.key === 'Escape') {
      setHoverIdx(null);
      return;
    } else {
      return;
    }
    e.preventDefault();
    setHoverIdx(next);
  };

  const modeTitle =
    summary.n > 0
      ? `${summary.mode === 'bar' ? 'Biểu đồ cột' : 'Biểu đồ đường'}, ${summary.n} ngày`
      : '';

  const hoveredDay = safeHoverIdx !== null ? days[safeHoverIdx] : null;
  const liveMessage = hoveredDay
    ? `${WD_FULL[dowOf(hoveredDay.date)]} ${fmtDate(hoveredDay.date)}: doanh thu ${fmtMoney(hoveredDay.rev)}, ${hoveredDay.invoiceCount} hóa đơn${hoveredDay.keptDeposit > 0 ? `, tiền cọc bị giữ ${fmtMoney(hoveredDay.keptDeposit)}` : ''}`
    : '';

  const xMarks = useMemo(() => {
    if (!geo || geo.mode !== 'line') return [];
    const n = geo.n;
    const step = Math.max(5, Math.ceil(n / 8));
    const marks = [];
    for (let i = 0; i < n; i += step) {
      marks.push(i);
    }
    const lastMark = marks[marks.length - 1] ?? 0;
    if (n - 1 - lastMark >= Math.max(2, Math.floor(step * 0.5))) {
      marks.push(n - 1);
    }
    return marks;
  }, [geo]);

  return (
    <section className="ov-card" aria-labelledby="ov-h-rev">
      <div className="ov-card-h">
        <div>
          <h2 className="ov-h3" id="ov-h-rev">
            Doanh thu theo ngày
          </h2>
          <p className="ov-small">
            {fmtDate(from)} đến {fmtDate(to)}
          </p>
        </div>
        <span className="ov-small">{modeTitle}</span>
      </div>

      {summary.n === 0 ? (
        <div className="ov-chart-empty">
          {loading ? 'Đang tải biểu đồ doanh thu...' : 'Không có dữ liệu trong khoảng thời gian đã chọn.'}
        </div>
      ) : summary.allZero ? (
        <div className="ov-chart-empty">
          Chưa phát sinh doanh thu hóa đơn hay tiền cọc bị giữ từ {fmtDate(from)} đến{' '}
          {fmtDate(to)}.
        </div>
      ) : (
        <div className="ov-chart" ref={chartRef}>
          {geo && (
            <svg
              ref={svgRef}
              viewBox={`0 0 ${geo.W} ${geo.H}`}
              width={geo.W}
              height={geo.H}
              tabIndex={0}
              role="group"
              aria-label="Biểu đồ doanh thu theo ngày. Dùng phím mũi tên trái phải để xem từng ngày."
              onPointerMove={handlePointer}
              onPointerDown={handlePointer}
              onPointerLeave={() => setHoverIdx(null)}
              onBlur={() => setHoverIdx(null)}
              onFocus={() => {
                if (safeHoverIdx === null && geo.n > 0) setHoverIdx(geo.n - 1);
              }}
              onKeyDown={handleKeyDown}
            >
              <defs>
                <linearGradient id="ovRevAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#C9A52B" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="#F7EFD4" stopOpacity="0" />
                </linearGradient>
              </defs>

              {geo.ticks.map((v) => {
                const yPos = geo.y(v);
                return (
                  <g key={v}>
                    <line
                      className={v === 0 ? 'axis' : 'grid'}
                      x1={geo.m.l}
                      x2={geo.W - geo.m.r}
                      y1={yPos}
                      y2={yPos}
                    />
                    <text
                      className="tick"
                      x={geo.m.l - 10}
                      y={yPos + 4}
                      textAnchor="end"
                    >
                      {tickLabel(v, geo.sc.step)}
                    </text>
                  </g>
                );
              })}

              {geo.mode === 'bar' ? (
                <>
                  {safeHoverIdx !== null && (
                    <rect
                      x={geo.X(safeHoverIdx) - geo.band / 2}
                      y={geo.m.t}
                      width={geo.band}
                      height={geo.ph}
                      fill="#C9A52B"
                      opacity="0.14"
                    />
                  )}
                  {days.map((d, i) => {
                    const bw = Math.min(64, geo.band * 0.58);
                    const cx = geo.X(i);
                    const top = geo.y(Number(d.rev) || 0);
                    const isTop = i === summary.maxIdx && summary.maxRev > 0;
                    const isHov = i === safeHoverIdx;
                    return (
                      <g key={d.date}>
                        <rect
                          className={`bar${isTop ? ' top' : ''}${isHov ? ' hov' : ''}`}
                          x={cx - bw / 2}
                          y={top}
                          width={bw}
                          height={Math.max(0, geo.y(0) - top)}
                        />
                        <text className="vlab" x={cx} y={top - 8} textAnchor="middle">
                          {formatCompactMoney(d.rev)}
                        </text>
                        <text
                          className="xl"
                          x={cx}
                          y={geo.H - geo.m.b + 20}
                          textAnchor="middle"
                        >
                          {dmOf(d.date)}
                        </text>
                        <text
                          className="xl-s"
                          x={cx}
                          y={geo.H - geo.m.b + 36}
                          textAnchor="middle"
                        >
                          {WD_SHORT[dowOf(d.date)]}
                        </text>
                      </g>
                    );
                  })}
                </>
              ) : (
                <>
                  {(() => {
                    const pts = days.map(
                      (d, i) =>
                        `${geo.X(i).toFixed(1)},${geo.y(Number(d.rev) || 0).toFixed(1)}`
                    );
                    const linePath = `M${pts.join('L')}`;
                    const areaPath = `${linePath}L${geo.X(geo.n - 1).toFixed(1)},${geo.y(0)}L${geo.X(0).toFixed(1)},${geo.y(0)}Z`;

                    const mx = geo.X(summary.maxIdx);
                    const my = geo.y(summary.maxRev);
                    let anc = 'middle';
                    let lx = mx;
                    if (mx - 26 < geo.m.l) {
                      anc = 'start';
                      lx = mx - 6;
                    } else if (mx + 26 > geo.W - geo.m.r) {
                      anc = 'end';
                      lx = mx + 6;
                    }

                    return (
                      <>
                        <path d={areaPath} fill="url(#ovRevAreaGrad)" />
                        <path
                          d={linePath}
                          fill="none"
                          stroke="#7B5A0E"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />

                        {xMarks.map((idx) => {
                          const cx = geo.X(idx);
                          return (
                            <g key={days[idx].date}>
                              <line
                                className="axis"
                                x1={cx}
                                x2={cx}
                                y1={geo.y(0)}
                                y2={geo.y(0) + 5}
                              />
                              <text
                                className="xl"
                                x={cx}
                                y={geo.H - geo.m.b + 22}
                                textAnchor="middle"
                              >
                                {dmOf(days[idx].date)}
                              </text>
                            </g>
                          );
                        })}

                        {summary.maxRev > 0 && (
                          <g>
                            <circle
                              cx={mx}
                              cy={my}
                              r="5"
                              fill="#7B5A0E"
                              stroke="#FFFFFF"
                              strokeWidth="2"
                            />
                            <text
                              className="vlab"
                              x={lx}
                              y={my - 12}
                              textAnchor={anc}
                            >
                              {formatCompactMoney(summary.maxRev)}
                            </text>
                          </g>
                        )}

                        {safeHoverIdx !== null && hoveredDay && (
                          <g>
                            <line
                              x1={geo.X(safeHoverIdx)}
                              x2={geo.X(safeHoverIdx)}
                              y1={geo.m.t}
                              y2={geo.y(0)}
                              stroke="#7B5A0E"
                              strokeWidth="1"
                              strokeDasharray="4 4"
                            />
                            <circle
                              cx={geo.X(safeHoverIdx)}
                              cy={geo.y(Number(hoveredDay.rev) || 0)}
                              r="6"
                              fill="#7B5A0E"
                              stroke="#FFFFFF"
                              strokeWidth="2.5"
                            />
                          </g>
                        )}
                      </>
                    );
                  })()}
                </>
              )}
            </svg>
          )}

          <div className="ov-tip" ref={tipRef} hidden={hoveredDay === null}>
            {hoveredDay && (
              <>
                <span className="d">
                  {WD_FULL[dowOf(hoveredDay.date)]}, {fmtDate(hoveredDay.date)}
                </span>
                <div className="r">
                  <span>Doanh thu hóa đơn</span>
                  <b>{fmtMoney(hoveredDay.rev)}</b>
                </div>
                <div className="r">
                  <span>Số hóa đơn</span>
                  <b>{hoveredDay.invoiceCount}</b>
                </div>
                {hoveredDay.keptDeposit > 0 && (
                  <div className="r k">
                    <span>Tiền cọc bị giữ</span>
                    <b>{fmtMoney(hoveredDay.keptDeposit)}</b>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {summary.n > 0 && (
        <div className="ov-chart-meta">
          <span>
            Tổng: <b>{fmtMoney(summary.totalRev)}</b>
          </span>
          <span>
            Trung bình: <b>{fmtMoney(summary.avgRev)}</b> mỗi ngày
          </span>
          <span>
            Cao nhất: <b>{fmtMoney(summary.maxRev)}</b> (
            {fmtDate(days[summary.maxIdx]?.date)})
          </span>
        </div>
      )}

      <div className="ov-sr" aria-live="polite">
        {liveMessage}
      </div>
    </section>
  );
}
