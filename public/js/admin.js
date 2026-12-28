import { applyLanguage, getLang, setLang, t } from './i18n.js';

let currentStatusFilter = '';
let currentSearch = '';

const els = {
  langToggleBtn: document.getElementById('langToggleBtn'),
  adminLogoutBtn: document.getElementById('adminLogoutBtn'),
  adminLoginCard: document.getElementById('adminLoginCard'),
  adminLoginAlert: document.getElementById('adminLoginAlert'),
  adminGoogleLoginBtn: document.getElementById('adminGoogleLoginBtn'),
  adminDashboard: document.getElementById('adminDashboard'),
  statTotalOrders: document.getElementById('statTotalOrders'),
  statPendingOrders: document.getElementById('statPendingOrders'),
  statCompletedOrders: document.getElementById('statCompletedOrders'),
  statTotalDzd: document.getElementById('statTotalDzd'),
  statTotalSweat: document.getElementById('statTotalSweat'),
  statUniqueUsers: document.getElementById('statUniqueUsers'),
  adminOrdersBody: document.getElementById('adminOrdersBody'),
  searchOrdersInput: document.getElementById('searchOrdersInput'),
  settingsForm: document.getElementById('settingsForm'),
  settingsAlert: document.getElementById('settingsAlert'),
  setUsdToDzd: document.getElementById('setUsdToDzd'),
  setSweatOverride: document.getElementById('setSweatOverride'),
  setPlatformFeeUsd: document.getElementById('setPlatformFeeUsd'),
  setFlexyFeeDzd: document.getElementById('setFlexyFeeDzd'),
  setMinAmountDzd: document.getElementById('setMinAmountDzd')
};

function updateLangButton() {
  els.langToggleBtn.textContent = getLang() === 'ar' ? 'English' : 'العربية';
}

async function checkAdminSession() {
  const res = await fetch('/auth/status');
  const data = await res.json();
  if (data.isAdmin) {
    showDashboard();
  } else {
    showLogin();
    if (!data.googleOAuthEnabled) {
      els.adminLoginAlert.textContent =
        getLang() === 'ar'
          ? 'يرجى إضافة GOOGLE_CLIENT_ID و GOOGLE_CLIENT_SECRET في ملف .env لتفعيل الدخول الحقيقي عبر Google.'
          : 'Please set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env to enable Google OAuth login.';
      els.adminLoginAlert.classList.remove('hidden');
      els.adminGoogleLoginBtn.classList.add('hidden');
    } else if (data.authenticated && data.user?.email) {
      els.adminLoginAlert.textContent =
        getLang() === 'ar'
          ? `أنت مسجل حالياً بحساب ${data.user.email}. لوحة التحكم مخصصة فقط لحساب lotfiesmk@gmail.com`
          : `Signed in as ${data.user.email}. Control panel is restricted to lotfiesmk@gmail.com`;
      els.adminLoginAlert.classList.remove('hidden');
    }
  }
}

function showLogin() {
  els.adminLoginCard.classList.remove('hidden');
  els.adminDashboard.classList.add('hidden');
  els.adminLogoutBtn.classList.add('hidden');
}

async function showDashboard() {
  els.adminLoginCard.classList.add('hidden');
  els.adminDashboard.classList.remove('hidden');
  els.adminLogoutBtn.classList.remove('hidden');
  await Promise.all([loadStats(), loadOrders()]);
}

async function loadStats() {
  const res = await fetch('/api/admin/stats');
  if (!res.ok) return;
  const { stats, settings } = await res.json();
  els.statTotalOrders.textContent = stats.totalOrders || 0;
  els.statPendingOrders.textContent = stats.pendingOrders || 0;
  els.statCompletedOrders.textContent = stats.completedOrders || 0;
  els.statTotalDzd.textContent = `${Number(stats.totalDzd || 0).toFixed(0)} DZD`;
  els.statTotalSweat.textContent = Number(stats.totalSweat || 0).toFixed(2);
  els.statUniqueUsers.textContent = stats.uniqueUsers || 0;

  els.setUsdToDzd.value = settings.usd_to_dzd;
  els.setSweatOverride.value = settings.sweat_price_override;
  els.setPlatformFeeUsd.value = settings.platform_fee_usd;
  els.setFlexyFeeDzd.value = settings.flexy_fee_dzd;
  els.setMinAmountDzd.value = settings.min_amount_dzd;
}

