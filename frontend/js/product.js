import {
    api, state, initCommon, onAuthChange, socket, escapeHtml, imageUrl, formatPrice, timeAgo, showAuth,
    showToast, openListingForm, setSold, deleteListing, canModify, isMine, whatsappNumber, placeholderMedia, guardImages
} from './common.js';

const id = new URLSearchParams(location.search).get('id');
let item = null;
let all = [];
let slide = 0;
let recFilter = 'related';

const $ = (sel) => document.getElementById(sel);

// ======================
//   STATES
// ======================

function showMessage(icon, title, text) {
    $('detail').hidden = true;
    $('recommended').hidden = false;
    $('detail-status').hidden = false;
    $('detail-status').innerHTML = `
        <div class="card max-w-lg mx-auto p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
            <span class="icon text-headline-lg text-on-surface-variant" aria-hidden="true">${icon}</span>
            <h1 class="font-headline text-headline-md text-on-surface">${escapeHtml(title)}</h1>
            <p class="font-body text-body-md text-on-surface-variant">${escapeHtml(text)}</p>
            <a href="./#marketplace" class="btn-primary btn-sm mt-gutter-sm"><span class="icon text-title-md" aria-hidden="true">arrow_back</span>Back to Marketplace</a>
        </div>`;
    document.title = `${title} — Campus Market NSU`;
}

// ======================
//   GALLERY
// ======================

const photos = () => (item && item.image ? [imageUrl(item.image)] : [null]);

function renderGallery() {
    const list = photos();
    const src = list[slide];
    const stage = $('gallery-stage');
    stage.innerHTML = src
        ? `<img src="${escapeHtml(src)}" alt="${escapeHtml(item.productName)}, photo ${slide + 1}" data-fallback="${escapeHtml(item.productName)}" data-category="${escapeHtml(item.category)}" data-large="1" class="w-full h-full max-h-[540px] object-contain pointer-events-none">`
        : placeholderMedia(item.productName, item.category, { large: true });
    guardImages(stage);
    const many = list.length > 1;
    $('gallery-prev').hidden = !many;
    $('gallery-next').hidden = !many;
    $('gallery-dots').hidden = !many;
    $('gallery-counter').textContent = `${slide + 1} / ${list.length}`;
    $('gallery-dots').innerHTML = list.map((_, i) => `
        <button type="button" data-slide="${i}" aria-label="View photo ${i + 1}" class="${i === slide ? 'w-5 bg-primary-container' : 'w-1.5 bg-outline-variant'} h-1.5 rounded-full"></button>`).join('');
}

function goSlide(i) {
    const n = photos().length;
    slide = (i + n) % n;
    renderGallery();
}

$('gallery-prev').addEventListener('click', () => goSlide(slide - 1));
$('gallery-next').addEventListener('click', () => goSlide(slide + 1));
$('gallery-dots').addEventListener('click', (e) => {
    const b = e.target.closest('[data-slide]');
    if (b) goSlide(Number(b.dataset.slide));
});
const gallery = $('swipe-gallery');
let startX = null;
gallery.addEventListener('pointerdown', (e) => { startX = e.clientX; });
gallery.addEventListener('pointerup', (e) => {
    if (startX === null) return;
    const diff = e.clientX - startX;
    if (Math.abs(diff) > 36) goSlide(diff < 0 ? slide + 1 : slide - 1);
    startX = null;
});
gallery.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') goSlide(slide - 1);
    if (e.key === 'ArrowRight') goSlide(slide + 1);
});

// ======================
//   DETAIL
// ======================

const spec = (label, value) => `
    <div class="rounded border border-outline-variant bg-surface-lowest p-gutter-sm text-center min-w-0">
        <span class="block font-mono text-mono-xs text-on-surface-variant">${label}</span>
        <span class="block font-label text-label-md text-on-surface truncate">${escapeHtml(value)}</span>
    </div>`;

const fact = (label, value) => `<dt class="text-on-surface-variant">${label}</dt><dd class="text-on-surface text-right">${value}</dd>`;

