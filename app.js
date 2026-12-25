const SUPABASE_URL = "https://brasuwuxxtdptlcpdjqm.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_EImslDE3Ey75P_4u7Rv8gQ_dLWXJUU2";
const AUTH_STORAGE_KEY = "planner_brena_auth_session";

let authSession = JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || "null");

const STORAGE_KEY = "planner_brena_2027_v2";
const DAYS_OF_WEEK = ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"];
const SHORT_DAYS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const defaultState = {
  theme: "dark",
  activeTab: "hoje",
  dailyGoal: "",
  taskFilter: "todas",
  tasks: [],
  kanban: [],
  reviews: [],
  questionLogs: [],
  sessions: [],
  schedule: [],
  exams: [],
  activeExamId: "",
  simulados: [],
  courses: [],
  activeCourseId: "",
  notes: [],
  activeNoteId: "",
  calendarEvents: [],
  habits: [],
  supabase: {
    url: "",
    anonKey: "",
    syncKey: ""
  }
};

let state = loadState();

let timerInterval = null;
let timerMode = "stopwatch";
let pomoPhase = "focus";
let elapsedSeconds = 0;
let remainingSeconds = 25 * 60;
let notePreviewVisible = true;

let calViewYear = new Date().getFullYear();
let calViewMonth = new Date().getMonth();
let calSelectedDate = todayIso();

let charts = {
  subjectTime: null,
  subjectQuestions: null,
  simulados: null
};

function cloneDefaultState() {
  return JSON.parse(JSON.stringify(defaultState));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw);
    const base = cloneDefaultState();
    return {
      ...base,
      ...parsed,
      theme: parsed.theme === "light" || parsed.theme === "dark" ? parsed.theme : "dark",
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      kanban: Array.isArray(parsed.kanban) ? parsed.kanban : [],
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : [],
      questionLogs: Array.isArray(parsed.questionLogs) ? parsed.questionLogs : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : [],
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      simulados: Array.isArray(parsed.simulados) ? parsed.simulados : [],
      courses: Array.isArray(parsed.courses) ? parsed.courses : [],
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
      habits: Array.isArray(parsed.habits) ? parsed.habits : [],
      supabase: { ...base.supabase, ...(parsed.supabase || {}) }
    };
  } catch {
    return cloneDefaultState();
  }
}

function saveState(statusMsg = "Salvo localmente") {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  const statusEl = document.getElementById("syncStatusText");
  if (statusEl) statusEl.textContent = statusMsg;
}

