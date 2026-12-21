// Shared code for every page: API calls, auth, modals, listing form, admin inbox, theme, live updates.

// The backend serves these pages, so the API lives on the same origin.
// If you host the frontend elsewhere, set window.CAMPUS_MARKET_API before this script loads.
export const API_ORIGIN = window.CAMPUS_MARKET_API || '';
const API = `${API_ORIGIN}/api`;

export const CATEGORIES = ['Book', 'Electronics', 'Hardware', 'Notes'];
export const CONDITIONS = ['New', 'Like New', 'Very Good', 'Good', 'Fair'];
let emailDomain = 'northsouth.edu';

export const state = { user: null };
const authListeners = new Set();
export const onAuthChange = (fn) => authListeners.add(fn);

// ======================
//   HELPERS
// ======================

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
}

export async function api(path, options = {}) {
    const res = await fetch(`${API}${path}`, { credentials: 'include', ...options });
    let data = null;
    try { data = await res.json(); } catch { /* empty body */ }
    return { ok: res.ok, status: res.status, data: data || {} };
}

export const jsonBody = (obj, method = 'POST') => ({
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(obj)
});

export function imageUrl(path) {
    if (!path) return null;
    return path.startsWith('http') ? path : `${API_ORIGIN}${path}`;
}

export const formatPrice = (n) => `৳${Number(n).toLocaleString('en-US')}`;

export function timeAgo(dateStr) {
    const s = Math.floor((Date.now() - new Date(dateStr)) / 1000);
    if (s < 60) return 'just now';
    const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    for (const [name, secs] of units) {
        const v = Math.floor(s / secs);
        if (v >= 1) return `${v} ${name}${v > 1 ? 's' : ''} ago`;
    }
    return 'just now';
}

export function debounce(fn, ms) {
    let t;
    return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// Bangladeshi numbers are usually written 01XXXXXXXXX; WhatsApp needs 8801XXXXXXXXX
export function whatsappNumber(phone) {
    let d = String(phone || '').replace(/\D/g, '');
    if (d.startsWith('00')) d = d.slice(2);
    if (d.length === 11 && d.startsWith('01')) d = `88${d}`;
    return d;
}

export const canModify = (item) => Boolean(state.user && (state.user.isAdmin || item.owner === state.user.id));
export const isMine = (item) => Boolean(state.user && item.owner === state.user.id);

// Listings without a photo get an illustrated tile per category instead of an empty box
const CATEGORY_STYLE = {
    Book: { icon: 'menu_book', tint: 'bg-amber-500/10 text-amber-800 dark:bg-amber-400/10 dark:text-amber-200' },
    Electronics: { icon: 'calculate', tint: 'bg-sky-500/10 text-sky-800 dark:bg-sky-400/10 dark:text-sky-200' },
    Hardware: { icon: 'memory', tint: 'bg-emerald-500/10 text-emerald-800 dark:bg-emerald-400/10 dark:text-emerald-200' },
    Notes: { icon: 'sticky_note_2', tint: 'bg-violet-500/10 text-violet-800 dark:bg-violet-400/10 dark:text-violet-200' },
};
const FALLBACK_STYLE = { icon: 'image', tint: 'bg-surface text-on-surface-variant' };

export function placeholderMedia(title, category, { large = false } = {}) {
    const s = CATEGORY_STYLE[category] || FALLBACK_STYLE;
    return `
    <div class="relative w-full h-full ${large ? 'min-h-[320px] sm:min-h-[420px] lg:min-h-[540px]' : ''} flex flex-col items-center justify-center gap-gutter-sm px-gutter-lg text-center ${s.tint}">
        <span class="ph-dots absolute inset-0 opacity-[0.14]" aria-hidden="true"></span>
        <span class="relative ${large ? 'w-24 h-24 rounded-lg' : 'w-14 h-14 rounded-md'} bg-surface-lowest/80 border border-outline-variant/60 flex items-center justify-center shadow-sm" aria-hidden="true">
            <span class="icon ${large ? 'text-[48px]' : 'text-[30px]'}">${s.icon}</span>
        </span>
        <span class="relative font-headline ${large ? 'text-title-lg' : 'text-title-md'} line-clamp-2 max-w-[90%]">${escapeHtml(title)}</span>
        ${large ? '<span class="relative font-mono text-mono-xs uppercase tracking-widest opacity-80">No photo yet</span>' : ''}
    </div>`;
}

// Shows the whole photo (no cropping) over a blurred, zoomed copy of itself,
// so tall phone photos and wide shots both fill the frame without being cut off.
export function photoMedia(src, alt, { title = '', category = '', large = false, lazy = true, hover = false } = {}) {
    const s = escapeHtml(src);
    return `
    <div class="photo-wrap relative w-full h-full overflow-hidden flex items-center justify-center ${large ? 'min-h-[320px] sm:min-h-[420px] lg:min-h-[540px]' : ''}">
        <img src="${s}" alt="" aria-hidden="true" ${lazy ? 'loading="lazy"' : ''} data-backdrop
            class="absolute inset-0 w-full h-full object-cover scale-125 blur-2xl opacity-50 dark:opacity-35 pointer-events-none">
        <img src="${s}" alt="${escapeHtml(alt)}" ${lazy ? 'loading="lazy"' : ''}
            data-fallback="${escapeHtml(title || alt)}" data-category="${escapeHtml(category)}" data-large="${large ? 1 : 0}"
            class="relative w-full h-full ${large ? 'max-h-[540px]' : ''} object-contain pointer-events-none ${hover ? 'transition-transform duration-surface-enter group-hover:scale-[1.03]' : ''}">
    </div>`;
}

// Swap a broken image for the placeholder
export function guardImages(root) {
    root.querySelectorAll('img[data-fallback]').forEach(img => {
        img.addEventListener('error', () => {
            const target = img.closest('.photo-wrap') || img;
            target.outerHTML = placeholderMedia(img.dataset.fallback, img.dataset.category, { large: img.dataset.large === '1' });
        }, { once: true });
    });
}

// ======================
//   TOASTS
// ======================

export function showToast(message, type = 'success') {
    const styles = {
        success: 'bg-primary-container text-on-primary-container',
        info: 'bg-primary-container text-on-primary-container',
        warning: 'bg-primary-container text-on-primary-container',
        danger: 'bg-error text-white dark:bg-error-container dark:text-on-error-container',
    };
    const icons = { success: 'check_circle', info: 'info', warning: 'logout', danger: 'error' };
    const toast = document.createElement('div');
    toast.className = `cm-toast inline-flex items-center gap-gutter-sm rounded px-gutter-md py-gutter-sm shadow-lg font-label text-label-lg ${styles[type] || styles.success}`;
    toast.setAttribute('role', type === 'danger' ? 'alert' : 'status');
    toast.innerHTML = `<span class="icon text-title-lg" aria-hidden="true">${icons[type] || icons.success}</span><span></span>`;
    toast.lastElementChild.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 300); }, 3800);
}

