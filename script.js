// --- Categories ---
const EXPENSE_CATEGORIES = [
  "Food & Dining","Travel","Bills & Utilities","Shopping",
  "Entertainment","Healthcare","Education","Other Expense"
];
const INCOME_CATEGORIES = ["Salary","Freelance","Investments","Other Income"];

// --- State ---
let transactions = JSON.parse(localStorage.getItem("et_transactions") || "[]");
let budgets = JSON.parse(localStorage.getItem("et_budgets") || "{}");

// --- Elements ---
const tabIncome = document.getElementById("tab-income");
const tabExpense = document.getElementById("tab-expense");
const btnKind = document.getElementById("btn-kind");
const amountEl = document.getElementById("amount");
const categoryEl = document.getElementById("category");
const descEl = document.getElementById("description");
const notesEl = document.getElementById("notes");
const txForm = document.getElementById("tx-form");

const totalBalanceEl = document.getElementById("total-balance");
const totalIncomeEl = document.getElementById("total-income");
const totalExpenseEl = document.getElementById("total-expense");

const chartCanvas = document.getElementById("categoryChart");
const chartEmpty = document.getElementById("chart-empty");

const budgetForm = document.getElementById("budget-form");
const budgetCategoryEl = document.getElementById("budget-category");
const budgetLimitEl = document.getElementById("budget-limit");
const budgetList = document.getElementById("budget-list");
const budgetEmpty = document.getElementById("budget-empty");

const searchEl = document.getElementById("search");
const txList = document.getElementById("tx-list");
const txEmpty = document.getElementById("tx-empty");

let currentTab = "expense";
let pieChart = null;

// --- Helpers ---
function fmt(n){ 
  return (n < 0 ? "-" : "") + "₹" + Math.abs(n).toFixed(2); 
}

function save(){ 
  localStorage.setItem("et_transactions", JSON.stringify(transactions)); 
  localStorage.setItem("et_budgets", JSON.stringify(budgets)); 
}

function setCategories(list, selectEl){
  selectEl.innerHTML = '<option value="">Select category</option>' 
    + list.map(c=>`<option value="${c}">${c}</option>`).join("");
}

