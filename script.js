// ============ STATE ============
let tasks = JSON.parse(localStorage.getItem("mindSyncTasks")) || [];

  totalMinutes: 0;
  sessionsCompleted: 0;
  history: [];
;
let currentView = "dashboard";
let currentTaskFilter = "all";
let wellnessTimerId = null;
let reminderCheckInterval = null;


// ============ CONSTANTS ============
const WORK_DURATION = 25 * 60;
const BREAK_DURATION = 5 * 60;
const WELLNESS_INTERVAL = 30 * 60 * 1000;
const REMINDER_OFFSET = 10 * 60 * 1000;



const WELLNESS_MESSAGES = [
  { emoji: "💧", text: "Time to hydrate! Drink some water." },
  { emoji: "👀", text: "Look away! Focus on something 20ft away." },
  { emoji: "🧘", text: "Stand up and stretch! Your body needs movement." },
  { emoji: "🧠", text: "Take a deep breath. You're doing great!" },
];

// ============ DOM ELEMENTS ============
const sidebar = document.querySelector(".sidebar");
const mainContainer = document.querySelector(".main-container");
const navItems = document.querySelectorAll(".nav-item");
const themeToggle = document.getElementById("theme-toggle");
const greetingText = document.getElementById("greeting-text");
const dateTimeText = document.getElementById("date-time");
const requestNotifBtn = document.getElementById("request-notif-btn");
const taskForm = document.getElementById("task-form");
const toastContainer = document.getElementById("toast-container");
const wellnessModal = document.getElementById("wellness-modal");
const wellnessMessage = document.getElementById("wellness-message");
const wellnessClose = document.getElementById("wellness-close");
const wellnessOk = document.getElementById("wellness-ok");
const focusOverlay = document.getElementById("focus-overlay");
const focusWorkScreen = document.getElementById("focus-work-screen");
const focusBreakScreen = document.getElementById("focus-break-screen");

let currentFilter = "all";
let focusSession = null;
let focusTimerId = null;
let checkRemindersIntervalId = null;
let scheduledReminders = {};

const QUOTES = [
  `"A goal without a timeline is just a dream." – Robert Herjavec`,
  `"Done is better than perfect." – Sheryl Sandberg`,
  `"Simplicity is the ultimate sophistication." – Leonardo da Vinci`,
  `"Focus is the gateway to all thinking." – Nicanor Perlas`,
  `"The successful warrior is the average man, with laser-like focus." – Bruce Lee`,
];

const REMINDER_OFFSET_MINUTES = 10;
const FOCUS_DEFAULT_MINUTES = 120;

let focusStats = JSON.parse(localStorage.getItem("focusStats")) || {
  totalMinutes: 0,
  sessionsCompleted: 0,
  history: [],
};

// Normalize schema from previous versions
tasks = tasks.map((task) => ({
  id: task.id || Date.now().toString(),
  title: task.title || "",
  desc: task.desc || "",
  due: task.due || "",
  estMins: Number.isFinite(task.estMins) ? task.estMins : 30,
  done: task.done || false,
  reminderEnabled: task.reminderEnabled ?? task.reminder ?? false,
  reminderTriggered: task.reminderTriggered || false,
  priority: task.priority || getPriority(task.due, task.estMins || 30),
}));

// --- Initialization ---

document.addEventListener("DOMContentLoaded", init);

function init() {
  normalizeTaskSchema();
  setupNavigation();
  setupTheme();
  setupEventListeners();
  updateDateTime();
  updateDashboardStats();
  renderCurrentView();
  requestNotificationPermission();
  startWellnessReminders();
  startReminderLoop();
  setInterval(updateDateTime, 10000);
}

function normalizeTaskSchema() {
  tasks = tasks.map((t) => ({
    id: t.id || Date.now().toString(),
    title: t.title || "",
    desc: t.desc || "",
    due: t.due || "",
    estMins: t.estMins || 30,
    done: t.done || false,
    reminderEnabled: t.reminderEnabled ?? t.reminder ?? false,
    reminderTriggered: t.reminderTriggered || false,
    priority: t.priority || "Low",
  }));
}

function setupNavigation() {
  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault();
      const view = item.dataset.view;
      switchView(view);
    });
  });
}

