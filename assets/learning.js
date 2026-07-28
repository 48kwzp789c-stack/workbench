/* ============================================================
   学习模块：自定义学习内容（含计时器） + 阅读记录
   ============================================================ */
(function () {
  const WB = window.WB;
  const { state, save, $, $$, uid, escapeHtml, fmtDuration, fmtDateCN, todayStr, addTodo, formModal, confirmModal, toast } = WB;

  /* ---------- 计时器（跨模块保持运行） ---------- */
  const timer = { itemId: null, running: false, startTs: 0, elapsed: 0, intervalId: null };

  function itemSec(id) {
    return state.learning.sessions.filter((s) => s.itemId === id).reduce((a, s) => a + (s.sec || 0), 0);
  }
  function sessionText(id) {
    return state.learning.sessions.filter((s) => s.itemId === id).length;
  }
  function tick() {
    const disp = $("#timerDisplay");
    if (disp && timer.running) {
      const cur = timer.elapsed + (Date.now() - timer.startTs) / 1000;
      disp.textContent = fmtDuration(cur);
    }
  }
  function startTimer(itemId) {
    if (!itemId) { toast("请先选择要学习的内容"); return; }
    if (timer.running && timer.itemId === itemId) return;
    if (timer.running) finishTimer(true); // 先收尾上一个
    timer.itemId = itemId;
    timer.running = true;
    timer.startTs = Date.now();
    timer.elapsed = 0;
    if (!timer.intervalId) timer.intervalId = setInterval(tick, 1000);
    renderTimer();
    const it = state.learning.items.find((x) => x.id === itemId);
    toast("开始计时：" + (it ? it.title : "学习"));
  }
  function pauseTimer() {
    if (!timer.running) return;
    timer.elapsed += (Date.now() - timer.startTs) / 1000;
    timer.running = false;
    renderTimer();
  }
  function finishTimer(silent) {
    if (timer.itemId) {
      const sec = Math.round(timer.elapsed + (timer.running ? (Date.now() - timer.startTs) / 1000 : 0));
      if (sec >= 1 && state.learning.items.find((x) => x.id === timer.itemId)) {
        state.learning.sessions.push({ id: uid(), itemId: timer.itemId, sec, date: todayStr() });
        save();
        if (!silent) toast("已记录 " + fmtDuration(sec));
      }
    }
    timer.running = false;
    timer.itemId = null;
    timer.elapsed = 0;
    if (timer.intervalId) { clearInterval(timer.intervalId); timer.intervalId = null; }
    renderTimer();
    // 重新渲染学习内容列表以更新累计时长
    const body = $("#moduleBody");
    if (body && WB.current === "learning") render(body, $("#moduleActions"));
  }

  function renderTimer() {
    const box = $("#timerBox");
    if (!box) return;
    const it = timer.itemId ? state.learning.items.find((x) => x.id === timer.itemId) : null;
    const sel = `<select class="timer-select" id="timerSelect">
      <option value="">— 选择学习内容 —</option>
      ${state.learning.items.map((x) => `<option value="${x.id}" ${timer.itemId === x.id ? "selected" : ""}>${escapeHtml(x.title)}</option>`).join("")}
    </select>`;
    box.innerHTML = `
      <div>
        <div class="timer-display" id="timerDisplay">${fmtDuration(timer.running ? timer.elapsed + (Date.now() - timer.startTs) / 1000 : timer.elapsed)}</div>
        <div class="timer-active-task">${it ? `正在学习：<b>${escapeHtml(it.title)}</b>` : "未开始计时"}</div>
      </div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${sel}
        <div class="timer-controls">
          ${timer.running
            ? `<button class="btn warn" id="timerPause">⏸ 暂停</button>`
            : `<button class="btn primary" id="timerStart">▶ 开始</button>`}
          <button class="btn" id="timerFinish" ${timer.itemId ? "" : "disabled"}>✓ 完成并记录</button>
        </div>
      </div>`;
    const selectEl = box.querySelector("#timerSelect");
    if (selectEl) selectEl.onchange = (e) => {
      if (timer.running) finishTimer(true);
      timer.itemId = e.target.value || null;
      timer.elapsed = 0;
      renderTimer();
    };
    const startBtn = box.querySelector("#timerStart");
    if (startBtn) startBtn.onclick = () => startTimer(selectEl ? selectEl.value : timer.itemId);
    const pauseBtn = box.querySelector("#timerPause");
    if (pauseBtn) pauseBtn.onclick = pauseTimer;
    const finishBtn = box.querySelector("#timerFinish");
    if (finishBtn) finishBtn.onclick = () => finishTimer(false);
  }

  /* ---------- 学习内容 CRUD ---------- */
  function addItem() {
    formModal({
      title: "添加学习内容",
      submitText: "添加",
      values: {},
      fields: [
        { name: "title", label: "学习内容", type: "text", required: true, placeholder: "如：高等数学 第3章 / Python 爬虫实战" },
        { name: "category", label: "分类 / 科目", type: "text", placeholder: "如：数学 / 编程 / 英语" },
        { name: "note", label: "备注", type: "textarea", rows: 3, placeholder: "学习目标、资料链接等" },
      ],
      onSubmit: (d) => {
        state.learning.items.push({ id: uid(), title: d.title, category: d.category, note: d.note, createdAt: Date.now(), totalSec: 0 });
        save();
        rerender();
        toast("学习内容已添加");
      },
    });
  }
  function editItem(it) {
    formModal({
      title: "编辑学习内容",
      submitText: "保存",
      values: it,
      fields: [
        { name: "title", label: "学习内容", type: "text", required: true },
        { name: "category", label: "分类 / 科目", type: "text" },
        { name: "note", label: "备注", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { Object.assign(it, d); save(); rerender(); toast("已保存"); },
    });
  }

  /* ---------- 阅读记录 CRUD ---------- */
  function addReading() {
    formModal({
      title: "添加阅读记录",
      submitText: "添加",
      values: { status: "reading", start: todayStr() },
      fields: [
        { name: "title", label: "书名", type: "text", required: true },
        { name: "author", label: "作者", type: "text" },
        { name: "cover", label: "封面图片", type: "file", hint: "可选，自动压缩后保存" },
        { name: "durationMin", label: "累计阅读时长（分钟）", type: "number", step: "1", placeholder: "如 320" },
        { name: "progress", label: "阅读进度（%）", type: "number", step: "1", placeholder: "0-100" },
        { name: "start", label: "开始日期", type: "date" },
        { name: "end", label: "结束日期", type: "date", hint: "读完后再填" },
        { name: "status", label: "状态", type: "select", options: [["reading", "在读"], ["finished", "已读完"], ["paused", "搁置"]] },
        { name: "note", label: "读书笔记 / 感想", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => {
        state.learning.readings.push({
          id: uid(), title: d.title, author: d.author, cover: d.cover,
          durationMin: d.durationMin || 0, progress: Math.max(0, Math.min(100, d.progress || 0)),
          start: d.start, end: d.end, status: d.status, note: d.note,
        });
        save();
        rerender();
        toast("阅读记录已添加");
      },
    });
  }
  function editReading(b) {
    formModal({
      title: "编辑阅读记录",
      submitText: "保存",
      values: b,
      fields: [
        { name: "title", label: "书名", type: "text", required: true },
        { name: "author", label: "作者", type: "text" },
        { name: "cover", label: "封面图片", type: "file" },
        { name: "durationMin", label: "累计阅读时长（分钟）", type: "number", step: "1" },
        { name: "progress", label: "阅读进度（%）", type: "number", step: "1" },
        { name: "start", label: "开始日期", type: "date" },
        { name: "end", label: "结束日期", type: "date" },
        { name: "status", label: "状态", type: "select", options: [["reading", "在读"], ["finished", "已读完"], ["paused", "搁置"]] },
        { name: "note", label: "读书笔记 / 感想", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { Object.assign(b, d); save(); rerender(); toast("已保存"); },
    });
  }

  /* ---------- 渲染 ---------- */
  function rerender() {
    const body = $("#moduleBody");
    if (body && WB.current === "learning") render(body, $("#moduleActions"));
  }

  function render(body, actions) {
    // 顶部操作按钮
    actions.innerHTML = `<button class="btn primary" id="addItemBtn">＋ 学习内容</button>
      <button class="btn" id="addReadBtn">📖 阅读记录</button>`;
    $("#addItemBtn").onclick = addItem;
    $("#addReadBtn").onclick = addReading;

    const items = state.learning.items;
    const totalFocus = state.learning.sessions.filter((s) => s.date === todayStr()).reduce((a, s) => a + s.sec, 0);

    body.innerHTML = `
      <div class="timer-box" id="timerBox"></div>
      <div class="stat-row">
        <div class="stat"><div class="num">${items.length}</div><div class="lbl">学习内容</div></div>
        <div class="stat"><div class="num">${state.learning.sessions.length}</div><div class="lbl">计时次数</div></div>
        <div class="stat"><div class="num">${fmtDuration(totalFocus)}</div><div class="lbl">今日专注</div></div>
        <div class="stat"><div class="num">${state.learning.readings.length}</div><div class="lbl">阅读书目</div></div>
      </div>

      <div class="section">
        <h3>📚 自定义学习内容 <span class="count">${items.length}</span></h3>
        ${items.length ? `<div class="grid">${items.map(itemCard).join("")}</div>` : `<div class="empty-state">还没有学习内容，点击右上角“＋ 学习内容”开始规划吧。</div>`}
      </div>

      <div class="section">
        <h3>📖 阅读记录 <span class="count">${state.learning.readings.length}</span></h3>
        ${readingStats()}
        ${state.learning.readings.length ? `<div class="grid">${state.learning.readings.map(bookCard).join("")}</div>` : `<div class="empty-state">还没有阅读记录，记录一本正在读的书吧 📚</div>`}
      </div>`;

    renderTimer();
    bindItemEvents();
    bindBookEvents();
  }

  function itemCard(it) {
    const sec = itemSec(it.id);
    return `<div class="card" data-id="${it.id}">
      <div class="card-title">${escapeHtml(it.title)}</div>
      <div class="card-sub">${it.category ? escapeHtml(it.category) : "未分类"}</div>
      <div class="card-meta">
        <span class="pill">累计 ${fmtDuration(sec)}</span>
        <span class="pill">${sessionText(it.id)} 次计时</span>
      </div>
      ${it.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(it.note)}</div>` : ""}
      <div class="card-actions">
        <button class="btn sm primary" data-act="start">▶ 计时</button>
        <button class="btn sm" data-act="todo">＋待办</button>
        <button class="btn sm" data-act="edit">编辑</button>
        <button class="btn sm danger" data-act="del">删除</button>
      </div>
    </div>`;
  }
  function bindItemEvents() {
    $$(".card[data-id]").forEach((card) => {
      const id = card.dataset.id;
      const it = state.learning.items.find((x) => x.id === id);
      card.querySelector('[data-act="start"]').onclick = () => startTimer(id);
      card.querySelector('[data-act="todo"]').onclick = () => addTodo("学习：" + it.title, "learning", id);
      card.querySelector('[data-act="edit"]').onclick = () => editItem(it);
      card.querySelector('[data-act="del"]').onclick = () =>
        confirmModal({ title: "删除学习内容", message: "确定删除“" + it.title + "”吗？相关计时记录也会保留统计。", danger: true, confirmText: "删除",
          onConfirm: () => { state.learning.items = state.learning.items.filter((x) => x.id !== id); save(); rerender(); } });
    });
  }

  function readingStats() {
    const r = state.learning.readings;
    const reading = r.filter((x) => x.status === "reading").length;
    const finished = r.filter((x) => x.status === "finished").length;
    const mins = r.reduce((a, x) => a + (x.durationMin || 0), 0);
    return `<div class="stat-row" style="margin-top:4px">
      <div class="stat"><div class="num">${reading}</div><div class="lbl">在读</div></div>
      <div class="stat"><div class="num">${finished}</div><div class="lbl">已读完</div></div>
      <div class="stat"><div class="num">${Math.floor(mins / 60)}<span style="font-size:13px">时${mins % 60}分</span></div><div class="lbl">累计时长</div></div>
    </div>`;
  }
  function bookCard(b) {
    const statusMap = { reading: ["在读", "learning"], finished: ["已读完", "life"], paused: ["搁置", "general"] };
    const [sl, sc] = statusMap[b.status] || ["在读", "learning"];
    return `<div class="card" data-bid="${b.id}">
      <div class="book-card">
        ${b.cover ? `<img class="book-cover" src="${b.cover}" alt="封面">` : `<div class="book-cover" style="display:flex;align-items:center;justify-content:center;font-size:24px">📕</div>`}
        <div class="book-info">
          <div class="card-title">${escapeHtml(b.title)}</div>
          <div class="card-sub">${b.author ? "作者：" + escapeHtml(b.author) : "未知作者"}</div>
          <div class="card-meta">
            <span class="tag ${sc}">${sl}</span>
            <span class="pill">${b.durationMin || 0} 分钟</span>
          </div>
          <div class="progress"><span style="width:${b.progress || 0}%"></span></div>
          <div class="progress-label">进度 ${b.progress || 0}%　${b.start ? fmtDateCN(b.start) : ""}${b.end ? " → " + fmtDateCN(b.end) : ""}</div>
          ${b.note ? `<div class="card-sub" style="white-space:pre-wrap;margin-top:6px">${escapeHtml(b.note)}</div>` : ""}
        </div>
      </div>
      <div class="card-actions">
        <button class="btn sm" data-act="todo">＋待办</button>
        <button class="btn sm" data-act="edit">编辑</button>
        <button class="btn sm danger" data-act="del">删除</button>
      </div>
    </div>`;
  }
  function bindBookEvents() {
    $$(".card[data-bid]").forEach((card) => {
      const id = card.dataset.bid;
      const b = state.learning.readings.find((x) => x.id === id);
      card.querySelector('[data-act="todo"]').onclick = () => addTodo("阅读：" + b.title, "learning", id);
      card.querySelector('[data-act="edit"]').onclick = () => editReading(b);
      card.querySelector('[data-act="del"]').onclick = () =>
        confirmModal({ title: "删除阅读记录", message: "确定删除“" + b.title + "”吗？", danger: true, confirmText: "删除",
          onConfirm: () => { state.learning.readings = state.learning.readings.filter((x) => x.id !== id); save(); rerender(); } });
    });
  }

  WB.registerModule("learning", {
    title: "学习",
    desc: "自定义学习内容（含计时器）与阅读记录",
    render,
  });
})();
