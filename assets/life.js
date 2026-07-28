/* ============================================================
   生活模块：心情 · 今天状态 · 饮食 · 运动 · 播客 · 记账
   ============================================================ */
(function () {
  const WB = window.WB;
  const { state, save, $, $$, uid, escapeHtml, fmtDateCN, todayStr, addTodo, formModal, confirmModal, toast, fmtMoney } = WB;

  const MOODS = [
    { e: "🥰", l: "愉悦" }, { e: "😄", l: "开心" }, { e: "🙂", l: "还行" },
    { e: "😐", l: "平静" }, { e: "😴", l: "疲惫" }, { e: "😟", l: "焦虑" },
    { e: "😢", l: "难过" }, { e: "😡", l: "生气" },
  ];
  const ENERGY = ["", "⚡ 很差", "⚡⚡ 偏弱", "⚡⚡⚡ 一般", "⚡⚡⚡⚡ 不错", "⚡⚡⚡⚡⚡ 充沛"];

  /* ---------- 心情 ---------- */
  function addMood() {
    const body = `
      <div class="field"><label>选择心情</label>
        <div id="moodPick" style="display:flex;gap:8px;flex-wrap:wrap">
          ${MOODS.map((m) => `<button type="button" class="btn sm mood-opt" data-e="${m.e}" data-l="${m.l}">${m.e} ${m.l}</button>`).join("")}
        </div>
        <input type="hidden" id="moodEmoji" name="emoji"><input type="hidden" id="moodLabel" name="label">
      </div>
      <div class="field"><label>日期</label><input type="date" id="moodDate" value="${todayStr()}"></div>
      <div class="field"><label>备注</label><textarea id="moodNote" rows="3" placeholder="今天发生了什么？"></textarea></div>`;
    WB.openModal({
      title: "记录心情",
      body, footer: `<button class="btn" data-close>取消</button><button class="btn primary" id="moodSave">保存</button>`,
      onMount(dlg) {
        let picked = null;
        dlg.querySelectorAll(".mood-opt").forEach((b) => b.onclick = () => {
          dlg.querySelectorAll(".mood-opt").forEach((x) => x.classList.remove("primary"));
          b.classList.add("primary"); picked = b;
          dlg.querySelector("#moodEmoji").value = b.dataset.e;
          dlg.querySelector("#moodLabel").value = b.dataset.l;
        });
        dlg.querySelector("#moodSave").onclick = () => {
          if (!picked) { toast("请选择一个心情"); return; }
          state.life.moods.push({ id: uid(), emoji: picked.dataset.e, label: picked.dataset.l, date: dlg.querySelector("#moodDate").value || todayStr(), note: dlg.querySelector("#moodNote").value });
          save(); rerender(); dlg.close(); toast("心情已记录");
        };
      },
    });
  }

  /* ---------- 今天状态 ---------- */
  function addStatus() {
    formModal({
      title: "记录今天状态", submitText: "保存", values: { date: todayStr(), energy: 3 },
      fields: [
        { name: "date", label: "日期", type: "date" },
        { name: "energy", label: "精力水平", type: "select", options: ENERGY.map((l, i) => [i, l || "未填"]).slice(1) },
        { name: "sleep", label: "睡眠时长（小时）", type: "number", step: "0.5", placeholder: "如 7.5" },
        { name: "mood", label: "整体心情", type: "select", options: MOODS.map((m) => [m.e, m.e + " " + m.l]) },
        { name: "note", label: "备注", type: "textarea", rows: 2 },
      ],
      onSubmit: (d) => { state.life.status.push({ id: uid(), date: d.date, energy: Number(d.energy), sleep: d.sleep ? Number(d.sleep) : null, mood: d.mood, note: d.note }); save(); rerender(); toast("已记录"); },
    });
  }

  /* ---------- 饮食 ---------- */
  function addDiet() {
    formModal({
      title: "记录饮食", submitText: "保存", values: { date: todayStr(), type: "早餐" },
      fields: [
        { name: "date", label: "日期", type: "date" },
        { name: "type", label: "餐次", type: "select", options: [["早餐", "早餐"], ["午餐", "午餐"], ["晚餐", "晚餐"], ["加餐", "加餐"], ["饮水", "饮水"]] },
        { name: "desc", label: "吃了什么", type: "text", required: true, placeholder: "如：番茄牛腩 + 米饭" },
        { name: "kcal", label: "热量（kcal，可选）", type: "number", step: "1" },
        { name: "note", label: "备注", type: "textarea", rows: 2 },
      ],
      onSubmit: (d) => { state.life.diet.push({ id: uid(), date: d.date, type: d.type, desc: d.desc, kcal: d.kcal ? Number(d.kcal) : null, note: d.note }); save(); rerender(); toast("已记录"); },
    });
  }

  /* ---------- 运动 ---------- */
  function addExercise() {
    formModal({
      title: "记录运动", submitText: "保存", values: { date: todayStr() },
      fields: [
        { name: "date", label: "日期", type: "date" },
        { name: "type", label: "运动项目", type: "text", required: true, placeholder: "如：跑步 / 瑜伽 / 游泳" },
        { name: "duration", label: "时长（分钟）", type: "number", step: "1" },
        { name: "kcal", label: "消耗（kcal，可选）", type: "number", step: "1" },
        { name: "note", label: "备注 / 感受", type: "textarea", rows: 2 },
      ],
      onSubmit: (d) => { state.life.exercise.push({ id: uid(), date: d.date, type: d.type, duration: d.duration ? Number(d.duration) : null, kcal: d.kcal ? Number(d.kcal) : null, note: d.note }); save(); rerender(); toast("已记录"); },
    });
  }

  /* ---------- 播客 ---------- */
  function addPodcast() {
    formModal({
      title: "记录播客", submitText: "保存", values: { date: todayStr() },
      fields: [
        { name: "date", label: "日期", type: "date" },
        { name: "name", label: "播客 / 节目", type: "text", required: true },
        { name: "ep", label: "单集标题", type: "text" },
        { name: "duration", label: "时长（分钟，可选）", type: "number", step: "1" },
        { name: "note", label: "笔记 / 收获", type: "textarea", rows: 3 },
      ],
      onSubmit: (d) => { state.life.podcasts.push({ id: uid(), date: d.date, name: d.name, ep: d.ep, duration: d.duration ? Number(d.duration) : null, note: d.note }); save(); rerender(); toast("已记录"); },
    });
  }

  /* ---------- 财务记账 ---------- */
  function addFinance() {
    const body = `
      <div class="field"><label>类型</label>
        <div style="display:flex;gap:8px">
          <button type="button" class="btn sm fin-type primary" data-t="out">💸 支出</button>
          <button type="button" class="btn sm fin-type" data-t="in">💰 收入</button>
        </div>
        <input type="hidden" id="finType" value="out">
      </div>
      <div class="field-row">
        <div class="field"><label>金额</label><input type="number" id="finAmount" step="0.01" placeholder="0.00"></div>
        <div class="field"><label>日期</label><input type="date" id="finDate" value="${todayStr()}"></div>
      </div>
      <div class="field"><label>分类</label><input type="text" id="finCat" placeholder="如：餐饮 / 交通 / 工资"></div>
      <div class="field"><label>备注</label><textarea id="finNote" rows="2" placeholder="说明（可选）"></textarea></div>`;
    WB.openModal({
      title: "记一笔",
      body, footer: `<button class="btn" data-close>取消</button><button class="btn primary" id="finSave">保存</button>`,
      onMount(dlg) {
        dlg.querySelectorAll(".fin-type").forEach((b) => b.onclick = () => {
          dlg.querySelectorAll(".fin-type").forEach((x) => x.classList.remove("primary"));
          b.classList.add("primary"); dlg.querySelector("#finType").value = b.dataset.t;
        });
        dlg.querySelector("#finSave").onclick = () => {
          const amount = parseFloat(dlg.querySelector("#finAmount").value);
          if (!amount || amount <= 0) { toast("请输入有效金额"); return; }
          state.life.finance.transactions.push({
            id: uid(), type: dlg.querySelector("#finType").value, amount,
            category: dlg.querySelector("#finCat").value, note: dlg.querySelector("#finNote").value,
            date: dlg.querySelector("#finDate").value || todayStr(),
          });
          save(); rerender(); dlg.close(); toast("已记账");
        };
      },
    });
  }

  function rerender() {
    const body = $("#moduleBody");
    if (body && WB.current === "life") render(body, $("#moduleActions"));
  }

  /* ---------- 渲染 ---------- */
  function render(body, actions) {
    actions.innerHTML = `<button class="btn primary" id="lifeAddBtn">＋ 快速记录</button>`;
    $("#lifeAddBtn").onclick = addMood;

    const t = state.life;
    const tx = t.finance.transactions;
    const income = tx.filter((x) => x.type === "in").reduce((a, x) => a + x.amount, 0);
    const expense = tx.filter((x) => x.type === "out").reduce((a, x) => a + x.amount, 0);

    body.innerHTML = `
      <div class="section">
        <h3>😊 心情 <span class="count">${t.moods.length}</span></h3>
        ${t.moods.length ? `<div class="mood-grid">${t.moods.slice().reverse().map(moodCard).join("")}</div>` : emptyBox("还没有心情记录。")}
        <div style="margin-top:12px"><button class="btn" id="addMoodBtn">＋ 记录心情</button></div>
      </div>

      <div class="section">
        <h3>📅 今天状态 <span class="count">${t.status.length}</span></h3>
        ${t.status.length ? `<div class="mood-grid">${t.status.slice().reverse().map(statusCard).join("")}</div>` : emptyBox("记录一下今天的状态吧。")}
        <div style="margin-top:12px"><button class="btn" id="addStatusBtn">＋ 今天状态</button></div>
      </div>

      <div class="section">
        <h3>🍱 饮食 <span class="count">${t.diet.length}</span></h3>
        ${t.diet.length ? `<div class="grid">${t.diet.slice().reverse().map(dietCard).join("")}</div>` : emptyBox("今天吃了什么？")}
        <div style="margin-top:12px"><button class="btn" id="addDietBtn">＋ 饮食</button></div>
      </div>

      <div class="section">
        <h3>🏃 运动 <span class="count">${t.exercise.length}</span></h3>
        ${t.exercise.length ? `<div class="grid">${t.exercise.slice().reverse().map(exCard).join("")}</div>` : emptyBox("动起来，记录一次运动。")}
        <div style="margin-top:12px"><button class="btn" id="addExBtn">＋ 运动</button></div>
      </div>

      <div class="section">
        <h3>🎧 播客 <span class="count">${t.podcasts.length}</span></h3>
        ${t.podcasts.length ? `<div class="grid">${t.podcasts.slice().reverse().map(podCard).join("")}</div>` : emptyBox("听了什么有意思的播客？")}
        <div style="margin-top:12px"><button class="btn" id="addPodBtn">＋ 播客</button></div>
      </div>

      <div class="section">
        <h3>💰 财务状况 <span class="count">${tx.length} 笔</span></h3>
        <div class="fin-summary">
          <div class="fin-card"><div class="fin-label">总收入</div><div class="fin-value income">¥${fmtMoney(income)}</div></div>
          <div class="fin-card"><div class="fin-label">总支出</div><div class="fin-value expense">¥${fmtMoney(expense)}</div></div>
          <div class="fin-card"><div class="fin-label">结余</div><div class="fin-value">¥${fmtMoney(income - expense)}</div></div>
        </div>
        ${tx.length ? `<div class="table-wrap"><table class="grid-table"><tr><th>日期</th><th>类型</th><th>分类</th><th>金额</th><th>备注</th><th></th></tr>${tx.slice().reverse().map(txRow).join("")}</table></div>` : emptyBox("还没有记账记录。")}
        <div style="margin-top:12px"><button class="btn primary" id="addFinBtn">＋ 记一笔</button></div>
      </div>`;

    $("#addMoodBtn").onclick = addMood;
    $("#addStatusBtn").onclick = addStatus;
    $("#addDietBtn").onclick = addDiet;
    $("#addExBtn").onclick = addExercise;
    $("#addPodBtn").onclick = addPodcast;
    $("#addFinBtn").onclick = addFinance;
    bindSimple(t.moods);
    bindSimple(t.status);
    bindSimple(t.diet);
    bindSimple(t.exercise);
    bindSimple(t.podcasts);
    bindFinance();
  }

  function emptyBox(txt) { return `<div class="empty-state">${txt}</div>`; }

  function moodCard(m) {
    return `<div class="mood-card" data-id="${m.id}">
      <div class="mood-emoji">${m.emoji}</div>
      <div class="card-sub">${m.label}</div>
      ${m.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(m.note)}</div>` : ""}
      <div class="mood-date">${fmtDateCN(m.date)} ${delBtn()}</div>
    </div>`;
  }
  function statusCard(s) {
    return `<div class="mood-card" data-id="${s.id}">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <strong>${fmtDateCN(s.date)}</strong>${delBtn()}
      </div>
      <div class="card-meta" style="margin-top:8px">
        <span class="pill">精力 ${ENERGY[s.energy] || "—"}</span>
        ${s.sleep ? `<span class="pill">睡眠 ${s.sleep}h</span>` : ""}
        ${s.mood ? `<span class="pill">${s.mood}</span>` : ""}
      </div>
      ${s.note ? `<div class="card-sub" style="white-space:pre-wrap;margin-top:6px">${escapeHtml(s.note)}</div>` : ""}
    </div>`;
  }
  function dietCard(d) {
    return `<div class="card" data-id="${d.id}">
      <div class="card-meta"><span class="tag life">${escapeHtml(d.type)}</span>${d.kcal ? `<span class="pill">${d.kcal} kcal</span>` : ""}<span style="margin-left:auto">${fmtDateCN(d.date)}</span></div>
      <div class="card-title" style="font-size:14px">${escapeHtml(d.desc)}</div>
      ${d.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(d.note)}</div>` : ""}
      <div class="card-actions">${delBtn("sm")}</div>
    </div>`;
  }
  function exCard(e) {
    return `<div class="card" data-id="${e.id}">
      <div class="card-title">${escapeHtml(e.type)}</div>
      <div class="card-meta"><span class="pill">${e.duration || 0} 分钟</span>${e.kcal ? `<span class="pill">${e.kcal} kcal</span>` : ""}<span style="margin-left:auto">${fmtDateCN(e.date)}</span></div>
      ${e.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(e.note)}</div>` : ""}
      <div class="card-actions">${addTodoBtn("运动：" + e.type, "life", e.id)}${delBtn("sm")}</div>
    </div>`;
  }
  function podCard(p) {
    return `<div class="card" data-id="${p.id}">
      <div class="card-title">${escapeHtml(p.name)}</div>
      <div class="card-sub">${p.ep ? escapeHtml(p.ep) : "单集"}</div>
      <div class="card-meta">${p.duration ? `<span class="pill">${p.duration} 分钟</span>` : ""}<span style="margin-left:auto">${fmtDateCN(p.date)}</span></div>
      ${p.note ? `<div class="card-sub" style="white-space:pre-wrap">${escapeHtml(p.note)}</div>` : ""}
      <div class="card-actions">${addTodoBtn("听播客：" + p.name, "life", p.id)}${delBtn("sm")}</div>
    </div>`;
  }
  function txRow(x) {
    return `<tr data-tid="${x.id}">
      <td>${fmtDateCN(x.date)}</td>
      <td>${x.type === "in" ? "💰 收入" : "💸 支出"}</td>
      <td>${escapeHtml(x.category || "—")}</td>
      <td class="${x.type === "in" ? "fin-value income" : "fin-value expense"}" style="font-weight:600">${x.type === "in" ? "+" : "-"}¥${fmtMoney(x.amount)}</td>
      <td style="text-align:left">${escapeHtml(x.note || "")}</td>
      <td><button class="todo-del" data-del="${x.id}" title="删除">🗑</button></td>
    </tr>`;
  }

  function delBtn(cls) { return `<button class="todo-del ${cls || ""}" data-del="1" style="opacity:.55" title="删除">🗑</button>`; }
  function addTodoBtn(text) { return `<button class="btn sm" data-todo="1" data-todo-text="${escapeHtml(text)}">＋待办</button>`; }

  function bindSimple(arr) {
    arr.forEach((o) => {
      const card = $(`.card[data-id="${o.id}"], .mood-card[data-id="${o.id}"]`);
      if (!card) return;
      const del = card.querySelector("[data-del]");
      if (del) del.onclick = () => confirmModal({ title: "删除", message: "确定删除该记录吗？", danger: true, confirmText: "删除", onConfirm: () => { arr.splice(arr.indexOf(o), 1); save(); rerender(); } });
      const todo = card.querySelector("[data-todo]");
      if (todo) todo.onclick = () => addTodo(todo.dataset.todoText, "life", o.id);
    });
  }

  function bindFinance() {
    $$("[data-tid]").forEach((tr) => {
      tr.querySelector("[data-del]").onclick = () =>
        confirmModal({ title: "删除账目", message: "确定删除这笔记录吗？", danger: true, confirmText: "删除",
          onConfirm: () => { state.life.finance.transactions = state.life.finance.transactions.filter((x) => x.id !== tr.dataset.tid); save(); rerender(); } });
    });
  }

  WB.registerModule("life", {
    title: "生活",
    desc: "心情 · 今天状态 · 饮食 · 运动 · 播客 · 记账",
    render,
  });
})();
