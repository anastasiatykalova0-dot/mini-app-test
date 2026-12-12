"use strict";

const SEQUENCE = ["red", "blue", "orange", "pink"];

const COLORS = {
  red: { label: "Красный", hex: "#ef4444", glow: "rgba(239, 68, 68, 0.45)" },
  blue: { label: "Синий", hex: "#3b82f6", glow: "rgba(59, 130, 246, 0.45)" },
  orange: { label: "Оранжевый", hex: "#f97316", glow: "rgba(249, 115, 22, 0.45)" },
  pink: { label: "Розовый", hex: "#ec4899", glow: "rgba(236, 72, 153, 0.45)" },
};

const BEST_KEY = "color-order-best-ms";

const els = {
  board: document.getElementById("board"),
  sequence: document.getElementById("sequence"),
  status: document.getElementById("status"),
  timer: document.getElementById("timer"),
  restart: document.getElementById("restart"),
  best: document.getElementById("best"),
  card: document.querySelector(".card"),
};

const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;

let step = 0;
let completed = false;
let startedAt = null;
let timerId = null;
let elapsed = 0;

function formatTime(ms) {
  return (ms / 1000).toFixed(1) + " с";
}

function shuffle(items) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function initTelegram() {
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    if (tg.setHeaderColor) tg.setHeaderColor("#0f172a");
    if (tg.setBackgroundColor) tg.setBackgroundColor("#0b1220");
    if (tg.disableVerticalSwipes) tg.disableVerticalSwipes();
  } catch (error) {
    console.warn("Telegram WebApp init failed", error);
  }

  try {
    if (tg.BackButton) {
      tg.BackButton.show();
      tg.BackButton.onClick(() => tg.close());
    }
  } catch (error) {
    console.warn("BackButton setup failed", error);
  }
}

function haptic(kind) {
  if (!tg || !tg.HapticFeedback) return;
  try {
    if (kind === "error") tg.HapticFeedback.notificationOccurred("error");
    else if (kind === "success") tg.HapticFeedback.notificationOccurred("success");
    else tg.HapticFeedback.impactOccurred(kind === "light" ? "light" : "medium");
  } catch (error) {
    // Haptics may be unavailable — не мешаем игре.
  }
}

function renderSequence() {
  els.sequence.textContent = "";
  SEQUENCE.forEach((color, index) => {
    const info = COLORS[color];
    const item = document.createElement("li");
    item.className = "step";
    item.dataset.step = String(index);

    const number = document.createElement("span");
    number.className = "step-number";
    number.textContent = String(index + 1);

    const dot = document.createElement("span");
    dot.className = "step-dot";
    dot.style.setProperty("--dot", info.hex);
    dot.style.setProperty("--dot-glow", info.glow);

    const name = document.createElement("span");
    name.className = "step-name";
    name.textContent = info.label;

    item.append(number, dot, name);
    els.sequence.append(item);
  });
}

function renderBoard() {
  els.board.textContent = "";
  shuffle(SEQUENCE).forEach((color) => {
    const info = COLORS[color];
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "tile";
    tile.dataset.color = color;
    tile.setAttribute("aria-label", info.label + " кнопка");

    const label = document.createElement("span");
    label.className = "tile-label";
    label.textContent = info.label;

    tile.append(label);
    tile.addEventListener("click", onTileClick);
    els.board.append(tile);
  });
}

function updateProgress() {
  const steps = els.sequence.querySelectorAll(".step");
  steps.forEach((item, index) => {
    item.classList.toggle("is-done", index < step);
    item.classList.toggle("is-current", !completed && index === step);
  });
}

function setStatus(text, kind) {
  els.status.textContent = text;
  els.status.classList.remove("error", "success");
  if (kind) els.status.classList.add(kind);
}

function startTimer() {
  if (timerId !== null) return;
  startedAt = performance.now() - elapsed;
  timerId = window.setInterval(() => {
    elapsed = performance.now() - startedAt;
    els.timer.textContent = formatTime(elapsed);
  }, 100);
}

function stopTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function clearDoneTiles() {
  els.board.querySelectorAll(".tile.is-done").forEach((tile) => {
    tile.classList.remove("is-done");
  });
}

function onTileClick(event) {
  if (completed) return;

  const tile = event.currentTarget;
  if (tile.classList.contains("is-done")) return;

  startTimer();

  if (tile.dataset.color === SEQUENCE[step]) {
    tile.classList.add("is-done");
    step += 1;
    updateProgress();
    haptic("light");

    if (step === SEQUENCE.length) {
      completeGame();
    } else {
      setStatus("Верно! Дальше: " + COLORS[SEQUENCE[step]].label.toLowerCase(), "");
    }
    return;
  }

  // Ошибка: прогресс сбрасывается, но таймер продолжает идти.
  step = 0;
  clearDoneTiles();
  updateProgress();
  tile.classList.add("wrong");
  window.setTimeout(() => tile.classList.remove("wrong"), 450);
  setStatus("Не тот цвет. Начни заново с красной кнопки.", "error");
  haptic("error");
}

function completeGame() {
  completed = true;
  stopTimer();
  const finalTime = startedAt === null ? 0 : performance.now() - startedAt;
  elapsed = finalTime;
  els.timer.textContent = formatTime(finalTime);
  updateProgress();
  els.card.classList.add("completed");
  setStatus("🎉 Готово! Все 4 кнопки нажаты. Время: " + formatTime(finalTime), "success");
  els.restart.textContent = "↻ Играть снова";
  haptic("success");
  saveBest(finalTime);
  confetti();
}

function resetGame() {
  step = 0;
  completed = false;
  stopTimer();
  startedAt = null;
  elapsed = 0;
  els.timer.textContent = "0.0 с";
  els.card.classList.remove("completed");
  els.restart.textContent = "↻ Начать заново";
  setStatus("Начни с красной кнопки", "");
  renderBoard();
  updateProgress();
}

function loadBest() {
  try {
    const best = Number(window.localStorage.getItem(BEST_KEY));
    if (best > 0) els.best.textContent = "Лучшее: " + formatTime(best);
  } catch (error) {
    // localStorage может быть отключён в WebView.
  }
}

function saveBest(ms) {
  try {
    const previous = Number(window.localStorage.getItem(BEST_KEY));
    if (!previous || ms < previous) {
      window.localStorage.setItem(BEST_KEY, String(ms));
      els.best.textContent = "Лучшее: " + formatTime(ms);
    }
  } catch (error) {
    // Не критично для игры.
  }
}

function confetti() {
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return;
  }
  const palette = SEQUENCE.map((color) => COLORS[color].hex);
  for (let i = 0; i < 28; i += 1) {
    const piece = document.createElement("span");
    piece.className = "confetti";
    piece.style.left = Math.random() * 100 + "vw";
    piece.style.background = palette[i % palette.length];
    piece.style.setProperty("--drift", (Math.random() - 0.5) * 30 + "vw");
    piece.style.animationDuration = 1.3 + Math.random() * 1.2 + "s";
    piece.style.animationDelay = Math.random() * 0.25 + "s";
    document.body.append(piece);
    window.setTimeout(() => piece.remove(), 3200);
  }
}

els.restart.addEventListener("click", resetGame);

initTelegram();
renderSequence();
renderBoard();
updateProgress();
loadBest();
