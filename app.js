// App main logic for Math Talent To-Do List & Kanban Board (Kanutsanun)
let tasks = [];
let kanWeeks = [];
let annWeeks = [];
let currentView = 'manager'; // 'manager' or 'kanban'

// Theme settings
let currentTheme = 'dark';

// Current active filters
let activeFilters = {
  search: '',
  category: 'all',
  status: 'all'
};

// Month conversion map
const monthMap = {
  "Jan": 1, "Feb": 2, "Mar": 3, "Apr": 4, "May": 5, "Jun": 6,
  "Jul": 7, "Aug": 8, "Sep": 9, "Oct": 10, "Nov": 11, "Dec": 12
};

const monthMapThai = {
  1: "ม.ค.", 2: "ก.พ.", 3: "มี.ค.", 4: "เม.ย.", 5: "พ.ค.", 6: "มิ.ย.",
  7: "ก.ค.", 8: "ส.ค.", 9: "ก.ย.", 10: "ต.ค.", 11: "พ.ย.", 12: "ธ.ค."
};

// Document Ready
document.addEventListener('DOMContentLoaded', () => {
  initApp();
});

let isCloudMode = false;

// Check D1 API connection and load tasks dynamically
async function checkConnectionAndLoad(forceAlert = false) {
  const badge = document.getElementById('connection-status');
  if (badge) {
    badge.className = 'connection-badge checking';
    badge.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Checking Connection...</span>';
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 seconds timeout

    const response = await fetch('/api/tasks', { signal: controller.signal });
    clearTimeout(timeoutId);

    if (response.ok) {
      isCloudMode = true;
      if (badge) {
        badge.className = 'connection-badge cloud';
        badge.innerHTML = '<i class="fa-solid fa-cloud"></i> <span>Cloud Mode (D1 Active)</span>';
      }

      const dbTasks = await response.json();
      if (dbTasks && dbTasks.length > 0) {
        tasks = dbTasks;
        console.log("Loaded " + tasks.length + " tasks from Cloud D1 Database.");
      } else {
        // DB is empty, seed it with parsed CSV defaults!
        console.log("D1 Database is empty. Seeding with CSV defaults...");
        if (badge) {
          badge.innerHTML = '<i class="fa-solid fa-cloud-arrow-up fa-bounce"></i> <span>Seeding Cloud DB...</span>';
        }
        for (const t of tasks) {
          const tempId = t.id;
          delete t.id; // Let D1 auto-increment ID
          const postRes = await fetch('/api/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(t)
          });
          const postData = await postRes.json();
          t.id = postData.id; // Store D1 generated ID
        }
        console.log("D1 Database seeded with " + tasks.length + " tasks.");
        if (badge) {
          badge.className = 'connection-badge cloud';
          badge.innerHTML = '<i class="fa-solid fa-cloud"></i> <span>Cloud Mode (D1 Active)</span>';
        }
      }
      if (forceAlert) alert("เชื่อมต่อฐานข้อมูลคลาวด์สำเร็จ! (Cloud Mode Active)");
    } else {
      throw new Error("API returned status " + response.status);
    }
  } catch (error) {
    console.warn("Cloud connection failed. Operating in Local Mode:", error);
    isCloudMode = false;
    if (badge) {
      badge.className = 'connection-badge local';
      badge.innerHTML = '<i class="fa-solid fa-cloud-slash"></i> <span>Local Mode (Offline)</span>';
    }

    // Fallback to localStorage
    const savedTasks = localStorage.getItem('math_talent_tasks');
    if (savedTasks) {
      tasks = JSON.parse(savedTasks);
      console.log("Loaded " + tasks.length + " tasks from LocalStorage.");
    } else {
      saveToLocalStorage();
      console.log("Initialized LocalStorage with CSV default tasks.");
    }
    if (forceAlert) alert("เปิดใช้งานในโหมดเครื่องคอมพิวเตอร์ (Local Offline Mode)\nข้อมูลจะบันทึกอยู่ในเบราว์เซอร์เครื่องนี้");
  }
}

async function checkConnection(forceAlert = false) {
  await checkConnectionAndLoad(forceAlert);
  populateCategoryFilter();
  renderAll();
}

// App Initialization
async function initApp() {
  // 1. Load Theme from LocalStorage or system default
  const savedTheme = localStorage.getItem('math_talent_theme');
  if (savedTheme) {
    currentTheme = savedTheme;
  }
  document.documentElement.setAttribute('data-theme', currentTheme);
  updateThemeUI();

  // Setup connection badge listener
  const badge = document.getElementById('connection-status');
  if (badge) {
    badge.onclick = () => checkConnection(true);
  }

  // 2. Initialize Weeks and defaults from CSV
  // We always parse weeks first to build Gantt chart headers
  parseCSVData();

  // 3. Load Tasks from D1 Cloud database or local storage fallback
  await checkConnectionAndLoad(false);

  // 4. Populate filters and lists
  populateCategoryFilter();
  
  // 5. Render UI
  renderAll();
}