function switchView(view) {
  currentView = view;
  navItems.forEach((item) => {
    item.classList.remove("active");
    if (item.dataset.view === view) item.classList.add("active");
  });
  renderCurrentView();
}

function renderCurrentView() {
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
  document.getElementById(`${currentView}-view`).classList.add("active");

  switch (currentView) {
    case "dashboard":
      renderDashboard();
      break;
    case "tasks":
      renderTasksView();
      break;
    case "focus":
      renderFocusSelector();
      break;
    case "analytics":
      renderAnalytics();
      break;
  }
}

function renderDashboard() {
  updateDashboardStats();
  renderDashboardTasks();
  updateProgressRing();
}

function renderDashboardTasks() {
  const container = document.getElementById("dashboard-task-list");
  const incompleteTasks = tasks.filter((t) => !t.done).slice(0, 5);

  container.innerHTML = incompleteTasks.map((t) => createTaskCard(t)).join("");
  container.addEventListener("click", handleTaskCardClick);
}

function updateDashboardStats() {
  const total = tasks.length;
  const completed = tasks.filter((t) => t.done).length;
  const focusHours = Math.floor(focusStats.totalMinutes / 60);

  document.getElementById("stat-total").textContent = total;
  document.getElementById("stat-completed").textContent = completed;
  document.getElementById("stat-focus").textContent = focusHours;
  document.getElementById("stat-sessions").textContent = focusStats.sessionsCompleted;

  updateProgressMetrics();
}

function updateProgressMetrics() {
  const total = tasks.length || 1;
  const completed = tasks.filter((t) => t.done).length;
  const percent = Math.round((completed / total) * 100);

  document.getElementById("progress-percent").textContent = `${percent}%`;
  document.getElementById("progress-tasks").textContent = `${completed} of ${total} tasks completed`;

  const ring = document.getElementById("progress-ring");
  const circumference = 2 * Math.PI * 54;
  const offset = circumference - (percent / 100) * circumference;
  if (ring) ring.style.strokeDashoffset = offset;
}

function updateProgressRing() {
  updateProgressMetrics();
}

function renderTasksView() {
  renderTaskFilters();
  renderTasksList();
}

function renderTaskFilters() {
  const filterBtns = document.querySelectorAll(".filter-btn");
  filterBtns.forEach((btn) => {
    btn.classList.remove("active");
    if (btn.dataset.filter === currentTaskFilter) btn.classList.add("active");
    btn.addEventListener("click", () => {
      currentTaskFilter = btn.dataset.filter;
      renderTasksList();
    });
  });
}

function renderTasksList() {
  const container = document.getElementById("tasks-list");
  const filtered = filterTasksList(currentTaskFilter);

  container.innerHTML = filtered.map((t) => createTaskCard(t)).join("");
  container.addEventListener("click", handleTaskCardClick);
}

function filterTasksList(filter) {
  const now = new Date();
  return tasks.filter((t) => {
    if (filter === "all") return true;
    if (filter === "today") {
      const due = new Date(t.due);
      return due.toDateString() === now.toDateString() && !t.done;
    }
    if (filter === "critical") {
      const due = new Date(t.due);
      const diff = due - now;
      return diff > 0 && diff <= 24 * 60 * 60 * 1000 && !t.done;
    }
    if (filter === "overdue") {
      const due = new Date(t.due);
      return due < now && !t.done;
    }
    if (filter === "completed") return t.done;
    return true;
  });
}

function createTaskCard(task) {
  const due = new Date(task.due);
  const timeStr = isNaN(due.getTime()) ? "Invalid" : formatTime(due);
  const priority = getPriority(task.due, task.estMins);
  const reminderIcon = task.reminderEnabled ? "🔔" : "";

  return `
    <div class="task-card ${priority.toLowerCase()}" data-id="${task.id}">
      <div class="task-header">
        <h3 class="task-title">${reminderIcon} ${task.title}</h3>
        <span class="task-priority-badge priority-${priority.toLowerCase()}">${priority}</span>
      </div>
      ${task.desc ? `<p class="task-desc">${task.desc}</p>` : ""}
      <div class="task-meta">
        <span class="task-due">📅 ${timeStr}</span>
        <span class="task-duration">⏱ ${task.estMins}m</span>
      </div>
      <div class="task-actions-buttons">
        <button class="task-btn btn-focus" data-action="focus">Focus</button>
        <button class="task-btn btn-done" data-action="done">${task.done ? "✓ Undo" : "Done"}</button>
        <button class="task-btn btn-delete" data-action="delete">Delete</button>
      </div>
    </div>
  `;
}

