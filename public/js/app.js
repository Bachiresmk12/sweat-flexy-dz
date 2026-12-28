import { applyLanguage, getLang, setLang, t } from './i18n.js';

const state = {
  user: null,
  googleOAuthEnabled: false,
  rates: null,
  calc: null
};

const els = {
  langToggleBtn: document.getElementById('langToggleBtn'),
  navSweatPrice: document.getElementById('navSweatPrice'),
  navAuthArea: document.getElementById('navAuthArea'),
  authGateBanner: document.getElementById('authGateBanner'),
  gateLoginBtn: document.getElementById('gateLoginBtn'),
  loginModal: document.getElementById('loginModal'),
  closeLoginModal: document.getElementById('closeLoginModal'),
  senderWalletInput: document.getElementById('senderWalletInput'),
  amountDzdInput: document.getElementById('amountDzdInput'),
  operatorInput: document.getElementById('operatorInput'),
  phoneInput: document.getElementById('phoneInput'),
  sumSweatPrice: document.getElementById('sumSweatPrice'),
  sumUsdDzd: document.getElementById('sumUsdDzd'),
  sumAmountDzd: document.getElementById('sumAmountDzd'),
  sumFlexyFee: document.getElementById('sumFlexyFee'),
  sumPlatformFee: document.getElementById('sumPlatformFee'),
  sumTotalSweat: document.getElementById('sumTotalSweat'),
  receiverWalletCode: document.getElementById('receiverWalletCode'),
  receiverQrImg: document.getElementById('receiverQrImg'),
  copyWalletBtn: document.getElementById('copyWalletBtn'),
  submitOrderBtn: document.getElementById('submitOrderBtn'),
  globalAlert: document.getElementById('globalAlert'),
  recentOrdersBody: document.getElementById('recentOrdersBody'),
  myOrdersSection: document.getElementById('myOrdersSection'),
  myOrdersBody: document.getElementById('myOrdersBody')
};

function showAlert(message, type = 'success') {
  els.globalAlert.textContent = message;
  els.globalAlert.className = `alert alert-${type}`;
  els.globalAlert.classList.remove('hidden');
  els.globalAlert.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function hideAlert() {
  els.globalAlert.classList.add('hidden');
}

function updateLangButton() {
  const lang = getLang();
  els.langToggleBtn.textContent = lang === 'ar' ? 'English' : 'العربية';
}

function startGoogleLogin() {
  if (state.googleOAuthEnabled) {
    window.location.href = '/auth/google';
  } else {
    els.loginModal.classList.add('open');
  }
}

function closeLoginModal() {
  els.loginModal.classList.remove('open');
}

async function fetchAuthStatus() {
  const res = await fetch('/auth/status');
  const data = await res.json();
  state.user = data.user;
  state.googleOAuthEnabled = data.googleOAuthEnabled;

  renderAuthUI();
  if (state.user) {
    await fetchMyOrders();
  } else {
    renderMyOrders([]);
  }
}

function renderAuthUI() {
  if (state.user) {
    els.authGateBanner.classList.add('hidden');
    els.myOrdersSection.classList.remove('hidden');
    if (state.user.walletAddress && !els.senderWalletInput.value) {
      els.senderWalletInput.value = state.user.walletAddress;
    }
    const initial = (state.user.name || state.user.email || 'U')[0].toUpperCase();
    els.navAuthArea.innerHTML = `
      <div class="user-chip">
        <span class="user-avatar">${initial}</span>
        <span>${state.user.email}</span>
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="logoutBtn">${t('logout')}</button>
    `;
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await fetch('/auth/logout', { method: 'POST' });
      state.user = null;
      renderAuthUI();
      renderMyOrders([]);
    });
  } else {
    els.authGateBanner.classList.remove('hidden');
    els.myOrdersSection.classList.add('hidden');
    els.navAuthArea.innerHTML = `
      <button type="button" class="btn btn-google btn-sm" id="navLoginBtn">
        <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.1 14.6 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"/></svg>
        <span>${t('loginGmail')}</span>
      </button>
    `;
    document.getElementById('navLoginBtn').addEventListener('click', startGoogleLogin);
  }
}

async function fetchRates() {
  const res = await fetch('/api/rates');
  const data = await res.json();
  state.rates = data;

  els.navSweatPrice.textContent = `$${Number(data.sweatPriceUsd).toFixed(5)}`;
  els.sumSweatPrice.textContent = `$${Number(data.sweatPriceUsd).toFixed(5)}`;
  els.sumUsdDzd.textContent = `${data.usdToDzdRate} DZD`;
  els.sumFlexyFee.textContent = `+${data.flexyFeeDzd} DZD`;
  els.sumPlatformFee.textContent = `+$${Number(data.platformFeeUsd).toFixed(2)}`;
  els.receiverWalletCode.textContent = data.receiverWallet;
  els.receiverQrImg.src = data.receiverWalletQr;

  await recalculate();
}

async function recalculate() {
  const amountDzd = Number(els.amountDzdInput.value);
  if (Number.isNaN(amountDzd) || amountDzd < 100) {
    els.sumAmountDzd.textContent = `${amountDzd || 0} DZD`;
    els.sumTotalSweat.textContent = '--- SWEAT';
    return;
  }

  const res = await fetch('/api/calculate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amountDzd })
  });
  const data = await res.json();
  if (res.ok && data.valid) {
    state.calc = data;
    els.sumAmountDzd.textContent = `${data.amountDzd} DZD`;
    els.sumTotalSweat.textContent = `${data.sweatAmount} SWEAT`;
  }
}

