const SIZE = 6;
const MAX_FLOOR = 3;
const BASE_RELIC_LIMIT = 6;
const NODE_TYPES = ["normal", "normal", "elite", "shop", "boss"];

const els = {
  startScreen: document.querySelector("#startScreen"),
  gameScreen: document.querySelector("#gameScreen"),
  starterRelics: document.querySelector("#starterRelics"),
  board: document.querySelector("#board"),
  floorText: document.querySelector("#floorText"),
  nodeText: document.querySelector("#nodeText"),
  stepsText: document.querySelector("#stepsText"),
  orderText: document.querySelector("#orderText"),
  chaosText: document.querySelector("#chaosText"),
  chaosFill: document.querySelector("#chaosFill"),
  orderPips: document.querySelector("#orderPips"),
  goldText: document.querySelector("#goldText"),
  nodeStrip: document.querySelector("#nodeStrip"),
  objectiveType: document.querySelector("#objectiveType"),
  objectiveText: document.querySelector("#objectiveText"),
  messageText: document.querySelector("#messageText"),
  relicCountText: document.querySelector("#relicCountText"),
  relicList: document.querySelector("#relicList"),
  previewList: document.querySelector("#previewList"),
  swapBtn: document.querySelector("#swapBtn"),
  installBtn: document.querySelector("#installBtn"),
  modal: document.querySelector("#modal"),
  modalKicker: document.querySelector("#modalKicker"),
  modalTitle: document.querySelector("#modalTitle"),
  modalBody: document.querySelector("#modalBody"),
  modalActions: document.querySelector("#modalActions"),
  newRunBtn: document.querySelector("#newRunBtn"),
  metaBtn: document.querySelector("#metaBtn")
};

const relics = [
  { id: "espresso", name: "浓缩咖啡", rarity: "普通", desc: "所有挑战节点初始步数 +1。" },
  { id: "magnet", name: "磁力石", rarity: "普通", desc: "质数可以越过一个数字向滑动方向提前靠拢。" },
  { id: "safe", name: "安全协议", rarity: "普通", desc: "每 3 次秩序崩塌中，有 1 次不扣秩序值。" },
  { id: "doubler", name: "倍增器", rarity: "稀有", desc: "合成结果是 4 的倍数时，随机空格生成一个相同数字。" },
  { id: "gravity", name: "重力场", rarity: "稀有", desc: "崩塌生成的障碍物优先堆积在右下角。" },
  { id: "lens", name: "预知透镜", rarity: "稀有", desc: "每个节点开始时显示接下来 3 个新数字。" },
  { id: "swap", name: "空间置换", rarity: "传说", desc: "每局限 1 次，交换任意两个非零数字。" },
  { id: "primeProtocol", name: "质数协议", rarity: "传说", desc: "两数之和为质数时，合并为该和的一半，向下取整。" }
];

const shopItems = [
  { id: "remove", name: "拆除工具", cost: 40, desc: "移除棋盘上一个障碍物。" },
  { id: "clearChaos", name: "秩序恢复", cost: 25, desc: "清空所有混乱值。" },
  { id: "boost", name: "数字增幅", cost: 50, desc: "选择一个数字，使其 +1。" },
  { id: "step", name: "额外步数", cost: 20, desc: "下一个挑战节点步数 +1。" }
];

const metaUpgrades = [
  { id: "slot", name: "额外槽位", cost: 50, desc: "单局遗物携带上限 +1。" },
  { id: "scout", name: "路线侦查", cost: 30, desc: "开局显示第一层全部节点信息。" },
  { id: "resilience", name: "韧性强化", cost: 40, desc: "初始秩序值 +1。" },
  { id: "advanced", name: "高阶开局", cost: 60, desc: "开局棋盘额外生成一个数字 5。" }
];

let run;
let meta = loadMeta();
let selectedSwap = null;
let deferredInstallPrompt = null;
let touchStart = null;

function loadMeta() {
  const fallback = { neurons: 0, upgrades: {} };
  try {
    return JSON.parse(localStorage.getItem("digitalSpireMeta")) || fallback;
  } catch {
    return fallback;
  }
}

function saveMeta() {
  localStorage.setItem("digitalSpireMeta", JSON.stringify(meta));
}