// ======================
//   THEME
// ======================

function syncThemeIcon() {
    const dark = document.documentElement.classList.contains('dark');
    document.querySelectorAll('[data-theme-icon]').forEach(el => { el.textContent = dark ? 'light_mode' : 'dark_mode'; });
    document.querySelectorAll('[data-theme-toggle]').forEach(el => {
        el.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    });
}

function initTheme() {
    syncThemeIcon();
    document.querySelectorAll('[data-theme-toggle]').forEach(btn => btn.addEventListener('click', () => {
        const dark = document.documentElement.classList.toggle('dark');
        try { localStorage.setItem('cm-theme', dark ? 'dark' : 'light'); } catch { /* private mode */ }
        syncThemeIcon();
    }));
}

// ======================
//   MODALS
// ======================

const closeBtn = `<button type="button" data-close class="w-8 h-8 shrink-0 rounded border border-outline-variant flex items-center justify-center text-on-surface hover:bg-surface-container" aria-label="Close">
    <span class="icon text-title-md" aria-hidden="true">close</span></button>`;

function modalShell(id, title, body, width = 'max-w-md') {
    return `
    <dialog id="${id}" class="cm-modal" aria-labelledby="${id}-title">
        <div class="w-[calc(100vw-32px)] ${width} max-h-[calc(100vh-32px)] overflow-y-auto rounded-md bg-surface-lowest border border-outline-variant p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md text-on-surface">
            <div class="flex items-start justify-between gap-gutter-sm">
                <h2 id="${id}-title" class="font-headline text-headline-md">${title}</h2>
                ${closeBtn}
            </div>
            ${body}
        </div>
    </dialog>`;
}

const pwdInput = (id, autocomplete, placeholder = 'At least 8 characters') => `
    <div class="relative">
        <input id="${id}" type="password" required minlength="8" maxlength="128" autocomplete="${autocomplete}" placeholder="${placeholder}" class="input pr-11">
        <button type="button" data-toggle-pwd="${id}" class="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 rounded flex items-center justify-center text-on-surface-variant hover:text-on-surface" aria-label="Show password">
            <span class="icon text-title-lg" aria-hidden="true">visibility</span>
        </button>
    </div>`;