function handleTaskCardClick(e) {
  const btn = e.target.closest(".task-btn");
  if (!btn) return;

  const card = e.target.closest(".task-card");
  const taskId = card.dataset.id;
  const action = btn.dataset.action;

  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;

  if (action === "focus") startFocusMode(taskId);
  if (action === "done") {
    task.done = !task.done;
    saveTasks();
    renderTasksView();
    updateDashboardStats();
  }
  if (action === "delete") {
    tasks = tasks.filter((t) => t.id !== taskId);
    saveTasks();
    renderTasksView();
    updateDashboardStats();
  }
}

function renderFocusSelector() {
  const container = document.getElementById("focus-selector");
  const activeTasks = tasks.filter((t) => !t.done);

  container.innerHTML = activeTasks.length
    ? activeTasks
        .map(
          (t) => `
    <div class="focus-task-card" data-id="${t.id}">
      <h3>${t.title}</h3>
      <p class="text-secondary">${t.desc || "No description"}</p>
      <button class="btn-primary" style="width:100%; margin-top:12px;">Start Focus</button>
    </div>
  `
        )
        .join("")
    : "<p>No active tasks. Create a task first!</p>";

  container.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn-primary");
    if (btn) {
      const card = e.target.closest(".focus-task-card");
      startFocusMode(card.dataset.id);
    }
  });
}

function startFocusMode(taskId) {
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return;

  focusSession = {
    taskId,
    mode: "work",
    timeLeft: WORK_DURATION,
    isPaused: false,
    sessionsCompleted: 0,
  };

  focusOverlay.classList.remove("hidden");
  focusWorkScreen.classList.add("active");
  focusBreakScreen.classList.remove("active");

  updateFocusUI();
  focusTimerId = setInterval(updateFocusTimer, 1000);
  document.addEventListener("visibilitychange", onFocusTabChange);
  window.addEventListener("blur", onFocusFocusChange);

  showToast(`Starting focus session on: ${task.title}`, "info");
}

function updateFocusUI() {
  const task = tasks.find((t) => t.id === focusSession.taskId);
  if (!task) return;

  document.getElementById("focus-task-title").textContent = task.title;
  document.getElementById("focus-mode-label").textContent =
    focusSession.mode === "work" ? "Work Time 💪" : "Break Time 🌟";

  const mins = Math.floor(focusSession.timeLeft / 60);
  const secs = focusSession.timeLeft % 60;
  const timeStr = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  if (focusSession.mode === "work") {
    document.getElementById("focus-timer-text").textContent = timeStr;
    updateTimerRing("timer-progress", WORK_DURATION, focusSession.timeLeft);
  } else {
    document.getElementById("break-timer-text").textContent = timeStr;
    updateTimerRing("break-timer-progress", BREAK_DURATION, focusSession.timeLeft);
  }
}

function updateTimerRing(ringId, total, remaining) {
  const ring = document.getElementById(ringId);
  if (!ring) return;
  const circumference = 2 * Math.PI * 90;
  const progress = remaining / total;
  ring.style.strokeDashoffset = circumference * (1 - progress);
}

function updateFocusTimer() {
  if (!focusSession || focusSession.isPaused) return;

  focusSession.timeLeft--;
  updateFocusUI();

  if (focusSession.timeLeft <= 0) {
    if (focusSession.mode === "work") {
      completeWorkSession();
    } else {
      completeBreakSession();
    }
  }
}

function completeWorkSession() {
  focusSession.mode = "break";
  focusSession.timeLeft = BREAK_DURATION;
  focusSession.sessionsCompleted++;

  focusWorkScreen.classList.remove("active");
  focusBreakScreen.classList.add("active");

  showToast("Great job! Time for a break.", "success");
  playNotification("Work session complete!");
}