function uid() {
  if (window.crypto && typeof window.crypto.randomUUID === "function") {
    return window.crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text ?? "";
  return div.innerHTML;
}

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatHMS(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = String(Math.floor(sec / 3600)).padStart(2, "0");
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(sec % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

function formatDurationShort(totalSec) {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}min`;
  return `${m}min`;
}

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") {
    window.lucide.createIcons();
  }
}

function applyTheme() {
  const isDark = state.theme === "dark";
  document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
  document.body.classList.toggle("dark-mode", isDark);

  const btn = document.getElementById("themeToggleBtn");
  if (btn) {
    btn.innerHTML = `<i data-lucide="${isDark ? "sun" : "moon"}" id="themeIcon"></i>`;
    refreshIcons();
  }

  if (state.activeTab === "dashboard-concursos") {
    renderDashboardConcursos();
  }
}

function switchTab(tabName) {
  state.activeTab = tabName;
  saveState();

  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });

  document.querySelectorAll(".tab-panel").forEach((panel) => {
    panel.classList.toggle("active", panel.id === `tab-${tabName}`);
  });

  const activeBtn = document.querySelector(`.nav-item[data-tab="${tabName}"]`);
  const titleEl = document.getElementById("pageTitle");
  if (activeBtn && titleEl) {
    const label = activeBtn.querySelector("span");
    if (label) titleEl.textContent = label.textContent;
  }

  if (tabName === "calendario") renderCalendarAndHabits();
  if (tabName === "dashboard-concursos") renderDashboardConcursos();
  if (tabName === "cursos") renderCoursesSection();
  if (tabName === "anotacoes") renderNotesSection();

  closeSidebar();
}

function openSidebar() {
  document.getElementById("sidebar")?.classList.add("open");
  document.getElementById("overlay")?.classList.add("show");
}

function closeSidebar() {
  document.getElementById("sidebar")?.classList.remove("open");
  document.getElementById("overlay")?.classList.remove("show");
}

// === ABA 1: CHECKLIST DIÁRIO ===
function renderTasks() {
  const listEl = document.getElementById("taskList");
  if (!listEl) return;

  const filtered = state.tasks.filter((t) => {
    if (state.taskFilter === "pendentes") return !t.done;
    if (state.taskFilter === "concluidas") return t.done;
    return true;
  });

  listEl.innerHTML = "";

  if (filtered.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhuma tarefa por aqui neste filtro.</li>`;
  } else {
    filtered.forEach((task) => {
      const li = document.createElement("li");
      li.className = "task-item";
      li.innerHTML = `
        <div class="task-left">
          <input type="checkbox" ${task.done ? "checked" : ""} aria-label="Concluir tarefa" />
          <span class="task-title ${task.done ? "done" : ""}">${escapeHtml(task.title)}</span>
          <span class="priority-tag priority-${task.priority}">${escapeHtml(task.priority)}</span>
        </div>
        <button class="icon-btn delete-task-btn" type="button" title="Excluir tarefa" aria-label="Excluir tarefa">
          <i data-lucide="trash-2"></i>
        </button>
      `;

      li.querySelector('input[type="checkbox"]').addEventListener("change", (e) => {
        task.done = e.target.checked;
        saveState();
        renderTasks();
      });

      li.querySelector(".delete-task-btn").addEventListener("click", () => {
        state.tasks = state.tasks.filter((item) => item.id !== task.id);
        saveState();
        renderTasks();
      });

      listEl.appendChild(li);
    });
  }

  updateTodayStats();
  refreshIcons();
}

function updateTodayStats() {
  const total = state.tasks.length;
  const done = state.tasks.filter((t) => t.done).length;
  const pct = total === 0 ? 0 : Math.round((done / total) * 100);
  const highOpen = state.tasks.filter((t) => !t.done && t.priority === "alta").length;

  const badge = document.getElementById("todayProgressBadge");
  const bar = document.getElementById("todayProgressBar");
  const doneEl = document.getElementById("statTasksDone");
  const highEl = document.getElementById("statHighPriority");

  if (badge) badge.textContent = `${pct}%`;
  if (bar) bar.style.width = `${pct}%`;
  if (doneEl) doneEl.textContent = `${done}/${total}`;
  if (highEl) highEl.textContent = String(highOpen);
}

// === CALENDÁRIO & HABIT TRACKER ===
function formatIsoDate(year, monthIndex, day) {
  const m = String(monthIndex + 1).padStart(2, "0");
  const d = String(day).padStart(2, "0");
  return `${year}-${m}-${d}`;
}

function renderCalendarGrid() {
  const labelEl = document.getElementById("calMonthLabel");
  const gridEl = document.getElementById("calDaysGrid");
  if (!labelEl || !gridEl) return;

  const monthDate = new Date(calViewYear, calViewMonth, 1);
  const monthFormatter = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" });
  const rawLabel = monthFormatter.format(monthDate);
  labelEl.textContent = rawLabel.charAt(0).toUpperCase() + rawLabel.slice(1);

  const datesWithEvents = new Set(state.calendarEvents.map((ev) => ev.date));

  const firstWeekday = (monthDate.getDay() + 6) % 7;
  const daysInMonth = new Date(calViewYear, calViewMonth + 1, 0).getDate();
  const prevMonthDays = new Date(calViewYear, calViewMonth, 0).getDate();

  gridEl.innerHTML = "";

  for (let i = firstWeekday - 1; i >= 0; i--) {
    const dayNum = prevMonthDays - i;
    const prevMonth = calViewMonth === 0 ? 11 : calViewMonth - 1;
    const prevYear = calViewMonth === 0 ? calViewYear - 1 : calViewYear;
    const iso = formatIsoDate(prevYear, prevMonth, dayNum);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day-btn other-month";
    btn.innerHTML = `<span>${dayNum}</span>${datesWithEvents.has(iso) ? `<span class="cal-dot"></span>` : ""}`;
    btn.addEventListener("click", () => {
      calViewYear = prevYear;
      calViewMonth = prevMonth;
      calSelectedDate = iso;
      const dateInp = document.getElementById("calEventDateInput");
      if (dateInp) dateInp.value = iso;
      renderCalendarAndHabits();
    });
    gridEl.appendChild(btn);
  }

  for (let day = 1; day <= daysInMonth; day++) {
    const iso = formatIsoDate(calViewYear, calViewMonth, day);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `cal-day-btn ${iso === calSelectedDate ? "selected" : ""}`;
    btn.innerHTML = `<span>${day}</span>${datesWithEvents.has(iso) ? `<span class="cal-dot"></span>` : ""}`;
    btn.addEventListener("click", () => {
      calSelectedDate = iso;
      const dateInp = document.getElementById("calEventDateInput");
      if (dateInp) dateInp.value = iso;
      renderCalendarAndHabits();
    });
    gridEl.appendChild(btn);
  }

  const totalRendered = gridEl.children.length;
  const trailing = totalRendered % 7 === 0 ? 0 : 7 - (totalRendered % 7);
  for (let d = 1; d <= trailing; d++) {
    const nextMonth = calViewMonth === 11 ? 0 : calViewMonth + 1;
    const nextYear = calViewMonth === 11 ? calViewYear + 1 : calViewYear;
    const iso = formatIsoDate(nextYear, nextMonth, d);

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cal-day-btn other-month";
    btn.innerHTML = `<span>${d}</span>${datesWithEvents.has(iso) ? `<span class="cal-dot"></span>` : ""}`;
    btn.addEventListener("click", () => {
      calViewYear = nextYear;
      calViewMonth = nextMonth;
      calSelectedDate = iso;
      const dateInp = document.getElementById("calEventDateInput");
      if (dateInp) dateInp.value = iso;
      renderCalendarAndHabits();
    });
    gridEl.appendChild(btn);
  }
}

function renderCalendarDayEvents() {
  const titleEl = document.getElementById("calSelectedDayTitle");
  const listEl = document.getElementById("calDayEventsList");
  if (!titleEl || !listEl) return;

  const [y, m, d] = calSelectedDate.split("-");
  titleEl.textContent = `Eventos em ${d}/${m}/${y}`;

  const events = state.calendarEvents
    .filter((ev) => ev.date === calSelectedDate)
    .sort((a, b) => (a.time || "").localeCompare(b.time || ""));

  listEl.innerHTML = "";
  if (events.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhum evento registrado para este dia.</li>`;
  } else {
    events.forEach((ev) => {
      const li = document.createElement("li");
      li.className = "cal-event-item";
      li.innerHTML = `
        <div class="question-meta">
          <strong>${escapeHtml(ev.title)}</strong>
          <small>${ev.time ? `${escapeHtml(ev.time)} • ` : ""}${escapeHtml(ev.note || "Sem observações")}</small>
        </div>
        <button type="button" class="icon-btn icon-btn-sm del-cal-ev" title="Excluir evento">
          <i data-lucide="trash-2"></i>
        </button>
      `;
      li.querySelector(".del-cal-ev").addEventListener("click", () => {
        state.calendarEvents = state.calendarEvents.filter((item) => item.id !== ev.id);
        saveState();
        renderCalendarAndHabits();
      });
      listEl.appendChild(li);
    });
  }

  refreshIcons();
}

function renderHabits() {
  const container = document.getElementById("habitListContainer");
  if (!container) return;

  container.innerHTML = "";
  if (state.habits.length === 0) {
    container.innerHTML = `<p class="muted">Nenhum hábito criado ainda. Adicione um acima para acompanhar sua semana.</p>`;
    return;
  }

  state.habits.forEach((habit) => {
    if (!Array.isArray(habit.days) || habit.days.length !== 7) {
      habit.days = [false, false, false, false, false, false, false];
    }

    const row = document.createElement("div");
    row.className = "habit-row";

    const nameDiv = document.createElement("div");
    nameDiv.innerHTML = `<strong>${escapeHtml(habit.name)}</strong>`;
    row.appendChild(nameDiv);

    SHORT_DAYS.forEach((dayLabel, idx) => {
      const cell = document.createElement("div");
      cell.style.display = "flex";
      cell.style.flexDirection = "column";
      cell.style.alignItems = "center";
      cell.style.gap = "2px";

      const span = document.createElement("span");
      span.className = "habit-day-label";
      span.textContent = dayLabel;

      const chk = document.createElement("input");
      chk.type = "checkbox";
      chk.className = "habit-check";
      chk.checked = Boolean(habit.days[idx]);
      chk.ariaLabel = `${habit.name} - ${dayLabel}`;
      chk.addEventListener("change", (e) => {
        habit.days[idx] = e.target.checked;
        saveState();
      });

      cell.appendChild(span);
      cell.appendChild(chk);
      row.appendChild(cell);
    });

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "icon-btn icon-btn-sm";
    delBtn.title = "Excluir hábito";
    delBtn.innerHTML = `<i data-lucide="trash-2"></i>`;
    delBtn.addEventListener("click", () => {
      state.habits = state.habits.filter((h) => h.id !== habit.id);
      saveState();
      renderHabits();
    });

    row.appendChild(delBtn);
    container.appendChild(row);
  });

  refreshIcons();
}

function renderCalendarAndHabits() {
  renderCalendarGrid();
  renderCalendarDayEvents();
  renderHabits();
}

// === ABA 3: CONCURSOS & EDITAL VERTICALIZADO ===
function ensureActiveExam() {
  if (state.exams.length === 0) {
    state.activeExamId = "";
    return null;
  }
  const found = state.exams.find((ex) => ex.id === state.activeExamId);
  if (!found) {
    state.activeExamId = state.exams[0].id;
    return state.exams[0];
  }
  return found;
}

function renderExams() {
  const select = document.getElementById("examSelect");
  const workspace = document.getElementById("examWorkspace");
  if (!select || !workspace) return;

  const activeExam = ensureActiveExam();

  if (state.exams.length === 0) {
    select.innerHTML = `<option value="">Nenhum concurso cadastrado</option>`;
    workspace.style.display = "none";
    return;
  }

  workspace.style.display = "grid";
  select.innerHTML = state.exams
    .map((ex) => `<option value="${ex.id}" ${ex.id === activeExam.id ? "selected" : ""}>${escapeHtml(ex.name)}</option>`)
    .join("");

  const topics = Array.isArray(activeExam.topics) ? activeExam.topics : [];
  const totalTopics = topics.length;
  const theoryDone = topics.filter((t) => t.theory).length;
  const pct = totalTopics === 0 ? 0 : Math.round((theoryDone / totalTopics) * 100);

  let qCorrect = 0;
  let qWrong = 0;
  topics.forEach((t) => {
    qCorrect += Number(t.correct) || 0;
    qWrong += Number(t.wrong) || 0;
  });
  const qTotal = qCorrect + qWrong;
  const accPct = qTotal === 0 ? 0 : Math.round((qCorrect / qTotal) * 100);

  document.getElementById("examProgressBadge").textContent = `${pct}%`;
  document.getElementById("examProgressBar").style.width = `${pct}%`;
  document.getElementById("examTotalTopics").textContent = String(totalTopics);
  document.getElementById("examTheoryDone").textContent = `${theoryDone}/${totalTopics}`;
  document.getElementById("examQuestionsCount").textContent = String(qTotal);
  document.getElementById("examAccuracyPct").textContent = `${accPct}%`;

  const container = document.getElementById("editalTopicsContainer");
  container.innerHTML = "";

  if (topics.length === 0) {
    container.innerHTML = `<p class="muted">Nenhum tópico adicionado neste edital ainda.</p>`;
    refreshIcons();
    return;
  }

  const grouped = new Map();
  topics.forEach((t) => {
    const subj = t.subject || "Geral";
    if (!grouped.has(subj)) grouped.set(subj, []);
    grouped.get(subj).push(t);
  });

  grouped.forEach((subjTopics, subjName) => {
    const groupEl = document.createElement("div");
    groupEl.className = "subject-group";
    groupEl.innerHTML = `<div class="subject-group-title">${escapeHtml(subjName)}</div>`;

    subjTopics.forEach((t) => {
      const card = document.createElement("div");
      card.className = "topic-card";
      card.innerHTML = `
        <div class="topic-top">
          <strong>${escapeHtml(t.title)}</strong>
          <button type="button" class="icon-btn icon-btn-sm del-topic" title="Excluir tópico" aria-label="Excluir tópico">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
        <div class="topic-checks">
          <label><input type="checkbox" class="chk-theory" ${t.theory ? "checked" : ""} /> Teoria</label>
          <label><input type="checkbox" class="chk-summary" ${t.summary ? "checked" : ""} /> Resumo</label>
          <label><input type="checkbox" class="chk-rev1" ${t.rev1 ? "checked" : ""} /> Rev 1</label>
          <label><input type="checkbox" class="chk-rev2" ${t.rev2 ? "checked" : ""} /> Rev 2</label>
          <label><input type="checkbox" class="chk-rev3" ${t.rev3 ? "checked" : ""} /> Rev 3</label>
        </div>
        <div class="topic-q-form">
          <span>Acertos:</span>
          <input type="number" min="0" class="q-ok-input" value="${Number(t.correct) || 0}" aria-label="Acertos no tópico" />
          <span>Erros:</span>
          <input type="number" min="0" class="q-err-input" value="${Number(t.wrong) || 0}" aria-label="Erros no tópico" />
          <button type="button" class="btn btn-secondary btn-xs save-topic-q">Salvar Q.</button>
        </div>
      `;

      card.querySelector(".chk-theory").addEventListener("change", (e) => {
        t.theory = e.target.checked;
        saveState();
        renderExams();
      });
      card.querySelector(".chk-summary").addEventListener("change", (e) => {
        t.summary = e.target.checked;
        saveState();
      });
      card.querySelector(".chk-rev1").addEventListener("change", (e) => {
        t.rev1 = e.target.checked;
        saveState();
      });
      card.querySelector(".chk-rev2").addEventListener("change", (e) => {
        t.rev2 = e.target.checked;
        saveState();
      });
      card.querySelector(".chk-rev3").addEventListener("change", (e) => {
        t.rev3 = e.target.checked;
        saveState();
      });

      card.querySelector(".save-topic-q").addEventListener("click", () => {
        t.correct = Math.max(0, Number(card.querySelector(".q-ok-input").value) || 0);
        t.wrong = Math.max(0, Number(card.querySelector(".q-err-input").value) || 0);
        saveState();
        renderExams();
      });

      card.querySelector(".del-topic").addEventListener("click", () => {
        activeExam.topics = activeExam.topics.filter((item) => item.id !== t.id);
        saveState();
        renderExams();
      });

      groupEl.appendChild(card);
    });

    container.appendChild(groupEl);
  });

  refreshIcons();
}

// === ABA 2: DASHBOARD DE CONCURSOS ===
function getConcursoSessions() {
  return state.sessions.filter((s) => (s.track || "concurso") === "concurso");
}

function getAllConcursoQuestions() {
  const list = [];

  state.questionLogs.forEach((q) => {
    list.push({
      subject: q.subject || "Geral",
      topic: q.topic || "",
      correct: Number(q.correct) || 0,
      wrong: Number(q.wrong) || 0
    });
  });

  state.exams.forEach((ex) => {
    (ex.topics || []).forEach((t) => {
      const ok = Number(t.correct) || 0;
      const err = Number(t.wrong) || 0;
      if (ok > 0 || err > 0) {
        list.push({
          subject: t.subject || ex.name || "Edital",
          topic: t.title || "",
          correct: ok,
          wrong: err
        });
      }
    });
  });

  return list;
}

function renderHeatmap() {
  const wrap = document.getElementById("heatmapGrid");
  if (!wrap) return;

  const secondsByDate = new Map();
  getConcursoSessions().forEach((s) => {
    if (!s.isoDate) return;
    secondsByDate.set(s.isoDate, (secondsByDate.get(s.isoDate) || 0) + (Number(s.seconds) || 0));
  });

  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(start.getDate() - 83);

  const grid = document.createElement("div");
  grid.className = "heatmap-grid";

  for (let w = 0; w < 12; w++) {
    const col = document.createElement("div");
    col.className = "heatmap-week";

    for (let d = 0; d < 7; d++) {
      const curr = new Date(start);
      curr.setDate(start.getDate() + w * 7 + d);
      const iso = curr.toISOString().split("T")[0];
      const mins = Math.round((secondsByDate.get(iso) || 0) / 60);

      let lv = 0;
      if (mins >= 180) lv = 4;
      else if (mins >= 90) lv = 3;
      else if (mins >= 30) lv = 2;
      else if (mins > 0) lv = 1;

      const cell = document.createElement("div");
      cell.className = `heatmap-cell lv-${lv}`;
      cell.title = `${iso}: ${mins}min de estudo`;
      col.appendChild(cell);
    }

    grid.appendChild(col);
  }

  wrap.innerHTML = "";
  wrap.appendChild(grid);
}

function renderSimulados() {
  const listEl = document.getElementById("simuladoList");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (state.simulados.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhum simulado cadastrado ainda.</li>`;
  } else {
    state.simulados.forEach((sim) => {
      const li = document.createElement("li");
      li.className = "sim-item";
      li.innerHTML = `
        <div class="question-meta">
          <strong>${escapeHtml(sim.title)}</strong>
          <small>${escapeHtml(sim.date || "")}</small>
        </div>
        <div class="move-btns">
          <span class="acc-pill">${escapeHtml(String(sim.score))}%</span>
          <button type="button" class="icon-btn icon-btn-sm del-sim" title="Excluir simulado">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;
      li.querySelector(".del-sim").addEventListener("click", () => {
        state.simulados = state.simulados.filter((item) => item.id !== sim.id);
        saveState();
        renderDashboardConcursos();
      });
      listEl.appendChild(li);
    });
  }
  refreshIcons();
}

function renderWeaknesses(qList) {
  const listEl = document.getElementById("weaknessList");
  if (!listEl) return;

  const map = new Map();
  qList.forEach((q) => {
    const key = q.topic ? `${q.subject} — ${q.topic}` : q.subject;
    const prev = map.get(key) || { label: key, correct: 0, wrong: 0 };
    prev.correct += q.correct;
    prev.wrong += q.wrong;
    map.set(key, prev);
  });

  const ranked = Array.from(map.values())
    .map((item) => {
      const total = item.correct + item.wrong;
      const pct = total > 0 ? Math.round((item.correct / total) * 100) : 0;
      return { ...item, total, pct };
    })
    .filter((item) => item.total > 0)
    .sort((a, b) => a.pct - b.pct || b.wrong - a.wrong)
    .slice(0, 6);

  listEl.innerHTML = "";
  if (ranked.length === 0) {
    listEl.innerHTML = `<li class="muted">Registre questões para ver onde você tem mais dificuldade.</li>`;
    return;
  }

  ranked.forEach((item) => {
    const li = document.createElement("li");
    li.className = "weakness-item";
    li.innerHTML = `
      <div class="question-meta">
        <strong>${escapeHtml(item.label)}</strong>
        <small>${item.correct} acertos / ${item.wrong} erros (${item.total} questões)</small>
      </div>
      <span class="acc-pill">${item.pct}%</span>
    `;
    listEl.appendChild(li);
  });
}

function renderDashboardConcursos() {
  const concSessions = getConcursoSessions();
  const todayStr = todayIso();
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 7);

  let todaySec = 0;
  let weekSec = 0;
  const minsBySubject = new Map();

  concSessions.forEach((s) => {
    const sec = Number(s.seconds) || 0;
    if (s.isoDate === todayStr) todaySec += sec;
    if (s.isoDate && new Date(`${s.isoDate}T00:00:00`) >= sevenDaysAgo) weekSec += sec;

    const subj = s.subject || "Geral";
    minsBySubject.set(subj, (minsBySubject.get(subj) || 0) + Math.round(sec / 60));
  });

  const qList = getAllConcursoQuestions();
  let totalOk = 0;
  let totalErr = 0;
  const qBySubject = new Map();

  qList.forEach((q) => {
    totalOk += q.correct;
    totalErr += q.wrong;
    const prev = qBySubject.get(q.subject) || { ok: 0, err: 0 };
    prev.ok += q.correct;
    prev.err += q.wrong;
    qBySubject.set(q.subject, prev);
  });

  const qTotal = totalOk + totalErr;
  const accPct = qTotal === 0 ? 0 : Math.round((totalOk / qTotal) * 100);

  const kpiToday = document.getElementById("kpiTimeToday");
  const kpiWeek = document.getElementById("kpiTimeWeek");
  const kpiQ = document.getElementById("kpiQuestionsTotal");
  const kpiAcc = document.getElementById("kpiAccuracyRate");

  if (kpiToday) kpiToday.textContent = formatDurationShort(todaySec);
  if (kpiWeek) kpiWeek.textContent = formatDurationShort(weekSec);
  if (kpiQ) kpiQ.textContent = String(qTotal);
  if (kpiAcc) kpiAcc.textContent = `${accPct}%`;

  renderHeatmap();
  renderSimulados();
  renderWeaknesses(qList);

  if (!window.Chart) return;

  const isDark = state.theme === "dark";
  const textColor = isDark ? "#f7f7f7" : "#111111";
  const gridColor = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.08)";

  const subjTimeCanvas = document.getElementById("subjectTimeChart");
  if (subjTimeCanvas) {
    const subjLabels = Array.from(minsBySubject.keys());
    const subjValues = Array.from(minsBySubject.values());
    if (charts.subjectTime) charts.subjectTime.destroy();
    charts.subjectTime = new Chart(subjTimeCanvas, {
      type: "bar",
      data: {
        labels: subjLabels.length ? subjLabels : ["Sem dados"],
        datasets: [{
          label: "Minutos",
          data: subjValues.length ? subjValues : [0],
          backgroundColor: "#ff6a00",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    });
  }

  const subjQCanvas = document.getElementById("subjectQuestionsChart");
  if (subjQCanvas) {
    const qSubjects = Array.from(qBySubject.keys());
    const qOkArr = qSubjects.map((k) => qBySubject.get(k).ok);
    const qErrArr = qSubjects.map((k) => qBySubject.get(k).err);
    if (charts.subjectQuestions) charts.subjectQuestions.destroy();
    charts.subjectQuestions = new Chart(subjQCanvas, {
      type: "bar",
      data: {
        labels: qSubjects.length ? qSubjects : ["Sem dados"],
        datasets: [
          {
            label: "Acertos",
            data: qOkArr.length ? qOkArr : [0],
            backgroundColor: "#22c55e",
            borderRadius: 6
          },
          {
            label: "Erros",
            data: qErrArr.length ? qErrArr : [0],
            backgroundColor: "#ef4444",
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: textColor } } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    });
  }

  const simCanvas = document.getElementById("simuladosChart");
  if (simCanvas) {
    const simOrdered = [...state.simulados].reverse();
    if (charts.simulados) charts.simulados.destroy();
    charts.simulados = new Chart(simCanvas, {
      type: "line",
      data: {
        labels: simOrdered.length ? simOrdered.map((s) => s.title) : ["Sem simulados"],
        datasets: [{
          label: "Desempenho (%)",
          data: simOrdered.length ? simOrdered.map((s) => Number(s.score) || 0) : [0],
          borderColor: "#ff6a00",
          backgroundColor: "rgba(255, 106, 0, 0.22)",
          tension: 0.3,
          fill: true
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: textColor }, grid: { display: false } },
          y: { min: 0, max: 100, ticks: { color: textColor }, grid: { color: gridColor } }
        }
      }
    });
  }
}

// === ABA 4: KANBAN ===
function moveKanbanCard(id, newStatus) {
  const card = state.kanban.find((c) => c.id === id);
  if (!card) return;
  card.status = newStatus;
  saveState();
  renderKanban();
}

function renderKanban() {
  const cols = {
    todo: document.getElementById("col-todo"),
    doing: document.getElementById("col-doing"),
    done: document.getElementById("col-done")
  };
  if (!cols.todo) return;

  cols.todo.innerHTML = "";
  cols.doing.innerHTML = "";
  cols.done.innerHTML = "";

  const counts = { todo: 0, doing: 0, done: 0 };

  state.kanban.forEach((card) => {
    const status = ["todo", "doing", "done"].includes(card.status) ? card.status : "todo";
    counts[status]++;

    const el = document.createElement("div");
    el.className = "kanban-card";
    el.draggable = true;
    el.dataset.id = card.id;

    el.innerHTML = `
      <div class="kanban-card-top">
        <span class="kanban-card-title">${escapeHtml(card.title)}</span>
        <span class="priority-tag priority-${card.priority}">${escapeHtml(card.priority)}</span>
      </div>
      ${card.category ? `<small class="muted">${escapeHtml(card.category)}</small>` : ""}
      <div class="kanban-card-actions">
        <div class="move-btns">
          ${status !== "todo" ? `<button type="button" class="btn btn-secondary btn-xs move-left">←</button>` : ""}
          ${status !== "done" ? `<button type="button" class="btn btn-secondary btn-xs move-right">→</button>` : ""}
        </div>
        <button type="button" class="btn btn-secondary btn-xs del-card" title="Excluir card">
          <i data-lucide="trash-2"></i>
        </button>
      </div>
    `;

    el.addEventListener("dragstart", (e) => {
      e.dataTransfer.setData("text/plain", card.id);
    });

    const leftBtn = el.querySelector(".move-left");
    if (leftBtn) {
      leftBtn.addEventListener("click", () => {
        moveKanbanCard(card.id, status === "done" ? "doing" : "todo");
      });
    }

    const rightBtn = el.querySelector(".move-right");
    if (rightBtn) {
      rightBtn.addEventListener("click", () => {
        moveKanbanCard(card.id, status === "todo" ? "doing" : "done");
      });
    }

    el.querySelector(".del-card").addEventListener("click", () => {
      state.kanban = state.kanban.filter((item) => item.id !== card.id);
      saveState();
      renderKanban();
    });

    cols[status].appendChild(el);
  });

  const cTodo = document.getElementById("countTodo");
  const cDoing = document.getElementById("countDoing");
  const cDone = document.getElementById("countDone");
  if (cTodo) cTodo.textContent = String(counts.todo);
  if (cDoing) cDoing.textContent = String(counts.doing);
  if (cDone) cDone.textContent = String(counts.done);

  refreshIcons();
}

function setupKanbanDragDrop() {
  document.querySelectorAll(".kanban-dropzone").forEach((zone) => {
    zone.addEventListener("dragover", (e) => {
      e.preventDefault();
      zone.classList.add("drag-over");
    });

    zone.addEventListener("dragleave", () => {
      zone.classList.remove("drag-over");
    });

    zone.addEventListener("drop", (e) => {
      e.preventDefault();
      zone.classList.remove("drag-over");
      const id = e.dataTransfer.getData("text/plain");
      const colStatus = zone.parentElement?.dataset?.status;
      if (id && colStatus) {
        moveKanbanCard(id, colStatus);
      }
    });
  });
}

// === ABA 5: REVISÕES E QUESTÕES ===
function renderReviews() {
  const listEl = document.getElementById("reviewList");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (state.reviews.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhuma revisão agendada ainda.</li>`;
  } else {
    state.reviews.forEach((rev) => {
      const li = document.createElement("li");
      li.className = `review-item ${rev.done ? "done-review" : ""}`;
      li.innerHTML = `
        <div class="review-meta">
          <strong>${escapeHtml(rev.subject)} — ${escapeHtml(rev.topic)}</strong>
          <small>Data: ${escapeHtml(rev.date)} • ${escapeHtml(rev.cycle)}</small>
        </div>
        <div class="move-btns">
          <button type="button" class="btn btn-xs ${rev.done ? "btn-secondary" : "btn-primary"} toggle-rev">
            ${rev.done ? "Feita" : "Concluir"}
          </button>
          <button type="button" class="icon-btn icon-btn-sm del-rev" title="Excluir">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;

      li.querySelector(".toggle-rev").addEventListener("click", () => {
        rev.done = !rev.done;
        saveState();
        renderReviews();
      });

      li.querySelector(".del-rev").addEventListener("click", () => {
        state.reviews = state.reviews.filter((r) => r.id !== rev.id);
        saveState();
        renderReviews();
      });

      listEl.appendChild(li);
    });
  }

  refreshIcons();
}

function renderQuestions() {
  const listEl = document.getElementById("questionList");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (state.questionLogs.length === 0) {
    listEl.innerHTML = `<div class="muted">Nenhuma bateria de questões registrada ainda.</div>`;
  } else {
    state.questionLogs.forEach((q) => {
      const total = (Number(q.correct) || 0) + (Number(q.wrong) || 0);
      const pct = total > 0 ? Math.round((Number(q.correct) / total) * 100) : 0;

      const div = document.createElement("div");
      div.className = "question-item";
      div.innerHTML = `
        <div class="question-meta">
          <strong>${escapeHtml(q.subject)}${q.topic ? ` • ${escapeHtml(q.topic)}` : ""}</strong>
          <small>${q.correct} acertos / ${q.wrong} erros (${total} questões)</small>
        </div>
        <div class="move-btns">
          <span class="acc-pill">${pct}%</span>
          <button type="button" class="icon-btn icon-btn-sm del-q" title="Excluir">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;

      div.querySelector(".del-q").addEventListener("click", () => {
        state.questionLogs = state.questionLogs.filter((item) => item.id !== q.id);
        saveState();
        renderQuestions();
      });

      listEl.appendChild(div);
    });
  }

  refreshIcons();
}

// === ABA 6: CRONÔMETRO, POMODORO E CRONOGRAMA ===
function updateTimerDisplay() {
  const display = document.getElementById("timerDisplay");
  const label = document.getElementById("timerPhaseLabel");
  if (!display) return;

  if (timerMode === "stopwatch") {
    display.textContent = formatHMS(elapsedSeconds);
    if (label) label.textContent = "Modo Cronômetro Livre";
  } else {
    display.textContent = formatHMS(remainingSeconds);
    if (label) label.textContent = pomoPhase === "focus" ? "Pomodoro: Tempo de Foco" : "Pomodoro: Pausa";
  }
}

function beepAlert() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = 880;
    osc.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      ctx.close();
    }, 350);
  } catch {
    // Ignora se bloqueado pelo navegador
  }
}