function authModalHtml() {
    return modalShell('auth-modal', 'NSU Student Account', `
        <div id="auth-tabs" role="tablist" class="flex gap-gutter-lg border-b border-outline-variant">
            <button type="button" role="tab" class="tab" data-auth-tab="login" aria-selected="true">Log in</button>
            <button type="button" role="tab" class="tab" data-auth-tab="register" aria-selected="false">Register</button>
        </div>
        <p id="auth-error" class="alert-error" role="alert" hidden></p>
        <p id="auth-info" class="alert-info" role="status" hidden></p>

        <form id="login-form" data-auth-form="login" class="flex flex-col gap-gutter-md">
            <p class="field-hint">Sign in with your <span class="email-domain">@northsouth.edu</span> account to post listings and see sellers' phone numbers.</p>
            <label class="field"><span class="field-label">NSU email</span>
                <input id="login-email" type="email" required autocomplete="email" inputmode="email" class="input email-input"></label>
            <div class="field"><label for="login-password" class="field-label">Password</label>${pwdInput('login-password', 'current-password', 'Your password')}</div>
            <button type="submit" class="btn-primary w-full">Log in</button>
            <button type="button" data-auth-tab="forgot" class="self-center font-label text-label-md text-on-surface-variant hover:underline">Forgot your password?</button>
        </form>

        <form id="register-form" data-auth-form="register" class="flex flex-col gap-gutter-md" hidden>
            <p class="field-hint">Only <span class="email-domain">@northsouth.edu</span> addresses can register. We'll email you a 6-digit code to confirm.</p>
            <label class="field"><span class="field-label">Full name</span>
                <input id="reg-name" type="text" required maxlength="80" autocomplete="name" placeholder="e.g. Tasnim Rahman" class="input"></label>
            <label class="field"><span class="field-label">NSU email</span>
                <input id="reg-email" type="email" required autocomplete="email" inputmode="email" class="input email-input"></label>
            <div class="field"><label for="reg-password" class="field-label">Password</label>${pwdInput('reg-password', 'new-password')}</div>
            <button type="submit" class="btn-primary w-full">Create account</button>
        </form>

        <form id="verify-form" data-auth-form="verify" class="flex flex-col gap-gutter-md" hidden>
            <p class="field-hint">Enter the 6-digit code we sent to <strong id="verify-email-label" class="text-on-surface"></strong>. It expires in 15 minutes.</p>
            <input id="verify-code" type="text" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="••••••"
                class="input text-center font-mono text-headline-md tracking-[0.5em]">
            <button type="submit" class="btn-primary w-full">Verify email</button>
            <div class="flex justify-between">
                <button type="button" data-auth-tab="register" class="font-label text-label-md text-on-surface-variant hover:underline">Use a different email</button>
                <button type="button" id="resend-btn" class="font-label text-label-md text-on-surface hover:underline disabled:opacity-50 disabled:no-underline">Resend code</button>
            </div>
        </form>

        <form id="forgot-form" data-auth-form="forgot" class="flex flex-col gap-gutter-md" hidden>
            <p class="field-hint">Enter your NSU email and we'll send you a code to set a new password.</p>
            <label class="field"><span class="field-label">NSU email</span>
                <input id="forgot-email" type="email" required autocomplete="email" inputmode="email" class="input email-input"></label>
            <button type="submit" class="btn-primary w-full">Send reset code</button>
            <button type="button" data-auth-tab="login" class="self-center font-label text-label-md text-on-surface-variant hover:underline">Back to log in</button>
        </form>

        <form id="reset-form" data-auth-form="reset" class="flex flex-col gap-gutter-md" hidden>
            <p class="field-hint">Enter the code we sent to <strong id="reset-email-label" class="text-on-surface"></strong> and choose a new password.</p>
            <label class="field"><span class="field-label">Reset code</span>
                <input id="reset-code" type="text" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" placeholder="••••••"
                    class="input text-center font-mono text-headline-md tracking-[0.5em]"></label>
            <div class="field"><label for="reset-password" class="field-label">New password</label>${pwdInput('reset-password', 'new-password')}</div>
            <button type="submit" class="btn-primary w-full">Save new password</button>
            <div class="flex justify-between">
                <button type="button" data-auth-tab="login" class="font-label text-label-md text-on-surface-variant hover:underline">Back to log in</button>
                <button type="button" id="resend-reset-btn" class="font-label text-label-md text-on-surface hover:underline disabled:opacity-50 disabled:no-underline">Resend code</button>
            </div>
        </form>`);
}

const options = (list, placeholder) =>
    (placeholder ? `<option value="">${placeholder}</option>` : '') + list.map(v => `<option value="${v}">${v}</option>`).join('');