function completeBreakSession() {
  const stats = focusStats;
  stats.totalMinutes += WORK_DURATION / 60;
  stats.sessionsCompleted = focusSession.sessionsCompleted;
  stats.history.push({
    taskId: focusSession.taskId,
    date: new Date().toISOString(),
    duration: WORK_DURATION / 60,
  });

  localStorage.setItem("focusStats", JSON.stringify(stats));

  endFocusMode();
  showToast("Focus session completed! Great work! 🎉", "success");
}

function endFocusMode() {
  if (focusTimerId) clearInterval(focusTimerId);
  document.removeEventListener("visibilitychange", onFocusTabChange);
  window.removeEventListener("blur", onFocusFocusChange);

  focusSession = null;
  focusOverlay.classList.add("hidden");
  updateDashboardStats();
  renderCurrentView();
}

function onFocusTabChange() {
  if (document.hidden && focusSession) {
    showToast("⚠ Stay focused! You're leaving the tab.", "warning");
  }
}

function onFocusFocusChange() {
  if (focusSession) {
    showToast("⚠ Stay focused! Keep your eyes on the task.", "warning");
  }
}

function renderAnalytics() {
  const totalMinutes = focusStats.totalMinutes;
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;

  document.getElementById("analytics-total-focus").textContent = `${hours}h ${mins}m`;
  document.getElementById("analytics-sessions").textContent = focusStats.sessionsCompleted;

  const avgFocus =
    focusStats.sessionsCompleted > 0
      ? Math.round(focusStats.totalMinutes / focusStats.sessionsCompleted)
      : 0;
  document.getElementById("analytics-avg-focus").textContent = `${avgFocus}m`;

  const weeklyPercent = Math.min(100, (focusStats.sessionsCompleted / 5) * 100);
  document.getElementById("analytics-weekly").textContent = `${weeklyPercent}%`;

  renderFocusHistory();
}

function renderFocusHistory() {
  const container = document.getElementById("focus-history-list");
  const history = focusStats.history.slice(-10).reverse();

  container.innerHTML =
    history.length > 0
      ? history
          .map((h) => {
            const task = tasks.find((t) => t.id === h.taskId);
            const title = task ? task.title : "Unknown Task";
            const date = new Date(h.date).toLocaleDateString();
            return `
        <div class="history-item">
          <div class="history-item-title">${title}</div>
          <div class="history-item-meta">${date} • ${h.duration} min</div>
        </div>
      `;
          })
          .join("")
      : "<p class='text-secondary'>No focus sessions yet. Start a session to see history!</p>";
}

function setupTheme() {
  const isDark = localStorage.getItem("darkMode") === "true";
  if (isDark) {
    document.body.classList.add("dark-mode");
    themeToggle.textContent = "☀️";
  }

  themeToggle.addEventListener("click", () => {
    document.body.classList.toggle("dark-mode");
    const isDarkNow = document.body.classList.contains("dark-mode");
    localStorage.setItem("darkMode", isDarkNow);
    themeToggle.textContent = isDarkNow ? "☀️" : "🌙";
  });
}

function setupEventListeners() {
  taskForm.addEventListener("submit", handleAddTask);
  requestNotifBtn.addEventListener("click", requestNotificationPermission);

  document.getElementById("focus-exit-btn").addEventListener("click", endFocusMode);
  document.getElementById("break-exit-btn").addEventListener("click", endFocusMode);

  document.getElementById("focus-pause-btn").addEventListener("click", () => {
    focusSession.isPaused = !focusSession.isPaused;
    document.getElementById("focus-pause-btn").textContent = focusSession.isPaused ? "Resume" : "Pause";
  });

  document.getElementById("break-pause-btn").addEventListener("click", () => {
    focusSession.isPaused = !focusSession.isPaused;
    document.getElementById("break-pause-btn").textContent = focusSession.isPaused ? "Resume" : "Pause";
  });

  document.getElementById("focus-skip-btn").addEventListener("click", completeWorkSession);
  document.getElementById("break-next-btn").addEventListener("click", completeBreakSession);

  document.getElementById("add-task-btn-dashboard").addEventListener("click", () => {
    switchView("tasks");
  });

  wellnessClose.addEventListener("click", () => wellnessModal.classList.add("hidden"));
  wellnessOk.addEventListener("click", () => wellnessModal.classList.add("hidden"));
}