function recordSession(track, subject, seconds) {
  state.sessions.unshift({
    id: uid(),
    track,
    subject,
    seconds,
    isoDate: todayIso(),
    createdAt: new Date().toLocaleDateString("pt-BR")
  });
  saveState();
  renderSessions();
  if (track === "curso" && state.activeTab === "cursos") {
    renderCoursesSection();
  }
}

function startTimer() {
  if (timerInterval) return;

  timerInterval = setInterval(() => {
    if (timerMode === "stopwatch") {
      elapsedSeconds++;
    } else if (remainingSeconds > 0) {
      remainingSeconds--;
    } else {
      beepAlert();
      const focusMin = Math.max(1, Number(document.getElementById("pomoFocusMin")?.value) || 25);
      const breakMin = Math.max(1, Number(document.getElementById("pomoBreakMin")?.value) || 5);
      if (pomoPhase === "focus") {
        recordSession(
          document.getElementById("timerTrackSelect")?.value || "concurso",
          document.getElementById("timerSubjectInput")?.value.trim() || "Foco Pomodoro",
          focusMin * 60
        );
        pomoPhase = "break";
        remainingSeconds = breakMin * 60;
      } else {
        pomoPhase = "focus";
        remainingSeconds = focusMin * 60;
      }
    }
    updateTimerDisplay();
  }, 1000);
}