function makeRun(starter) {
  const maxOrder = meta.upgrades.resilience ? 6 : 5;
  return {
    floor: 1,
    nodeIndex: 0,
    board: emptyBoard(),
    order: maxOrder,
    maxOrder,
    chaos: 0,
    gold: 0,
    relics: [starter],
    relicLimit: BASE_RELIC_LIMIT + (meta.upgrades.slot ? 1 : 0),
    steps: 0,
    objective: null,
    bossTotal: 0,
    nextNumbers: [],
    shopStock: null,
    shopStepBonus: 0,
    safeCollapses: 0,
    swapUsed: false,
    nodeDone: false
  };
}

function emptyBoard() {
  return Array.from({ length: SIZE }, () => Array.from({ length: SIZE }, () => ({ type: "empty", value: 0 })));
}

function startStarterSelection() {
  hideModal();
  els.startScreen.classList.remove("is-hidden");
  els.gameScreen.classList.add("is-hidden");
  els.starterRelics.innerHTML = "";
  sample(relics.filter(r => r.rarity === "普通"), 3).forEach(relic => {
    els.starterRelics.appendChild(choiceCard(relic, () => {
      run = makeRun(relic);
      els.startScreen.classList.add("is-hidden");
      els.gameScreen.classList.remove("is-hidden");
      startNode();
    }));
  });
}

function startNode() {
  run.nodeDone = false;
  run.board = emptyBoard();
  run.bossTotal = 0;
  selectedSwap = null;
  seedBoard();
  const type = NODE_TYPES[run.nodeIndex];
  if (type === "shop") {
    run.shopStock = sample(shopItems, 3);
    render();
    openShop();
    return;
  }
  if (type === "elite") addObstacles(3, false);
  if (type === "boss") placeBoss();
  const baseSteps = type === "normal" ? 4 : type === "elite" ? 3 : 5;
  run.steps = baseSteps + relicCount("espresso") + run.shopStepBonus;
  run.shopStepBonus = 0;
  run.objective = makeObjective(type, run.floor);
  run.nextNumbers = Array.from({ length: 3 }, rollNewNumber);
  render();
}

function seedBoard() {
  const zones = [
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 4], [0, 5], [1, 4], [1, 5]],
    [[4, 0], [4, 1], [5, 0], [5, 1]],
    [[4, 4], [4, 5], [5, 4], [5, 5]]
  ];
  [1, 1, 2, 3].forEach((value, i) => {
    const [r, c] = randomOf(zones[i]);
    run.board[r][c] = { type: "number", value };
  });
  if (meta.upgrades.advanced) placeRandomNumber(5);
}

function makeObjective(type, floor) {
  const normal = {
    1: [6, 8, 10],
    2: [10, 12, 14, 16],
    3: [16, 18, 20, 24]
  };
  const elite = {
    1: [[6, 8], [6, 10]],
    2: [[8, 12], [10, 14]],
    3: [[12, 16], [14, 20]]
  };
  if (type === "normal") return { type, target: randomOf(normal[floor]) };
  if (type === "elite") return { type, targets: randomOf(elite[floor]) };
  return { type, target: 20 };
}

function slide(direction) {
  if (!run || run.nodeDone || NODE_TYPES[run.nodeIndex] === "shop" || els.modal.classList.contains("is-hidden") === false) return;
  const before = serializeBoard();
  const result = resolveSlide(direction);
  const changed = before !== serializeBoard();

  if (!changed && !result.merged && !result.devoured) {
    addChaos(2);
    setMessage("无效滑动：混乱 +2。");
    render();
    return;
  }

  if (checkSuccess()) return completeNode();
  generateAfterMove(result.spawnValue);
  if (NODE_TYPES[run.nodeIndex] === "boss") resolveBoss();
  if (run.nodeDone) {
    render();
    return;
  }
  if (checkSuccess()) return completeNode();

  if (emptyCells().length < 4) addChaos(1);
  run.steps -= 1;
  if (run.steps <= 0 && !run.nodeDone) failNode("步数耗尽。");
  render();
}