function formatStatusBadge(status) {
  if (status === 'completed') return `<span class="badge badge-completed">${t('statusCompleted')}</span>`;
  if (status === 'rejected') return `<span class="badge badge-rejected">${t('statusRejected')}</span>`;
  return `<span class="badge badge-pending">${t('statusPending')}</span>`;
}

async function loadOrders() {
  const params = new URLSearchParams();
  if (currentStatusFilter) params.set('status', currentStatusFilter);
  if (currentSearch) params.set('search', currentSearch);

  const res = await fetch(`/api/admin/orders?${params.toString()}`);
  if (!res.ok) return;
  const { orders } = await res.json();

  if (!orders.length) {
    els.adminOrdersBody.innerHTML = `
      <tr>
        <td colspan="9" style="text-align: center; color: var(--muted);">${t('noOrders')}</td>
      </tr>
    `;
    return;
  }

  els.adminOrdersBody.innerHTML = orders
    .map(
      (o) => `
      <tr>
        <td class="mono"><strong>${o.order_code}</strong></td>
        <td>
          <div><strong>${o.user_name || ''}</strong></div>
          <div class="mono" style="color: var(--muted); font-size: 0.76rem;">${o.user_email}</div>
        </td>
        <td class="mono" style="max-width: 180px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${o.sender_wallet}">
          ${o.sender_wallet}
        </td>
        <td style="text-transform: capitalize; font-weight: 700;">${o.operator}</td>
        <td class="mono">${o.phone_number}</td>
        <td><strong>${o.amount_dzd} DZD</strong></td>
        <td class="mono"><strong>${o.sweat_amount}</strong></td>
        <td>${formatStatusBadge(o.status)}</td>
        <td>
          <div style="display: flex; gap: 6px;">
            ${
              o.status !== 'completed'
                ? `<button type="button" class="btn btn-primary btn-sm action-btn" data-id="${o.id}" data-status="completed">${t('btnComplete')}</button>`
                : ''
            }
            ${
              o.status !== 'rejected'
                ? `<button type="button" class="btn btn-danger btn-sm action-btn" data-id="${o.id}" data-status="rejected">${t('btnReject')}</button>`
                : ''
            }
          </div>
        </td>
      </tr>
    `
    )
    .join('');

  document.querySelectorAll('.action-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.id;
      const status = btn.dataset.status;
      btn.disabled = true;
      await fetch(`/api/admin/orders/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await Promise.all([loadStats(), loadOrders()]);
    });
  });
}

// Event Listeners
els.langToggleBtn.addEventListener('click', () => {
  const next = getLang() === 'ar' ? 'en' : 'ar';
  setLang(next);
  updateLangButton();
  if (!els.adminDashboard.classList.contains('hidden')) {
    loadOrders();
  }
});

els.adminLogoutBtn.addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST' });
  showLogin();
});

document.querySelectorAll('#filterTabs .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#filterTabs .chip-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentStatusFilter = btn.dataset.status;
    loadOrders();
  });
});

els.searchOrdersInput.addEventListener('input', () => {
  currentSearch = els.searchOrdersInput.value.trim();
  loadOrders();
});

els.settingsForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  els.settingsAlert.classList.add('hidden');
  const res = await fetch('/api/admin/settings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      usd_to_dzd: els.setUsdToDzd.value,
      sweat_price_override: els.setSweatOverride.value,
      platform_fee_usd: els.setPlatformFeeUsd.value,
      flexy_fee_dzd: els.setFlexyFeeDzd.value,
      min_amount_dzd: els.setMinAmountDzd.value
    })
  });
  if (res.ok) {
    els.settingsAlert.textContent = t('settingsSaved');
    els.settingsAlert.classList.remove('hidden');
  }
});

// Init
applyLanguage();
updateLangButton();
checkAdminSession();
