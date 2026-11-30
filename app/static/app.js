const $ = (id) => document.getElementById(id);
const currency = (value) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency: "INR", maximumFractionDigits: 0
}).format(value || 0);

const colors = ["#287d5b", "#e8a45b", "#7396c6", "#b28acb", "#e07868", "#8ab7a0", "#d3bd6a", "#9aa6a0"];
const categoryIcons = {
  Food: "🍲", Transport: "🛵", Groceries: "🛒", Bills: "💡",
  Shopping: "🛍️", Health: "💊", Education: "📚", Other: "📦"
};
let recognition = null;
let listening = false;

function showToast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");
  setTimeout(() => $("toast").classList.remove("show"), 2600);
}

function parseSpokenExpense(text) {
  const lower = text.toLowerCase();
  const amountMatch = lower.match(/(?:₹|rs\.?|rupees?|రూపాయలు?|रुपये?)?\s*(\d+(?:\.\d{1,2})?)/i);
  const amount = amountMatch ? Number(amountMatch[1]) : "";
  const words = {
    Food: ["food", "lunch", "dinner", "breakfast", "restaurant", "భోజనం", "ఆహారం", "खाना", "भोजन"],
    Transport: ["petrol", "diesel", "bus", "train", "auto", "fuel", "బస్సు", "పెట్రోల్", "पेट्रोल", "बस"],
    Groceries: ["grocery", "vegetables", "milk", "rice", "kirana", "కూరగాయలు", "పాలు", "सब्जी", "दूध"],
    Bills: ["bill", "electricity", "water", "recharge", "internet", "కరెంట్", "బిల్లు", "बिजली", "बिल"],
    Shopping: ["shopping", "clothes", "shoes", "shirt", "కొనుగోలు", "బట్టలు", "कपड़े"],
    Health: ["medicine", "doctor", "hospital", "medical", "మందులు", "డాక్టర్", "दवाई", "डॉक्टर"],
    Education: ["book", "school", "college", "fee", "పుస్తకం", "ఫీజు", "किताब", "फीस"]
  };
  let category = "Other";
  for (const [name, terms] of Object.entries(words)) {
    if (terms.some(term => lower.includes(term))) { category = name; break; }
  }
  $("amount").value = amount;
  $("category").value = category;
  $("note").value = text.trim();
  if (!amount) showToast("I heard you. Please enter the amount before saving.");
  else showToast("Expense details prepared. Please review before saving.");
}

function startVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast("Voice recognition isn't available in this browser. Try Chrome.");
    $("voiceStatus").textContent = "Voice not supported here — you can type the expense below.";
    return;
  }
  if (listening && recognition) { recognition.stop(); return; }
  recognition = new SpeechRecognition();
  recognition.lang = $("language").value;
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.onstart = () => {
    listening = true;
    $("micButton").classList.add("recording");
    $("voiceStatus").textContent = "Listening… speak your expense now";
  };
  recognition.onresult = (event) => {
    let transcript = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      transcript += event.results[i][0].transcript;
    }
    $("transcript").value = transcript;
    if (event.results[event.results.length - 1].isFinal) parseSpokenExpense(transcript);
  };
  recognition.onerror = (event) => {
    $("voiceStatus").textContent = "Voice error: " + event.error + ". You can type instead.";
  };
  recognition.onend = () => {
    listening = false;
    $("micButton").classList.remove("recording");
    $("voiceStatus").textContent = "Tap the mic and start speaking";
  };
  recognition.start();
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: {"Content-Type": "application/json"},
    ...options
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail || "Something went wrong.");
  }
  return response.json();
}

async function saveExpense() {
  const amount = Number($("amount").value);
  if (!amount || amount <= 0) { showToast("Please enter a valid amount."); $("amount").focus(); return; }
  const payload = {
    member: $("member").value,
    amount,
    category: $("category").value,
    note: $("note").value.trim() || $("category").value + " expense"
  };
  try {
    await request("/api/expenses", {method: "POST", body: JSON.stringify(payload)});
    $("amount").value = "";
    $("note").value = "";
    $("transcript").value = "";
    showToast("Expense saved to your family ledger!");
    await refreshDashboard();
  } catch (error) { showToast(error.message); }
}