function resolveSlide(direction) {
  if (relicCount("magnet")) applyMagnet(direction);
  let devoured = false;
  let merged = false;
  let spawnValue = null;
  const lines = getLines(direction);
  for (const line of lines) {
    const values = line.map(([r, c]) => run.board[r][c]);
    const segments = splitByBlockers(values);
    let cursor = 0;
    for (const segment of segments) {
      const segmentCells = line.slice(cursor, cursor + segment.length);
      const numbers = segment.filter(cell => cell.type === "number").map(cell => cell.value);
      const mergedNumbers = [];
      for (let i = 0; i < numbers.length; i += 1) {
        const a = numbers[i];
        const b = numbers[i + 1];
        if (b !== undefined && canMerge(a, b, devoured)) {
          const merge = mergeValues(a, b);
          mergedNumbers.push(merge.value);
          merged = true;
          devoured = devoured || merge.devoured;
          spawnValue = merge.spawnValue || spawnValue;
          i += 1;
        } else {
          mergedNumbers.push(a);
        }
      }
      segmentCells.forEach(([r, c], index) => {
        run.board[r][c] = mergedNumbers[index] === undefined
          ? { type: "empty", value: 0 }
          : { type: "number", value: mergedNumbers[index] };
      });
      cursor += segment.length;
      while (cursor < line.length && values[cursor].type !== "number" && values[cursor].type !== "empty") cursor += 1;
    }
  }
  return { merged, devoured, spawnValue };
}

function splitByBlockers(cells) {
  const segments = [];
  let current = [];
  cells.forEach(cell => {
    if (cell.type === "number" || cell.type === "empty") {
      current.push(cell);
    } else {
      if (current.length) segments.push(current);
      segments.push([cell]);
      current = [];
    }
  });
  if (current.length) segments.push(current);
  return segments.filter(seg => seg.some(cell => cell.type === "number" || cell.type === "empty"));
}

function canMerge(a, b, devouredUsed) {
  if (a === b) return true;
  if (relicCount("primeProtocol") && isPrime(a + b)) return true;
  if (!devouredUsed && isSmallPrime(a) && isComposite(b)) return true;
  return false;
}

function mergeValues(a, b) {
  if (a === b) {
    const value = a + b;
    return { value, spawnValue: value % 4 === 0 && relicCount("doubler") ? value : null };
  }
  if (relicCount("primeProtocol") && isPrime(a + b)) {
    return { value: Math.floor((a + b) / 2) };
  }
  return { value: a + b, devoured: true };
}

function applyMagnet(direction) {
  const lines = getLines(direction);
  for (const line of lines) {
    for (let i = 1; i < line.length; i += 1) {
      const [r, c] = line[i];
      const [pr, pc] = line[i - 1];
      const current = run.board[r][c];
      const prev = run.board[pr][pc];
      if (current.type === "number" && isSmallPrime(current.value) && prev.type === "number") {
        run.board[pr][pc] = current;
        run.board[r][c] = prev;
      }
    }
  }
}

function getLines(direction) {
  const lines = [];
  if (direction === "left" || direction === "right") {
    for (let r = 0; r < SIZE; r += 1) {
      const line = [];
      for (let c = 0; c < SIZE; c += 1) line.push([r, c]);
      lines.push(direction === "left" ? line : line.reverse());
    }
  } else {
    for (let c = 0; c < SIZE; c += 1) {
      const line = [];
      for (let r = 0; r < SIZE; r += 1) line.push([r, c]);
      lines.push(direction === "up" ? line : line.reverse());
    }
  }
  return lines;
}

function generateAfterMove(extraValue) {
  if (emptyCells().length === 0) return;
  placeNumberAtFarthest(takeNextNumber());
  if (extraValue && emptyCells().length) placeRandomNumber(extraValue);
}

function takeNextNumber() {
  if (!run.nextNumbers.length) run.nextNumbers.push(rollNewNumber());
  const value = run.nextNumbers.shift();
  run.nextNumbers.push(rollNewNumber());
  return value;
}

function rollNewNumber() {
  const n = Math.random();
  if (n < .3) return 1;
  if (n < .6) return 2;
  if (n < .9) return 3;
  return 4;
}

function placeNumberAtFarthest(value) {
  const empties = emptyCells();
  if (!empties.length) return;
  const numbers = allCells().filter(cell => cell.item.type === "number");
  if (!numbers.length) return placeRandomNumber(value);
  let best = [];
  let bestDistance = -1;
  empties.forEach(([r, c]) => {
    const distance = Math.min(...numbers.map(n => Math.abs(n.r - r) + Math.abs(n.c - c)));
    if (distance > bestDistance) {
      bestDistance = distance;
      best = [[r, c]];
    } else if (distance === bestDistance) {
      best.push([r, c]);
    }
  });
  const [r, c] = randomOf(best);
  run.board[r][c] = { type: "number", value };
}