// Simple CSV row parser (handles quoted commas)
function parseCSVRow(rowText) {
  const result = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < rowText.length; i++) {
    const char = rowText[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// Parsing dates inside cells
function parseCellSchedule(cellValue, weekInfo) {
  if (!cellValue) return null;
  cellValue = cellValue.trim().replace(/^"|"$/g, '');
  if (cellValue === '' || cellValue === 'เลื่อน' || cellValue === 'เตรียมตัว' || cellValue === 'PR') {
    return {
      specificDate: null,
      timeline: weekInfo.formattedDate,
      deadline: weekInfo.formattedDate,
      label: cellValue
    };
  }

  const year = weekInfo.year;
  const month = weekInfo.monthVal;

  // Range like "22-26"
  const rangeMatch = cellValue.match(/^(\d+)-(\d+)$/);
  if (rangeMatch) {
    const startDay = parseInt(rangeMatch[1]);
    const endDay = parseInt(rangeMatch[2]);
    return {
      specificDate: null,
      timeline: `${year}-${String(month).padStart(2, '0')}-${String(startDay).padStart(2, '0')} to ${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
      deadline: `${year}-${String(month).padStart(2, '0')}-${String(endDay).padStart(2, '0')}`,
      label: cellValue
    };
  }

  // Comma separated days like "23, 24, 25, 26"
  if (cellValue.includes(',')) {
    const parts = cellValue.split(',').map(p => parseInt(p.trim())).filter(p => !isNaN(p));
    if (parts.length > 0) {
      const minDay = Math.min(...parts);
      const maxDay = Math.max(...parts);
      return {
        specificDate: null,
        timeline: `${year}-${String(month).padStart(2, '0')}-${String(minDay).padStart(2, '0')} to ${year}-${String(month).padStart(2, '0')}-${String(maxDay).padStart(2, '0')}`,
        deadline: `${year}-${String(month).padStart(2, '0')}-${String(maxDay).padStart(2, '0')}`,
        label: cellValue
      };
    }
  }

  // Single date like "27"
  const singleMatch = cellValue.match(/^(\d+)$/);
  if (singleMatch) {
    const day = parseInt(singleMatch[1]);
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return {
      specificDate: dateStr,
      timeline: dateStr,
      deadline: dateStr,
      label: cellValue
    };
  }

  return {
    specificDate: null,
    timeline: weekInfo.formattedDate,
    deadline: weekInfo.formattedDate,
    label: cellValue
  };
}

// Parse embedded CSV strings to JavaScript arrays
function parseCSVData() {
  console.log('Parsing raw CSV data...');
  if (!window.kanRawCSV || !window.annRawCSV) {
    console.error('Raw CSV data is missing!');
    return;
  }

  // 1. Parse KANUTSANUN Weeks
  const kanLines = window.kanRawCSV.split(/\r?\n/);
  const kanMonthCols = parseCSVRow(kanLines[5]);
  const kanDayCols = parseCSVRow(kanLines[6]);

  kanWeeks = [];
  let currentMonth = "";
  for (let j = 3; j < kanDayCols.length; j++) {
    if (j >= kanMonthCols.length) break;
    const m = kanMonthCols[j].trim();
    if (m !== "") {
      currentMonth = m;
    }
    const d = kanDayCols[j].trim();
    if (d !== "" && !isNaN(d)) {
      const monthVal = monthMap[currentMonth] || 1;
      const year = 2026;
      const formattedDate = `${year}-${String(monthVal).padStart(2, '0')}-${String(parseInt(d)).padStart(2, '0')}`;
      kanWeeks.push({
        colIndex: j,
        monthName: currentMonth,
        monthVal: monthVal,
        day: parseInt(d),
        year: year,
        formattedDate: formattedDate
      });
    }
  }

  // 2. Parse Annual Plan Weeks
  const annLines = window.annRawCSV.split(/\r?\n/);
  const annMonthCols = parseCSVRow(annLines[2]);
  const annDayCols = parseCSVRow(annLines[3]);

  annWeeks = [];
  let currentAnnMonth = "";
  let year = 2026;
  for (let j = 2; j < annDayCols.length; j++) {
    if (j >= annMonthCols.length) break;
    const m = annMonthCols[j].trim();
    if (m !== "") {
      currentAnnMonth = m;
    }
    const d = annDayCols[j].trim();
    if (d !== "" && !isNaN(d)) {
      if (j >= 54) {
        year = 2027; // Column 54 starts 2570 BE (2027 AD)
      } else {
        year = 2026;
      }
      const monthVal = monthMap[currentAnnMonth] || 1;
      const formattedDate = `${year}-${String(monthVal).padStart(2, '0')}-${String(parseInt(d)).padStart(2, '0')}`;
      annWeeks.push({
        colIndex: j,
        monthName: currentAnnMonth,
        monthVal: monthVal,
        day: parseInt(d),
        year: year,
        formattedDate: formattedDate
      });
    }
  }

  // 3. Parse Kanutsanun tasks
  tasks = [];
  let taskId = 1;
  let currentCategory = "General";

  for (let r = 7; r < kanLines.length; r++) {
    const line = kanLines[r];
    if (!line || line.trim() === "") continue;

    const cols = parseCSVRow(line);
    if (cols.length < 3) continue;

    const num = cols[1].trim();
    const name = cols[2].trim();

    if (name === "") continue;
    if (name.includes("กิจกรรม/ขั้นตอน") || name.includes("ระยะเวลาดำเนินการ") || name.includes("แผนโครงการประจำปี")) {
      continue;
    }

    // Check if category header
    let hasSchedule = false;
    for (let i = 3; i < cols.length; i++) {
      if (cols[i] && cols[i].trim() !== "") {
        hasSchedule = true;
        break;
      }
    }

    if (num === "" && !hasSchedule) {
      currentCategory = name;
      continue;
    }

    // Extract schedules
    const schedules = [];
    for (let i = 3; i < cols.length; i++) {
      if (i >= cols.length) break;
      const val = cols[i];
      if (val && val.trim() !== "") {
        const weekInfo = kanWeeks.find(w => w.colIndex === i);
        if (weekInfo) {
          const dateInfo = parseCellSchedule(val, weekInfo);
          schedules.push({
            weekIndex: i,
            weekStart: weekInfo.formattedDate,
            value: val,
            dateInfo: dateInfo
          });
        }
      }
    }

    // Notes
    const notes = cols[55] ? cols[55].trim() : "";

    // Formulate dates
    let startDate = "";
    let deadline = "";
    let timeline = "TBD";
    let specificDate = "TBD";
    let status = "Todo";

    if (schedules.length > 0) {
      const first = schedules[0];
      const last = schedules[schedules.length - 1];
      startDate = first.weekStart;
      deadline = last.dateInfo.deadline || last.weekStart;

      if (first.dateInfo.specificDate) {
        specificDate = first.dateInfo.specificDate;
      }

      if (schedules.length === 1) {
        timeline = first.dateInfo.timeline || first.weekStart;
      } else {
        timeline = `${first.weekStart} to ${last.weekStart}`;
      }

      // Initial status setting relative to today (Jun 18, 2026)
      const deadDate = new Date(deadline);
      if (!isNaN(deadDate.getTime())) {
        if (deadDate < new Date("2026-06-15")) {
          status = "Done";
        } else if (deadDate < new Date("2026-06-30")) {
          status = "In Progress";
        }
      }
    }

    tasks.push({
      id: taskId++,
      title: name,
      category: currentCategory,
      role: "Kanutsanun",
      assignee: "Kanutsanun",
      startDate: startDate,
      specificDate: specificDate,
      timeline: timeline,
      deadline: deadline,
      status: status,
      description: `งานประจำปีจากหมวดหมู่ ${currentCategory}`,
      notes: notes,
      annualPlanRef: null,
      schedules: schedules
    });
  }

  // 4. Cross-reference with Annual Plan 2026
  for (let r = 4; r < annLines.length; r++) {
    const line = annLines[r];
    if (!line || line.trim() === "") continue;

    const cols = parseCSVRow(line);
    if (cols.length < 2) continue;

    const col0 = cols[0].trim();
    const col1 = cols[1].trim();

    // Check if category header
    let hasSchedule = false;
    for (let i = 2; i < cols.length; i++) {
      if (cols[i] && cols[i].trim() !== "") {
        hasSchedule = true;
        break;
      }
    }

    if (col0 !== "" && col1 === "" && !hasSchedule) {
      currentAnnCategory = col0;
      continue;
    }

    if (col1 === "" || col1.includes("กิจกรรม/ขั้นตอน") || col1.includes("ระยะเวลาดำเนินการ")) {
      continue;
    }

    const name = col1;
    // Link by clean name matching
    const matchKey = name.toLowerCase().replace(/\s+/g, '');
    const matchedTask = tasks.find(t => t.title.toLowerCase().replace(/\s+/g, '') === matchKey);


    if (matchedTask) {
      const schedules = [];
      for (let i = 2; i < cols.length; i++) {
        if (i >= cols.length) break;
        const val = cols[i];
        if (val && val.trim() !== "") {
          const weekInfo = annWeeks.find(w => w.colIndex === i);
          if (weekInfo) {
            const dateInfo = parseCellSchedule(val, weekInfo);
            schedules.push({
              weekIndex: i,
              weekStart: weekInfo.formattedDate,
              value: val,
              dateInfo: dateInfo
            });
          }
        }
      }

      if (schedules.length > 0) {
        const first = schedules[0];
        const last = schedules[schedules.length - 1];
        const annTimeline = schedules.length === 1 ? (first.dateInfo.timeline || first.weekStart) : `${first.weekStart} to ${last.weekStart}`;
        const annDeadline = last.dateInfo.deadline || last.weekStart;
        const annSpecificDate = first.dateInfo.specificDate || "TBD";

        matchedTask.annualPlanRef = {
          timeline: annTimeline,
          deadline: annDeadline,
          specificDate: annSpecificDate,
          schedules: schedules
        };
      }
    }
  }

  // Save to localStorage
  saveToLocalStorage();
}

// Save data to localStorage
function saveToLocalStorage() {
  localStorage.setItem('math_talent_tasks', JSON.stringify(tasks));
  localStorage.setItem('math_talent_kan_weeks', JSON.stringify(kanWeeks));
  localStorage.setItem('math_talent_ann_weeks', JSON.stringify(annWeeks));
}

// Reset data back to CSV defaults
async function resetToDefaults() {
  if (confirm("คุณต้องการรีเซ็ตแผนงานกลับไปเป็นค่าเริ่มต้นจากไฟล์ CSV หรือไม่?\nการแก้ไขทั้งหมดจะหายไป")) {
    if (isCloudMode) {
      const badge = document.getElementById('connection-status');
      if (badge) {
        badge.className = 'connection-badge checking';
        badge.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> <span>Resetting D1...</span>';
      }

      try {
        // Fetch all current tasks to get their IDs and delete them
        const response = await fetch('/api/tasks');
        if (response.ok) {
          const dbTasks = await response.json();
          for (const t of dbTasks) {
            await fetch('/api/tasks', {
              method: 'DELETE',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: t.id })
            });
          }
        }
        
        // Re-parse CSV defaults locally and seed the database
        parseCSVData();
        await checkConnectionAndLoad(false);
        alert("รีเซ็ตและอิมพอร์ตค่าเริ่มต้นเข้าฐานข้อมูล D1 สำเร็จ!");
      } catch (error) {
        console.error("Failed to reset Cloud D1 database:", error);
        alert("รีเซ็ตข้อมูลคลาวด์ล้มเหลว: " + error.message);
      }
    } else {
      localStorage.removeItem('math_talent_tasks');
      initApp();
      alert("รีเซ็ตค่าเริ่มต้นในเบราว์เซอร์เครื่องนี้สำเร็จ!");
    }
    renderAll();
  }
}

// Populate Category dropdown list
function populateCategoryFilter() {
  const select = document.getElementById('filter-category');
  const datalist = document.getElementById('categories-list');
  
  // Get unique categories
  const categories = [...new Set(tasks.map(t => t.category))].filter(c => c);
  
  // Clear select options except the first one
  select.innerHTML = '<option value="all">หมวดหมู่ทั้งหมด</option>';
  
  categories.forEach(cat => {
    const opt = document.createElement('option');
    opt.value = cat;
    opt.textContent = cat;
    select.appendChild(opt);
  });

  // Populate datalist for modal input
  if (datalist) {
    datalist.innerHTML = '';
    categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat;
      datalist.appendChild(opt);
    });
  }
}

// Switch View Layout
function switchView(viewName) {
  currentView = viewName;
  
  const menuManager = document.getElementById('menu-manager');
  const menuKanban = document.getElementById('menu-kanban');
  const viewManager = document.getElementById('view-manager-container');
  const viewKanban = document.getElementById('view-kanban-container');
  const viewTitle = document.getElementById('view-title');
  const viewSubtitle = document.getElementById('view-subtitle');

  if (viewName === 'manager') {
    menuManager.classList.add('active');
    menuKanban.classList.remove('active');
    viewManager.style.display = 'flex';
    viewKanban.style.display = 'none';
    viewTitle.textContent = "ภาพรวมแผนงาน (Manager View)";
    viewSubtitle.textContent = "ติดตามตารางงานของคุณคณัสนันท์ (เจม) เปรียบเทียบกับแผนงานประจำปี 2026 ของบริษัท";
  } else {
    menuManager.classList.remove('active');
    menuKanban.classList.add('active');
    viewManager.style.display = 'none';
    viewKanban.style.display = 'flex';
    viewTitle.textContent = "บอร์ดงานคณัสนันท์ (Kanban Board)";
    viewSubtitle.textContent = "จัดการสถานะงานของคุณคณัสนันท์ (เจม) ด้วยการลากวาง (Drag & Drop)";
  }
  
  renderAll();
}

// Toggle light/dark theme
function toggleTheme() {
  currentTheme = currentTheme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', currentTheme);
  localStorage.setItem('math_talent_theme', currentTheme);
  updateThemeUI();
}

function updateThemeUI() {
  const themeIcon = document.getElementById('theme-icon');
  const themeText = document.getElementById('theme-text');
  if (currentTheme === 'dark') {
    themeIcon.className = 'fa-solid fa-sun';
    themeText.textContent = 'โหมดกลางวัน';
  } else {
    themeIcon.className = 'fa-solid fa-moon';
    themeText.textContent = 'โหมดกลางคืน';
  }
}

// Get tasks filtered by search, category, and status
function getFilteredTasks() {
  return tasks.filter(task => {
    // 1. Search Filter
    const searchLower = activeFilters.search.toLowerCase();
    const matchesSearch = task.title.toLowerCase().includes(searchLower) || 
                          task.description.toLowerCase().includes(searchLower) || 
                          task.notes.toLowerCase().includes(searchLower) ||
                          task.category.toLowerCase().includes(searchLower);

    // 2. Category Filter
    const matchesCategory = activeFilters.category === 'all' || task.category === activeFilters.category;

    // 3. Status Filter
    const matchesStatus = activeFilters.status === 'all' || task.status === activeFilters.status;

    return matchesSearch && matchesCategory && matchesStatus;
  });
}

// Apply current filters from inputs
function applyFilters() {
  activeFilters.search = document.getElementById('search-bar').value;
  activeFilters.category = document.getElementById('filter-category').value;
  activeFilters.status = document.getElementById('filter-status').value;
  
  renderAll();
}

// Clear all filter inputs
function clearFilters() {
  document.getElementById('search-bar').value = '';
  document.getElementById('filter-category').value = 'all';
  document.getElementById('filter-status').value = 'all';
  
  activeFilters = {
    search: '',
    category: 'all',
    status: 'all'
  };
  
  renderAll();
}

// Helper to convert date to Thai format
function formatThaiDate(dateStr) {
  if (!dateStr || dateStr === 'TBD') return 'ยังไม่ระบุ';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = d.getDate();
  const month = monthMapThai[d.getMonth() + 1];
  const yearBE = d.getFullYear() + 543;
  return `${day} ${month} ${yearBE}`;
}

// Helper to get week index (0-51) from date
function getWeekIndex(dateStr) {
  if (!dateStr || dateStr === "TBD") return -1;
  const targetDate = new Date(dateStr);
  if (isNaN(targetDate.getTime())) return -1;
  
  let closestIdx = -1;
  let minDiff = Infinity;
  
  for (let i = 0; i < kanWeeks.length; i++) {
    const weekDate = new Date(kanWeeks[i].formattedDate);
    const diff = Math.abs(targetDate - weekDate);
    if (diff < minDiff) {
      minDiff = diff;
      closestIdx = i;
    }
  }
  
  return closestIdx;
}

// Calculate the number of overdue tasks
function calculateOverdueCount() {
  const today = new Date("2026-06-18"); // App context date
  return tasks.filter(t => {
    if (t.status === 'Done' || !t.deadline || t.deadline === 'TBD') return false;
    const dl = new Date(t.deadline);
    return !isNaN(dl.getTime()) && dl < today;
  }).length;
}

// Global Renderer
function renderAll() {
  // Update counts
  const filtered = getFilteredTasks();
  const todoCount = tasks.filter(t => t.status === 'Todo').length;
  const progressCount = tasks.filter(t => t.status === 'In Progress').length;
  const reviewCount = tasks.filter(t => t.status === 'Review').length;
  const doneCount = tasks.filter(t => t.status === 'Done').length;
  const totalCount = tasks.length;
  const overdueCount = calculateOverdueCount();

  // Sidebar stats
  document.getElementById('sidebar-stat-total').textContent = totalCount;
  document.getElementById('sidebar-stat-done').textContent = doneCount;

  // Metrics (Manager View)
  if (currentView === 'manager') {
    document.getElementById('metric-total').textContent = totalCount;
    document.getElementById('metric-progress').textContent = progressCount;
    document.getElementById('metric-review').textContent = reviewCount;
    document.getElementById('metric-done').textContent = doneCount;
    document.getElementById('metric-overdue').textContent = overdueCount;
    
    renderGanttChart(filtered);
    renderTaskTable(filtered);
  } else {
    renderKanbanColumns(filtered);
  }
}

// Render Gantt Chart in Manager View
function renderGanttChart(filteredTasks) {
  const weeksHeader = document.getElementById('gantt-weeks-header-row');
  const ganttContainer = document.getElementById('gantt-chart-container');
  
  // 1. Render Weeks Header Row
  weeksHeader.innerHTML = '';
  kanWeeks.forEach((week, i) => {
    const div = document.createElement('div');
    div.className = 'gantt-week-header';
    
    // Check if month starts in this week column
    const isFirstWeekOfMonth = (i === 0) || (kanWeeks[i-1].monthName !== week.monthName);
    if (isFirstWeekOfMonth) {
      div.classList.add('month-start');
      div.innerHTML = `<strong>${week.monthName}</strong><span>${week.day}</span>`;
    } else {
      div.innerHTML = `<span style="margin-top: auto;">${week.day}</span>`;
    }
    weeksHeader.appendChild(div);
  });

  // Remove existing task rows (keeping header cells)
  const rows = ganttContainer.querySelectorAll('.gantt-row');
  rows.forEach(r => r.remove());

  // 2. Render rows for each task that has schedule
  // Show all scheduled tasks or filtered tasks with schedule
  const scheduledTasks = filteredTasks.filter(t => t.startDate && t.startDate !== "");

  if (scheduledTasks.length === 0) {
    const rowDiv = document.createElement('div');
    rowDiv.className = 'gantt-row';
    rowDiv.innerHTML = `
      <div class="gantt-task-name-cell" style="grid-column: span 2; text-align: center; color: var(--text-muted);">
        ไม่มีงานที่กำหนดไทม์ไลน์ตามตัวกรองปัจจุบัน
      </div>
    `;
    ganttContainer.appendChild(rowDiv);
    return;
  }

  scheduledTasks.forEach(task => {
    const rowDiv = document.createElement('div');
    rowDiv.className = 'gantt-row';
    
    // Task name cell
    const nameCell = document.createElement('div');
    nameCell.className = 'gantt-task-name-cell';
    nameCell.onclick = () => openEditTaskModal(task.id);
    nameCell.innerHTML = `
      <div style="cursor: pointer; font-weight:600;">${task.title}</div>
      <div class="task-cat">${task.category}</div>
    `;
    
    // Task bars cell
    const barsCell = document.createElement('div');
    barsCell.className = 'gantt-task-bars-cell';
    
    // Add 52 vertical background lines
    for (let k = 0; k < 52; k++) {
      const line = document.createElement('div');
      line.className = 'gantt-cell-bg';
      barsCell.appendChild(line);
    }
    
    // Bar container
    const barContainer = document.createElement('div');
    barContainer.className = 'gantt-bar-container';
    
    // Add Annual Plan bar (top row of row height) if reference exists
    if (task.annualPlanRef && task.annualPlanRef.schedules.length > 0) {
      const refScheds = task.annualPlanRef.schedules;
      const firstWeekStart = refScheds[0].weekStart;
      const lastWeekStart = refScheds[refScheds.length - 1].weekStart;
      
      const startIdx = getWeekIndex(firstWeekStart);
      const endIdx = getWeekIndex(lastWeekStart);
      
      if (startIdx !== -1 && endIdx !== -1) {
        const span = endIdx - startIdx + 1;
        const leftOffset = startIdx * 40; // 40px per week column
        const width = span * 40;
        
        const annBar = document.createElement('div');
        annBar.className = 'gantt-bar annual-plan';
        annBar.style.left = `${leftOffset}px`;
        annBar.style.width = `${width}px`;
        annBar.textContent = `แผนบริษัท: ${task.annualPlanRef.timeline}`;
        annBar.title = `แผนบริษัท: ${task.annualPlanRef.timeline}`;
        annBar.onclick = (e) => {
          e.stopPropagation();
          openEditTaskModal(task.id);
        };
        barContainer.appendChild(annBar);
      }
    }
    
    // Add Kanutsanun's planned schedule bar (bottom row of row height)
    if (task.schedules && task.schedules.length > 0) {
      const firstWeekStart = task.schedules[0].weekStart;
      const lastWeekStart = task.schedules[task.schedules.length - 1].weekStart;
      
      const startIdx = getWeekIndex(firstWeekStart);
      const endIdx = getWeekIndex(lastWeekStart);
      
      if (startIdx !== -1 && endIdx !== -1) {
        const span = endIdx - startIdx + 1;
        const leftOffset = startIdx * 40;
        const width = span * 40;
        
        const kanBar = document.createElement('div');
        kanBar.className = 'gantt-bar kanutsanun-plan';
        kanBar.style.left = `${leftOffset}px`;
        kanBar.style.width = `${width}px`;
        kanBar.textContent = `เจม: ${task.timeline}`;
        kanBar.title = `งานคณัสนันท์: ${task.timeline}`;
        kanBar.onclick = (e) => {
          e.stopPropagation();
          openEditTaskModal(task.id);
        };
        barContainer.appendChild(kanBar);
      }
    }
    
    barsCell.appendChild(barContainer);
    rowDiv.appendChild(nameCell);
    rowDiv.appendChild(barsCell);
    ganttContainer.appendChild(rowDiv);
  });
}

// Render Tasks Detail Table in Manager View
function renderTaskTable(filteredTasks) {
  const tbody = document.getElementById('task-table-body');
  tbody.innerHTML = '';
  
  if (filteredTasks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" style="text-align: center; color: var(--text-muted); padding: 24px;">
          ไม่พบรายการงานตามตัวกรองปัจจุบัน
        </td>
      </tr>
    `;
    return;
  }
  
  filteredTasks.forEach(task => {
    const tr = document.createElement('tr');
    tr.style.cursor = 'pointer';
    tr.onclick = () => openEditTaskModal(task.id);
    
    let statusBadgeClass = 'badge-todo';
    let statusLabel = 'ยังไม่เริ่ม';
    if (task.status === 'In Progress') { statusBadgeClass = 'badge-progress'; statusLabel = 'กำลังทำ'; }
    else if (task.status === 'Review') { statusBadgeClass = 'badge-review'; statusLabel = 'รอตรวจงาน'; }
    else if (task.status === 'Done') { statusBadgeClass = 'badge-done'; statusLabel = 'เสร็จสิ้น'; }
    
    tr.innerHTML = `
      <td style="font-weight: 600;">
        ${task.title}
        ${task.notes ? `<div style="font-size: 0.75rem; color: var(--text-muted); font-weight: normal; margin-top: 2px;">หมายเหตุ: ${task.notes}</div>` : ''}
      </td>
      <td><span style="font-size: 0.8rem; background: rgba(255,255,255,0.05); padding: 4px 8px; border-radius: 4px;">${task.category}</span></td>
      <td style="font-family: inherit; font-size: 0.82rem;">${formatTimelineText(task.timeline)}</td>
      <td style="font-size: 0.82rem; color: ${isTaskOverdue(task) ? 'var(--accent-red)' : 'inherit'}; font-weight: ${isTaskOverdue(task) ? '600' : 'normal'};">
        ${formatThaiDate(task.deadline)}
        ${isTaskOverdue(task) ? ' <i class="fa-solid fa-circle-exclamation" title="เกินกำหนดส่ง"></i>' : ''}
      </td>
      <td><span class="badge ${statusBadgeClass}">${statusLabel}</span></td>
    `;
    tbody.appendChild(tr);
  });
}

function formatTimelineText(timeline) {
  if (!timeline || timeline === 'TBD') return 'ยังไม่ระบุ';
  if (!timeline.includes(' to ')) {
    return formatThaiDate(timeline);
  }
  const parts = timeline.split(' to ');
  return `${formatThaiDate(parts[0])} ถึง ${formatThaiDate(parts[1])}`;
}

function isTaskOverdue(task) {
  if (task.status === 'Done' || !task.deadline || task.deadline === 'TBD') return false;
  const dl = new Date(task.deadline);
  return !isNaN(dl.getTime()) && dl < new Date("2026-06-18");
}

// Render Kanban board columns
function renderKanbanColumns(filteredTasks) {
  const statuses = ['Todo', 'In Progress', 'Review', 'Done'];
  const columnsContainers = {
    'Todo': document.getElementById('cards-todo'),
    'In Progress': document.getElementById('cards-progress'),
    'Review': document.getElementById('cards-review'),
    'Done': document.getElementById('cards-done')
  };
  const columnsCounts = {
    'Todo': document.getElementById('count-todo'),
    'In Progress': document.getElementById('count-progress'),
    'Review': document.getElementById('count-review'),
    'Done': document.getElementById('count-done')
  };

  // Clear all containers
  statuses.forEach(status => {
    columnsContainers[status].innerHTML = '';
    columnsCounts[status].textContent = '0';
  });

  const filteredKanTasks = filteredTasks.filter(t => t.role === 'Kanutsanun');
  
  filteredKanTasks.forEach(task => {
    const container = columnsContainers[task.status];
    if (!container) return;

    const countSpan = columnsCounts[task.status];
    countSpan.textContent = parseInt(countSpan.textContent) + 1;

    const card = document.createElement('div');
    const isOverdue = isTaskOverdue(task);
    card.className = `task-card ${isOverdue ? 'overdue overdue-pulse' : ''}`;
    card.setAttribute('draggable', 'true');
    card.setAttribute('id', `task-card-${task.id}`);
    card.ondragstart = (e) => dragStart(e, task.id);
    card.onclick = () => openEditTaskModal(task.id);

    // Timeline badge
    let timelineHTML = '';
    if (task.timeline && task.timeline !== 'TBD') {
      timelineHTML = `
        <div class="task-meta-item">
          <i class="fa-solid fa-calendar-days"></i>
          <span>${formatTimelineText(task.timeline)}</span>
        </div>
      `;
    }

    // Deadline alert text
    let deadlineHTML = '';
    if (task.deadline && task.deadline !== 'TBD') {
      const overdueClass = isOverdue ? 'style="color: var(--accent-red); font-weight: 600;"' : '';
      deadlineHTML = `
        <div class="task-meta-item" ${overdueClass}>
          <i class="fa-solid fa-hourglass-half"></i>
          <span>กำหนดส่ง: ${formatThaiDate(task.deadline)} ${isOverdue ? '(เลยกำหนด)' : ''}</span>
        </div>
      `;
    }

    // Badge showing Annual Plan link
    let refBadge = '';
    if (task.annualPlanRef) {
      refBadge = `<div class="task-card-badge"><i class="fa-solid fa-link" style="margin-right: 4px;"></i> แผนหลักบริษัท</div>`;
    }

    card.innerHTML = `
      <div class="task-card-cat">${task.category}</div>
      <h3 class="task-card-title">${task.title}</h3>
      <div class="task-card-meta">
        ${timelineHTML}
        ${deadlineHTML}
        ${task.notes ? `<div class="task-meta-item"><i class="fa-solid fa-comment-dots"></i><span>${task.notes}</span></div>` : ''}
      </div>
      ${refBadge}
    `;

    container.appendChild(card);
  });

  // Show empty placeholder if no cards in column
  statuses.forEach(status => {
    const container = columnsContainers[status];
    if (container.children.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); font-size: 0.8rem; padding: 24px; border: 1px dashed rgba(255,255,255,0.05); border-radius: 8px;">
          ไม่มีงานในคอลัมน์นี้
        </div>
      `;
    }
  });
}

// HTML5 Drag and Drop Functions
function dragStart(event, taskId) {
  event.dataTransfer.setData('text/plain', taskId);
  event.dataTransfer.effectAllowed = 'move';
  
  // Visual effect
  setTimeout(() => {
    document.getElementById(`task-card-${taskId}`).style.opacity = '0.4';
  }, 0);
}

// Reset opacity on dragend (handled via global listeners since inline is cleaner)
document.addEventListener('dragend', (e) => {
  if (e.target.classList.contains('task-card')) {
    e.target.style.opacity = '1';
  }
  // Clear drag-over styling on all containers
  const containers = document.querySelectorAll('.kanban-cards-container');
  containers.forEach(c => c.classList.remove('drag-over'));
});

function allowDrop(event) {
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
  const container = event.currentTarget;
  if (!container.classList.contains('drag-over')) {
    container.classList.add('drag-over');
  }
}

function dragLeave(event) {
  event.currentTarget.classList.remove('drag-over');
}

async function handleDrop(event, newStatus) {
  event.preventDefault();
  event.currentTarget.classList.remove('drag-over');
  
  const idStr = event.dataTransfer.getData('text/plain');
  const taskId = parseInt(idStr);
  if (isNaN(taskId)) return;

  const task = tasks.find(t => t.id === taskId);
  if (task && task.status !== newStatus) {
    const oldStatus = task.status;
    task.status = newStatus;
    
    // Render immediately (optimistic UI)
    renderAll();
    
    if (isCloudMode) {
      try {
        const response = await fetch('/api/tasks', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(task)
        });
        if (!response.ok) throw new Error("Cloud status update failed");
      } catch (error) {
        console.error(error);
        alert("ไม่สามารถอัปเดตสถานะงานไปยังคลาวด์ได้ (กำลังย้อนกลับสถานะ)");
        task.status = oldStatus;
        renderAll();
      }
    } else {
      saveToLocalStorage();
    }
  }
}

// Modals Handling
function openAddTaskModal() {
  document.getElementById('modal-title').textContent = "สร้างงานใหม่ (Add New Task)";
  document.getElementById('modal-task-id').value = "";
  document.getElementById('task-title').value = "";
  document.getElementById('task-category').value = "Strategy 1 นักเรียนเก่ง";
  document.getElementById('task-start-date').value = "2026-06-18";
  document.getElementById('task-deadline').value = "2026-06-25";
  document.getElementById('task-specific-date').value = "";
  document.getElementById('task-status').value = "Todo";
  document.getElementById('task-description').value = "";
  document.getElementById('task-notes').value = "";
  
  document.getElementById('modal-ref-section').style.display = 'none';
  document.getElementById('delete-task-btn').style.display = 'none';
  
  document.getElementById('task-modal').classList.add('active');
}

function openEditTaskModal(taskId) {
  const task = tasks.find(t => t.id === taskId);
  if (!task) return;

  document.getElementById('modal-title').textContent = "แก้ไขและรายละเอียดงาน";
  document.getElementById('modal-task-id').value = task.id;
  document.getElementById('task-title').value = task.title;
  document.getElementById('task-category').value = task.category;
  
  // Format dates for inputs
  document.getElementById('task-start-date').value = task.startDate || "";
  document.getElementById('task-deadline').value = task.deadline || "";
  document.getElementById('task-specific-date').value = task.specificDate || "";
  document.getElementById('task-status').value = task.status;
  document.getElementById('task-description').value = task.description || "";
  document.getElementById('task-notes').value = task.notes || "";
  
  // Render Reference section if linked to Annual Plan
  const refSection = document.getElementById('modal-ref-section');
  if (task.annualPlanRef) {
    refSection.style.display = 'block';
    document.getElementById('modal-ref-timeline').innerHTML = `<strong>ช่วงเวลาบริษัท:</strong> ${formatTimelineText(task.annualPlanRef.timeline)}`;
    document.getElementById('modal-ref-deadline').innerHTML = `<strong>กำหนดส่งบริษัท:</strong> ${formatThaiDate(task.annualPlanRef.deadline)}`;
  } else {
    refSection.style.display = 'none';
  }
  
  // Show delete button
  document.getElementById('delete-task-btn').style.display = 'block';
  
  document.getElementById('task-modal').classList.add('active');
}

function closeTaskModal() {
  document.getElementById('task-modal').classList.remove('active');
}

// Save or Update task
async function saveTask() {
  const idVal = document.getElementById('modal-task-id').value;
  const title = document.getElementById('task-title').value.trim();
  const category = document.getElementById('task-category').value.trim();
  const startDate = document.getElementById('task-start-date').value;
  const deadline = document.getElementById('task-deadline').value;
  const specificDate = document.getElementById('task-specific-date').value.trim();
  const status = document.getElementById('task-status').value;
  const description = document.getElementById('task-description').value.trim();
  const notes = document.getElementById('task-notes').value.trim();

  if (title === "") {
    alert("กรุณากรอกชื่องาน");
    return;
  }

  // Calculate timeline string
  let timeline = "TBD";
  if (startDate && deadline) {
    timeline = `${startDate} to ${deadline}`;
  } else if (startDate) {
    timeline = startDate;
  }

  // Parse weeks for schedules
  const newSchedules = [];
  if (startDate && deadline) {
    const startIdx = getWeekIndex(startDate);
    const endIdx = getWeekIndex(deadline);
    if (startIdx !== -1 && endIdx !== -1) {
      for (let i = startIdx; i <= endIdx; i++) {
        newSchedules.push({
          weekIndex: kanWeeks[i].colIndex,
          weekStart: kanWeeks[i].formattedDate,
          value: "1", // General mark
          dateInfo: { specificDate: specificDate || null, timeline: timeline, deadline: deadline }
        });
      }
    }
  }

  if (idVal === "") {
    // Create new task
    const newTask = {
      title: title,
      category: category || "General",
      role: "Kanutsanun",
      assignee: "Kanutsanun",
      startDate: startDate,
      specificDate: specificDate || "TBD",
      timeline: timeline,
      deadline: deadline,
      status: status,
      description: description,
      notes: notes,
      annualPlanRef: null,
      schedules: newSchedules
    };

    if (isCloudMode) {
      try {
        const response = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newTask)
        });
        if (!response.ok) throw new Error("Cloud insert failed");
        const resData = await response.json();
        newTask.id = resData.id;
        tasks.push(newTask);
      } catch (error) {
        console.error(error);
        alert("ไม่สามารถบันทึกงานใหม่ไปยังคลาวด์ได้");
        return;
      }
    } else {
      const newId = tasks.length > 0 ? Math.max(...tasks.map(t => t.id)) + 1 : 1;
      newTask.id = newId;
      tasks.push(newTask);
      saveToLocalStorage();
    }
  } else {
    // Update existing task
    const taskId = parseInt(idVal);
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      const oldTaskState = { ...task };
      task.title = title;
      task.category = category || "General";
      task.startDate = startDate;
      task.deadline = deadline;
      task.specificDate = specificDate || "TBD";
      task.timeline = timeline;
      task.status = status;
      task.description = description;
      task.notes = notes;
      task.schedules = newSchedules;
      
      if (isCloudMode) {
        try {
          const response = await fetch('/api/tasks', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(task)
          });
          if (!response.ok) throw new Error("Cloud update failed");
        } catch (error) {
          console.error(error);
          alert("ไม่สามารถบันทึกข้อมูลการแก้ไขไปยังคลาวด์ได้");
          // Revert state
          Object.assign(task, oldTaskState);
          return;
        }
      } else {
        saveToLocalStorage();
      }
    }
  }

  populateCategoryFilter();
  renderAll();
  closeTaskModal();
}

// Delete task
async function deleteTask() {
  const idVal = document.getElementById('modal-task-id').value;
  if (idVal === "") return;
  
  if (confirm("คุณแน่ใจว่าต้องการลบงานนี้ใช่หรือไม่?")) {
    const taskId = parseInt(idVal);
    
    if (isCloudMode) {
      try {
        const response = await fetch('/api/tasks', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: taskId })
        });
        if (!response.ok) throw new Error("Cloud delete failed");
        tasks = tasks.filter(t => t.id !== taskId);
      } catch (error) {
        console.error(error);
        alert("ไม่สามารถลบงานออกจากคลาวด์ได้");
        return;
      }
    } else {
      tasks = tasks.filter(t => t.id !== taskId);
      saveToLocalStorage();
    }
    
    populateCategoryFilter();
    renderAll();
    closeTaskModal();
  }
}

// Generate SQL insert queries for seeding D1 Database
function generateSeedSQL() {
  let sql = `-- Seed data for Math Talent D1 Database (tasks table)\n`;
  sql += `DELETE FROM tasks;\n\n`;
  
  tasks.forEach(t => {
    const title = t.title.replace(/'/g, "''");
    const category = t.category.replace(/'/g, "''");
    const role = t.role.replace(/'/g, "''");
    const assignee = t.assignee.replace(/'/g, "''");
    const startDate = (t.startDate || '').replace(/'/g, "''");
    const specificDate = (t.specificDate || '').replace(/'/g, "''");
    const timeline = (t.timeline || '').replace(/'/g, "''");
    const deadline = (t.deadline || '').replace(/'/g, "''");
    const status = t.status.replace(/'/g, "''");
    const description = (t.description || '').replace(/'/g, "''");
    const notes = (t.notes || '').replace(/'/g, "''");
    
    let refStr = 'NULL';
    if (t.annualPlanRef) {
      refStr = "'" + JSON.stringify(t.annualPlanRef).replace(/'/g, "''") + "'";
    }
    
    sql += `INSERT INTO tasks (title, category, role, assignee, startDate, specificDate, timeline, deadline, status, description, notes, annualPlanRef) VALUES ('${title}', '${category}', '${role}', '${assignee}', '${startDate}', '${specificDate}', '${timeline}', '${deadline}', '${status}', '${description}', '${notes}', ${refStr});\n`;
  });
  
  return sql;
}

// Trigger browser download of seed.sql
function downloadSeedSQL() {
  const sql = generateSeedSQL();
  const blob = new Blob([sql], { type: 'text/sql;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.setAttribute("href", url);
  link.setAttribute("download", "seed.sql");
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