async function deleteExpense(id) {
  try {
    await request(`/api/expenses/${id}`, {method: "DELETE"});
    showToast("Expense removed.");
    await refreshDashboard();
  } catch (error) { showToast(error.message); }
}

function renderTransactions(items) {
  const target = $("transactionList");
  if (!items.length) {
    target.innerHTML = '<div class="empty-state">No expenses yet. Add your first one above.</div>';
    return;
  }
  target.innerHTML = items.slice(0, 8).map(item => `
    <div class="transaction-row">
      <div class="transaction-icon">${categoryIcons[item.category] || "📦"}</div>
      <div><b>${escapeHtml(item.note)}</b><small>${escapeHtml(item.member)} · ${item.spent_on}</small></div>
      <div class="transaction-amount">−${currency(item.amount)}</div>
      <button class="delete-button" title="Delete expense" onclick="deleteExpense(${item.id})">×</button>
    </div>`).join("");
}

function renderMembers(members) {
  const target = $("memberList");
  if (!members.length) {
    target.innerHTML = '<div class="empty-state">Member totals will appear here.</div>';
    return;
  }
  target.innerHTML = members.map((member, index) => `
    <div class="member-row">
      <div class="member-initial">${escapeHtml(member.member.charAt(0).toUpperCase())}</div>
      <div><b>${escapeHtml(member.member)}</b><small>Family member</small></div>
      <strong>${currency(member.total)}</strong>
    </div>`).join("");
}

function renderCategories(categories, spent) {
  const chart = $("categoryChart");
  const legend = $("categoryLegend");
  if (!categories.length || spent <= 0) {
    chart.innerHTML = '<div class="empty-state">Add an expense to see your spending breakdown.</div>';
    legend.innerHTML = "";
    $("insightText").textContent = "Your spending insights will appear here as you add expenses.";
    return;
  }
  let cursor = 0;
  const segments = categories.map((item, index) => {
    const start = cursor;
    cursor += (item.total / spent) * 100;
    return `${colors[index % colors.length]} ${start}% ${cursor}%`;
  });
  chart.innerHTML = `<div class="donut" style="background:conic-gradient(${segments.join(",")})">
    <div class="donut-label"><b>${currency(spent)}</b><small>spent this month</small></div></div>`;
  legend.innerHTML = categories.slice(0, 6).map((item, index) => `
    <div class="legend-item"><span class="legend-dot" style="background:${colors[index % colors.length]}"></span>
    ${escapeHtml(item.category)} <b>${currency(item.total)}</b></div>`).join("");
  const top = categories[0];
  $("insightText").textContent = `Your biggest spending category is ${top.category} at ${currency(top.total)}. Keep an eye on it as the month progresses.`;
}

async function refreshDashboard() {
  const [summary, expenses] = await Promise.all([
    request("/api/summary"), request("/api/expenses")
  ]);
  $("spentTotal").textContent = currency(summary.spent);
  $("budgetTotal").textContent = currency(summary.budget);
  $("remainingTotal").textContent = currency(summary.remaining);
  $("monthLabel").textContent = new Date(summary.month + "-02").toLocaleDateString("en-IN", {month:"long", year:"numeric"});
  $("remainingCaption").textContent = summary.remaining >= 0 ? "You're within your budget" : "You've crossed your budget";
  $("budgetProgress").style.width = Math.min(100, summary.spent / summary.budget * 100) + "%";
  renderCategories(summary.categories, summary.spent);
  renderMembers(summary.members);
  renderTransactions(expenses);
}

async function editBudget() {
  const current = Number($("budgetTotal").textContent.replace(/[₹,]/g, ""));
  const value = prompt("Enter your family's monthly budget (₹):", current);
  if (value === null) return;
  const amount = Number(value);
  if (!amount || amount <= 0) { showToast("Enter a valid budget."); return; }
  try {
    await request("/api/budget", {method:"PUT", body:JSON.stringify({amount})});
    showToast("Monthly budget updated.");
    await refreshDashboard();
  } catch (error) { showToast(error.message); }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  })[char]);
}

$("micButton").addEventListener("click", startVoice);
$("saveExpense").addEventListener("click", saveExpense);
$("editBudget").addEventListener("click", editBudget);
$("language").addEventListener("change", () => {
  showToast("Voice language set to " + $("language").selectedOptions[0].text);
});
refreshDashboard().catch(error => showToast("Could not load dashboard: " + error.message));
