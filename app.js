// ============================================================
// app.js — 動きの担当
//
// このアプリの中心は「状態（state）」という考え方。
//   ・今どのフェーズか（集中 / 短い休憩 / 長い休憩）
//   ・残り時間は何ミリ秒か
//   ・動いているか止まっているか
//   ・何回目の集中か
// これらを1つのオブジェクトにまとめ、状態が変わるたびに
// render() で画面を描き直す。画面を直接いじり回さないのがコツ。
// ============================================================

"use strict";

// ---------- 設定（localStorage に保存される） ----------
const DEFAULT_SETTINGS = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4,
  autoStart: false,
  soundOn: true,
};

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem("pomodoro-settings"));
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  localStorage.setItem("pomodoro-settings", JSON.stringify(settings));
}

// ---------- 記録（完了した集中セッション） ----------
// 1件 = { finishedAt: ISO文字列, minutes: 数値, task: 文字列 }
function loadSessions() {
  try {
    return JSON.parse(localStorage.getItem("pomodoro-sessions")) || [];
  } catch {
    return [];
  }
}

function saveSessions() {
  localStorage.setItem("pomodoro-sessions", JSON.stringify(sessions));
}

// ---------- 状態 ----------
let settings = loadSettings();
let sessions = loadSessions();

const PHASES = {
  focus:      { label: "集中",     minutes: () => settings.focusMinutes },
  shortBreak: { label: "短い休憩", minutes: () => settings.shortBreakMinutes },
  longBreak:  { label: "長い休憩", minutes: () => settings.longBreakMinutes },
};

const state = {
  phase: "focus",        // 今のフェーズ
  cycle: 1,              // 何回目の集中か（1〜cyclesBeforeLongBreak）
  running: false,        // 動いているか
  remainingMs: settings.focusMinutes * 60 * 1000, // 残り時間
  endAt: null,           // 動いているときの「終わる時刻」（ミリ秒）
  timerId: null,         // setInterval の番号
};

// ---------- 画面の部品を取ってくる ----------
const $ = (id) => document.getElementById(id);
const phaseLabel = $("phaseLabel");
const timeLabel = $("timeLabel");
const cycleLabel = $("cycleLabel");
const ringProgress = $("ringProgress");
const startPauseButton = $("startPauseButton");
const taskInput = $("taskInput");

const RING_CIRCUMFERENCE = 553; // SVG 円の円周（style.css と同じ値）

// ---------- 画面を描く ----------
// 状態 → 画面、の一方向だけにする。ボタンの文字もここで決まる。
function render() {
  document.body.dataset.phase = state.phase;
  phaseLabel.textContent = PHASES[state.phase].label;

  const totalSeconds = Math.ceil(state.remainingMs / 1000);
  const mm = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const ss = String(totalSeconds % 60).padStart(2, "0");
  timeLabel.textContent = `${mm}:${ss}`;
  document.title = `${mm}:${ss} ${PHASES[state.phase].label} | ポモドーロ`;

  cycleLabel.textContent =
    state.phase === "longBreak"
      ? "長い休憩中"
      : `${state.cycle} / ${settings.cyclesBeforeLongBreak} 回目`;

  // 円の進み具合: 残り割合だけ線を残す
  const totalMs = PHASES[state.phase].minutes() * 60 * 1000;
  const ratio = totalMs > 0 ? state.remainingMs / totalMs : 0;
  ringProgress.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));

  startPauseButton.textContent = state.running ? "一時停止" : "スタート";
}

// ---------- タイマーの動き ----------
// 「1秒ごとに1減らす」方式は、画面が裏に回ると止まってずれる。
// 代わりに「終わる時刻」を覚えておき、残り = 終わる時刻 - 今、
// と毎回計算する。これなら多少止まっても時刻は正しい。
function tick() {
  state.remainingMs = Math.max(0, state.endAt - Date.now());
  render();
  if (state.remainingMs <= 0) {
    finishPhase();
  }
}

function start() {
  if (state.running) return;
  state.running = true;
  state.endAt = Date.now() + state.remainingMs;
  state.timerId = setInterval(tick, 250);
  render();
}

function pause() {
  if (!state.running) return;
  state.remainingMs = Math.max(0, state.endAt - Date.now());
  stopInterval();
  render();
}

function stopInterval() {
  state.running = false;
  clearInterval(state.timerId);
  state.timerId = null;
  state.endAt = null;
}

// フェーズを切り替えて、そのフェーズの初期時間に戻す
function setPhase(phase) {
  stopInterval();
  state.phase = phase;
  state.remainingMs = PHASES[phase].minutes() * 60 * 1000;
  render();
}