function placeRandomNumber(value) {
  const empties = emptyCells();
  if (!empties.length) return false;
  const [r, c] = randomOf(empties);
  run.board[r][c] = { type: "number", value };
  return true;
}

function addObstacles(count, useGravity) {
  for (let i = 0; i < count; i += 1) {
    const empties = emptyCells();
    if (!empties.length) return;
    const [r, c] = useGravity
      ? empties.sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]))[0]
      : randomOf(empties);
    run.board[r][c] = { type: "obstacle", value: 0 };
  }
}

function placeBoss() {
  const center = randomOf([[2, 2], [2, 3], [3, 2], [3, 3]]);
  run.board[center[0]][center[1]] = { type: "boss", value: 0 };
}

function resolveBoss() {
  const boss = allCells().find(cell => cell.item.type === "boss");
  if (!boss) return;
  const targets = [[boss.r - 1, boss.c], [boss.r + 1, boss.c], [boss.r, boss.c - 1], [boss.r, boss.c + 1]];
  targets.forEach(([r, c]) => {
    if (inBounds(r, c) && run.board[r][c].type === "number") {
      run.bossTotal += run.board[r][c].value;
      run.board[r][c] = { type: "empty", value: 0 };
    }
  });
  if (run.bossTotal > 20) failNode("Boss 吸收超过 20。");
}

function addChaos(amount) {
  run.chaos += amount;
  while (run.chaos >= 6) {
    run.chaos -= 6;
    run.safeCollapses += 1;
    const protectedCollapse = relicCount("safe") && run.safeCollapses % 3 === 0;
    if (!protectedCollapse) run.order -= 1;
    addObstacles(1, Boolean(relicCount("gravity")));
    if (run.order <= 0) {
      endRun("秩序值归零。");
      return;
    }
  }
}

function checkSuccess() {
  if (!run.objective) return false;
  const values = allCells().filter(cell => cell.item.type === "number").map(cell => cell.item.value);
  if (run.objective.type === "normal") return values.includes(run.objective.target);
  if (run.objective.type === "elite") return run.objective.targets.every(target => values.includes(target));
  if (run.objective.type === "boss") return run.bossTotal === 20;
  return false;
}

function completeNode() {
  run.nodeDone = true;
  const type = NODE_TYPES[run.nodeIndex];
  if (type === "boss" && run.floor === MAX_FLOOR) {
    awardNeurons(50);
    render();
    showModal("通关", "塔顶已归于秩序", `<p>你完成了第 3 层 Boss。获得 50 神经元。</p>`, [
      ["再来一局", startStarterSelection]
    ]);
    return;
  }
  const reward = type === "elite" ? 60 : type === "normal" ? 30 : 0;
  run.gold += reward;
  render();
  if (type === "normal" || type === "elite") {
    openRelicReward(type);
  } else {
    advanceNode();
  }
}

function failNode(reason) {
  if (run.nodeDone) return;
  run.nodeDone = true;
  const type = NODE_TYPES[run.nodeIndex];
  run.order -= type === "elite" ? 2 : type === "boss" ? 3 : 1;
  render();
  if (run.order <= 0) {
    endRun(reason);
    return;
  }
  showModal("节点失败", reason, `<p>秩序值剩余 ${run.order}。继续前往下一个节点。</p>`, [
    ["继续", advanceNode]
  ]);
}

function advanceNode() {
  hideModal();
  run.nodeIndex += 1;
  if (run.nodeIndex >= NODE_TYPES.length) {
    run.nodeIndex = 0;
    run.floor += 1;
  }
  startNode();
}

function endRun(reason) {
  const reached = Math.min(run.floor, 3);
  const neurons = reached === 1 ? 10 : reached === 2 ? 25 : 50;
  awardNeurons(neurons);
  render();
  showModal("本局结束", reason, `<p>最高到达第 ${reached} 层，获得 ${neurons} 神经元。当前神经元：${meta.neurons}。</p>`, [
    ["局外成长", openMeta],
    ["新局", startStarterSelection]
  ]);
}

function awardNeurons(amount) {
  meta.neurons += amount;
  saveMeta();
}

function openRelicReward(type) {
  const pool = type === "elite"
    ? relics
    : relics.filter(r => r.rarity !== "传说" || Math.random() < .25);
  const count = type === "elite" ? 4 : 3;
  const choices = sample(pool.filter(r => !run.relics.some(have => have.id === r.id)), count);
  els.modalBody.className = "modal-body choice-grid";
  els.modalBody.innerHTML = "";
  choices.forEach(relic => {
    els.modalBody.appendChild(choiceCard(relic, () => gainRelic(relic)));
  });
  showModal("奖励", `获得 ${type === "elite" ? 60 : 30} 金币，选择遗物`, "", [
    ["跳过", advanceNode]
  ], false);
}

