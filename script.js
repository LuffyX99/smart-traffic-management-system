class Queue {
  constructor() {
    this.items = [];
  }

  enqueue(vehicle) {
    this.items.push(vehicle);
  }

  dequeue() {
    return this.items.shift();
  }

  peek() {
    return this.items[0];
  }

  size() {
    return this.items.length;
  }

  clear() {
    this.items = [];
  }
}

const lanes = ["North", "East", "South", "West"];
const laneQueues = {};
const trafficHash = new Map();
const datasetHash = new Map();
const signalOrder = ["North", "East", "South", "West"];
let activeLane = "North";
let vehicleId = 1;
let timer = null;

const trafficDataset = [
  { timeSlot: "08:00-08:15", lane: "North", vehicleCount: 18, avgWait: 42, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:00-08:15", lane: "East", vehicleCount: 11, avgWait: 26, emergencyCount: 0, congestion: "Low" },
  { timeSlot: "08:00-08:15", lane: "South", vehicleCount: 24, avgWait: 58, emergencyCount: 1, congestion: "High" },
  { timeSlot: "08:00-08:15", lane: "West", vehicleCount: 15, avgWait: 33, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:15-08:30", lane: "North", vehicleCount: 21, avgWait: 49, emergencyCount: 0, congestion: "High" },
  { timeSlot: "08:15-08:30", lane: "East", vehicleCount: 14, avgWait: 31, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:15-08:30", lane: "South", vehicleCount: 27, avgWait: 66, emergencyCount: 1, congestion: "High" },
  { timeSlot: "08:15-08:30", lane: "West", vehicleCount: 17, avgWait: 40, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:30-08:45", lane: "North", vehicleCount: 29, avgWait: 72, emergencyCount: 1, congestion: "High" },
  { timeSlot: "08:30-08:45", lane: "East", vehicleCount: 16, avgWait: 38, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:30-08:45", lane: "South", vehicleCount: 23, avgWait: 54, emergencyCount: 0, congestion: "High" },
  { timeSlot: "08:30-08:45", lane: "West", vehicleCount: 19, avgWait: 44, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:45-09:00", lane: "North", vehicleCount: 26, avgWait: 63, emergencyCount: 0, congestion: "High" },
  { timeSlot: "08:45-09:00", lane: "East", vehicleCount: 13, avgWait: 29, emergencyCount: 0, congestion: "Low" },
  { timeSlot: "08:45-09:00", lane: "South", vehicleCount: 20, avgWait: 47, emergencyCount: 0, congestion: "Medium" },
  { timeSlot: "08:45-09:00", lane: "West", vehicleCount: 22, avgWait: 51, emergencyCount: 1, congestion: "High" }
];

const vehicleLabels = {
  car: "CAR",
  bus: "BUS",
  bike: "BIKE",
  ambulance: "AMB"
};

const elements = {
  totalWaiting: document.getElementById("totalWaiting"),
  activeLane: document.getElementById("activeLane"),
  emergencyLane: document.getElementById("emergencyLane"),
  peakLane: document.getElementById("peakLane"),
  laneSelect: document.getElementById("laneSelect"),
  vehicleType: document.getElementById("vehicleType"),
  addVehicleBtn: document.getElementById("addVehicleBtn"),
  autoBtn: document.getElementById("autoBtn"),
  runBtn: document.getElementById("runBtn"),
  pauseBtn: document.getElementById("pauseBtn"),
  resetBtn: document.getElementById("resetBtn"),
  hashTable: document.getElementById("hashTable"),
  analysisGrid: document.getElementById("analysisGrid"),
  datasetTable: document.getElementById("datasetTable"),
  logList: document.getElementById("logList")
};

const queueViews = {
  North: document.getElementById("northQueue"),
  East: document.getElementById("eastQueue"),
  South: document.getElementById("southQueue"),
  West: document.getElementById("westQueue")
};

const countViews = {
  North: document.getElementById("northCount"),
  East: document.getElementById("eastCount"),
  South: document.getElementById("southCount"),
  West: document.getElementById("westCount")
};

const signalViews = {
  North: document.getElementById("signalNorth"),
  East: document.getElementById("signalEast"),
  South: document.getElementById("signalSouth"),
  West: document.getElementById("signalWest")
};

function createLaneRecord(lane) {
  return {
    key: lane.toUpperCase(),
    lane,
    waiting: 0,
    passed: 0,
    priority: 0,
    emergency: false
  };
}

function initializeData() {
  lanes.forEach((lane) => {
    laneQueues[lane] = new Queue();
    trafficHash.set(lane, createLaneRecord(lane));
  });
  buildDatasetHash();

  [
    ["North", "car"],
    ["North", "bike"],
    ["East", "bus"],
    ["South", "car"],
    ["West", "car"],
    ["West", "ambulance"]
  ].forEach(([lane, type]) => addVehicle(lane, type, false));

  updatePriorityLane();
  logStep("Initialized queues and hash table records for all lanes.");
  render();
}

function buildDatasetHash() {
  datasetHash.clear();

  lanes.forEach((lane) => {
    datasetHash.set(lane, {
      lane,
      totalVehicles: 0,
      totalWait: 0,
      records: 0,
      emergencyTotal: 0,
      peakSlot: ""
    });
  });

  trafficDataset.forEach((record) => {
    const laneStats = datasetHash.get(record.lane);
    laneStats.totalVehicles += record.vehicleCount;
    laneStats.totalWait += record.avgWait;
    laneStats.records += 1;
    laneStats.emergencyTotal += record.emergencyCount;

    const currentPeak = trafficDataset.find((item) => item.timeSlot === laneStats.peakSlot && item.lane === record.lane);
    if (!currentPeak || record.vehicleCount > currentPeak.vehicleCount) {
      laneStats.peakSlot = record.timeSlot;
    }
  });
}

function addVehicle(lane, type, shouldRender = true) {
  const vehicle = {
    id: vehicleId++,
    type,
    label: vehicleLabels[type]
  };

  laneQueues[lane].enqueue(vehicle);
  const record = trafficHash.get(lane);
  record.waiting = laneQueues[lane].size();
  record.emergency = record.emergency || type === "ambulance";
  record.priority = calculatePriority(lane);

  if (shouldRender) {
    logStep(`Queue enqueue: ${vehicle.label}-${vehicle.id} added to ${lane}.`);
    updatePriorityLane();
    render();
  }
}

function calculatePriority(lane) {
  const record = trafficHash.get(lane);
  const emergencyBonus = record.emergency ? 100 : 0;
  return laneQueues[lane].size() * 10 + emergencyBonus;
}

function updateHashRecords() {
  lanes.forEach((lane) => {
    const queue = laneQueues[lane];
    const record = trafficHash.get(lane);
    record.waiting = queue.size();
    record.emergency = queue.items.some((vehicle) => vehicle.type === "ambulance");
    record.priority = calculatePriority(lane);
  });
}

function getHighestPriorityLane() {
  updateHashRecords();
  let bestLane = signalOrder[0];

  for (const lane of signalOrder) {
    const current = trafficHash.get(lane);
    const best = trafficHash.get(bestLane);
    if (current.priority > best.priority) {
      bestLane = lane;
    }
  }

  return bestLane;
}

function updatePriorityLane() {
  const nextLane = getHighestPriorityLane();
  const hasWaitingVehicle = laneQueues[nextLane].size() > 0;
  activeLane = hasWaitingVehicle ? nextLane : getNextRoundRobinLane();
}

function getNextRoundRobinLane() {
  const currentIndex = signalOrder.indexOf(activeLane);
  for (let offset = 1; offset <= signalOrder.length; offset++) {
    const lane = signalOrder[(currentIndex + offset) % signalOrder.length];
    if (laneQueues[lane].size() > 0) {
      return lane;
    }
  }
  return activeLane;
}

function processSignalStep() {
  updatePriorityLane();
  const queue = laneQueues[activeLane];

  if (queue.size() === 0) {
    logStep("All queues are empty. Signal is waiting for new vehicles.");
    render();
    return;
  }

  const releasedVehicle = queue.dequeue();
  const record = trafficHash.get(activeLane);
  record.passed += 1;
  record.waiting = queue.size();
  record.emergency = queue.items.some((vehicle) => vehicle.type === "ambulance");
  record.priority = calculatePriority(activeLane);

  logStep(`Queue dequeue: ${releasedVehicle.label}-${releasedVehicle.id} passed from ${activeLane}.`);
  updatePriorityLane();
  render();
}

function render() {
  updateHashRecords();
  renderQueues();
  renderSignals();
  renderStats();
  renderHashTable();
  renderDatasetAnalysis();
}

function renderQueues() {
  lanes.forEach((lane) => {
    queueViews[lane].innerHTML = "";
    countViews[lane].textContent = laneQueues[lane].size();

    laneQueues[lane].items.forEach((vehicle) => {
      const vehicleNode = document.createElement("span");
      vehicleNode.className = `vehicle ${vehicle.type}`;
      vehicleNode.textContent = vehicle.label;
      vehicleNode.title = `${vehicle.type} ID ${vehicle.id}`;
      queueViews[lane].appendChild(vehicleNode);
    });
  });
}

function renderSignals() {
  lanes.forEach((lane) => {
    signalViews[lane].classList.toggle("active", lane === activeLane);
    signalViews[lane].classList.toggle("warning", trafficHash.get(lane).emergency && lane !== activeLane);
  });
}

function renderStats() {
  const total = lanes.reduce((sum, lane) => sum + laneQueues[lane].size(), 0);
  const emergencyRecord = lanes.find((lane) => trafficHash.get(lane).emergency);

  elements.totalWaiting.textContent = total;
  elements.activeLane.textContent = activeLane;
  elements.emergencyLane.textContent = emergencyRecord || "None";
  elements.peakLane.textContent = getPeakDatasetLane();
}

function renderHashTable() {
  elements.hashTable.innerHTML = "";

  lanes.forEach((lane) => {
    const record = trafficHash.get(lane);
    const row = document.createElement("div");
    row.className = "hash-row";
    row.innerHTML = `
      <span class="hash-key">${record.key}</span>
      <span>Waiting: ${record.waiting}</span>
      <span>Passed: ${record.passed}</span>
      <span>Priority: ${record.priority}</span>
      <span>Emergency: ${record.emergency ? "Yes" : "No"}</span>
    `;
    elements.hashTable.appendChild(row);
  });
}

function getPeakDatasetLane() {
  let peakLane = lanes[0];

  lanes.forEach((lane) => {
    if (datasetHash.get(lane).totalVehicles > datasetHash.get(peakLane).totalVehicles) {
      peakLane = lane;
    }
  });

  return peakLane;
}

function renderDatasetAnalysis() {
  const totalVehicles = trafficDataset.reduce((sum, record) => sum + record.vehicleCount, 0);
  const avgWait = Math.round(
    trafficDataset.reduce((sum, record) => sum + record.avgWait, 0) / trafficDataset.length
  );
  const emergencyTotal = trafficDataset.reduce((sum, record) => sum + record.emergencyCount, 0);
  const peakLane = getPeakDatasetLane();

  elements.analysisGrid.innerHTML = `
    <div class="analysis-card"><span>Dataset records</span><strong>${trafficDataset.length}</strong></div>
    <div class="analysis-card"><span>Total vehicles</span><strong>${totalVehicles}</strong></div>
    <div class="analysis-card"><span>Average wait</span><strong>${avgWait}s</strong></div>
    <div class="analysis-card"><span>Emergency count</span><strong>${emergencyTotal}</strong></div>
  `;

  elements.datasetTable.innerHTML = `
    <div class="dataset-row header">
      <span>Time</span>
      <span>Lane</span>
      <span>Vehicles</span>
      <span>Avg Wait</span>
      <span>Emergency</span>
      <span>Level</span>
    </div>
  `;

  trafficDataset.forEach((record) => {
    const row = document.createElement("div");
    row.className = "dataset-row";
    row.innerHTML = `
      <span>${record.timeSlot}</span>
      <span>${record.lane}</span>
      <span>${record.vehicleCount}</span>
      <span>${record.avgWait}s</span>
      <span>${record.emergencyCount}</span>
      <span>${record.congestion}</span>
    `;
    elements.datasetTable.appendChild(row);
  });

  logDatasetInsight(peakLane);
}

function logDatasetInsight(peakLane) {
  if (document.body.dataset.analysisLogged === "true") {
    return;
  }

  const stats = datasetHash.get(peakLane);
  logStep(`Dataset hash analysis: ${peakLane} has peak traffic with ${stats.totalVehicles} vehicles.`);
  document.body.dataset.analysisLogged = "true";
}

function logStep(message) {
  const item = document.createElement("li");
  item.textContent = message;
  elements.logList.prepend(item);

  while (elements.logList.children.length > 8) {
    elements.logList.lastElementChild.remove();
  }
}

function resetSimulation() {
  pauseSimulation();
  vehicleId = 1;
  activeLane = "North";
  lanes.forEach((lane) => {
    laneQueues[lane].clear();
    trafficHash.set(lane, createLaneRecord(lane));
  });
  elements.logList.innerHTML = "";
  initializeData();
}

function runSimulation() {
  if (timer) {
    return;
  }
  logStep("Auto mode started.");
  timer = setInterval(processSignalStep, 1400);
}

function pauseSimulation() {
  if (!timer) {
    return;
  }
  clearInterval(timer);
  timer = null;
  logStep("Auto mode paused.");
}

elements.addVehicleBtn.addEventListener("click", () => {
  addVehicle(elements.laneSelect.value, elements.vehicleType.value);
});

elements.autoBtn.addEventListener("click", processSignalStep);
elements.runBtn.addEventListener("click", runSimulation);
elements.pauseBtn.addEventListener("click", pauseSimulation);
elements.resetBtn.addEventListener("click", resetSimulation);

initializeData();