// --- Tabs ---
function setTab(kind){
  currentTab = kind;
  tabIncome.classList.toggle("active", kind==="income");
  tabExpense.classList.toggle("active", kind==="expense");
  btnKind.textContent = kind==="income" ? "Income" : "Expense";
  setCategories(kind==="income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES, categoryEl);
}

tabIncome.addEventListener("click",()=>setTab("income"));
tabExpense.addEventListener("click",()=>setTab("expense"));

// --- Form submission ---
txForm.addEventListener("submit", (e)=>{
  e.preventDefault();
  const amt = parseFloat(amountEl.value);
  if(isNaN(amt) || !categoryEl.value) return;

  const entry = {
    id: Date.now(),
    type: currentTab, 
    amount: Math.abs(amt),
    category: categoryEl.value,
    description: descEl.value || "",
    notes: notesEl.value || "",
    ts: new Date().toISOString()
  };

  transactions.unshift(entry);
  save();
  txForm.reset();
  updateAll();
});

// --- Renderers ---
function renderSummary(){
  const income = transactions.filter(t=>t.type==="income").reduce((a,b)=>a+b.amount,0);
  const expense = transactions.filter(t=>t.type==="expense").reduce((a,b)=>a+b.amount,0);

  totalIncomeEl.textContent = "+₹" + income.toFixed(2);
  totalExpenseEl.textContent = "-₹" + expense.toFixed(2);
  totalBalanceEl.textContent = fmt(income - expense);
}

function renderTxList(){
  const q = (searchEl.value || "").toLowerCase();
  const filtered = transactions.filter(t => {
    const blob = [t.type, t.category, t.description, t.notes, new Date(t.ts).toLocaleString()].join(" ").toLowerCase();
    return blob.includes(q);
  });

  txList.innerHTML = "";
  if(filtered.length === 0){
    txEmpty.style.display = "flex";
    return;
  }
  txEmpty.style.display = "none";

  filtered.forEach(t=>{
    const el = document.createElement("div");
    el.className = "tx " + t.type;
    el.innerHTML = `
      <div>
        <h4>${t.category} — <span class="amount">${t.type==="income" ? "+" : "-"}₹${t.amount.toFixed(2)}</span></h4>
        <div class="meta">${t.description || "No description"} · ${new Date(t.ts).toLocaleString()}</div>
      </div>
      <div class="row-actions">
        <button class="icon-btn" title="Delete" data-action="delete" data-id="${t.id}">🗑️</button>
      </div>
    `;
    txList.appendChild(el);
  });
}

txList.addEventListener("click",(e)=>{
  const btn = e.target.closest("button[data-action='delete']");
  if(!btn) return;
  const id = Number(btn.dataset.id);
  transactions = transactions.filter(t=>t.id!==id);
  save();
  updateAll();
});

searchEl.addEventListener("input", renderTxList);

// --- Budgets ---
function renderBudgets(){
  const allCats = EXPENSE_CATEGORIES;
  budgetCategoryEl.innerHTML = '<option value="">Select category</option>' 
    + allCats.map(c=>`<option value="${c}">${c}</option>`).join("");

  budgetList.innerHTML = "";
  const keys = Object.keys(budgets);
  if(keys.length === 0){
    budgetEmpty.style.display = "flex";
    return;
  }
  budgetEmpty.style.display = "none";

  const used = {};
  transactions.filter(t=>t.type==="expense").forEach(t=>{
    used[t.category]=(used[t.category]||0)+t.amount;
  });

  keys.forEach(cat=>{
    const limit = Number(budgets[cat]) || 0;
    const u = used[cat] || 0;
    const pct = Math.min(100, Math.round((u/limit)*100 || 0));
    const li = document.createElement("li");
    li.className = "budget-item";
    li.innerHTML = `
      <div class="budget-row">
        <strong>${cat}</strong>
        <span class="badge">₹${u.toFixed(2)} / ₹${limit.toFixed(2)}</span>
      </div>
      <div class="progress"><span style="width:${pct}%"></span></div>
    `;
    budgetList.appendChild(li);
  });
}

budgetForm.addEventListener("submit",(e)=>{
  e.preventDefault();
  const cat = budgetCategoryEl.value;
  const limit = parseFloat(budgetLimitEl.value);
  if(!cat || isNaN(limit)) return;
  budgets[cat] = limit;
  save();
  budgetForm.reset();
  renderBudgets();
});

// --- Chart ---
function renderChart(){
  const dataMap = {};
  transactions.filter(t=>t.type==="expense").forEach(t => {
    dataMap[t.category] = (dataMap[t.category] || 0) + t.amount;
  });

  const labels = Object.keys(dataMap);
  const data = Object.values(dataMap);

  if(data.length === 0){
    chartEmpty.style.display = "flex";
    chartCanvas.style.display = "none";
    if(pieChart){ pieChart.destroy(); pieChart=null; }
    return;
  }

  chartEmpty.style.display = "none";
  chartCanvas.style.display = "block";

  if(pieChart){ pieChart.destroy(); }

  pieChart = new Chart(chartCanvas.getContext("2d"), {
    type: "pie",
    data: {
      labels,
      datasets: [{
        data,
        borderWidth: 1
      }]
    },
    options: {
      plugins: {
        legend: { position: "bottom" }
      }
    }
  });
}

// --- Boot ---
function updateAll(){
  renderSummary();
  renderTxList();
  renderBudgets();
  renderChart();
}

setTab("expense");
updateAll();
// --- Reset App ---
// --- Reset App ---
const resetBtn = document.getElementById("reset-app");
if (resetBtn) {
  resetBtn.addEventListener("click", () => {
    if (confirm("Are you sure you want to reset ALL data? This action cannot be undone.")) {
      localStorage.removeItem("et_transactions");
      localStorage.removeItem("et_budgets");
      location.reload();
    }
  });
}