function gainRelic(relic) {
  if (run.relics.length < run.relicLimit) {
    run.relics.push(relic);
    advanceNode();
    return;
  }
  els.modalBody.className = "modal-body";
  els.modalBody.innerHTML = `<p>遗物槽已满。选择一个已有遗物替换，或放弃 ${relic.name}。</p>`;
  run.relics.forEach((old, index) => {
    const button = choiceCard(old, () => {
      run.relics[index] = relic;
      advanceNode();
    });
    els.modalBody.appendChild(button);
  });
}

function openShop() {
  if (!run.shopStock) run.shopStock = sample(shopItems, 3);
  els.modalBody.className = "modal-body choice-grid";
  els.modalBody.innerHTML = "";
  run.shopStock.forEach(item => {
    const card = document.createElement("button");
    card.className = "shop-card";
    card.disabled = run.gold < item.cost;
    card.innerHTML = `<span>${item.cost} 金币</span><strong>${item.name}</strong><p>${item.desc}</p>`;
    card.addEventListener("click", () => buyShopItem(item, card));
    els.modalBody.appendChild(card);
  });
  showModal("商店", `金币：${run.gold}`, "", [
    ["离开商店", advanceNode]
  ], false);
}

function buyShopItem(item, card) {
  if (run.gold < item.cost) return;
  run.gold -= item.cost;
  run.shopStock = run.shopStock.filter(stockItem => stockItem.id !== item.id);
  card.disabled = true;
  card.style.opacity = ".5";
  if (item.id === "clearChaos") run.chaos = 0;
  if (item.id === "step") run.shopStepBonus += 1;
  if (item.id === "remove") return chooseCell("选择要移除的障碍物。", cell => cell.item.type === "obstacle", cell => {
    run.board[cell.r][cell.c] = { type: "empty", value: 0 };
    render();
  });
  if (item.id === "boost") return chooseCell("选择一个数字 +1。", cell => cell.item.type === "number", cell => {
    run.board[cell.r][cell.c].value += 1;
    render();
  });
  render();
  openShop();
}

function openMeta() {
  els.modalBody.className = "modal-body";
  els.modalBody.innerHTML = `<p>当前神经元：${meta.neurons}</p>`;
  metaUpgrades.forEach(upgrade => {
    const row = document.createElement("div");
    row.className = "meta-row";
    row.innerHTML = `<div><strong>${upgrade.name} · ${upgrade.cost}</strong><p>${upgrade.desc}</p></div>`;
    const button = document.createElement("button");
    button.className = "ghost-button";
    button.textContent = meta.upgrades[upgrade.id] ? "已解锁" : "解锁";
    button.disabled = meta.upgrades[upgrade.id] || meta.neurons < upgrade.cost;
    button.addEventListener("click", () => {
      if (meta.neurons < upgrade.cost || meta.upgrades[upgrade.id]) return;
      meta.neurons -= upgrade.cost;
      meta.upgrades[upgrade.id] = true;
      saveMeta();
      openMeta();
    });
    row.appendChild(button);
    els.modalBody.appendChild(row);
  });
  showModal("局外成长", "神经元网络", "", [
    ["关闭", hideModal]
  ], false);
}

function chooseCell(message, predicate, callback) {
  hideModal();
  setMessage(message);
  render(predicate);
  els.board.onclick = event => {
    const cellEl = event.target.closest(".cell");
    if (!cellEl) return;
    const r = Number(cellEl.dataset.r);
    const c = Number(cellEl.dataset.c);
    const cell = { r, c, item: run.board[r][c] };
    if (!predicate(cell)) return;
    els.board.onclick = null;
    callback(cell);
    if (NODE_TYPES[run.nodeIndex] === "shop") openShop();
  };
}

