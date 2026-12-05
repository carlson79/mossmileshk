const app = document.querySelector("#app");
const state = { data: null, selectedDate: "", filter: "ALL", query: "" };

const escapeHtml = (value) => String(value ?? "").replace(/[&<>'"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[character]);
const percent = (value) => `${((Number(value) || 0) * 100).toFixed(2)}%`;
const money = (value) => new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 0 }).format(Number(value) || 0);
const axisMoney = (value) => `¥${((Number(value) || 0) / 10000).toFixed(1)}万`;
const badge = (value) => `<span class="badge ${escapeHtml(String(value || "UNAVAILABLE").toLowerCase().replaceAll("_", "-"))}">${escapeHtml(value || "UNAVAILABLE")}</span>`;

function currentResult() {
  return state.data.daily_results.find((result) => result.published_date === state.selectedDate) || state.data.daily_results[0];
}

function visibleItems(result) {
  const query = state.query.trim().toUpperCase();
  return result.items.filter((item) => (state.filter === "ALL" || item.action === state.filter) && (!query || item.symbol.toUpperCase().includes(query) || String(item.industry || "").toUpperCase().includes(query)));
}

function lineChart(nav) {
  if (!nav.length) return '<p class="chart-empty">尚无纸面净值数据</p>';
  const width = 360;
  const height = 230;
  const margin = { top: 16, right: 14, bottom: 42, left: 70 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const values = nav.map((point) => Number(point.total_equity) || 0);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = Math.max((rawMax - rawMin) * 0.18, Math.max(rawMax, 1) * 0.002);
  const domainMin = Math.floor((rawMin - padding) / 1000) * 1000;
  const domainMax = Math.ceil((rawMax + padding) / 1000) * 1000;
  const range = Math.max(domainMax - domainMin, 1);
  const x = (index) => margin.left + (index / Math.max(nav.length - 1, 1)) * plotWidth;
  const y = (value) => margin.top + plotHeight - ((Number(value) - domainMin) / range) * plotHeight;
  const ticks = Array.from({ length: 4 }, (_, index) => domainMax - (range * index) / 3);
  const grid = ticks.map((tick) => `<g><line class="chart-grid" x1="${margin.left}" x2="${width - margin.right}" y1="${y(tick)}" y2="${y(tick)}"/><text class="chart-axis" x="${margin.left - 8}" y="${y(tick) + 4}" text-anchor="end">${axisMoney(tick)}</text></g>`).join("");
  const xLabels = nav.map((point, index) => `<g><line class="chart-tick" x1="${x(index)}" x2="${x(index)}" y1="${height - margin.bottom}" y2="${height - margin.bottom + 5}"/><text class="chart-axis" x="${x(index)}" y="${height - 14}" text-anchor="middle">${escapeHtml(String(point.nav_date).slice(5))}</text></g>`).join("");
  const path = nav.map((point, index) => `${index ? "L" : "M"}${x(index).toFixed(2)},${y(point.total_equity).toFixed(2)}`).join(" ");
  const dots = nav.map((point, index) => `<circle class="chart-dot" cx="${x(index)}" cy="${y(point.total_equity)}" r="4"><title>${escapeHtml(point.nav_date)}：¥${money(point.total_equity)}</title></circle>`).join("");
  return `<svg class="line-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="纸面账户净值走势，横轴为日期，纵轴为净值">
    ${grid}<line class="chart-axis-line" x1="${margin.left}" x2="${margin.left}" y1="${margin.top}" y2="${height - margin.bottom}"/><line class="chart-axis-line" x1="${margin.left}" x2="${width - margin.right}" y1="${height - margin.bottom}" y2="${height - margin.bottom}"/>
    <path class="chart-line" d="${path}"/>${dots}${xLabels}<text class="chart-axis-title" x="${margin.left}" y="11">净值（CNY）</text><text class="chart-axis-title" x="${width - margin.right}" y="${height - 2}" text-anchor="end">日期</text>
  </svg>`;
}

function render() {
  if (!state.data || !state.data.daily_results.length) {
    app.innerHTML = '<main class="shell"><section class="empty-state"><h1>等待日报快照</h1><p>日终流程成功后会自动生成可供看板读取的冻结结果。</p></section></main>';
    return;
  }
  const result = currentResult();
  const nav = state.data.paper.nav || [];
  const latestNav = nav.at(-1);
  const rows = visibleItems(result).map((item) => `<tr>
    <td>${escapeHtml(result.published_date || "—")}</td>
    <td><strong>${escapeHtml(item.symbol)}</strong></td>
    <td>${badge(item.action)}</td>
    <td>${escapeHtml(item.industry || "未分类")}</td>
    <td>${badge(item.risk_summary?.status)}<small>${escapeHtml(item.risk_summary?.summary || "—")}</small></td>
  </tr>`).join("") || '<tr><td colspan="5">该发布日期没有公开组合标的。</td></tr>';
  const chart = lineChart(nav);
  app.innerHTML = `<main class="shell">
    <header class="topbar"><div><p class="eyebrow"><span class="dot"></span>小市值策略 · 公开快照</p><h1>策略收益与推荐</h1><p class="subhead">只公开发布日期、代码、行动、行业和风控摘要；收益曲线为纸面模拟结果。</p></div>
      <div class="top-meta"><label for="report-date">发布日期</label><select id="report-date">${state.data.daily_results.map((item) => `<option value="${escapeHtml(item.published_date)}" ${item.published_date === result.published_date ? "selected" : ""}>${escapeHtml(item.published_date)}</option>`).join("")}</select></div></header>
    <section class="hero" aria-label="研究概览">
      <article class="card primary"><p class="card-label">公开推荐组合</p><div class="big">${result.items.length}<span>只</span></div><p>发布日期 ${escapeHtml(result.published_date || "—")} · 生效日 ${escapeHtml(result.effective_date || "—")}</p><div class="actions"><span class="buy">买入 ${result.items.filter((item) => item.action === "BUY").length}</span><span class="hold">持有 ${result.items.filter((item) => item.action === "HOLD").length}</span><span class="sell">卖出 ${result.items.filter((item) => item.action === "SELL").length}</span></div></article>
      <article class="card"><p class="card-label">策略最新净值</p><div class="metric">¥${money(latestNav?.total_equity)}</div><p class="${Number(latestNav?.daily_return) >= 0 ? "positive" : "negative"}">当日 ${percent(latestNav?.daily_return)} · 累计 ${percent(latestNav?.cumulative_return)}</p><p class="micro">估值日 ${escapeHtml(latestNav?.nav_date || "—")}</p></article>
      <article class="card"><p class="card-label">策略累计收益</p><div class="metric ${Number(latestNav?.cumulative_return) >= 0 ? "positive" : "negative"}">${percent(latestNav?.cumulative_return)}</div><p>峰值回撤 ${percent(latestNav?.drawdown)}</p><p class="micro">基于纸面模拟净值</p></article>
      <article class="card"><p class="card-label">公开字段</p><div class="metric">5 项</div><p>日期 · 代码 · 行动 · 行业 · 风控</p><p class="micro">不含评分、权重、因子和研究原文</p></article>
    </section>
    <section class="layout"><article class="panel"><div class="panel-head"><div><p class="eyebrow">公开组合</p><h2>推荐明细</h2></div><div class="controls"><input id="query" aria-label="搜索代码或行业" value="${escapeHtml(state.query)}" placeholder="搜索代码 / 行业"><div class="filters">${["ALL", "BUY", "HOLD", "SELL"].map((action) => `<button data-filter="${action}" class="${state.filter === action ? "active" : ""}">${action === "ALL" ? "全部" : action}</button>`).join("")}</div></div></div><div class="table-wrap"><table><thead><tr><th>发布日期</th><th>代码</th><th>行动</th><th>行业</th><th>风控摘要</th></tr></thead><tbody>${rows}</tbody></table></div></article>
    <aside class="rail"><article class="panel nav-panel"><div class="panel-head"><div><p class="eyebrow">策略表现</p><h2>策略收益曲线</h2></div></div><div class="chart-frame">${chart}</div><div class="nav-summary"><div><span>峰值回撤</span><strong class="negative">${percent(latestNav?.drawdown)}</strong></div><div><span>累计收益</span><strong class="${Number(latestNav?.cumulative_return) >= 0 ? "positive" : "negative"}">${percent(latestNav?.cumulative_return)}</strong></div></div></article>
    <article class="panel report-panel"><p class="eyebrow">公开说明</p><h2>数据边界</h2><p>页面只展示已发布推荐的有限摘要和纸面模拟收益，不含真实委托、成交或投资承诺。</p></article></aside></section>
    <footer>研究型组合仅供复核，不含真实委托、成交或投资承诺。${state.data.generated_at ? ` 快照生成于 ${escapeHtml(new Date(state.data.generated_at).toLocaleString("zh-CN"))}` : ""}</footer>
  </main>`;
  document.querySelector("#report-date").addEventListener("change", (event) => { state.selectedDate = event.target.value; render(); });
  document.querySelector("#query").addEventListener("input", (event) => { state.query = event.target.value; render(); });
  document.querySelectorAll("[data-filter]").forEach((button) => button.addEventListener("click", () => { state.filter = button.dataset.filter; render(); }));
}

function setData(data) {
  state.data = data;
  state.selectedDate = data.daily_results[0]?.published_date || "";
  render();
}

const embeddedData = window.__DAILY_RESULTS__;
if (location.protocol === "file:" && embeddedData) {
  setData(embeddedData);
} else {
  fetch("./data/daily-results.json", { cache: "no-store" })
    .then((response) => response.ok ? response.json() : Promise.reject(new Error("日报快照未生成")))
    .then(setData)
    .catch(() => embeddedData ? setData(embeddedData) : render());
}