// 次のフェーズを決めるルール:
//   集中 → (規定回数に達したら長い休憩、それ以外は短い休憩)
//   休憩 → 集中（長い休憩のあとは回数を1に戻す）
function nextPhase() {
  if (state.phase === "focus") {
    return state.cycle >= settings.cyclesBeforeLongBreak ? "longBreak" : "shortBreak";
  }
  if (state.phase === "longBreak") {
    state.cycle = 1;
  } else {
    state.cycle += 1;
  }
  return "focus";
}

// 時間が来たとき
function finishPhase() {
  const finished = state.phase;
  stopInterval();
  state.remainingMs = 0;
  render();

  if (finished === "focus") {
    // 完了した集中だけを記録する（スキップでは記録しない）
    sessions.push({
      finishedAt: new Date().toISOString(),
      minutes: settings.focusMinutes,
      task: taskInput.value.trim(),
    });
    saveSessions();
    renderStats();
  }

  notifyFinished(finished);
  setPhase(nextPhase());
  if (settings.autoStart) start();
}

// スキップ: 記録せずに次のフェーズへ
function skip() {
  setPhase(nextPhase());
}

// リセット: 今のフェーズを最初から
function reset() {
  setPhase(state.phase);
}

// ---------- 終了のお知らせ（音・バイブ・通知） ----------
let audioContext = null;

function playBeep() {
  if (!settings.soundOn) return;
  // 音声ファイルを持たず、WebAudio でその場で音を作る
  audioContext = audioContext || new (window.AudioContext || window.webkitAudioContext)();
  const now = audioContext.currentTime;
  [880, 880, 1320].forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.18, now + i * 0.25);
    gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.25 + 0.22);
    osc.connect(gain).connect(audioContext.destination);
    osc.start(now + i * 0.25);
    osc.stop(now + i * 0.25 + 0.25);
  });
}

function notifyFinished(finishedPhase) {
  playBeep();
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);

  const message =
    finishedPhase === "focus" ? "集中おつかれさま！休憩しましょう" : "休憩おわり。次の集中を始めましょう";
  if ("Notification" in window && Notification.permission === "granted") {
    new Notification("ポモドーロタイマー", { body: message, icon: "icons/icon-192-v2.png" });
  }
}

// ---------- 記録の集計と表示 ----------
function dateKey(date) {
  // 日本時間の「その日」で数えるため、ローカルの年月日を使う
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function renderStats() {
  const todayKey = dateKey(new Date());
  const today = sessions.filter((s) => dateKey(new Date(s.finishedAt)) === todayKey);
  $("todayCount").textContent = String(today.length);
  $("todayMinutes").textContent = String(today.reduce((sum, s) => sum + s.minutes, 0));

  // 直近7日間の棒グラフ
  const chart = $("weekChart");
  chart.innerHTML = "";
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const count = sessions.filter((s) => dateKey(new Date(s.finishedAt)) === dateKey(d)).length;
    days.push({ label: "日月火水木金土"[d.getDay()], count });
  }
  const max = Math.max(1, ...days.map((d) => d.count));
  for (const day of days) {
    const wrap = document.createElement("div");
    wrap.className = "week-day";
    wrap.innerHTML =
      `<span class="week-count">${day.count || ""}</span>` +
      `<div class="week-bar" style="height:${(day.count / max) * 52}px"></div>` +
      `<small>${day.label}</small>`;
    chart.appendChild(wrap);
  }

  // 最近の記録（新しい順に5件）
  const list = $("recentList");
  list.innerHTML = "";
  const recent = [...sessions].reverse().slice(0, 5);
  $("emptyMessage").style.display = sessions.length === 0 ? "" : "none";
  for (const session of recent) {
    const li = document.createElement("li");
    const when = new Date(session.finishedAt);
    const timeText =
      `${when.getMonth() + 1}/${when.getDate()} ` +
      `${String(when.getHours()).padStart(2, "0")}:${String(when.getMinutes()).padStart(2, "0")}`;
    const label = session.task ? `${session.task}（${session.minutes}分）` : `集中 ${session.minutes}分`;

    const text = document.createElement("span");
    text.textContent = label;
    const meta = document.createElement("span");
    meta.textContent = timeText;

    const deleteButton = document.createElement("button");
    deleteButton.className = "delete-button";
    deleteButton.type = "button";
    deleteButton.textContent = "削除";
    deleteButton.addEventListener("click", () => {
      sessions = sessions.filter((s) => s !== session);
      saveSessions();
      renderStats();
    });

    li.append(text, meta, deleteButton);
    list.appendChild(li);
  }
}