function handleSwap() {
  if (!relicCount("swap") || run.swapUsed) return;
  setMessage("选择两个数字交换位置。");
  render(cell => cell.item.type === "number");
  els.board.onclick = event => {
    const cellEl = event.target.closest(".cell");
    if (!cellEl) return;
    const r = Number(cellEl.dataset.r);
    const c = Number(cellEl.dataset.c);
    if (run.board[r][c].type !== "number") return;
    if (!selectedSwap) {
      selectedSwap = [r, c];
      setMessage("再选择另一个数字。");
      return;
    }
    const [sr, sc] = selectedSwap;
    const temp = run.board[sr][sc];
    run.board[sr][sc] = run.board[r][c];
    run.board[r][c] = temp;
    run.swapUsed = true;
    selectedSwap = null;
    els.board.onclick = null;
    setMessage("空间置换已使用。");
    render();
  };
}

function render(selectPredicate = null) {
  if (!run) return;
  const type = NODE_TYPES[run.nodeIndex];
  els.floorText.textContent = `${Math.min(run.floor, MAX_FLOOR)} / ${MAX_FLOOR}`;
  els.nodeText.textContent = nodeName(type);
  els.stepsText.textContent = type === "shop" ? "-" : run.steps;
  els.orderText.textContent = run.order;
  els.chaosText.textContent = `${run.chaos} / 6`;
  els.chaosFill.style.width = `${Math.min(100, run.chaos / 6 * 100)}%`;
  els.goldText.textContent = run.gold;
  els.relicCountText.textContent = `${run.relics.length} / ${run.relicLimit}`;
  renderOrder();
  renderNodeStrip();
  renderObjective();
  renderBoard(selectPredicate);
  renderRelics();
  renderPreview();
  els.swapBtn.classList.toggle("is-hidden", !relicCount("swap") || run.swapUsed || type === "shop");
}

function renderOrder() {
  els.orderPips.innerHTML = "";
  for (let i = 0; i < run.maxOrder; i += 1) {
    const pip = document.createElement("i");
    pip.className = `pip ${i < run.order ? "is-on" : ""}`;
    els.orderPips.appendChild(pip);
  }
}

function renderNodeStrip() {
  els.nodeStrip.innerHTML = "";
  NODE_TYPES.forEach((type, index) => {
    const chip = document.createElement("div");
    chip.className = "node-chip";
    if (index === run.nodeIndex) chip.classList.add("is-current");
    if (index < run.nodeIndex) chip.classList.add("is-done");
    chip.textContent = nodeName(type);
    els.nodeStrip.appendChild(chip);
  });
}

function renderObjective() {
  const type = NODE_TYPES[run.nodeIndex];
  els.objectiveType.textContent = nodeName(type);
  if (type === "shop") {
    els.objectiveText.textContent = "整备下一战";
    return;
  }
  if (run.objective?.type === "normal") els.objectiveText.textContent = `合成 ${run.objective.target}`;
  if (run.objective?.type === "elite") els.objectiveText.textContent = `同时存在 ${run.objective.targets.join(" 和 ")}`;
  if (run.objective?.type === "boss") els.objectiveText.textContent = `Boss 吸收 ${run.bossTotal} / 20`;
}

function renderBoard(selectPredicate) {
  els.board.innerHTML = "";
  allCells().forEach(cell => {
    const div = document.createElement("div");
    div.className = "cell";
    div.dataset.r = cell.r;
    div.dataset.c = cell.c;
    const item = cell.item;
    if (item.type === "number") {
      div.classList.add("has-value", isSmallPrime(item.value) ? "is-prime" : "is-composite");
      div.textContent = item.value;
      if (isSmallPrime(item.value)) div.insertAdjacentHTML("beforeend", "<small>prime</small>");
    } else if (item.type === "obstacle") {
      div.classList.add("is-obstacle");
      div.textContent = "×";
    } else if (item.type === "boss") {
      div.classList.add("is-boss");
      div.textContent = run.bossTotal;
      div.insertAdjacentHTML("beforeend", "<small>boss</small>");
    }
    if (selectPredicate?.(cell)) div.classList.add("is-selectable");
    els.board.appendChild(div);
  });
}

function renderRelics() {
  els.relicList.innerHTML = "";
  if (!run.relics.length) {
    els.relicList.innerHTML = `<div class="relic-item"><span>暂无遗物</span></div>`;
    return;
  }
  run.relics.forEach(relic => {
    const item = document.createElement("div");
    item.className = "relic-item";
    item.innerHTML = `<strong>${relic.name}</strong><span>${relic.desc}</span>`;
    els.relicList.appendChild(item);
  });
}

