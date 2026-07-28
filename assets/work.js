/* ============================================================
   工作模块：课程表导入 · 备课 · 教研赛事 · 作业检查
   ============================================================ */
(function () {
  const WB = window.WB;
  const { state, save, $, $$, uid, escapeHtml, fmtDateCN, todayStr, addTodo, formModal, confirmModal, toast } = WB;

  const DAYS = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];
  const DAY_MAP = { "一": 1, "二": 2, "三": 3, "四": 4, "五": 5, "六": 6, "日": 7, "天": 7,
    "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "mon": 1, "tue": 2, "wed": 3, "thu": 4, "fri": 5, "sat": 6, "sun": 7 };

  /* ---------- 课程表解析（CSV / JSON / 文本） ---------- */
  function lineToCells(line) {
    let cells = line.split(/[,，\t]+/).map((s) => s.trim());
    if (cells.length <= 1) cells = line.split(/\s{2,}|\s+/).map((s) => s.trim());
    return cells.filter(Boolean);
  }
  function parseDay(str) {
    if (!str) return null;
    const s = String(str).trim();
    for (const k in DAY_MAP) if (s.includes(k)) return DAY_MAP[k];
    const m = s.match(/([1-7])/); if (m) return Number(m[1]);
    return null;
  }
  function parsePeriod(str) {
    if (str == null) return null;
    const s = String(str).trim();
    const m = s.match(/第?\s*(\d{1,2})\s*节?/);
    if (m) return Number(m[1]);
    if (/^\d{1,2}$/.test(s)) return Number(s);
    return null;
  }
  function mapObj(o) {
    if (!o || typeof o !== "object") return null;
    const get = (...keys) => { for (const k of keys) { if (o[k] != null && o[k] !== "") return o[k]; } return ""; };
    const day = parseDay(get("day", "星期", "周几", "周", "weekday")) ;
    const period = parsePeriod(get("period", "节次", "节", "lesson"));
    const subject = get("subject", "课程", "科目", "course", "name");
    if (!day || !period || !subject) return null;
    return { id: uid(), day, period, subject, location: get("location", "地点", "room"), cls: get("cls", "班级", "班", "class") };
  }
  function mapRow(cells) {
    if (cells.length < 3) return null;
    let day = parseDay(cells[0]);
    let period = parsePeriod(cells[1]);
    // 优先按位置解析：星期 · 节次 · 课程 · 地点 · 班级
    if (day && period) {
      return { id: uid(), day, period, subject: cells[2] || "", location: cells[3] || "", cls: cells[4] || "" };
    }
    // 兜底：在行内任意位置找星期和节次
    const di = cells.findIndex((c) => parseDay(c) != null);
    const pi = cells.findIndex((c) => parsePeriod(c) != null);
    if (di < 0 || pi < 0) return null;
    day = parseDay(cells[di]); period = parsePeriod(cells[pi]);
    const used = new Set([di, pi]);
    const rest = cells.map((c, i) => (used.has(i) ? null : c)).filter(Boolean);
    const subject = rest.find((c) => isNaN(Number(c))) || rest[0] || "";
    const rem = rest.filter((c) => c !== subject);
    return { id: uid(), day, period, subject, location: rem[0] || "", cls: rem[1] || "" };
  }
  function looksLikeHeader(cells) {
    const h = cells.join("").toLowerCase();
    return /星期|周几|节次|课程|科目|地点|班级|day|period|subject|course/.test(h) && parsePeriod(cells[1]) == null;
  }
  function parseSchedule(text) {
    text = (text || "").trim();
    if (!text) return [];
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    return lines.flatMap((line) => {
      if (line[0] === "[" || line[0] === "{") {
        try {
          const v = JSON.parse(line);
          if (Array.isArray(v)) return v.map(mapObj).filter(Boolean);
          if (v && typeof v === "object") return [mapObj(v)].filter(Boolean);
          return [];
        } catch (e) {}
      }
      const cells = lineToCells(line);
      if (looksLikeHeader(cells)) return [];
      const row = mapRow(cells);
      return row ? [row] : [];
    });
  }

  function importSchedule() {
    const body = `
      <div class="field">
        <label>粘贴课程表（支持 <b>CSV / JSON / 纯文本</b>，自动识别）</label>
        <textarea id="impText" rows="8" placeholder='示例（任选一种）：
周一,第1节,数学,高三(2)班,教学楼301
周二 第3节 英语 高一(1) 语音室

或 JSON：
[{"day":"周三","period":2,"subject":"物理","cls":"高三(2)"}]'></textarea>
        <div class="hint">列顺序建议：星期 · 节次 · 课程 · 地点 · 班级。带表头也可识别。</div>
      </div>
      <div class="field"><label>导入方式</label>
        <select id="impMode"><option value="append">追加（保留现有）</option><option value="replace">替换（清空后导入）</option></select>
      </div>
      <div id="impPreview" class="field"></div>`;
    WB.openModal({
      title: "导入课程表",
      body,
      footer: `<button class="btn" data-close>取消</button><button class="btn" id="impPreviewBtn">预览解析</button><button class="btn primary" id="impOkBtn" disabled>确认导入</button>`,
      onMount(dlg) {
        let parsed = [];
        const preview = () => {
          parsed = parseSchedule(dlg.querySelector("#impText").value);
          const pv = dlg.querySelector("#impPreview");
          if (!parsed.length) { pv.innerHTML = `<div class="empty-state">未解析出课程，请检查格式。</div>`; dlg.querySelector("#impOkBtn").disabled = true; return; }
          pv.innerHTML = `<div class="pill" style="margin-bottom:8px">共解析 ${parsed.length} 节课</div>
            <div class="table-wrap"><table class="grid-table"><tr><th>星期</th><th>节次</th><th>课程</th><th>班级</th><th>地点</th></tr>
            ${parsed.slice(0, 12).map((c) => `<tr><td>${DAYS[c.day - 1]}</td><td>第${c.period}节</td><td class="cell-subject">${escapeHtml(c.subject)}</td><td>${escapeHtml(c.cls)}</td><td>${escapeHtml(c.location)}</td></tr>`).join("")}
            ${parsed.length > 12 ? `<tr><td colspan="5" class="cell-empty">…还有 ${parsed.length - 12} 节</td></tr>` : ""}
            </table></div>`;
          dlg.querySelector("#impOkBtn").disabled = false;
        };
        dlg.querySelector("#impPreviewBtn").onclick = preview;
        dlg.querySelector("#impOkBtn").onclick = () => {
          if (!parsed.length) return;
          if (dlg.querySelector("#impMode").value === "replace") state.work.schedule = [];
          state.work.schedule.push(...parsed);
          save();
          rerender();
          dlg.close();
          toast(`已导入 ${parsed.length} 节课`);
        };
      },
    });
  }

  function addCourse() {
    formModal({
      title: "添加课程", submitText: "添加", values: { day: 1, period: 1 },
      fields: [
        { name: "day", label: "星期", type: "select", options: DAYS.map((d, i) => [i + 1, d]) },
        { name: "period", label: "节次", type: "number", step: "1", required: true },
        { name: "subject", label: "课程", type: "text", required: true },
        { name: "cls", label: "班级", type: "text" },
        { name: "location", label: "地点", type: "text" },
      ],
      onSubmit: (d) => { state.work.schedule.push({ id: uid(), day: Number(d.day), period: Number(d.period), subject: d.subject, cls: d.cls, location: d.location }); save(); rerender(); toast("课程已添加"); },
    });
  }
  function editCourse(c) {
    formModal({
      title: "编辑课程", submitText: "保存", values: c,
      fields: [
        { name: "day", label: "星期", type: "select", options: DAYS.map((d, i) => [i + 1, d]) },
        { name: "period", label: "节次", type: "number", step: "1", required: true },
        { name: "subject", label: "课程", type: "text", required: true },
        { name: "cls", label: "班级", type: "text" },
        { name: "location", label: "地点", type: "text" },
      ],
      onSubmit: (d) => { Object.assign(c, { day: Number(d.day), period: Number(d.period), subject: d.subject, cls: d.cls, location: d.location }); save(); rerender(); toast("已保存"); },
    });
  }

  /* ---------- 备课 ---------- */
  function addPrep() {
    formModal({
      title: "添加备课", submitText: "添加", values: { status: "todo" },
      fields: [
        { name: "subject", label: "学科", type: "text", required: true },
        { name: "grade", label: "年级 / 班级", type: "text" },
        { name: "topic", label: "课题", type: "text", required: true },
        { name: "status", label: "状态", type: "select", options: [["todo", "未开始"], ["doing", "进行中"], ["done", "已完成"]] },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注 / 思路", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { state.work.prep.push({ id: uid(), ...d }); save(); rerender(); toast("备课已添加"); },
    });
  }
  /* ---------- 教研赛事 ---------- */
  function addEvent() {
    formModal({
      title: "添加教研赛事", submitText: "添加", values: { status: "todo" },
      fields: [
        { name: "name", label: "赛事名称", type: "text", required: true },
        { name: "type", label: "类型", type: "text", placeholder: "如：优质课比赛 / 微课 / 论文" },
        { name: "status", label: "状态", type: "select", options: [["todo", "未开始"], ["doing", "进行中"], ["done", "已完成"]] },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { state.work.events.push({ id: uid(), ...d }); save(); rerender(); toast("赛事已添加"); },
    });
  }
  /* ---------- 作业检查 ---------- */
  function addHomework() {
    formModal({
      title: "添加作业检查", submitText: "添加", values: { total: 0, checked: 0 },
      fields: [
        { name: "cls", label: "班级", type: "text", required: true },
        { name: "assignment", label: "作业内容", type: "text", required: true },
        { name: "total", label: "应交人数", type: "number", step: "1" },
        { name: "checked", label: "已批改人数", type: "number", step: "1" },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注", type: "textarea", rows: 2 },
      ],
      onSubmit: (d) => { d.total = Number(d.total) || 0; d.checked = Number(d.checked) || 0; state.work.homework.push({ id: uid(), ...d }); save(); rerender(); toast("作业已添加"); },
    });
  }

  function rerender() {
    const body = $("#moduleBody");
    if (body && WB.current === "work") render(body, $("#moduleActions"));
  }

  /* ---------- 渲染 ---------- */
  function render(body, actions) {
    actions.innerHTML = `
      <button class="btn primary" id="impBtn">⤓ 导入课表</button>
      <button class="btn" id="addCourseBtn">＋ 课程</button>`;
    $("#impBtn").onclick = importSchedule;
    $("#addCourseBtn").onclick = addCourse;

    body.innerHTML = `
      <div class="section">
        <h3>🗓 课程表 <span class="count">${state.work.schedule.length} 节</span></h3>
        ${scheduleTable()}
      </div>

      <div class="section">
        <h3>📝 备课 <span class="count">${state.work.prep.length}</span></h3>
        ${listSection(state.work.prep, prepCard, "还没有备课计划，点下方按钮添加。", "addPrepBtn", "＋ 备课")}
      </div>

      <div class="section">
        <h3>🏆 教研赛事 <span class="count">${state.work.events.length}</span></h3>
        ${listSection(state.work.events, eventCard, "还没有教研赛事安排。", "addEventBtn", "＋ 赛事")}
      </div>

      <div class="section">
        <h3>✅ 作业检查 <span class="count">${state.work.homework.length}</span></h3>
        ${listSection(state.work.homework, hwCard, "还没有作业检查任务。", "addHwBtn", "＋ 作业检查")}
      </div>`;

    $("#addPrepBtn").onclick = addPrep;
    $("#addEventBtn").onclick = addEvent;
    $("#addHwBtn").onclick = addHomework;
    bindCourse();
    bindList(state.work.prep, prepCard, (o) => addTodo(`备课：${o.topic}（${o.subject}）`, "work", o.id), editPrep, (o) => { state.work.prep = state.work.prep.filter((x) => x.id !== o.id); save(); rerender(); });
    bindList(state.work.events, eventCard, (o) => addTodo(`赛事：${o.name}`, "work", o.id), editEvent, (o) => { state.work.events = state.work.events.filter((x) => x.id !== o.id); save(); rerender(); });
    bindList(state.work.homework, hwCard, (o) => addTodo(`批改：${o.assignment}（${o.cls}）`, "work", o.id), editHomework, (o) => { state.work.homework = state.work.homework.filter((x) => x.id !== o.id); save(); rerender(); });
  }

  function scheduleTable() {
    if (!state.work.schedule.length) return `<div class="empty-state">课程表为空，点击“导入课表”或“＋ 课程”添加。</div>`;
    const maxP = Math.max(...state.work.schedule.map((c) => c.period));
    let rows = "";
    for (let p = 1; p <= maxP; p++) {
      let cells = `<th class="period-col">第${p}节</th>`;
      for (let d = 1; d <= 7; d++) {
        const c = state.work.schedule.find((x) => x.day === d && x.period === p);
        cells += c
          ? `<td class="cell-sub" data-cid="${c.id}"><div class="cell-subject">${escapeHtml(c.subject)}</div>${c.cls ? `<div class="cell-empty">${escapeHtml(c.cls)}</div>` : ""}${c.location ? `<div class="cell-empty">${escapeHtml(c.location)}</div>` : ""}</td>`
          : `<td class="cell-empty">—</td>`;
      }
      rows += `<tr>${cells}</tr>`;
    }
    return `<div class="table-wrap"><table class="grid-table"><tr><th class="period-col">节次</th>${DAYS.map((d) => `<th>${d}</th>`).join("")}</tr>${rows}</table></div>`;
  }
  function bindCourse() {
    $$(".cell-sub[data-cid]").forEach((td) => {
      td.style.cursor = "pointer";
      const c = state.work.schedule.find((x) => x.id === td.dataset.cid);
      td.onclick = () => WB.openModal({
        title: "课程详情",
        body: `<div class="field"><label>课程</label><div class="pill">${escapeHtml(c.subject)}</div></div>
          <div class="field"><label>时间</label><div class="pill">${DAYS[c.day - 1]} 第${c.period}节</div></div>
          ${c.cls ? `<div class="field"><label>班级</label><div class="pill">${escapeHtml(c.cls)}</div></div>` : ""}
          ${c.location ? `<div class="field"><label>地点</label><div class="pill">${escapeHtml(c.location)}</div></div>` : ""}`,
        footer: `<button class="btn" data-close>关闭</button><button class="btn" id="cTodo">＋待办</button><button class="btn" id="cEdit">编辑</button><button class="btn danger" id="cDel">删除</button>`,
        onMount(dlg) {
          dlg.querySelector("#cTodo").onclick = () => { addTodo(`上课：${c.subject}（${DAYS[c.day - 1]}第${c.period}节）`, "work", c.id); dlg.close(); };
          dlg.querySelector("#cEdit").onclick = () => { dlg.close(); editCourse(c); };
          dlg.querySelector("#cDel").onclick = () => confirmModal({ title: "删除课程", message: "确定删除该课程吗？", danger: true, confirmText: "删除", onConfirm: () => { state.work.schedule = state.work.schedule.filter((x) => x.id !== c.id); save(); rerender(); dlg.close(); } });
        },
      });
    });
  }

  function listSection(arr, cardFn, emptyText, addId, addText) {
    if (!arr.length) return `<div class="empty-state">${emptyText}</div><div style="margin-top:12px"><button class="btn primary" id="${addId}">${addText}</button></div>`;
    return `<div class="grid">${arr.map(cardFn).join("")}</div><div style="margin-top:14px"><button class="btn primary" id="${addId}">${addText}</button></div>`;
  }

  const STATUS = { todo: ["未开始", "general"], doing: ["进行中", "learning"], done: ["已完成", "life"] };

  function prepCard(o) {
    const [sl, sc] = STATUS[o.status] || STATUS.todo;
    return `<div class="card" data-id="${o.id}">
      <div class="card-title">${escapeHtml(o.topic)}</div>
      <div class="card-sub">${escapeHtml(o.subject)}${o.grade ? " · " + escapeHtml(o.grade) : ""}</div>
      <div class="card-meta"><span class="tag ${sc}">${sl}</span>${o.deadline ? `<span class="pill">截止 ${fmtDateCN(o.deadline)}</span>` : ""}</div>
      ${o.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(o.note)}</div>` : ""}
      ${cardActions()}
    </div>`;
  }
  function eventCard(o) {
    const [sl, sc] = STATUS[o.status] || STATUS.todo;
    return `<div class="card" data-id="${o.id}">
      <div class="card-title">${escapeHtml(o.name)}</div>
      <div class="card-sub">${o.type ? escapeHtml(o.type) : "教研赛事"}</div>
      <div class="card-meta"><span class="tag ${sc}">${sl}</span>${o.deadline ? `<span class="pill">截止 ${fmtDateCN(o.deadline)}</span>` : ""}</div>
      ${o.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(o.note)}</div>` : ""}
      ${cardActions()}
    </div>`;
  }
  function hwCard(o) {
    const pct = o.total ? Math.round((o.checked / o.total) * 100) : 0;
    return `<div class="card" data-id="${o.id}">
      <div class="card-title">${escapeHtml(o.assignment)}</div>
      <div class="card-sub">${escapeHtml(o.cls)}</div>
      <div class="progress"><span style="width:${pct}%"></span></div>
      <div class="progress-label">已批改 ${o.checked || 0} / ${o.total || 0}（${pct}%）${o.deadline ? "　截止 " + fmtDateCN(o.deadline) : ""}</div>
      ${o.note ? `<div class="card-sub" style="white-space:pre-wrap;margin-top:6px">${escapeHtml(o.note)}</div>` : ""}
      ${cardActions()}
    </div>`;
  }
  function cardActions() {
    return `<div class="card-actions"><button class="btn sm" data-act="todo">＋待办</button><button class="btn sm" data-act="edit">编辑</button><button class="btn sm danger" data-act="del">删除</button></div>`;
  }

  function bindList(arr, cardFn, onTodo, onEdit, onDel) {
    arr.forEach((o) => {
      const card = $(`.card[data-id="${o.id}"]`);
      if (!card) return;
      card.querySelector('[data-act="todo"]').onclick = () => onTodo(o);
      card.querySelector('[data-act="edit"]').onclick = () => onEdit(o);
      card.querySelector('[data-act="del"]').onclick = () => confirmModal({ title: "删除", message: "确定删除该项吗？", danger: true, confirmText: "删除", onConfirm: onDel });
    });
  }

  function editPrep(o) {
    formModal({ title: "编辑备课", submitText: "保存", values: o,
      fields: [
        { name: "subject", label: "学科", type: "text", required: true },
        { name: "grade", label: "年级 / 班级", type: "text" },
        { name: "topic", label: "课题", type: "text", required: true },
        { name: "status", label: "状态", type: "select", options: [["todo", "未开始"], ["doing", "进行中"], ["done", "已完成"]] },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注 / 思路", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { Object.assign(o, d); save(); rerender(); toast("已保存"); } });
  }
  function editEvent(o) {
    formModal({ title: "编辑教研赛事", submitText: "保存", values: o,
      fields: [
        { name: "name", label: "赛事名称", type: "text", required: true },
        { name: "type", label: "类型", type: "text" },
        { name: "status", label: "状态", type: "select", options: [["todo", "未开始"], ["doing", "进行中"], ["done", "已完成"]] },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { Object.assign(o, d); save(); rerender(); toast("已保存"); } });
  }
  function editHomework(o) {
    formModal({ title: "编辑作业检查", submitText: "保存", values: o,
      fields: [
        { name: "cls", label: "班级", type: "text", required: true },
        { name: "assignment", label: "作业内容", type: "text", required: true },
        { name: "total", label: "应交人数", type: "number", step: "1" },
        { name: "checked", label: "已批改人数", type: "number", step: "1" },
        { name: "deadline", label: "截止日期", type: "date" },
        { name: "note", label: "备注", type: "textarea", rows: 2 },
      ],
      onSubmit: (d) => { d.total = Number(d.total) || 0; d.checked = Number(d.checked) || 0; Object.assign(o, d); save(); rerender(); toast("已保存"); } });
  }

  WB.registerModule("work", {
    title: "工作",
    desc: "课程表导入 · 备课 · 教研赛事 · 作业检查",
    render,
  });
})();
