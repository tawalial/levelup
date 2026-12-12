const $ = (id) => document.getElementById(id);
const categoryNames = { workout: 'Kekuatan', spiritual: 'Spiritual', learning: 'Pengetahuan' };
const icons = { workout: '💪', spiritual: '🕌', learning: '📚' };
const tasks = {
  spiritual: [
    { key:'subuh', title:'Sholat Subuh', xp:25 },
    { key:'zuhur', title:'Sholat Zuhur', xp:25 },
    { key:'asar', title:'Sholat Asar', xp:25 },
    { key:'magrib', title:'Sholat Magrib', xp:25 },
    { key:'isya', title:'Sholat Isya', xp:25 }
  ],
  workout: [
    { key:'pullup', title:'Latihan pull up', xp:10 },
    { key:'pushup', title:'Latihan push up', xp:10 },
    { key:'dumbbell', title:'Latihan dumbbell', xp:10 },
    { key:'mobility', title:'Mobilitas / peregangan', xp:10 }
  ],
  learning: [
    { key:'study30', title:'Belajar fokus 30 menit', xp:15 },
    { key:'read20', title:'Membaca 20 menit', xp:10 },
    { key:'practice', title:'Praktik materi', xp:15 }
  ]
};
let activities = [];
let toastTimer;

function localDate() {
  const now = new Date();
  const offset = now.getTimezoneOffset();
  return new Date(now.getTime() - offset * 60000).toISOString().slice(0,10);
}
function levelData(xp) {
  const level = Math.floor(xp / 100) + 1;
  const progress = xp % 100;
  return { level, progress, remaining: 100 - progress };
}
function showToast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 2400);
}
async function request(url, options={}) {
  const response = await fetch(url, {
    ...options,
    headers: { 'Content-Type':'application/json', ...(options.headers || {}) }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Terjadi kesalahan pada server.');
  return data;
}
function showAuthMessage(message, success=false) {
  $('authMessage').textContent = message;
  $('authMessage').style.color = success ? '#78dfae' : '#ffb5a9';
}
function setAuthMode(mode) {
  const registering = mode === 'register';
  $('loginForm').classList.toggle('hidden', registering);
  $('registerForm').classList.toggle('hidden', !registering);
  $('authTitle').textContent = registering ? 'Buat akun baru' : 'Selamat datang!';
  $('authSubtitle').textContent = registering ? 'Mulai perjalanan LevelUp-mu.' : 'Masuk untuk melanjutkan perjalananmu.';
  $('authSwitch').innerHTML = registering
    ? 'Sudah punya akun? <button type="button" id="showLogin">Masuk</button>'
    : 'Belum punya akun? <button type="button" id="showRegister">Daftar</button>';
  $('showLogin')?.addEventListener('click', () => setAuthMode('login'));
  $('showRegister')?.addEventListener('click', () => setAuthMode('register'));
  showAuthMessage('');
}
function showDashboard(user) {
  $('authScreen').classList.add('hidden');
  $('appScreen').classList.remove('hidden');
  $('userLabel').textContent = `@${user.username}`;
  loadActivities().catch(error => showToast(error.message));
}
function showLoginScreen() {
  activities = [];
  $('appScreen').classList.add('hidden');
  $('authScreen').classList.remove('hidden');
  setAuthMode('login');
}
async function loadActivities() {
  const data = await request('/api/activities');
  activities = data.activities || [];
  render();
}
function render() {
  const totals = { workout:0, spiritual:0, learning:0 };
  activities.forEach(a => { totals[a.category] += Number(a.xp); });
  const total = Object.values(totals).reduce((a,b)=>a+b,0);
  const overall = levelData(total);
  $('totalXp').textContent = `${total} XP`;
  $('overallLevel').textContent = `LEVEL ${overall.level}`;
  $('overallProgress').style.width = `${overall.progress}%`;
  $('overallCurrent').textContent = `${overall.progress} / 100 XP`;
  $('overallNext').textContent = `${overall.remaining} XP menuju level berikutnya`;
  Object.keys(totals).forEach(category => {
    const info = levelData(totals[category]);
    $(`${category}Level`).textContent = `Lv. ${info.level}`;
    $(`${category}Xp`).textContent = `${totals[category]} XP`;
    $(`${category}Progress`).style.width = `${info.progress}%`;
  });
  renderHistory();
  renderChecklist();
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
}
function renderHistory() {
  const list = $('historyList');
  $('historyCount').textContent = `${activities.length} aktivitas`;
  if (!activities.length) {
    list.innerHTML = '<p class="empty-state">Belum ada aktivitas. Mulai dari satu langkah kecil hari ini.</p>';
    return;
  }
  list.innerHTML = activities.slice(0,40).map(a => `
    <div class="history-row">
      <div class="history-symbol">${icons[a.category]}</div>
      <div class="history-info"><strong>${escapeHtml(a.title)}</strong><small>${categoryNames[a.category]} · ${a.date} · ${a.source === 'checklist' ? 'Checklist' : 'Manual'}</small></div>
      <span class="history-xp">+${a.xp} XP</span>
      <button class="delete-btn" data-delete="${a.id}" aria-label="Hapus aktivitas" title="Hapus">×</button>
    </div>`).join('');
}
function renderChecklist() {
  const category = $('checkCategory').value;
  const today = localDate();
  const completed = new Set(activities.filter(a => a.date === today && a.source === 'checklist').map(a => a.taskKey));
  $('checklistItems').innerHTML = tasks[category].map(task => {
    const done = completed.has(`${category}:${task.key}`);
    return `<label class="check-item">
      <input type="checkbox" data-task="${task.key}" ${done?'checked disabled':''}>
      <span class="check-copy"><strong>${task.title}</strong><small>${done?'Sudah dicatat hari ini':'Tandai jika selesai'}</small></span>
      <span class="xp-pill">+${task.xp} XP</span>
    </label>`;
  }).join('');
}
async function addActivity(payload) {
  const data = await request('/api/activities', { method:'POST', body:JSON.stringify(payload) });
  activities.unshift(data.activity);
  render();
}

$('todayLabel').textContent = new Intl.DateTimeFormat('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
$('showRegister').addEventListener('click', () => setAuthMode('register'));
$('loginForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  showAuthMessage('Memeriksa akun...', true);
  try {
    const data = await request('/api/auth/login', {
      method:'POST',
      body:JSON.stringify({ username:$('loginUsername').value, password:$('loginPassword').value })
    });
    $('loginForm').reset();
    showDashboard(data.user);
  } catch (error) { showAuthMessage(error.message); }
});
$('registerForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  showAuthMessage('Membuat akun...', true);
  try {
    const data = await request('/api/auth/register', {
      method:'POST',
      body:JSON.stringify({
        username:$('registerUsername').value,
        password:$('registerPassword').value,
        confirmPassword:$('confirmPassword').value
      })
    });
    $('registerForm').reset();
    showDashboard(data.user);
  } catch (error) { showAuthMessage(error.message); }
});
$('logoutBtn').addEventListener('click', async () => {
  try {
    await request('/api/auth/logout', { method:'POST', body:'{}' });
    showLoginScreen();
  } catch (error) { showToast(error.message); }
});
document.querySelectorAll('.tab').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach(tab => tab.classList.toggle('active', tab === button));
  $('checklistView').classList.toggle('hidden', button.dataset.tab !== 'checklist');
  $('manualForm').classList.toggle('hidden', button.dataset.tab !== 'manual');
}));
$('checkCategory').addEventListener('change', renderChecklist);
$('checklistItems').addEventListener('change', async (event) => {
  const input = event.target;
  if (!input.matches('[data-task]')) return;
  const category = $('checkCategory').value;
  const task = tasks[category].find(item => item.key === input.dataset.task);
  if (!task) return;
  input.disabled = true;
  try {
    await addActivity({ title:task.title, category, xp:task.xp, date:localDate(), source:'checklist', taskKey:`${category}:${task.key}` });
    showToast(`+${task.xp} XP berhasil ditambahkan`);
  } catch (error) {
    input.checked = false;
    input.disabled = false;
    showToast(error.message);
  }
});
$('manualForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = $('activityTitle').value.trim();
  const category = $('activityCategory').value;
  const xp = Number($('activityXp').value);
  try {
    await addActivity({ title, category, xp, date:localDate(), source:'manual' });
    $('manualForm').reset();
    $('activityXp').value = 15;
    showToast('Aktivitas berhasil disimpan');
  } catch (error) { showToast(error.message); }
});
$('historyList').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-delete]');
  if (!button) return;
  if (!confirm('Hapus aktivitas ini? XP juga akan dikurangi.')) return;
  try {
    await request(`/api/activities/${button.dataset.delete}`, { method:'DELETE' });
    activities = activities.filter(a => String(a.id) !== button.dataset.delete);
    render();
    showToast('Aktivitas dihapus');
  } catch (error) { showToast(error.message); }
});

async function startApp() {
  try {
    const data = await request('/api/auth/me');
    showDashboard(data.user);
  } catch {
    showLoginScreen();
  }
}
startApp();