function renderDetail() {
    const isSell = item.listingType === 'Sell';
    const done = isSell ? 'Sold' : 'Traded';
    document.title = `${item.productName} — Campus Market NSU`;

    $('detail-badge').textContent = `${isSell ? 'Sell' : 'Exchange'} · ${item.category}`;
    $('detail-age').textContent = timeAgo(item.createdAt);
    $('detail-title').textContent = item.productName;
    $('detail-price').textContent = isSell && item.price != null ? formatPrice(item.price) : 'Swap';
    $('detail-summary').textContent = item.itemInfo;
    $('detail-specs').innerHTML = spec('CONDITION', item.condition || 'Not stated')
        + spec('CATEGORY', item.category)
        + spec('TYPE', isSell ? 'For Sale' : 'Exchange');
    $('detail-facts').innerHTML = fact('Listed', escapeHtml(new Date(item.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })))
        + fact('Last updated', escapeHtml(timeAgo(item.updatedAt)))
        + fact('Pickup spot', escapeHtml(item.location || 'Ask the seller'))
        + fact('Status', item.sold ? done : 'Available');

    const flag = $('sold-flag');
    flag.hidden = !item.sold;
    flag.innerHTML = `<span class="icon text-body-sm" aria-hidden="true">task_alt</span>${done} — no longer available`;

    $('seller-name').textContent = item.sellerName;
    $('seller-location').textContent = item.location || 'Pickup spot not set';
    $('seller-updated').textContent = `Listed ${timeAgo(item.createdAt)}`;

    renderContact();
    renderOwnerPanel();
    renderGallery();
}

function renderContact() {
    const unlocked = Boolean(state.user && item.sellerNumber);
    $('seller-locked').hidden = unlocked;
    $('seller-unlocked').hidden = !unlocked;
    if (!unlocked) return;
    const phone = item.sellerNumber;
    $('seller-phone-text').textContent = phone;
    $('seller-phone').href = `tel:${phone.replace(/[^\d+]/g, '')}`;
    const msg = `Hi ${item.sellerName}, I'm interested in your "${item.productName}" on Campus Market NSU.`;
    $('whatsapp-cta').href = `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(msg)}`;
    $('signed-in-as').textContent = isMine(item) ? 'This is your listing.' : `Signed in as ${state.user.email}`;
}

function renderOwnerPanel() {
    const can = canModify(item);
    $('owner-panel').hidden = !can;
    if (!can) return;
    $('owner-panel-label').textContent = isMine(item) ? 'Your listing' : 'Admin controls';
    const done = item.listingType === 'Sell' ? 'sold' : 'traded';
    $('owner-sold').innerHTML = item.sold
        ? '<span class="icon text-title-md" aria-hidden="true">undo</span>Mark available'
        : `<span class="icon text-title-md" aria-hidden="true">task_alt</span>Mark ${done}`;
}

$('login-to-view').addEventListener('click', () => showAuth('login', "Log in with your NSU email to see the seller's number."));

$('copy-phone').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
        await navigator.clipboard.writeText(item.sellerNumber);
        btn.textContent = 'Copied';
    } catch {
        btn.textContent = 'Press Ctrl+C';
        const range = document.createRange();
        range.selectNodeContents($('seller-phone-text'));
        getSelection().removeAllRanges();
        getSelection().addRange(range);
    }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1400);
});

$('owner-edit').addEventListener('click', () => openListingForm(item, (saved) => { item = saved; renderDetail(); }));
$('owner-sold').addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    const saved = await setSold(item, !item.sold);
    e.currentTarget.disabled = false;
    if (saved) { item = saved; renderDetail(); }
});
$('owner-delete').addEventListener('click', async () => {
    if (await deleteListing(item)) location.href = './#marketplace';
});

// ======================
//   RECOMMENDED
// ======================