function renderPreview() {
  els.previewList.innerHTML = "";
  if (!relicCount("lens")) {
    els.previewList.innerHTML = `<div class="preview-item">获得“预知透镜”后显示。</div>`;
    return;
  }
  run.nextNumbers.forEach((value, index) => {
    const item = document.createElement("div");
    item.className = "preview-item";
    item.textContent = `${index + 1}. 数字 ${value}`;
    els.previewList.appendChild(item);
  });
}

function showModal(kicker, title, bodyHtml, actions, resetBody = true) {
  els.modal.classList.remove("is-hidden");
  els.modalKicker.textContent = kicker;
  els.modalTitle.textContent = title;
  if (resetBody) {
    els.modalBody.className = "modal-body";
    els.modalBody.innerHTML = bodyHtml;
  } else if (bodyHtml) {
    els.modalBody.insertAdjacentHTML("afterbegin", bodyHtml);
  }
  els.modalActions.innerHTML = "";
  actions.forEach(([label, action]) => {
    const button = document.createElement("button");
    button.className = label.includes("新局") || label.includes("继续") || label.includes("离开") ? "primary-button" : "ghost-button";
    button.textContent = label;
    button.addEventListener("click", action);
    els.modalActions.appendChild(button);
  });
}

function hideModal() {
  els.modal.classList.add("is-hidden");
}

function choiceCard(relic, onClick) {
  const card = document.createElement("button");
  card.className = "choice-card";
  card.innerHTML = `<span>${relic.rarity}</span><strong>${relic.name}</strong><p>${relic.desc}</p>`;
  card.addEventListener("click", onClick);
  return card;
}

function setMessage(message) {
  els.messageText.textContent = message;
}

function nodeName(type) {
  return { normal: "普通", elite: "精英", shop: "商店", boss: "Boss" }[type];
}

function relicCount(id) {
  return run?.relics.filter(relic => relic.id === id).length || 0;
}

function allCells() {
  const cells = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      cells.push({ r, c, item: run.board[r][c] });
    }
  }
  return cells;
}

function emptyCells() {
  return allCells().filter(cell => cell.item.type === "empty").map(cell => [cell.r, cell.c]);
}

function serializeBoard() {
  return JSON.stringify(run.board);
}

function isSmallPrime(value) {
  return [2, 3, 5, 7].includes(value);
}

function isPrime(value) {
  if (value < 2) return false;
  for (let i = 2; i * i <= value; i += 1) {
    if (value % i === 0) return false;
  }
  return true;
}

function isComposite(value) {
  return value > 1 && !isPrime(value);
}

function inBounds(r, c) {
  return r >= 0 && c >= 0 && r < SIZE && c < SIZE;
}

function randomOf(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function sample(items, count) {
  const copy = [...items];
  const result = [];
  while (copy.length && result.length < count) {
    const index = Math.floor(Math.random() * copy.length);
    result.push(copy.splice(index, 1)[0]);
  }
  return result;
}

document.querySelectorAll(".controls button").forEach(button => {
  button.addEventListener("click", () => slide(button.dataset.dir));
});

document.addEventListener("keydown", event => {
  const keyMap = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "up",
    s: "down",
    a: "left",
    d: "right"
  };
  const dir = keyMap[event.key];
  if (dir) {
    event.preventDefault();
    slide(dir);
  }
});

els.board.addEventListener("touchstart", event => {
  const touch = event.changedTouches[0];
  touchStart = { x: touch.clientX, y: touch.clientY };
}, { passive: true });

els.board.addEventListener("touchend", event => {
  if (!touchStart) return;
  const touch = event.changedTouches[0];
  const dx = touch.clientX - touchStart.x;
  const dy = touch.clientY - touchStart.y;
  touchStart = null;
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (Math.max(absX, absY) < 28) return;
  event.preventDefault();
  if (absX > absY) {
    slide(dx > 0 ? "right" : "left");
  } else {
    slide(dy > 0 ? "down" : "up");
  }
}, { passive: false });

window.addEventListener("beforeinstallprompt", event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  els.installBtn.classList.remove("is-hidden");
});

els.installBtn.addEventListener("click", async () => {
  if (!deferredInstallPrompt) return;
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  els.installBtn.classList.add("is-hidden");
});

window.addEventListener("appinstalled", () => {
  deferredInstallPrompt = null;
  els.installBtn.classList.add("is-hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {});
  });
}

els.newRunBtn.addEventListener("click", startStarterSelection);
els.metaBtn.addEventListener("click", openMeta);
els.swapBtn.addEventListener("click", handleSwap);

startStarterSelection();
