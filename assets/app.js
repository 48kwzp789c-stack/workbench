/* ============================================================
   核心应用：状态 / 存储 / 导航 / 每日待办侧栏 / 弹窗 / 导入导出
   ============================================================ */
window.WB = (function () {
  const STORAGE_KEY = "workbench_v1";

  /* ---------- 工具函数 ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function todayStr(d = new Date()) {
    const z = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  }
  function fmtDateCN(s) {
    if (!s) return "";
    const [y, m, d] = s.split("-");
    return `${Number(m)}月${Number(d)}日`;
  }
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.round(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return `${h}时${String(m).padStart(2, "0")}分`;
    if (m > 0) return `${m}分${String(s).padStart(2, "0")}秒`;
    return `${s}秒`;
  }
  function fmtMoney(n) { return Number(n).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }

  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add("show"));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => (t.hidden = true), 250);
    }, 2200);
  }

  /* ---------- 图片处理（压缩后再存 localStorage） ---------- */
  function readImageDataURL(file) {
    return new Promise((resolve) => {
      if (!file) return resolve("");
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const maxW = 360;
          let { width: w, height: h } = img;
          if (w > maxW) { h = Math.round((h * maxW) / w); w = maxW; }
          const canvas = document.createElement("canvas");
          canvas.width = w; canvas.height = h;
          canvas.getContext("2d").drawImage(img, 0, 0, w, h);
          try { resolve(canvas.toDataURL("image/jpeg", 0.82)); }
          catch (e) { resolve(reader.result); }
        };
        img.onerror = () => resolve(reader.result);
        img.src = reader.result;
      };
      reader.onerror = () => resolve("");
      reader.readAsDataURL(file);
    });
  }

  /* ---------- 状态 / 存储 ---------- */
  function defaultState() {
    return {
      version: 1,
      todos: [],
      learning: { items: [], sessions: [], readings: [] },
      work: { schedule: [], prep: [], events: [], homework: [] },
      life: { moods: [], status: [], diet: [], exercise: [], podcasts: [], finance: { transactions: [] } },
    };
  }

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return deepMerge(defaultState(), parsed);
    } catch (e) {
      console.warn("加载数据失败，使用默认数据", e);
      return defaultState();
    }
  }
  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
    catch (e) {
      console.error("保存失败", e);
      toast("保存失败：存储空间可能已满（图片过多）");
    }
  }
  function deepMerge(base, over) {
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    if (base && typeof base === "object") {
      const out = { ...base };
      for (const k in over) {
        if (base[k] && typeof base[k] === "object" && !Array.isArray(base[k])) out[k] = deepMerge(base[k], over[k]);
        else out[k] = over[k];
      }
      return out;
    }
    return over === undefined ? base : over;
  }

  /* ---------- 通用弹窗 ---------- */
  function openModal({ title, body, footer, onMount }) {
    const m = $("#modal");
    m.innerHTML = `
      <div class="modal-head"><h3>${escapeHtml(title)}</h3><button class="modal-close" data-close aria-label="关闭">×</button></div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ""}`;
    m.querySelector("[data-close]").onclick = () => m.close();
    if (onMount) onMount(m);
    if (!m.open) m.showModal();
    return m;
  }

  function fieldHTML(f, value) {
    const v = value == null ? "" : value;
    const req = f.required ? '<span class="req">*</span>' : "";
    const hint = f.hint ? `<div class="hint">${escapeHtml(f.hint)}</div>` : "";
    let control = "";
    if (f.type === "textarea") {
      control = `<textarea name="${f.name}" placeholder="${escapeHtml(f.placeholder || "")}" rows="${f.rows || 3}">${escapeHtml(v)}</textarea>`;
    } else if (f.type === "select") {
      const opts = (f.options || []).map((o) => {
        const ov = typeof o === "object" ? o.value : o;
        const ol = typeof o === "object" ? o.label : o;
        return `<option value="${escapeHtml(ov)}" ${String(ov) === String(v) ? "selected" : ""}>${escapeHtml(ol)}</option>`;
      }).join("");
      control = `<select name="${f.name}">${opts}</select>`;
    } else if (f.type === "file") {
      control = `<input type="file" name="${f.name}" accept="image/*" />
        ${v ? `<img class="cover-preview" src="${v}" alt="封面预览">` : ""}`;
    } else if (f.type === "checkbox") {
      control = `<label style="display:flex;align-items:center;gap:8px;"><input type="checkbox" name="${f.name}" ${v ? "checked" : ""}/> ${escapeHtml(f.checkLabel || "")}</label>`;
    } else {
      const step = f.step ? `step="${f.step}"` : "";
      control = `<input type="${f.type || "text"}" name="${f.name}" value="${escapeHtml(v)}" placeholder="${escapeHtml(f.placeholder || "")}" ${step} />`;
    }
    return `<div class="field"><label>${escapeHtml(f.label)} ${req}</label>${control}${hint}</div>`;
  }

  /**
   * 标准表单弹窗
   * fields: [{name,label,type,options,required,hint,placeholder,rows,step,value,checkLabel}]
   * onSubmit(data) -> 返回 false 则不关闭
   */
  function formModal({ title, fields, values = {}, submitText = "保存", onSubmit, onMount }) {
    const body = fields.map((f) => fieldHTML(f, values[f.name])).join("");
    const footer = `<button class="btn" data-close>取消</button><button class="btn primary" type="submit" form="wbForm">${escapeHtml(submitText)}</button>`;
    const m = openModal({
      title, body, footer,
      onMount(dlg) {
        const form = document.createElement("form");
        form.id = "wbForm";
        form.innerHTML = dlg.querySelector(".modal-body").innerHTML;
        dlg.querySelector(".modal-body").innerHTML = "";
        dlg.querySelector(".modal-body").appendChild(form);
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const data = {};
          for (const f of fields) {
            const input = form.querySelector(`[name="${f.name}"]`);
            if (!input) { data[f.name] = values[f.name] ?? null; continue; }
            if (f.type === "checkbox") data[f.name] = input.checked;
            else if (f.type === "file") data[f.name] = input.files && input.files[0] ? await readImageDataURL(input.files[0]) : (values[f.name] || "");
            else if (f.type === "number") data[f.name] = input.value === "" ? null : Number(input.value);
            else data[f.name] = input.value;
          }
          for (const f of fields) {
            if (f.required && (data[f.name] === "" || data[f.name] == null)) {
              toast("请填写：" + f.label); return;
            }
          }
          const res = onSubmit(data);
          if (res !== false) m.close();
        });
        if (onMount) onMount(form, dlg);
      },
    });
    return m;
  }

  /* confirm 弹窗 */
  function confirmModal({ title, message, danger, confirmText = "确定", onConfirm }) {
    const footer = `<button class="btn" data-close>取消</button><button class="btn ${danger ? "danger" : "primary"}" id="wbConfirmBtn">${escapeHtml(confirmText)}</button>`;
    const m = openModal({ title, body: `<p style="margin:0;color:var(--text-soft)">${escapeHtml(message)}</p>`, footer });
    m.querySelector("#wbConfirmBtn").onclick = () => { onConfirm && onConfirm(); m.close(); };
  }

  /* ---------- 模块注册 ---------- */
  const modules = {};
  function registerModule(name, def) { modules[name] = def; }

  let current = "dashboard";
  function switchModule(name) {
    if (!modules[name]) return;
    current = name;
    $$(".nav-item[data-module]").forEach((n) => n.classList.toggle("active", n.dataset.module === name));
    const def = modules[name];
    $("#moduleTitle").textContent = def.title;
    $("#moduleDesc").textContent = def.desc || "";
    const actions = $("#moduleActions");
    actions.innerHTML = "";
    const body = $("#moduleBody");
    body.innerHTML = "";
    def.render(body, actions);
    localStorage.setItem("wb_last_module", name);
    closeMobileNav();
    if (window.innerWidth <= 1024) closeTodoDrawer();
  }

  /* ---------- 每日待办侧栏 ---------- */
  const MODULE_TAG = { learning: "学习", work: "工作", life: "生活", "": "通用" };
  let todoDate = todayStr();
  let todoFilter = "all";

  function addTodo(text, module = "", sourceId = null) {
    text = (text || "").trim();
    if (!text) return false;
    state.todos.push({ id: uid(), date: todoDate, text, module, sourceId: sourceId || null, done: false, doneAt: null });
    save();
    renderTodos();
    toast("已加入每日待办");
    return true;
  }

  function renderTodos() {
    const list = $("#todoList");
    const items = state.todos.filter((t) => t.date === todoDate);
    const shown = todoFilter === "all" ? items : items.filter((t) => t.module === todoFilter);
    const done = items.filter((t) => t.done).length;
    const total = items.length;
    $("#todoProgressFill").style.width = total ? (done / total) * 100 + "%" : "0%";
    $("#todoProgressText").textContent = `${done} / ${total}`;

    if (!shown.length) {
      list.innerHTML = `<div class="todo-empty">${items.length ? "该分类下暂无待办" : "这一天还没有待办，添加一条吧 👆"}</div>`;
      return;
    }
    list.innerHTML = shown.map((t) => `
      <div class="todo-item ${t.done ? "done" : ""}">
        <input type="checkbox" class="cb" ${t.done ? "checked" : ""} data-id="${t.id}" />
        <div class="todo-main">
          <div class="todo-text">${escapeHtml(t.text)}</div>
          <div class="todo-meta">
            <span class="tag ${t.module || "general"}">${MODULE_TAG[t.module] || "通用"}</span>
            ${t.done && t.doneAt ? `<span style="font-size:11px;color:var(--text-faint)">✓ ${fmtDateCN(t.doneAt.split(" ")[0])}</span>` : ""}
          </div>
        </div>
        <button class="todo-del" data-del="${t.id}" title="删除">🗑</button>
      </div>`).join("");
  }

  function initTodos() {
    $("#todoDate").value = todoDate;
    $("#todoDate").max = todayStr();
    $("#todoDate").addEventListener("change", (e) => { todoDate = e.target.value || todayStr(); renderTodos(); });

    $("#todoAddForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const input = $("#todoInput");
      if (addTodo(input.value, $("#todoModule").value)) input.value = "";
    });

    $("#todoFilters").addEventListener("click", (e) => {
      const b = e.target.closest(".chip");
      if (!b) return;
      todoFilter = b.dataset.filter;
      $$("#todoFilters .chip").forEach((c) => c.classList.toggle("active", c === b));
      renderTodos();
    });

    $("#todoList").addEventListener("click", (e) => {
      const del = e.target.closest("[data-del]");
      if (del) {
        state.todos = state.todos.filter((t) => t.id !== del.dataset.del);
        save(); renderTodos(); return;
      }
      const cb = e.target.closest(".cb");
      if (cb) {
        const t = state.todos.find((x) => x.id === cb.dataset.id);
        if (t) { t.done = cb.checked; t.doneAt = cb.checked ? new Date().toISOString() : null; save(); renderTodos(); }
      }
    });

    // 初始状态：桌面展开，移动端收起
    if (window.innerWidth <= 1024) $("#todoRail").classList.add("closed");
    else $("#todoRail").classList.remove("closed");
    renderTodos();
  }

  /* ---------- 导入 / 导出 / 数据管理 ---------- */
  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `工作台数据_${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("数据已导出");
  }
  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        Object.assign(state, deepMerge(defaultState(), data));
        save();
        switchModule(current);
        renderTodos();
        toast("数据导入成功");
      } catch (e) { toast("导入失败：文件格式不正确"); }
    };
    reader.readAsText(file);
  }

  function dataManager() {
    const body = `
      <div class="field"><label>存储空间占用</label>
        <div class="pill">约 ${(JSON.stringify(state).length / 1024).toFixed(1)} KB</div>
      </div>
      <div class="field"><label>快速操作</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" id="dmExport">⤓ 导出备份</button>
          <button class="btn" id="dmImport">⤒ 导入备份</button>
          <button class="btn danger" id="dmClear">🗑 清空全部数据</button>
        </div>
      </div>`;
    openModal({
      title: "数据管理", body,
      onMount(dlg) {
        dlg.querySelector("#dmExport").onclick = exportData;
        dlg.querySelector("#dmImport").onclick = () => $("#importFile").click();
        dlg.querySelector("#dmClear").onclick = () =>
          confirmModal({
            title: "清空全部数据", message: "将删除学习、工作、生活及待办的所有记录，且无法恢复。确定吗？", danger: true, confirmText: "确认清空",
            onConfirm: () => { Object.assign(state, defaultState()); save(); switchModule(current); renderTodos(); dlg.close(); toast("已清空全部数据"); },
          });
      },
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    const sideDate = $("#sideDate");
    if (sideDate) sideDate.textContent = `${todayStr()} 周${"日一二三四五六"[new Date().getDay()]} ✨`;

    $("#navRail").addEventListener("click", (e) => {
      const b = e.target.closest(".nav-item[data-module]");
      if (b) switchModule(b.dataset.module);
    });
    $("#dataManageBtn").addEventListener("click", () => { closeMobileNav(); dataManager(); });

    const menuToggle = $("#menuToggle");
    if (menuToggle) menuToggle.addEventListener("click", openMobileNav);
    const todoToggle = $("#todoToggle");
    if (todoToggle) todoToggle.addEventListener("click", openTodoDrawer);
    const todoClose = $("#todoClose");
    if (todoClose) todoClose.addEventListener("click", closeTodoDrawer);
    const overlay = $("#navOverlay");
    if (overlay) overlay.addEventListener("click", closeMobileNav);
    const importFile = $("#importFile");
    if (importFile) importFile.addEventListener("change", (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; });

    initTodos();
    const last = localStorage.getItem("wb_last_module");
    switchModule(modules[last] ? last : "dashboard");
  }

  function openMobileNav() { $("#navRail").classList.add("open"); $("#navOverlay").classList.add("show"); }
  function closeMobileNav() { $("#navRail").classList.remove("open"); $("#navOverlay").classList.remove("show"); }
  function openTodoDrawer() { $("#todoRail").classList.remove("closed"); }
  function closeTodoDrawer() { $("#todoRail").classList.add("closed"); }

  document.addEventListener("DOMContentLoaded", init);

  return {
    get state() { return state; },
    save, uid, todayStr, fmtDateCN, escapeHtml, fmtDuration, fmtMoney,
    toast, openModal, formModal, confirmModal, readImageDataURL,
    registerModule, switchModule, addTodo, renderTodos,
    get current() { return current; },
    $ , $$,
  };
})();