function renderRecommended() {
    const others = all.filter(l => !item || l._id !== item._id);
    let pool;
    if (recFilter === 'category' && item) pool = others.filter(l => l.category === item.category);
    else if (recFilter === 'exchange') pool = others.filter(l => l.listingType === 'Exchange');
    else if (item) {
        // Same category first, then everything else, newest first
        pool = [...others.filter(l => l.category === item.category), ...others.filter(l => l.category !== item.category)];
    } else pool = others;

    const shown = pool.slice(0, 4);
    const gridEl = $('recommended-grid');
    if (!shown.length) {
        gridEl.innerHTML = `<p class="col-span-full text-center font-body text-body-md text-on-surface-variant">Nothing to show here yet.</p>`;
        return;
    }
    gridEl.innerHTML = shown.map(l => {
        const img = imageUrl(l.image);
        return `
        <a href="product.html?id=${encodeURIComponent(l._id)}" class="h-full rounded-md bg-surface-lowest border border-outline-variant hover:border-primary overflow-hidden flex flex-col transition-colors duration-state-change">
            <div class="w-full h-52 bg-surface border-b border-outline-variant flex items-center justify-center overflow-hidden">
                ${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy" data-fallback="${escapeHtml(l.productName)}" data-category="${escapeHtml(l.category)}" class="w-full h-full object-cover">` : placeholderMedia(l.productName, l.category)}
            </div>
            <div class="p-gutter-md w-full flex flex-col gap-gutter-xs">
                <div class="flex items-start justify-between gap-gutter-sm">
                    <h3 class="font-headline text-title-md text-on-surface line-clamp-2">${escapeHtml(l.productName)}</h3>
                    <span class="font-mono text-mono-sm tabular-nums text-secondary shrink-0">${l.listingType === 'Sell' && l.price != null ? formatPrice(l.price) : 'Swap'}</span>
                </div>
                <span class="font-body text-body-sm text-on-surface-variant">${escapeHtml(l.category)}${l.location ? ` · ${escapeHtml(l.location)}` : ''}</span>
            </div>
        </a>`;
    }).join('');
    guardImages(gridEl);
}

document.querySelectorAll('[data-rec]').forEach(tab => tab.addEventListener('click', () => {
    recFilter = tab.dataset.rec;
    document.querySelectorAll('[data-rec]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
    renderRecommended();
}));

// ======================
//   LOADING
// ======================

async function loadItem() {
    if (!id) { showMessage('search_off', 'Listing not found', 'This link is missing a listing ID.'); return false; }
    try {
        const { ok, status, data } = await api(`/listings/${encodeURIComponent(id)}`);
        if (!ok) {
            if (status === 404) showMessage('search_off', 'Listing not found', 'It may have been removed by the seller.');
            else showMessage('cloud_off', 'Could not load listing', data.error || 'Please try again in a moment.');
            return false;
        }
        item = data;
        $('detail-status').hidden = true;
        $('detail').hidden = false;
        $('recommended').hidden = false;
        renderDetail();
        return true;
    } catch {
        showMessage('cloud_off', 'Could not load listing', 'Please check your connection and refresh.');
        return false;
    }
}

async function loadRecommended() {
    try {
        const { ok, data } = await api('/listings');
        if (ok && Array.isArray(data)) all = data;
    } catch { /* recommendations are optional */ }
    renderRecommended();
}

if (socket) {
    socket.on('updatedListing', (l) => { if (item && l._id === item._id) loadItem(); loadRecommended(); });
    socket.on('newListing', () => loadRecommended());
    socket.on('deletedListing', (deletedId) => {
        if (item && deletedId === item._id) {
            item = null;
            showMessage('delete', 'This listing was removed', 'The seller or an admin just took it down.');
        }
        loadRecommended();
    });
}

let firstAuth = true;
onAuthChange(() => {
    // Reload after login/logout: the phone number is only sent to logged-in students
    if (!firstAuth && item) loadItem();
    firstAuth = false;
});

initCommon().then(() => Promise.all([loadItem(), loadRecommended()]));