function listingModalHtml() {
    return modalShell('listing-modal', '<span id="listing-modal-heading">List an Item</span>', `
        <p id="listing-error" class="alert-error" role="alert" hidden></p>
        <form id="listing-form" class="flex flex-col gap-gutter-md" novalidate>
            <input type="hidden" id="lf-id">
            <label class="field"><span class="field-label">Item title <span class="req">*</span></span>
                <input id="lf-title" required maxlength="100" placeholder="e.g. Casio fx-991EX Calculator" class="input"></label>

            <div class="grid grid-cols-2 gap-gutter-md">
                <label class="field"><span class="field-label">Listing type <span class="req">*</span></span>
                    <select id="lf-type" class="input"><option value="Sell">Sell</option><option value="Exchange">Exchange</option></select></label>
                <label class="field"><span class="field-label">Category <span class="req">*</span></span>
                    <select id="lf-category" class="input">${options(CATEGORIES)}</select></label>
            </div>

            <div class="grid grid-cols-2 gap-gutter-md">
                <label id="lf-price-group" class="field"><span class="field-label">Price (৳) <span class="req">*</span></span>
                    <input id="lf-price" type="number" min="0" max="10000000" step="1" inputmode="numeric" placeholder="e.g. 350" class="input font-mono"></label>
                <label class="field"><span class="field-label">Condition</span>
                    <select id="lf-condition" class="input">${options(CONDITIONS, 'Not specified')}</select></label>
            </div>

            <label class="field"><span class="field-label">Description <span class="req">*</span></span>
                <textarea id="lf-info" required maxlength="1000" rows="4" placeholder="Edition, what's included, any wear or highlights, what you'd swap it for…" class="input"></textarea></label>

            <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                <label class="field"><span class="field-label">Pickup spot</span>
                    <input id="lf-location" maxlength="80" placeholder="e.g. SAC Lobby / Gate 2" class="input" list="pickup-spots">
                    <datalist id="pickup-spots">
                        <option value="NSU Plaza"><option value="SAC Lobby"><option value="NAC Lounge"><option value="Central Library Entrance"><option value="Gate 1"><option value="Gate 2">
                    </datalist></label>
                <label class="field"><span class="field-label">Contact number <span class="req">*</span></span>
                    <input id="lf-phone" type="tel" required maxlength="20" pattern="\\+?[0-9\\s\\-]{7,20}" inputmode="tel" autocomplete="tel" placeholder="01XXXXXXXXX" class="input font-mono"></label>
            </div>
            <p class="field-hint -mt-gutter-sm">Your number is only shown to logged-in NSU students.</p>

            <div class="field">
                <span class="field-label">Photo</span>
                <label for="lf-image" class="relative flex items-center gap-gutter-md rounded border border-dashed border-outline-variant bg-surface p-gutter-md cursor-pointer hover:border-outline">
                    <span id="lf-preview" class="w-16 h-16 shrink-0 rounded bg-surface-container flex items-center justify-center overflow-hidden text-on-surface-variant">
                        <span class="icon text-headline-md" aria-hidden="true">add_photo_alternate</span></span>
                    <span class="flex flex-col">
                        <span id="lf-image-label" class="font-label text-label-lg text-on-surface">Choose a photo</span>
                        <span class="field-hint">JPEG, PNG, WEBP or HEIC up to 10 MB. Resized automatically.</span>
                    </span>
                    <input id="lf-image" type="file" accept="image/*" class="sr-only">
                </label>
            </div>

            <button type="submit" id="lf-submit" class="btn-primary w-full">Publish listing</button>
        </form>`, 'max-w-xl');
}

function inboxModalHtml() {
    return modalShell('inbox-modal', 'Admin Inbox', `
        <p class="field-hint">Messages sent through the Contact form. Reply by email.</p>
        <div id="inbox-list" class="flex flex-col gap-gutter-sm"></div>`, 'max-w-2xl');
}

function confirmModalHtml() {
    return `
    <dialog id="confirm-modal" class="cm-modal" aria-labelledby="confirm-title">
        <div class="w-[calc(100vw-32px)] max-w-sm rounded-md bg-surface-lowest border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md text-on-surface">
            <h2 id="confirm-title" class="font-headline text-title-lg"></h2>
            <p id="confirm-text" class="font-body text-body-md text-on-surface-variant"></p>
            <div class="flex justify-end gap-gutter-sm">
                <button type="button" data-close class="btn-secondary btn-sm">Cancel</button>
                <button type="button" id="confirm-ok" class="btn-danger btn-sm"></button>
            </div>
        </div>
    </dialog>`;
}

export function openModal(id) {
    const d = document.getElementById(id);
    if (!d.open) d.showModal();
}
export function closeModal(id) {
    const d = document.getElementById(id);
    if (d && d.open) d.close();
}

export function confirmDialog({ title, text, ok = 'Confirm' }) {
    return new Promise(resolve => {
        const d = document.getElementById('confirm-modal');
        d.querySelector('#confirm-title').textContent = title;
        d.querySelector('#confirm-text').textContent = text;
        const okBtn = d.querySelector('#confirm-ok');
        okBtn.textContent = ok;
        const done = (val) => { d.removeEventListener('close', onClose); okBtn.onclick = null; resolve(val); };
        const onClose = () => done(false);
        okBtn.onclick = () => { d.removeEventListener('close', onClose); d.close(); done(true); };
        d.addEventListener('close', onClose);
        d.showModal();
    });
}

function injectModals() {
    const wrap = document.createElement('div');
    wrap.innerHTML = authModalHtml() + listingModalHtml() + inboxModalHtml() + confirmModalHtml();
    document.body.append(...wrap.children);

    document.querySelectorAll('dialog.cm-modal').forEach(d => {
        // Click on the backdrop closes the modal
        d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
        d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close()));
    });
    document.querySelectorAll('[data-toggle-pwd]').forEach(btn => btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.togglePwd);
        const show = input.type === 'password';
        input.type = show ? 'text' : 'password';
        btn.querySelector('.icon').textContent = show ? 'visibility_off' : 'visibility';
        btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    }));
}

