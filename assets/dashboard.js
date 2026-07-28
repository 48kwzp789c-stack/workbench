/* ============================================================
   首页仪表盘：聚合学习 / 工作 / 生活数据总览
   ============================================================ */
(function () {
  const WB = window.WB;
  const { state, $, $$, escapeHtml, fmtDuration, fmtMoney, fmtDateCN, todayStr, switchModule } = WB;

  function greet() {
    const h = new Date().getHours();
    if (h < 6) return "夜深了，早点休息 🌙";
    if (h < 11) return "早上好，今天也要加油 ☀️";
    if (h < 14) return "中午好，记得好好吃饭 🍱";
    if (h < 18) return "下午好，保持专注 💪";
    return "晚上好，复盘一下今天吧 🌟";
  }

  function statCard(ico, val, lbl, action) {
    return `<div class="dash-card" ${action ? `style="cursor:pointer" onclick="${action}"` : ""}>
      <div class="dash-ico">${ico}</div>
      <div class="dash-info">
        <div class="dash-val">${val}</div>
        <div class="dash-lbl">${lbl}</div>
      </div>
    </div>`;
  }

  function render(body, actions) {
    actions.innerHTML = `<button class="btn primary" onclick="WB.switchModule('learning')">开始学习</button>
      <button class="btn" onclick="WB.switchModule('work')">处理工作</button>`;

    const today = todayStr();
    const todos = state.todos.filter((t) => t.date === today);
    const done = todos.filter((t) => t.done).length;
    const todoPct = todos.length ? Math.round((done / todos.length) * 100) : 0;
    const focusSec = state.learning.sessions.filter((s) => s.date === today).reduce((a, s) => a + (s.sec || 0), 0);
    const txToday = state.life.finance.transactions.filter((t) => t.date === today);
    const income = txToday.filter((t) => t.type === "in").reduce((a, t) => a + t.amount, 0);
    const expense = txToday.filter((t) => t.type === "out").reduce((a, t) => a + t.amount, 0);
    const exercise = state.life.exercise.filter((e) => e.date === today);
    const exerciseMin = exercise.reduce((a, e) => a + (e.duration || 0), 0);
    const todaySchedule = state.work.schedule.filter((c) => c.day === new Date().getDay() || (c.day === 7 && new Date().getDay() === 0));

    body.innerHTML = `
      <div class="section">
        <div class="dash-card" style="background: linear-gradient(135deg, var(--primary-soft) 0%, #fff5f8 100%); border-color: var(--border-2);">
          <div class="dash-ico" style="background:#fff; font-size:28px">🐰</div>
          <div class="dash-info">
            <div class="dash-val" style="font-size:18px; color:var(--primary-dark)">${greet()}</div>
            <div class="dash-lbl">${todayStr()} · ${["周日","周一","周二","周三","周四","周五","周六"][new Date().getDay()]}</div>
          </div>
        </div>
      </div>

      <h3 class="dash-section-title">📊 今日概览</h3>
      <div class="dash-grid">
        ${statCard("📝", `${todoPct}%`, `${done}/${todos.length} 待办完成`, "WB.switchModule('dashboard'); document.getElementById('todoRail').classList.remove('closed')")}
        ${statCard("⏱️", fmtDuration(focusSec), "今日专注", "WB.switchModule('learning')")}
        ${statCard("💰", `¥${fmtMoney(income - expense)}`, "今日收支", "WB.switchModule('life')")}
        ${statCard("🏃", exerciseMin ? `${exerciseMin}分` : "—", "今日运动", "WB.switchModule('life')")}
      </div>

      <div class="section">
        <h3 class="dash-section-title">📚 最近阅读</h3>
        ${state.learning.readings.length ? `<div class="grid">${state.learning.readings.slice().reverse().slice(0, 3).map(bookMini).join("")}</div>` : `<div class="empty-state">还没有阅读记录，去「学习」模块添加一本书吧 📖</div>`}
      </div>

      <div class="section">
        <h3 class="dash-section-title">🗓 今日课程（${todaySchedule.length} 节）</h3>
        ${todaySchedule.length ? `<div class="grid">${todaySchedule.map(courseMini).join("")}</div>` : `<div class="empty-state">今天没有课程，好好休息 🎈</div>`}
      </div>

      <div class="section">
        <h3 class="dash-section-title">😊 最近心情</h3>
        ${state.life.moods.length ? `<div class="mood-grid">${state.life.moods.slice().reverse().slice(0, 3).map(moodMini).join("")}</div>` : `<div class="empty-state">还没有心情记录，去「生活」模块记录一下 🌸</div>`}
      </div>
    `;
  }

  function bookMini(b) {
    return `<div class="card">
      <div class="book-card">
        ${b.cover ? `<img class="book-cover" src="${b.cover}" alt="封面">` : `<div class="book-cover" style="display:flex;align-items:center;justify-content:center;font-size:24px">📕</div>`}
        <div class="book-info">
          <div class="card-title">${escapeHtml(b.title)}</div>
          <div class="card-sub">${b.author ? escapeHtml(b.author) : "未知作者"}</div>
          <div class="progress"><span style="width:${b.progress || 0}%"></span></div>
          <div class="progress-label">进度 ${b.progress || 0}% · ${b.durationMin || 0} 分钟</div>
        </div>
      </div>
    </div>`;
  }

  function courseMini(c) {
    return `<div class="card">
      <div class="card-title">${escapeHtml(c.subject)}</div>
      <div class="card-sub">第 ${c.period} 节</div>
      <div class="card-meta">
        ${c.cls ? `<span class="pill">${escapeHtml(c.cls)}</span>` : ""}
        ${c.location ? `<span class="pill">${escapeHtml(c.location)}</span>` : ""}
      </div>
    </div>`;
  }

  function moodMini(m) {
    return `<div class="mood-card">
      <div class="mood-emoji">${m.emoji}</div>
      <div class="card-sub">${m.label}</div>
      <div class="mood-date">${fmtDateCN(m.date)}</div>
      ${m.note ? `<div class="card-sub" style="white-space:pre-wrap; margin-top:4px">${escapeHtml(m.note)}</div>` : ""}
    </div>`;
  }

  WB.registerModule("dashboard", {
    title: "首页仪表盘",
    desc: "今日概览 · 一键触达学习 / 工作 / 生活",
    render,
  });
})();