// ---------- ログの保存・読み込み（CSV） ----------
// 記録はスマホ内（localStorage）にしかないので、CSVファイルとして
// 書き出して控えを取れるようにする。読み込みもできるので、
// 機種変更や別端末への移行にも使える。
function csvEscape(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function exportCsv() {
  if (sessions.length === 0) {
    alert("まだ記録がありません。");
    return;
  }
  const lines = [["完了日時", "やったこと", "集中時間（分）"].map(csvEscape).join(",")];
  for (const session of sessions) {
    lines.push(
      [session.finishedAt, session.task || "", session.minutes].map(csvEscape).join(",")
    );
  }
  // 先頭の \uFEFF は、Excelで開いたときの文字化け防止（BOM）
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const today = new Date();
  const stamp =
    `${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, "0")}` +
    `${String(today.getDate()).padStart(2, "0")}`;
  a.href = url;
  a.download = `pomodoro-log-${stamp}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// CSVの1行を、引用符の中のカンマを区切らないように分解する
function parseCsvLine(line) {
  const cells = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      cells.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells;
}

async function importCsv(file) {
  const text = (await file.text()).replace(/^\uFEFF/, "");
  const lines = text.split(/\r?\n/).filter((line) => line.trim() !== "");
  // 同じ記録を2回読んでも増えないよう、既存の記録と照合する
  const existing = new Set(
    sessions.map((s) => `${s.finishedAt}|${s.task || ""}|${s.minutes}`)
  );
  let added = 0;
  for (const line of lines.slice(1)) {
    // 1行目は見出しなので飛ばす
    const [finishedAt, task, minutesText] = parseCsvLine(line);
    const minutes = parseInt(minutesText, 10);
    if (!finishedAt || Number.isNaN(Date.parse(finishedAt)) || !Number.isFinite(minutes)) {
      continue;
    }
    const key = `${finishedAt}|${task || ""}|${minutes}`;
    if (existing.has(key)) continue;
    existing.add(key);
    sessions.push({ finishedAt, task: task || "", minutes });
    added++;
  }
  sessions.sort((a, b) => a.finishedAt.localeCompare(b.finishedAt));
  saveSessions();
  renderStats();
  alert(added > 0 ? `${added}件の記録を読み込みました。` : "新しい記録はありませんでした。");
}

$("exportCsvButton").addEventListener("click", exportCsv);
$("importCsvButton").addEventListener("click", () => $("importCsvInput").click());
$("importCsvInput").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) importCsv(file);
  event.target.value = ""; // 同じファイルを続けて選べるようにする
});

// ---------- 設定パネル ----------
const settingsDialog = $("settingsDialog");

$("settingsButton").addEventListener("click", () => {
  $("focusMinutes").value = settings.focusMinutes;
  $("shortBreakMinutes").value = settings.shortBreakMinutes;
  $("longBreakMinutes").value = settings.longBreakMinutes;
  $("cyclesBeforeLongBreak").value = settings.cyclesBeforeLongBreak;
  $("autoStart").checked = settings.autoStart;
  $("soundOn").checked = settings.soundOn;
  settingsDialog.showModal();
});

$("closeSettingsButton").addEventListener("click", () => settingsDialog.close());

$("saveSettingsButton").addEventListener("click", () => {
  const num = (id, fallback) => {
    const value = parseInt($(id).value, 10);
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };
  settings = {
    focusMinutes: num("focusMinutes", DEFAULT_SETTINGS.focusMinutes),
    shortBreakMinutes: num("shortBreakMinutes", DEFAULT_SETTINGS.shortBreakMinutes),
    longBreakMinutes: num("longBreakMinutes", DEFAULT_SETTINGS.longBreakMinutes),
    cyclesBeforeLongBreak: num("cyclesBeforeLongBreak", DEFAULT_SETTINGS.cyclesBeforeLongBreak),
    autoStart: $("autoStart").checked,
    soundOn: $("soundOn").checked,
  };
  saveSettings();
  if (state.cycle > settings.cyclesBeforeLongBreak) state.cycle = settings.cyclesBeforeLongBreak;
  if (!state.running) setPhase(state.phase); // 止まっているときは新しい長さを反映
  settingsDialog.close();
});

// ---------- ボタン ----------
startPauseButton.addEventListener("click", () => {
  // 通知の許可は、ユーザーが操作したタイミングでしか聞けない
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
  state.running ? pause() : start();
});
$("skipButton").addEventListener("click", skip);
$("resetButton").addEventListener("click", reset);

// ---------- PWA: Service Worker の登録 ----------
// Service Worker は「オフラインでも開けるようにファイルをキャッシュする」
// 裏側のプログラム。https か localhost でしか動かない点に注意。
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {
      // file:// で開いた場合などは登録できないが、タイマー自体は動く
    });
  });
}

// ---------- 最初の表示 ----------
render();
renderStats();