async function fetchRecentOrders() {
  const res = await fetch('/api/orders/recent');
  if (!res.ok) return;
  const data = await res.json();
  renderRecentOrders(data.orders || []);
}

function renderRecentOrders(orders) {
  if (!orders.length) {
    els.recentOrdersBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">${t('noOrders')}</td>
      </tr>
    `;
    return;
  }

  els.recentOrdersBody.innerHTML = orders
    .map(
      (o) => `
      <tr>
        <td class="mono"><strong>${o.order_code}</strong></td>
        <td style="text-transform: capitalize; font-weight: 700;">${o.operator}</td>
        <td class="mono">${o.masked_phone}</td>
        <td><strong>${o.amount_dzd} DZD</strong></td>
        <td class="mono"><strong>${o.sweat_amount} SWEAT</strong></td>
        <td>${formatStatusBadge(o.status)}</td>
        <td>${new Date(o.created_at + 'Z').toLocaleString()}</td>
      </tr>
    `
    )
    .join('');
}

async function fetchMyOrders() {
  const res = await fetch('/api/orders/my');
  if (!res.ok) return;
  const data = await res.json();
  renderMyOrders(data.orders || []);
}

function formatStatusBadge(status) {
  if (status === 'completed') return `<span class="badge badge-completed">${t('statusCompleted')}</span>`;
  if (status === 'rejected') return `<span class="badge badge-rejected">${t('statusRejected')}</span>`;
  return `<span class="badge badge-pending">${t('statusPending')}</span>`;
}

function renderMyOrders(orders) {
  if (!orders.length) {
    els.myOrdersBody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--muted);">${t('noOrders')}</td>
      </tr>
    `;
    return;
  }

  els.myOrdersBody.innerHTML = orders
    .map(
      (o) => `
      <tr>
        <td class="mono"><strong>${o.order_code}</strong></td>
        <td style="text-transform: capitalize; font-weight: 700;">${o.operator}</td>
        <td class="mono">${o.phone_number}</td>
        <td><strong>${o.amount_dzd} DZD</strong></td>
        <td class="mono"><strong>${o.sweat_amount} SWEAT</strong></td>
        <td>${formatStatusBadge(o.status)}</td>
        <td>${new Date(o.created_at + 'Z').toLocaleString()}</td>
      </tr>
    `
    )
    .join('');
}

// Event Listeners
els.langToggleBtn.addEventListener('click', () => {
  const next = getLang() === 'ar' ? 'en' : 'ar';
  setLang(next);
  updateLangButton();
  renderAuthUI();
  fetchRecentOrders();
  if (state.user) fetchMyOrders();
});

els.gateLoginBtn.addEventListener('click', startGoogleLogin);
els.closeLoginModal.addEventListener('click', closeLoginModal);
els.loginModal.addEventListener('click', (e) => {
  if (e.target === els.loginModal) closeLoginModal();
});

// Amount chips
document.querySelectorAll('.chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.chip-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    els.amountDzdInput.value = btn.dataset.amount;
    recalculate();
  });
});

els.amountDzdInput.addEventListener('input', () => {
  document.querySelectorAll('.chip-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.amount === els.amountDzdInput.value);
  });
  recalculate();
});

// Operator cards
document.querySelectorAll('.operator-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.operator-card').forEach((c) => c.classList.remove('selected'));
    card.classList.add('selected');
    els.operatorInput.value = card.dataset.op;
  });
});

// Copy receiver wallet
els.copyWalletBtn.addEventListener('click', async () => {
  const wallet = els.receiverWalletCode.textContent.trim();
  await navigator.clipboard.writeText(wallet);
  els.copyWalletBtn.textContent = t('copiedBtn');
  setTimeout(() => {
    els.copyWalletBtn.textContent = t('copyBtn');
  }, 2000);
});

// Submit order ("تم")
els.submitOrderBtn.addEventListener('click', async () => {
  hideAlert();
  if (!state.user) {
    startGoogleLogin();
    return;
  }

  const senderWallet = els.senderWalletInput.value.trim();
  const amountDzd = Number(els.amountDzdInput.value);
  const operator = els.operatorInput.value;
  const phoneNumber = els.phoneInput.value.trim();

  if (!senderWallet || senderWallet.length < 6) {
    showAlert(t('walletPlaceholder'), 'error');
    els.senderWalletInput.focus();
    return;
  }
  if (Number.isNaN(amountDzd) || amountDzd < 100) {
    showAlert(t('amountHint'), 'error');
    els.amountDzdInput.focus();
    return;
  }
  if (!/^0(5|6|7)\d{8}$/.test(phoneNumber)) {
    showAlert(t('phonePlaceholder'), 'error');
    els.phoneInput.focus();
    return;
  }

  els.submitOrderBtn.disabled = true;
  els.submitOrderBtn.textContent = t('submitting');

  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ senderWallet, operator, phoneNumber, amountDzd })
    });
    const data = await res.json();
    if (!res.ok) {
      showAlert(data.error || 'Error', 'error');
    } else {
      const o = data.order;
      showAlert(
        `${t('orderSuccessTitle')} — ${t('orderSuccessMsg', {
          code: o.order_code,
          amount: o.amount_dzd,
          phone: o.phone_number,
          sweat: o.sweat_amount
        })}`,
        'success'
      );
      els.phoneInput.value = '';
      await Promise.all([fetchRecentOrders(), fetchMyOrders()]);
    }
  } finally {
    els.submitOrderBtn.disabled = false;
    els.submitOrderBtn.textContent = t('doneBtn');
  }
});

// Init
applyLanguage();
updateLangButton();
fetchAuthStatus();
fetchRates();
fetchRecentOrders();