// ======================
//   AUTH
// ======================

let pendingVerifyEmail = null;
let pendingResetEmail = null;

function setAuthMessage(kind, text) {
    const err = document.getElementById('auth-error');
    const info = document.getElementById('auth-info');
    err.hidden = kind !== 'error';
    info.hidden = kind !== 'info';
    if (kind === 'error') err.textContent = text;
    if (kind === 'info') info.textContent = text;
}

export function showAuth(tab = 'login', message) {
    document.querySelectorAll('[data-auth-form]').forEach(f => { f.hidden = f.dataset.authForm !== tab; });
    document.getElementById('auth-tabs').hidden = !['login', 'register'].includes(tab);
    document.querySelectorAll('#auth-tabs [data-auth-tab]').forEach(t => t.setAttribute('aria-selected', String(t.dataset.authTab === tab)));
    if (tab === 'forgot') {
        const loginEmail = document.getElementById('login-email').value.trim();
        if (loginEmail) document.getElementById('forgot-email').value = loginEmail;
    }
    setAuthMessage(message ? 'info' : null, message);
    openModal('auth-modal');
    const first = document.querySelector(`[data-auth-form="${tab}"] input:not([type=hidden])`);
    if (first) setTimeout(() => first.focus(), 50);
}

async function withButton(formEl, busyText, fn) {
    const btn = formEl.querySelector('button[type="submit"]');
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = busyText;
    try { await fn(); } finally { btn.disabled = false; btn.textContent = original; }
}

function setUser(user) {
    state.user = user;
    renderHeaderAuth();
    authListeners.forEach(fn => fn(user));
}

function onLoggedIn(user, greeting) {
    closeModal('auth-modal');
    ['login-form', 'register-form', 'verify-form', 'reset-form'].forEach(id => document.getElementById(id).reset());
    setUser(user);
    showToast(greeting, 'success');
    refreshSocket();
}

function showVerifyStep(email, message) {
    pendingVerifyEmail = email;
    document.getElementById('verify-email-label').textContent = email;
    document.getElementById('verify-code').value = '';
    showAuth('verify');
    setAuthMessage('info', message || `We sent a 6-digit code to ${email}.`);
}

const netError = (err) => (err && err.message && err.message !== 'Failed to fetch' ? err.message : 'Could not reach the server. Check your connection.');

async function cooldown(btn) {
    btn.disabled = true;
    let left = 60;
    const label = btn.textContent;
    const t = setInterval(() => {
        left -= 1;
        btn.textContent = left > 0 ? `Resend in ${left}s` : label;
        if (left <= 0) { clearInterval(t); btn.disabled = false; }
    }, 1000);
}

function bindAuthForms() {
    document.querySelectorAll('[data-auth-tab]').forEach(t => t.addEventListener('click', () => showAuth(t.dataset.authTab)));

    document.getElementById('login-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        await withButton(e.target, 'Logging in…', async () => {
            try {
                const { ok, status, data } = await api('/login', jsonBody({ email, password }));
                if (ok) return onLoggedIn(data.user, `Welcome back, ${data.user.name}!`);
                if (status === 403 && data.needsVerification) {
                    const resend = await api('/resend-code', jsonBody({ email }));
                    if (!resend.ok && resend.status !== 429) {
                        return setAuthMessage('error', resend.data.error || 'Could not send a verification code.');
                    }
                    return showVerifyStep(email, resend.ok
                        ? "Your email isn't verified yet. We sent you a new code."
                        : "Your email isn't verified yet. Enter the code we sent you recently.");
                }
                setAuthMessage('error', data.error || 'Login failed.');
            } catch (err) { setAuthMessage('error', netError(err)); }
        });
    });

    document.getElementById('register-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('reg-name').value.trim();
        const email = document.getElementById('reg-email').value.trim();
        const password = document.getElementById('reg-password').value;
        await withButton(e.target, 'Creating account…', async () => {
            try {
                const { ok, data } = await api('/register', jsonBody({ name, email, password }));
                if (!ok) return setAuthMessage('error', data.error || 'Registration failed.');
                showVerifyStep(data.email || email, data.message);
            } catch (err) { setAuthMessage('error', netError(err)); }
        });
    });

    document.getElementById('verify-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = document.getElementById('verify-code').value.trim();
        await withButton(e.target, 'Verifying…', async () => {
            try {
                const { ok, data } = await api('/verify', jsonBody({ email: pendingVerifyEmail, code }));
                if (!ok) return setAuthMessage('error', data.error || 'Verification failed.');
                onLoggedIn(data.user, `Welcome, ${data.user.name}! Your NSU email is verified.`);
            } catch (err) { setAuthMessage('error', netError(err)); }
        });
    });

    document.getElementById('resend-btn').addEventListener('click', async (e) => {
        if (!pendingVerifyEmail) return;
        cooldown(e.currentTarget);
        try {
            const { ok, data } = await api('/resend-code', jsonBody({ email: pendingVerifyEmail }));
            setAuthMessage(ok ? 'info' : 'error', ok ? `A new code was sent to ${pendingVerifyEmail}.` : data.error);
        } catch (err) { setAuthMessage('error', netError(err)); }
    });

    const requestReset = async (email) => {
        const { ok, data } = await api('/forgot-password', jsonBody({ email }));
        if (!ok) throw new Error(data.error || 'Could not send a reset code.');
        return data.message;
    };

    document.getElementById('forgot-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('forgot-email').value.trim();
        await withButton(e.target, 'Sending…', async () => {
            try {
                const message = await requestReset(email);
                pendingResetEmail = email;
                document.getElementById('reset-email-label').textContent = email;
                document.getElementById('reset-form').reset();
                showAuth('reset');
                setAuthMessage('info', message);
            } catch (err) { setAuthMessage('error', netError(err)); }
        });
    });

    document.getElementById('reset-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = document.getElementById('reset-code').value.trim();
        const password = document.getElementById('reset-password').value;
        await withButton(e.target, 'Saving…', async () => {
            try {
                const { ok, data } = await api('/reset-password', jsonBody({ email: pendingResetEmail, code, password }));
                if (!ok) return setAuthMessage('error', data.error || 'Could not reset password.');
                onLoggedIn(data.user, "Password updated. You're logged in.");
            } catch (err) { setAuthMessage('error', netError(err)); }
        });
    });

    document.getElementById('resend-reset-btn').addEventListener('click', async (e) => {
        if (!pendingResetEmail) return;
        cooldown(e.currentTarget);
        try {
            await requestReset(pendingResetEmail);
            setAuthMessage('info', `A new code was sent to ${pendingResetEmail}.`);
        } catch (err) { setAuthMessage('error', netError(err)); }
    });
}