function pauseTimer() {
  clearInterval(timerInterval);
  timerInterval = null;
}

function resetTimer() {
  pauseTimer();
  if (timerMode === "stopwatch") {
    elapsedSeconds = 0;
  } else {
    const focusMin = Math.max(1, Number(document.getElementById("pomoFocusMin")?.value) || 25);
    pomoPhase = "focus";
    remainingSeconds = focusMin * 60;
  }
  updateTimerDisplay();
}

function saveCurrentTimerSession() {
  const focusMin = Math.max(1, Number(document.getElementById("pomoFocusMin")?.value) || 25);
  const secToSave =
    timerMode === "stopwatch"
      ? elapsedSeconds
      : focusMin * 60 - remainingSeconds;

  if (secToSave < 10) {
    alert("Estude pelo menos alguns segundos antes de salvar a sessão.");
    return;
  }

  const track = document.getElementById("timerTrackSelect")?.value || "concurso";
  const subject = document.getElementById("timerSubjectInput")?.value.trim() || "Estudo Geral";

  recordSession(track, subject, secToSave);
  resetTimer();
}

function renderSessions() {
  const listEl = document.getElementById("sessionList");
  if (!listEl) return;

  listEl.innerHTML = "";
  if (state.sessions.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhuma sessão salva ainda.</li>`;
    return;
  }

  state.sessions.slice(0, 12).forEach((s) => {
    const li = document.createElement("li");
    li.className = "session-item";
    li.innerHTML = `
      <div class="question-meta">
        <strong>${escapeHtml(s.subject)}</strong>
        <small>${s.track === "curso" ? "Curso Livre" : "Concurso"} • ${escapeHtml(s.createdAt)}</small>
      </div>
      <span class="acc-pill">${formatDurationShort(s.seconds)}</span>
    `;
    listEl.appendChild(li);
  });
}

function renderSchedule() {
  const grid = document.getElementById("scheduleGrid");
  if (!grid) return;

  grid.innerHTML = "";
  DAYS_OF_WEEK.forEach((day) => {
    const col = document.createElement("div");
    col.className = "day-column";
    col.innerHTML = `<h4>${day}</h4>`;

    const items = state.schedule.filter((item) => item.day === day);
    if (items.length === 0) {
      col.innerHTML += `<p class="muted">Livre</p>`;
    } else {
      items.forEach((item) => {
        const div = document.createElement("div");
        div.className = "sched-item";
        div.innerHTML = `
          <div class="sched-item-top">
            <span>${escapeHtml(item.title)}</span>
            <button type="button" class="del-sched" title="Remover" aria-label="Remover bloco">×</button>
          </div>
          <small class="muted">${item.time ? `${escapeHtml(item.time)} • ` : ""}${item.track === "curso" ? "Curso" : "Concurso"}</small>
        `;
        div.querySelector(".del-sched").addEventListener("click", () => {
          state.schedule = state.schedule.filter((x) => x.id !== item.id);
          saveState();
          renderSchedule();
        });
        col.appendChild(div);
      });
    }

    grid.appendChild(col);
  });
}

// === ABA 7: MEUS CURSOS ===
function ensureActiveCourse() {
  if (state.courses.length === 0) {
    state.activeCourseId = "";
    return null;
  }
  const found = state.courses.find((c) => c.id === state.activeCourseId);
  if (!found) {
    state.activeCourseId = state.courses[0].id;
    return state.courses[0];
  }
  return found;
}

function renderCoursesSection() {
  const listEl = document.getElementById("coursesList");
  if (!listEl) return;

  let totalLessons = 0;
  let doneLessons = 0;

  state.courses.forEach((c) => {
    const lessons = Array.isArray(c.lessons) ? c.lessons : [];
    totalLessons += lessons.length;
    doneLessons += lessons.filter((l) => l.done).length;
  });

  const generalPct = totalLessons === 0 ? 0 : Math.round((doneLessons / totalLessons) * 100);
  const courseTimeSec = state.sessions
    .filter((s) => s.track === "curso")
    .reduce((acc, s) => acc + (Number(s.seconds) || 0), 0);

  const kpiCount = document.getElementById("courseKpiCount");
  const kpiLessons = document.getElementById("courseKpiLessons");
  const kpiPct = document.getElementById("courseKpiPct");
  const kpiTime = document.getElementById("courseKpiTime");

  if (kpiCount) kpiCount.textContent = String(state.courses.length);
  if (kpiLessons) kpiLessons.textContent = `${doneLessons}/${totalLessons}`;
  if (kpiPct) kpiPct.textContent = `${generalPct}%`;
  if (kpiTime) kpiTime.textContent = formatDurationShort(courseTimeSec);

  const activeCourse = ensureActiveCourse();
  listEl.innerHTML = "";

  if (state.courses.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhum curso criado ainda.</li>`;
  } else {
    state.courses.forEach((course) => {
      const lessons = Array.isArray(course.lessons) ? course.lessons : [];
      const cDone = lessons.filter((l) => l.done).length;
      const cPct = lessons.length === 0 ? 0 : Math.round((cDone / lessons.length) * 100);

      const li = document.createElement("li");
      li.className = `course-card-item ${activeCourse && course.id === activeCourse.id ? "active" : ""}`;
      li.innerHTML = `
        <div class="topic-top">
          <strong>${escapeHtml(course.title)}</strong>
          <span class="badge">${cPct}%</span>
        </div>
        ${course.description ? `<small class="muted">${escapeHtml(course.description)}</small>` : ""}
        <div class="progress-track" style="margin-bottom:0;height:6px;">
          <div class="progress-fill" style="width:${cPct}%;"></div>
        </div>
      `;

      li.addEventListener("click", () => {
        state.activeCourseId = course.id;
        saveState();
        renderCoursesSection();
      });

      listEl.appendChild(li);
    });
  }

  const builderArea = document.getElementById("courseBuilderArea");
  if (!builderArea) return;

  if (!activeCourse) {
    document.getElementById("selectedCourseTitle").textContent = "Selecione ou crie um curso";
    document.getElementById("selectedCourseDesc").textContent = "Adicione módulos e aulas para acompanhar o avanço.";
    document.getElementById("selectedCoursePct").textContent = "0%";
    document.getElementById("selectedCourseBar").style.width = "0%";
    builderArea.style.display = "none";
    return;
  }

  builderArea.style.display = "block";
  const lessons = Array.isArray(activeCourse.lessons) ? activeCourse.lessons : [];
  const cDone = lessons.filter((l) => l.done).length;
  const cPct = lessons.length === 0 ? 0 : Math.round((cDone / lessons.length) * 100);

  document.getElementById("selectedCourseTitle").textContent = activeCourse.title;
  document.getElementById("selectedCourseDesc").textContent = activeCourse.description || "Ambiente livre de estudo";
  document.getElementById("selectedCoursePct").textContent = `${cPct}%`;
  document.getElementById("selectedCourseBar").style.width = `${cPct}%`;

  const lessonsUl = document.getElementById("courseLessonsList");
  lessonsUl.innerHTML = "";

  if (lessons.length === 0) {
    lessonsUl.innerHTML = `<li class="muted">Nenhuma aula adicionada neste curso ainda.</li>`;
  } else {
    lessons.forEach((lesson) => {
      const li = document.createElement("li");
      li.className = "lesson-item";
      li.innerHTML = `
        <div class="task-left">
          <input type="checkbox" ${lesson.done ? "checked" : ""} />
          <div class="question-meta">
            <span class="task-title ${lesson.done ? "done" : ""}">${escapeHtml(lesson.title)}</span>
            ${lesson.module ? `<small>${escapeHtml(lesson.module)}</small>` : ""}
          </div>
        </div>
        <button type="button" class="icon-btn icon-btn-sm del-lesson" title="Excluir aula">
          <i data-lucide="trash-2"></i>
        </button>
      `;

      li.querySelector('input[type="checkbox"]').addEventListener("change", (e) => {
        lesson.done = e.target.checked;
        saveState();
        renderCoursesSection();
      });

      li.querySelector(".del-lesson").addEventListener("click", () => {
        activeCourse.lessons = activeCourse.lessons.filter((item) => item.id !== lesson.id);
        saveState();
        renderCoursesSection();
      });

      lessonsUl.appendChild(li);
    });
  }

  refreshIcons();
}