function handleAddTask(e) {
  e.preventDefault();

  const title = document.getElementById("task-title").value.trim();
  const desc = document.getElementById("task-desc").value.trim();
  const due = document.getElementById("task-due").value;
  const estMins = parseInt(document.getElementById("task-est-time").value) || 30;
  const reminderEnabled = document.getElementById("task-reminder").checked;

  if (!title || !due) {
    showToast("Title and due date are required!", "error");
    return;
  }

  const newTask = {
    id: String(Date.now()),
    title,
    desc,
    due,
    estMins,
    done: false,
    reminderEnabled,
    reminderTriggered: false,
    priority: getPriority(due, estMins),
  };

  tasks.push(newTask);
  saveTasks();

  taskForm.reset();
  showToast("Task added successfully! 🎉", "success");
  renderTasksView();
  updateDashboardStats();
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) {
    showToast("Your browser doesn't support notifications.", "info");
    return;
  }

  if (Notification.permission === "granted") {
    showToast("Notifications already enabled! 🔔", "success");
    return;
  }

  const permission = await Notification.requestPermission();
  if (permission === "granted") {
    showToast("Notifications enabled! 🔔", "success");
  }
}

function startReminderLoop() {
  checkAllReminders();
  reminderCheckInterval = setInterval(checkAllReminders, 60 * 1000);
}

function checkAllReminders() {
  const now = new Date();
  tasks.forEach((task) => {
    if (!task.reminderEnabled || task.done || task.reminderTriggered) return;

    const due = new Date(task.due);
    if (isNaN(due.getTime())) return;

    const timeUntilDue = due - now;

    if (timeUntilDue <= 0 || (timeUntilDue > 0 && timeUntilDue <= REMINDER_OFFSET)) {
      triggerReminder(task);
    }
  });
}

function triggerReminder(task) {
  const due = new Date(task.due);
  const timeStr = formatTime(due);

  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("⏰ Task Reminder", {
      body: `${task.title} is due at ${timeStr}`,
      tag: task.id,
    });
  } else {
    showToast(`⏰ Reminder: ${task.title} is due at ${timeStr}`, "info");
  }

  task.reminderTriggered = true;
  saveTasks();
  playNotification();
}

function startWellnessReminders() {
  if (!focusSession) {
    wellnessTimerId = setTimeout(() => {
      if (focusSession && focusSession.mode === "work") {
        showWellnessReminder();
      }
      startWellnessReminders();
    }, WELLNESS_INTERVAL);
  }
}

function showWellnessReminder() {
  const msg = WELLNESS_MESSAGES[Math.floor(Math.random() * WELLNESS_MESSAGES.length)];
  wellnessMessage.innerHTML = `<div style="font-size: 3rem; margin-bottom: 16px;">${msg.emoji}</div><p>${msg.text}</p>`;
  wellnessModal.classList.remove("hidden");
}

function saveTasks() {
  localStorage.setItem("mindSyncTasks", JSON.stringify(tasks));
  checkAllReminders();
}

function getPriority(dueStr, estMins) {
  const due = new Date(dueStr);
  const now = new Date();
  const diff = due - now;

  if (diff < 0) return "High";
  if (diff <= 24 * 60 * 60 * 1000) return "High";
  if (estMins > 60) return "Medium";
  return "Low";
}

function formatTime(date) {
  if (isNaN(date.getTime())) return "Invalid";
  return date.toLocaleDateString() + " " + date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function updateDateTime() {
  const now = new Date();
  const hour = now.getHours();
  let greeting = "Good Morning";
  if (hour >= 12) greeting = "Good Afternoon";
  if (hour >= 18) greeting = "Good Evening";

  greetingText.textContent = `${greeting}! 👋`;
  dateTimeText.textContent = now.toLocaleDateString() + " " + now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function showToast(message, type = "info") {
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.innerHTML = `<span>${message}</span>`;

  toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.animation = "slideInRight 0.3s ease forwards";
  }, 0);

  setTimeout(() => {
    toast.remove();
  }, 3000);
}

function playNotification() {
  try {
    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = 800;
    oscillator.type = "sine";

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.5);
  } catch (e) {
    console.log("Audio notification not available");
  }
}