export async function logout() {
    try { await api('/logout', { method: 'POST' }); } catch { /* ignore */ }
    setUser(null);
    refreshSocket();
    showToast('Logged out.', 'warning');
}

// Fills every [data-auth-actions] slot in the header
function renderHeaderAuth() {
    const u = state.user;
    document.querySelectorAll('[data-auth-actions]').forEach(slot => {
        if (!u) {
            slot.innerHTML = `
                <button type="button" data-open-auth="login" class="btn-secondary btn-sm h-10 min-h-0">Log in</button>
                <button type="button" data-open-auth="register" class="btn-primary btn-sm h-10 min-h-0 hidden sm:inline-flex">Register</button>`;
        } else {
            const initials = u.name.split(/\s+/).map(p => p[0]).slice(0, 2).join('').toUpperCase();
            slot.innerHTML = `
                ${u.isAdmin ? `
                <button type="button" data-open-inbox class="btn-icon relative" aria-label="Admin inbox">
                    <span class="icon text-title-lg" aria-hidden="true">inbox</span>
                    <span data-inbox-badge hidden class="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-error text-white font-mono text-mono-xs flex items-center justify-center"></span>
                </button>` : ''}
                <span class="hidden sm:inline-flex items-center gap-gutter-sm h-10 pl-1 pr-gutter-md rounded border border-outline-variant bg-surface-lowest" title="${escapeHtml(u.email)}">
                    <span class="w-8 h-8 rounded bg-surface-container flex items-center justify-center font-mono text-mono-xs text-on-surface" aria-hidden="true">${escapeHtml(initials)}</span>
                    <span class="font-label text-label-lg text-on-surface max-w-[140px] truncate">${escapeHtml(u.name)}</span>
                </span>
                <button type="button" data-logout class="btn-secondary btn-sm h-10 min-h-0" aria-label="Log out">
                    <span class="icon text-title-md" aria-hidden="true">logout</span><span class="hidden md:inline">Log out</span>
                </button>`;
        }
    });
    document.querySelectorAll('[data-open-auth]').forEach(b => b.addEventListener('click', () => showAuth(b.dataset.openAuth)));
    document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', logout));
    document.querySelectorAll('[data-open-inbox]').forEach(b => b.addEventListener('click', openInbox));
    if (u && u.isAdmin) refreshInboxBadge();
}

async function loadConfig() {
    try {
        const { ok, data } = await api('/config');
        if (ok && data.allowedEmailDomain) emailDomain = data.allowedEmailDomain;
    } catch { /* keep default */ }
    document.querySelectorAll('.email-domain').forEach(el => { el.textContent = `@${emailDomain}`; });
    document.querySelectorAll('.email-input').forEach(el => { el.placeholder = `firstname.lastname@${emailDomain}`; });
}
export const getEmailDomain = () => emailDomain;

// ======================
//   LISTING FORM (create + edit)
// ======================

let listingSaved = () => {};

function togglePrice() {
    const sell = document.getElementById('lf-type').value === 'Sell';
    document.getElementById('lf-price-group').hidden = !sell;
    document.getElementById('lf-price').required = sell;
}