// === ABA 8: ANOTAÇÕES (ESTILO NOTION) ===
function ensureActiveNote() {
  if (state.notes.length === 0) {
    state.activeNoteId = "";
    return null;
  }
  const found = state.notes.find((n) => n.id === state.activeNoteId);
  if (!found) {
    state.activeNoteId = state.notes[0].id;
    return state.notes[0];
  }
  return found;
}

function renderNotePreview(text) {
  const box = document.getElementById("notePreviewBox");
  if (!box) return;
  box.style.display = notePreviewVisible ? "block" : "none";
  if (!notePreviewVisible) return;

  const lines = String(text ?? "").split("\n");
  let html = "";
  let inList = false;

  lines.forEach((rawLine) => {
    const line = rawLine.trimEnd();
    if (line.startsWith("# ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<h3>${escapeHtml(line.slice(2))}</h3>`;
    } else if (line.startsWith("- [ ] ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<div class="note-check-row"><input type="checkbox" disabled /><span>${escapeHtml(line.slice(6))}</span></div>`;
    } else if (line.startsWith("- [x] ") || line.startsWith("- [X] ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<div class="note-check-row"><input type="checkbox" checked disabled /><span class="task-title done">${escapeHtml(line.slice(6))}</span></div>`;
    } else if (line.startsWith("- ")) {
      if (!inList) { html += "<ul>"; inList = true; }
      html += `<li>${escapeHtml(line.slice(2))}</li>`;
    } else if (line.startsWith("> ")) {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<blockquote>${escapeHtml(line.slice(2))}</blockquote>`;
    } else if (line.trim() === "") {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<br />`;
    } else {
      if (inList) { html += "</ul>"; inList = false; }
      html += `<p>${escapeHtml(line)}</p>`;
    }
  });

  if (inList) html += "</ul>";
  box.innerHTML = html || `<p class="muted">Pré-visualização de blocos vazia.</p>`;
}

function renderNotesSection() {
  const listEl = document.getElementById("notesList");
  if (!listEl) return;

  const query = (document.getElementById("noteSearchInput")?.value || "").trim().toLowerCase();
  const filtered = state.notes.filter((n) => {
    const hay = `${n.title || ""} ${n.tag || ""} ${n.content || ""}`.toLowerCase();
    return !query || hay.includes(query);
  });

  const activeNote = ensureActiveNote();
  listEl.innerHTML = "";

  if (filtered.length === 0) {
    listEl.innerHTML = `<li class="muted">Nenhuma página encontrada.</li>`;
  } else {
    filtered.forEach((note) => {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `note-item-btn ${activeNote && note.id === activeNote.id ? "active" : ""}`;
      btn.innerHTML = `
        <strong>${escapeHtml(note.title || "Sem título")}</strong>
        <small>${escapeHtml(note.tag || "Geral")}</small>
      `;
      btn.addEventListener("click", () => {
        state.activeNoteId = note.id;
        saveState();
        renderNotesSection();
      });
      li.appendChild(btn);
      listEl.appendChild(li);
    });
  }

  const emptyEl = document.getElementById("noteEditorEmpty");
  const editorBox = document.getElementById("noteEditorBox");

  if (!activeNote) {
    if (emptyEl) emptyEl.style.display = "block";
    if (editorBox) editorBox.style.display = "none";
    return;
  }

  if (emptyEl) emptyEl.style.display = "none";
  if (editorBox) editorBox.style.display = "block";

  const titleInp = document.getElementById("noteTitleInput");
  const tagInp = document.getElementById("noteTagInput");
  const contentInp = document.getElementById("noteContentInput");
  if (titleInp) titleInp.value = activeNote.title || "";
  if (tagInp) tagInp.value = activeNote.tag || "";
  if (contentInp) contentInp.value = activeNote.content || "";
  renderNotePreview(activeNote.content || "");
  refreshIcons();
}

// === SUPABASE SYNC ===
async function loginWithEmail(email, password) {
  const res = await fetch(`${SUPABASE_URL.replace(/\/+$/, "")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ email, password })
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error_description || data.msg || "E-mail ou senha inválidos.");
  }

  authSession = {
    access_token: data.access_token,
    user: data.user
  };
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(authSession));
}

function applyAuthUI() {
  const gate = document.getElementById("authGate");
  if (!gate) return;

  if (authSession && authSession.access_token && authSession.user) {
    gate.style.display = "none";
    document.body.classList.remove("locked");
  } else {
    gate.style.display = "grid";
    document.body.classList.add("locked");
  }
}

async function syncWithSupabase() {
  if (!authSession || !authSession.access_token || !authSession.user) {
    applyAuthUI();
    return;
  }

  const endpoint = `${SUPABASE_URL.replace(/\/+$/, "")}/rest/v1/planner_sync`;
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${authSession.access_token}`,
    "Content-Type": "application/json",
    Prefer: "return=representation"
  };

  try {
    const userId = authSession.user.id;
    const getRes = await fetch(
      `${endpoint}?user_id=eq.${encodeURIComponent(userId)}&select=payload,updated_at`,
      { headers }
    );

    if (getRes.status === 401) {
      authSession = null;
      localStorage.removeItem(AUTH_STORAGE_KEY);
      applyAuthUI();
      alert("Sua sessão expirou. Faça login novamente.");
      return;
    }

    if (!getRes.ok) throw new Error("Erro ao consultar Supabase");
    const rows = await getRes.json();

    if (rows.length > 0 && rows[0].payload) {
      const base = cloneDefaultState();
      state = { ...base, ...rows[0].payload };
      saveState("Sincronizado com Supabase");
      renderAll();
    } else {
      const upsertRes = await fetch(`${endpoint}?on_conflict=user_id`, {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify([{
          user_id: userId,
          payload: state,
          updated_at: new Date().toISOString()
        }])
      });
      if (!upsertRes.ok) throw new Error("Erro ao enviar dados");
      saveState("Enviado para o Supabase");
    }

    alert("Sincronização concluída!");
  } catch (err) {
    console.error(err);
    alert("Erro ao sincronizar. Verifique o console (F12) ou faça login novamente.");
  }
}

function renderAll() {
  applyTheme();
  switchTab(state.activeTab);
  const goalInp = document.getElementById("dailyGoalInput");
  if (goalInp) goalInp.value = state.dailyGoal || "";
  document.querySelectorAll("[data-task-filter]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.taskFilter === state.taskFilter);
  });
  renderTasks();
  renderCalendarAndHabits();
  renderExams();
  renderKanban();
  renderReviews();
  renderQuestions();
  renderSessions();
  renderSchedule();
  renderCoursesSection();
  renderNotesSection();
  updateTimerDisplay();
  refreshIcons();
}

document.addEventListener("DOMContentLoaded", () => {
  applyAuthUI();
  renderAll();
  setupKanbanDragDrop();

  // Botão de tema (preto e laranja <-> claro)
  document.getElementById("themeToggleBtn")?.addEventListener("click", () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    saveState();
    applyTheme();
  });

  // Navegação por abas e menu mobile
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.tab) switchTab(btn.dataset.tab);
    });
  });

  document.getElementById("openSidebarBtn")?.addEventListener("click", openSidebar);
  document.getElementById("closeSidebarBtn")?.addEventListener("click", closeSidebar);
  document.getElementById("overlay")?.addEventListener("click", closeSidebar);

  // Sincronização manual no topo
  document.getElementById("syncBtn")?.addEventListener("click", syncWithSupabase);

  document.getElementById("loginForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;
    const errEl = document.getElementById("loginError");
    if (errEl) errEl.textContent = "";

    try {
      await loginWithEmail(email, password);
      applyAuthUI();
      await syncWithSupabase();
    } catch (err) {
      if (errEl) errEl.textContent = err.message;
    }
  });

  document.getElementById("logoutBtn")?.addEventListener("click", () => {
    authSession = null;
    localStorage.removeItem(AUTH_STORAGE_KEY);
    applyAuthUI();
  });

  // Checklist
  document.getElementById("taskForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("taskInput");
    const priority = document.getElementById("taskPriority").value;
    const title = input.value.trim();
    if (!title) return;

    state.tasks.unshift({ id: uid(), title, priority, done: false });
    input.value = "";
    saveState();
    renderTasks();
  });

  document.querySelectorAll("[data-task-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.taskFilter = btn.dataset.taskFilter;
      document.querySelectorAll("[data-task-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      saveState();
      renderTasks();
    });
  });

  document.getElementById("dailyGoalInput")?.addEventListener("input", (e) => {
    state.dailyGoal = e.target.value;
    saveState();
  });

  // Calendário & Hábitos
  document.getElementById("calPrevBtn")?.addEventListener("click", () => {
    if (calViewMonth === 0) {
      calViewMonth = 11;
      calViewYear--;
    } else {
      calViewMonth--;
    }
    renderCalendarGrid();
  });

  document.getElementById("calNextBtn")?.addEventListener("click", () => {
    if (calViewMonth === 11) {
      calViewMonth = 0;
      calViewYear++;
    } else {
      calViewMonth++;
    }
    renderCalendarGrid();
  });

  document.getElementById("calTodayBtn")?.addEventListener("click", () => {
    const now = new Date();
    calViewYear = now.getFullYear();
    calViewMonth = now.getMonth();
    calSelectedDate = todayIso();
    const dateInp = document.getElementById("calEventDateInput");
    if (dateInp) dateInp.value = calSelectedDate;
    renderCalendarAndHabits();
  });

  document.getElementById("calEventForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const titleEl = document.getElementById("calEventTitleInput");
    const dateEl = document.getElementById("calEventDateInput");
    const timeEl = document.getElementById("calEventTimeInput");
    const noteEl = document.getElementById("calEventNoteInput");

    const title = titleEl.value.trim();
    const date = dateEl.value;
    if (!title || !date) return;

    state.calendarEvents.push({
      id: uid(),
      title,
      date,
      time: timeEl.value,
      note: noteEl.value.trim()
    });

    calSelectedDate = date;
    const [y, m] = date.split("-");
    calViewYear = Number(y);
    calViewMonth = Number(m) - 1;

    titleEl.value = "";
    timeEl.value = "";
    noteEl.value = "";
    saveState();
    renderCalendarAndHabits();
  });

  document.getElementById("habitForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const input = document.getElementById("habitNameInput");
    const name = input.value.trim();
    if (!name) return;

    state.habits.push({
      id: uid(),
      name,
      days: [false, false, false, false, false, false, false]
    });

    input.value = "";
    saveState();
    renderHabits();
  });

  // Concursos & Edital
  document.getElementById("examForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const nameInput = document.getElementById("examNameInput");
    const name = nameInput.value.trim();
    if (!name) return;

    const newExam = { id: uid(), name, topics: [] };
    state.exams.push(newExam);
    state.activeExamId = newExam.id;
    nameInput.value = "";
    saveState();
    renderExams();
  });

  document.getElementById("examSelect")?.addEventListener("change", (e) => {
    state.activeExamId = e.target.value;
    saveState();
    renderExams();
  });

  document.getElementById("deleteExamBtn")?.addEventListener("click", () => {
    const activeExam = ensureActiveExam();
    if (!activeExam) return;
    if (!confirm(`Excluir o concurso "${activeExam.name}" e seus tópicos?`)) return;

    state.exams = state.exams.filter((ex) => ex.id !== activeExam.id);
    state.activeExamId = state.exams[0]?.id || "";
    saveState();
    renderExams();
  });

  document.getElementById("topicForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const activeExam = ensureActiveExam();
    if (!activeExam) return;

    const subjEl = document.getElementById("topicSubjectInput");
    const titleEl = document.getElementById("topicTitleInput");
    const subject = subjEl.value.trim();
    const title = titleEl.value.trim();
    if (!subject || !title) return;

    activeExam.topics.push({
      id: uid(),
      subject,
      title,
      theory: false,
      summary: false,
      rev1: false,
      rev2: false,
      rev3: false,
      correct: 0,
      wrong: 0
    });

    titleEl.value = "";
    saveState();
    renderExams();
  });

  // Simulados
  document.getElementById("simuladoForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const title = document.getElementById("simTitleInput").value.trim();
    const date = document.getElementById("simDateInput").value;
    const score = Math.min(100, Math.max(0, Number(document.getElementById("simScoreInput").value) || 0));
    if (!title) return;

    state.simulados.unshift({ id: uid(), title, date, score });
    document.getElementById("simTitleInput").value = "";
    document.getElementById("simScoreInput").value = "";
    saveState();
    renderDashboardConcursos();
  });

  // Kanban
  document.getElementById("kanbanForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const titleEl = document.getElementById("kanbanTitleInput");
    const catEl = document.getElementById("kanbanCategoryInput");
    const prioEl = document.getElementById("kanbanPriorityInput");

    const title = titleEl.value.trim();
    if (!title) return;

    state.kanban.unshift({
      id: uid(),
      title,
      category: catEl.value.trim(),
      priority: prioEl.value,
      status: "todo"
    });

    titleEl.value = "";
    catEl.value = "";
    saveState();
    renderKanban();
  });

  // Revisões
  document.getElementById("reviewForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const subj = document.getElementById("reviewSubjectInput").value.trim();
    const topic = document.getElementById("reviewTopicInput").value.trim();
    const date = document.getElementById("reviewDateInput").value;
    const cycle = document.getElementById("reviewCycleInput").value;
    if (!subj || !topic) return;

    state.reviews.unshift({ id: uid(), subject: subj, topic, date, cycle, done: false });
    document.getElementById("reviewTopicInput").value = "";
    saveState();
    renderReviews();
  });

  // Questões
  document.getElementById("questionForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const subject = document.getElementById("qSubjectInput").value.trim();
    const topic = document.getElementById("qTopicInput").value.trim();
    const correct = Math.max(0, Number(document.getElementById("qCorrectInput").value) || 0);
    const wrong = Math.max(0, Number(document.getElementById("qWrongInput").value) || 0);
    if (!subject) return;

    state.questionLogs.unshift({ id: uid(), subject, topic, correct, wrong });
    document.getElementById("qTopicInput").value = "";
    document.getElementById("qCorrectInput").value = "0";
    document.getElementById("qWrongInput").value = "0";
    saveState();
    renderQuestions();
  });

  // Cronômetro & Pomodoro
  document.getElementById("modeStopwatchBtn")?.addEventListener("click", () => {
    pauseTimer();
    timerMode = "stopwatch";
    document.getElementById("modeStopwatchBtn").classList.add("active");
    document.getElementById("modePomodoroBtn").classList.remove("active");
    document.getElementById("pomodoroConfig").style.display = "none";
    updateTimerDisplay();
  });

  document.getElementById("modePomodoroBtn")?.addEventListener("click", () => {
    pauseTimer();
    timerMode = "pomodoro";
    pomoPhase = "focus";
    const focusMin = Math.max(1, Number(document.getElementById("pomoFocusMin")?.value) || 25);
    remainingSeconds = focusMin * 60;
    document.getElementById("modePomodoroBtn").classList.add("active");
    document.getElementById("modeStopwatchBtn").classList.remove("active");
    document.getElementById("pomodoroConfig").style.display = "grid";
    updateTimerDisplay();
  });

  document.getElementById("pomoFocusMin")?.addEventListener("change", () => {
    if (timerMode === "pomodoro" && pomoPhase === "focus" && !timerInterval) {
      const focusMin = Math.max(1, Number(document.getElementById("pomoFocusMin")?.value) || 25);
      remainingSeconds = focusMin * 60;
      updateTimerDisplay();
    }
  });

  document.getElementById("startTimerBtn")?.addEventListener("click", startTimer);
  document.getElementById("pauseTimerBtn")?.addEventListener("click", pauseTimer);
  document.getElementById("resetTimerBtn")?.addEventListener("click", resetTimer);
  document.getElementById("saveSessionBtn")?.addEventListener("click", saveCurrentTimerSession);

  // Cronograma Semanal
  document.getElementById("scheduleForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const day = document.getElementById("schedDayInput").value;
    const time = document.getElementById("schedTimeInput").value.trim();
    const title = document.getElementById("schedTitleInput").value.trim();
    const track = document.getElementById("schedTrackInput").value;
    if (!title) return;

    state.schedule.push({ id: uid(), day, time, title, track });
    document.getElementById("schedTitleInput").value = "";
    saveState();
    renderSchedule();
  });

  // Meus Cursos
  document.getElementById("courseForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const titleEl = document.getElementById("courseTitleInput");
    const descEl = document.getElementById("courseDescInput");
    const title = titleEl.value.trim();
    if (!title) return;

    const newCourse = {
      id: uid(),
      title,
      description: descEl.value.trim(),
      lessons: []
    };

    state.courses.push(newCourse);
    state.activeCourseId = newCourse.id;
    titleEl.value = "";
    descEl.value = "";
    saveState();
    renderCoursesSection();
  });

  document.getElementById("lessonForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const activeCourse = ensureActiveCourse();
    if (!activeCourse) return;

    const modEl = document.getElementById("lessonModuleInput");
    const titleEl = document.getElementById("lessonTitleInput");
    const title = titleEl.value.trim();
    if (!title) return;

    activeCourse.lessons.push({
      id: uid(),
      module: modEl.value.trim(),
      title,
      done: false
    });

    titleEl.value = "";
    saveState();
    renderCoursesSection();
  });

  // Anotações
  document.getElementById("newNoteBtn")?.addEventListener("click", () => {
    const newNote = {
      id: uid(),
      title: "Nova página",
      tag: "Geral",
      content: ""
    };
    state.notes.unshift(newNote);
    state.activeNoteId = newNote.id;
    saveState();
    renderNotesSection();
  });

  document.getElementById("noteSearchInput")?.addEventListener("input", () => {
    renderNotesSection();
  });

  document.getElementById("noteTitleInput")?.addEventListener("input", (e) => {
    const note = ensureActiveNote();
    if (!note) return;
    note.title = e.target.value;
    saveState();
    renderNotesSection();
  });

  document.getElementById("noteTagInput")?.addEventListener("input", (e) => {
    const note = ensureActiveNote();
    if (!note) return;
    note.tag = e.target.value;
    saveState();
  });

  document.getElementById("noteContentInput")?.addEventListener("input", (e) => {
    const note = ensureActiveNote();
    if (!note) return;
    note.content = e.target.value;
    saveState();
    renderNotePreview(note.content);
  });

  document.getElementById("deleteNoteBtn")?.addEventListener("click", () => {
    const note = ensureActiveNote();
    if (!note) return;
    state.notes = state.notes.filter((n) => n.id !== note.id);
    state.activeNoteId = state.notes[0]?.id || "";
    saveState();
    renderNotesSection();
  });

  document.querySelectorAll("[data-insert]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const textarea = document.getElementById("noteContentInput");
      if (!textarea) return;
      const prefix = btn.dataset.insert;
      const current = textarea.value;
      textarea.value = current ? `${current}\n${prefix}` : prefix;
      textarea.dispatchEvent(new Event("input"));
      textarea.focus();
    });
  });

  document.getElementById("toggleNotePreviewBtn")?.addEventListener("click", (e) => {
    notePreviewVisible = !notePreviewVisible;
    e.target.classList.toggle("active", notePreviewVisible);
    const note = ensureActiveNote();
    renderNotePreview(note ? note.content : "");
  });
});