function setPreview(src) {
    const p = document.getElementById('lf-preview');
    p.innerHTML = src
        ? `<img src="${escapeHtml(src)}" alt="" class="w-full h-full object-cover">`
        : '<span class="icon text-headline-md" aria-hidden="true">add_photo_alternate</span>';
}

// Opens the listing form. Pass an existing listing to edit it.
export function openListingForm(item = null, onSaved = () => {}) {
    if (!state.user) {
        showAuth('login', 'Log in with your NSU email to post a listing.');
        return;
    }
    listingSaved = onSaved;
    const f = document.getElementById('listing-form');
    f.reset();
    document.getElementById('listing-error').hidden = true;
    document.getElementById('lf-id').value = item ? item._id : '';
    document.getElementById('listing-modal-heading').textContent = item ? 'Edit Listing' : 'List an Item';
    document.getElementById('lf-submit').textContent = item ? 'Save changes' : 'Publish listing';
    document.getElementById('lf-image-label').textContent = item && item.image ? 'Replace photo' : 'Choose a photo';
    setPreview(item ? imageUrl(item.image) : null);
    if (item) {
        document.getElementById('lf-title').value = item.productName;
        document.getElementById('lf-type').value = item.listingType;
        document.getElementById('lf-category').value = item.category;
        document.getElementById('lf-price').value = item.price ?? '';
        document.getElementById('lf-condition').value = CONDITIONS.includes(item.condition) ? item.condition : '';
        document.getElementById('lf-info').value = item.itemInfo;
        document.getElementById('lf-location').value = item.location || '';
        document.getElementById('lf-phone').value = item.sellerNumber || '';
    }
    togglePrice();
    openModal('listing-modal');
    setTimeout(() => document.getElementById('lf-title').focus(), 50);
}

function bindListingForm() {
    document.getElementById('lf-type').addEventListener('change', togglePrice);
    document.getElementById('lf-image').addEventListener('change', (e) => {
        const file = e.target.files[0];
        document.getElementById('lf-image-label').textContent = file ? file.name : 'Choose a photo';
        if (file) setPreview(URL.createObjectURL(file));
    });

    const form = document.getElementById('listing-form');
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errorEl = document.getElementById('listing-error');
        errorEl.hidden = true;
        if (!form.checkValidity()) { form.reportValidity(); return; }

        const id = document.getElementById('lf-id').value;
        const file = document.getElementById('lf-image').files[0];
        if (file && file.size > 10 * 1024 * 1024) {
            errorEl.textContent = 'Image must be 10 MB or smaller.';
            errorEl.hidden = false;
            return;
        }
        const fd = new FormData();
        fd.append('productName', document.getElementById('lf-title').value);
        fd.append('listingType', document.getElementById('lf-type').value);
        fd.append('category', document.getElementById('lf-category').value);
        fd.append('itemInfo', document.getElementById('lf-info').value);
        fd.append('sellerNumber', document.getElementById('lf-phone').value);
        fd.append('location', document.getElementById('lf-location').value);
        fd.append('condition', document.getElementById('lf-condition').value);
        if (document.getElementById('lf-type').value === 'Sell') fd.append('price', document.getElementById('lf-price').value);
        if (file) fd.append('image', file);

        await withButton(form, id ? 'Saving…' : 'Publishing…', async () => {
            try {
                const { ok, status, data } = await api(id ? `/listings/${encodeURIComponent(id)}` : '/listings', {
                    method: id ? 'PUT' : 'POST', body: fd
                });
                if (ok) {
                    closeModal('listing-modal');
                    showToast(id ? 'Listing updated.' : 'Your listing is live!', 'success');
                    listingSaved(data);
                    return;
                }
                if (status === 401) {
                    closeModal('listing-modal');
                    setUser(null);
                    showAuth('login', 'Your session expired. Please log in again.');
                    return;
                }
                errorEl.textContent = data.error || 'Could not save the listing.';
                errorEl.hidden = false;
            } catch (err) {
                errorEl.textContent = netError(err);
                errorEl.hidden = false;
            }
        });
    });
}

// ======================
//   LISTING ACTIONS
// ======================

export async function setSold(item, sold) {
    const done = item.listingType === 'Sell' ? 'sold' : 'traded';
    try {
        const { ok, data } = await api(`/listings/${encodeURIComponent(item._id)}/sold`, jsonBody({ sold }, 'PATCH'));
        if (!ok) { showToast(data.error || 'Could not update listing.', 'danger'); return null; }
        showToast(sold
            ? `Marked as ${done}. It's hidden from the marketplace but stays under "My listings".`
            : 'Listing is available again.', 'success');
        return data;
    } catch (err) { showToast(netError(err), 'danger'); return null; }
}

export async function deleteListing(item) {
    const yes = await confirmDialog({
        title: 'Remove this listing?',
        text: `"${item.productName}" and its photo will be deleted. This can't be undone.`,
        ok: 'Remove'
    });
    if (!yes) return false;
    try {
        const { ok, data } = await api(`/listings/${encodeURIComponent(item._id)}`, { method: 'DELETE' });
        if (!ok) { showToast(data.error || 'Could not remove listing.', 'danger'); return false; }
        showToast('Listing removed.', 'warning');
        return true;
    } catch (err) { showToast(netError(err), 'danger'); return false; }
}

// ======================
//   ADMIN INBOX
// ======================

async function refreshInboxBadge() {
    if (!state.user || !state.user.isAdmin) return;
    try {
        const { ok, data } = await api('/contact');
        if (!ok) return;
        const unread = data.filter(m => !m.read).length;
        document.querySelectorAll('[data-inbox-badge]').forEach(b => {
            b.textContent = unread > 99 ? '99+' : unread;
            b.hidden = unread === 0;
        });
    } catch { /* ignore */ }
}

async function loadInbox() {
    const list = document.getElementById('inbox-list');
    list.innerHTML = '<div class="skeleton h-24"></div><div class="skeleton h-24"></div>';
    try {
        const { ok, data } = await api('/contact');
        if (!ok) { list.innerHTML = `<p class="alert-error">${escapeHtml(data.error || 'Could not load messages.')}</p>`; return; }
        if (!data.length) {
            list.innerHTML = `<div class="card p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                <span class="icon text-headline-lg text-on-surface-variant" aria-hidden="true">inbox</span>
                <p class="font-label text-label-lg">No messages yet</p></div>`;
            return;
        }
        list.innerHTML = data.map(m => `
            <article class="rounded border ${m.read ? 'border-outline-variant bg-surface' : 'border-primary bg-surface-lowest'} p-gutter-md flex flex-col gap-gutter-sm">
                <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <span class="inline-flex items-center gap-gutter-xs">
                        ${m.read ? '' : '<span class="w-2 h-2 rounded-full bg-secondary" aria-label="Unread"></span>'}
                        <a class="font-label text-label-lg text-on-surface hover:underline" href="mailto:${escapeHtml(m.email)}">${escapeHtml(m.email)}</a>
                    </span>
                    <span class="font-mono text-mono-xs text-on-surface-variant">${escapeHtml(new Date(m.createdAt).toLocaleString())}</span>
                </div>
                <p class="font-body text-body-md text-on-surface whitespace-pre-wrap break-words">${escapeHtml(m.message)}</p>
                <div class="flex gap-gutter-sm">
                    <button type="button" class="btn-secondary btn-sm" data-inbox="toggle" data-id="${escapeHtml(m._id)}" data-read="${m.read}">${m.read ? 'Mark unread' : 'Mark read'}</button>
                    <button type="button" class="btn-secondary btn-sm text-error" data-inbox="delete" data-id="${escapeHtml(m._id)}">Delete</button>
                </div>
            </article>`).join('');
    } catch (err) {
        list.innerHTML = `<p class="alert-error">${escapeHtml(netError(err))}</p>`;
    }
}

function openInbox() {
    openModal('inbox-modal');
    loadInbox();
}

function bindInbox() {
    document.getElementById('inbox-list').addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-inbox]');
        if (!btn) return;
        const id = encodeURIComponent(btn.dataset.id);
        try {
            if (btn.dataset.inbox === 'toggle') {
                await api(`/contact/${id}`, jsonBody({ read: btn.dataset.read !== 'true' }, 'PATCH'));
            } else {
                document.getElementById('inbox-modal').close();
                const yes = await confirmDialog({ title: 'Delete this message?', text: "This can't be undone.", ok: 'Delete' });
                openModal('inbox-modal');
                if (!yes) return;
                await api(`/contact/${id}`, { method: 'DELETE' });
            }
            loadInbox();
            refreshInboxBadge();
        } catch (err) { showToast(netError(err), 'danger'); }
    });
}

// ======================
//   LIVE UPDATES (Socket.io)
// ======================

export const socket = typeof window.io === 'function' ? window.io(API_ORIGIN || undefined, { withCredentials: true }) : null;

if (socket) {
    socket.on('newContact', () => {
        showToast('New message in the admin inbox.', 'info');
        refreshInboxBadge();
    });
}

// Reconnect so the server sees the new session (admins join their room)
function refreshSocket() {
    if (socket) { socket.disconnect(); socket.connect(); }
}

// ======================
//   INIT
// ======================

export async function initCommon() {
    initTheme();
    injectModals();
    bindAuthForms();
    bindListingForm();
    bindInbox();
    renderHeaderAuth();
    loadConfig();
    document.querySelectorAll('[data-list-item]').forEach(b => b.addEventListener('click', (e) => {
        e.preventDefault();
        openListingForm(null, (saved) => { if (saved && saved._id) location.href = `product.html?id=${encodeURIComponent(saved._id)}`; });
    }));
    try {
        const { ok, data } = await api('/me');
        setUser(ok && data.id ? data : null);
    } catch { setUser(null); }
}
