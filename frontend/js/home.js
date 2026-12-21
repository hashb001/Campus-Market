import {
    api, jsonBody, state, initCommon, onAuthChange, socket, escapeHtml, imageUrl, formatPrice, timeAgo,
    debounce, showToast, openListingForm, setSold, deleteListing, canModify, isMine, placeholderMedia, photoMedia, guardImages
} from './common.js';

const filters = { type: 'All', category: 'All', search: '', mine: false };
let cache = new Map();

const grid = document.getElementById('product-grid');
const countEl = document.getElementById('items-count');
const mineToggle = document.getElementById('mine-toggle');

// ======================
//   CARDS
// ======================

function ownerControls(item) {
    if (!canModify(item)) return '';
    const done = item.listingType === 'Sell' ? 'sold' : 'traded';
    return `
        <div class="flex flex-wrap gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <button type="button" data-action="edit" data-id="${escapeHtml(item._id)}" class="btn-secondary btn-sm flex-1"><span class="icon text-title-md" aria-hidden="true">edit</span>Edit</button>
            <button type="button" data-action="sold" data-id="${escapeHtml(item._id)}" class="btn-secondary btn-sm flex-1">
                <span class="icon text-title-md" aria-hidden="true">${item.sold ? 'undo' : 'task_alt'}</span>${item.sold ? 'Mark available' : `Mark ${done}`}</button>
            <button type="button" data-action="delete" data-id="${escapeHtml(item._id)}" class="btn-secondary btn-sm text-error" aria-label="Remove listing"><span class="icon text-title-md" aria-hidden="true">delete</span></button>
        </div>`;
}

function renderCard(item) {
    const isSell = item.listingType === 'Sell';
    const href = `product.html?id=${encodeURIComponent(item._id)}`;
    const img = imageUrl(item.image);
    const media = img
        ? photoMedia(img, item.productName, { category: item.category, hover: true })
        : placeholderMedia(item.productName, item.category);
    const done = isSell ? 'Sold' : 'Traded';

    return `
    <article class="group h-full rounded-lg bg-surface-lowest border border-outline-variant hover:border-outline p-gutter-md flex flex-col gap-gutter-md transition-colors duration-state-change ${item.sold ? 'opacity-75' : ''}">
        <a href="${href}" class="relative h-56 rounded-md bg-surface flex items-center justify-center overflow-hidden" tabindex="-1" aria-hidden="true">
            ${media}
            ${item.sold ? `<span class="absolute top-3 left-3 chip bg-primary-container text-on-primary-container"><span class="icon text-body-sm">task_alt</span>${done}</span>` : ''}
            <span class="absolute top-3 right-3 chip bg-surface-lowest/90 text-on-surface-variant border border-outline-variant">${escapeHtml(timeAgo(item.createdAt))}</span>
        </a>

        <div class="px-gutter-xs flex-1 flex flex-col justify-between gap-gutter-md">
            <div class="flex flex-col gap-gutter-sm">
                <div class="flex items-center justify-between gap-gutter-sm">
                    <span class="chip-outline">${escapeHtml(item.category)}</span>
                    <span class="${isSell ? 'chip-sell' : 'chip-exchange'}">
                        <span class="icon text-body-sm" aria-hidden="true">${isSell ? 'sell' : 'swap_horiz'}</span>${isSell ? 'Sell' : 'Exchange'}
                    </span>
                </div>
                <a href="${href}" class="hover:underline">
                    <h3 class="font-headline text-title-lg text-on-surface line-clamp-2">${escapeHtml(item.productName)}</h3>
                </a>
                <div class="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span class="inline-flex items-center gap-1.5 font-label text-label-md text-on-surface">
                        <span class="icon text-title-md text-on-surface-variant" aria-hidden="true">account_circle</span>
                        ${escapeHtml(item.sellerName)}${isMine(item) ? ' <span class="chip-outline">You</span>' : ''}
                    </span>
                    ${item.location ? `<span class="inline-flex items-center gap-1 font-body text-body-sm text-on-surface-variant"><span class="icon text-body-lg" aria-hidden="true">location_on</span>${escapeHtml(item.location)}</span>` : ''}
                </div>
            </div>

            <div class="pt-gutter-xs flex items-center justify-between gap-gutter-md">
                ${isSell && item.price != null
                    ? `<span class="font-mono text-title-lg tabular-nums text-on-surface">${formatPrice(item.price)}</span>`
                    : '<span class="font-mono text-mono-sm text-on-surface-variant">Open to swap</span>'}
                <a href="${href}" class="inline-flex items-center gap-gutter-sm pl-gutter-md pr-1.5 py-1.5 rounded-full bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary transition-colors duration-state-change">
                    <span class="font-label text-label-md">${isSell ? 'Buy Now' : 'Swap Now'}</span>
                    <span class="w-7 h-7 rounded-full bg-surface-lowest text-on-surface flex items-center justify-center">
                        <span class="icon text-title-md" aria-hidden="true">north_east</span>
                    </span>
                </a>
            </div>
            ${ownerControls(item)}
        </div>
    </article>`;
}

function emptyState(title, text, withAction) {
    return `
    <div class="col-span-full card p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
        <span class="icon text-headline-lg text-on-surface-variant" aria-hidden="true">${withAction ? 'inventory_2' : 'search_off'}</span>
        <p class="font-headline text-title-md text-on-surface">${escapeHtml(title)}</p>
        <p class="font-body text-body-sm text-on-surface-variant">${escapeHtml(text)}</p>
        ${withAction ? '<button type="button" data-empty-list class="btn-primary btn-sm mt-gutter-sm">List an Item</button>' : ''}
    </div>`;
}

// ======================
//   LOADING
// ======================

let requestId = 0;
async function loadListings() {
    const id = ++requestId;
    grid.setAttribute('aria-busy', 'true');
    const params = new URLSearchParams();
    if (filters.type !== 'All') params.set('type', filters.type);
    if (filters.category !== 'All') params.set('category', filters.category);
    if (filters.search) params.set('search', filters.search);
    if (filters.mine && state.user) params.set('mine', '1');

    try {
        const { ok, data } = await api(`/listings?${params}`);
        if (id !== requestId) return; // a newer request superseded this one
        if (!ok) throw new Error(data.error || 'Failed to load');
        const items = Array.isArray(data) ? data : [];
        cache = new Map(items.map(i => [i._id, i]));
        countEl.textContent = `${items.length} ${items.length === 1 ? 'item' : 'items'}`;
        updateTray(items);

        if (!items.length) {
            const filtered = filters.search || filters.type !== 'All' || filters.category !== 'All';
            grid.innerHTML = filters.mine
                ? emptyState('You have no listings yet', 'Post your first item and it will show up here.', true)
                : filtered
                    ? emptyState('No matching campus listings', 'Try clearing your search or switching back to All categories.')
                    : emptyState('No listings yet', 'Be the first to sell or swap something.', true);
        } else {
            grid.innerHTML = items.map(renderCard).join('');
            guardImages(grid);
        }
    } catch (err) {
        if (id !== requestId) return;
        console.error('Failed to load listings:', err);
        countEl.textContent = '';
        grid.innerHTML = emptyState('Could not load listings', 'Please check your connection and refresh.');
    } finally {
        if (id === requestId) grid.setAttribute('aria-busy', 'false');
    }
}

// ======================
//   GRID ACTIONS
// ======================

grid.addEventListener('click', async (e) => {
    if (e.target.closest('[data-empty-list]')) { openListingForm(null, () => loadListings()); return; }
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const item = cache.get(btn.dataset.id);
    if (!item) return;
    if (btn.dataset.action === 'edit') {
        // The marketplace response only has the number if you're logged in, which owners always are
        openListingForm(item, () => loadListings());
    } else if (btn.dataset.action === 'sold') {
        btn.disabled = true;
        if (await setSold(item, !item.sold)) loadListings(); else btn.disabled = false;
    } else if (btn.dataset.action === 'delete') {
        if (await deleteListing(item)) loadListings();
    }
});

// ======================
//   FILTERS & SEARCH
// ======================

document.querySelectorAll('[data-type-filter]').forEach(pill => pill.addEventListener('click', () => {
    filters.type = pill.dataset.typeFilter;
    document.querySelectorAll('[data-type-filter]').forEach(p => p.setAttribute('aria-pressed', String(p === pill)));
    loadListings();
}));

document.getElementById('category-filter').addEventListener('change', (e) => { filters.category = e.target.value; loadListings(); });

mineToggle.addEventListener('click', () => {
    filters.mine = !filters.mine;
    mineToggle.setAttribute('aria-pressed', String(filters.mine));
    document.getElementById('market-heading').textContent = filters.mine ? 'My listings' : 'Marketplace';
    loadListings();
});

const searchInput = document.getElementById('global-search');
const runSearch = debounce(() => { filters.search = searchInput.value.trim(); loadListings(); }, 250);
searchInput.addEventListener('input', runSearch);
document.getElementById('search-form').addEventListener('submit', (e) => {
    e.preventDefault();
    filters.search = searchInput.value.trim();
    loadListings();
    document.getElementById('marketplace').scrollIntoView({ behavior: 'smooth' });
});

// Search coming from the product page header (?q=...)
const initialQuery = new URLSearchParams(location.search).get('q');
if (initialQuery) {
    searchInput.value = initialQuery.slice(0, 100);
    filters.search = searchInput.value.trim();
}

// ======================
//   HERO TRAY
// ======================

// Cards are ordered back to front in the SVG
const trayCards = [...document.querySelectorAll('#tray-svg .tray-card')];
// Phones and tablets have no hover or arrow keys, so the hint says tap instead
const TOUCH = matchMedia('(hover: none)').matches;
const TRAY_ACTION = TOUCH ? 'tap a card to lift it' : 'hover or use arrow keys';
const TRAY_HINT = `Tray of student listings — ${TRAY_ACTION}`;
const slider = document.getElementById('tray-intensity');
const canvas = document.getElementById('tray-canvas');
const trayState = document.getElementById('tray-state-label');
let activeCard = -1;   // -1 = none lifted
let trayStats = { total: 0, sell: 0, exchange: 0, spots: [] };
let activeTab = 'listings';
let trayItems = [];    // newest public listings, from the last unfiltered load
const SVG_NS = 'http://www.w3.org/2000/svg';
const cardListing = new Map();   // card element -> listing shown on it

// Fan the cards out along the tray (toward the back-right) and lift the active one
function layoutTray() {
    const gap = Number(slider.value) / 25;   // 0..4 px extra per card
    const last = trayCards.length - 1;
    trayCards.forEach((el, i) => {
        const fromFront = last - i;
        const lift = i === activeCard ? -26 : 0;
        el.style.setProperty('--tx', `${fromFront * gap}px`);
        el.style.setProperty('--ty', `${-fromFront * gap * 0.6 + lift}px`);
        el.classList.toggle('is-active', i === activeCard);
    });
}

function setActiveCard(i, label) {
    activeCard = i;
    layoutTray();
    trayState.textContent = label || (i < 0 ? 'rest' : `card ${trayCards.length - i} / ${trayCards.length}`);
    showCardInfo();
}

const productHref = (item) => `product.html?id=${encodeURIComponent(item._id)}`;
const activeListing = () => (activeCard < 0 ? null : cardListing.get(trayCards[activeCard]) || null);

// Listings the tray shows for the selected tab, newest first
function trayPool() {
    if (activeTab === 'sell') return trayItems.filter(i => i.listingType === 'Sell');
    if (activeTab === 'exchange') return trayItems.filter(i => i.listingType === 'Exchange');
    if (activeTab === 'spots') return trayItems.filter(i => i.location);
    return trayItems;
}

function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    return el;
}

const shorten = (text, n) => (text.length > n ? `${text.slice(0, n - 1).trimEnd()}…` : text);

// Put a real listing on each card: the newest on the front card, older ones behind it.
// Cards get the listing's title, price and a photo thumbnail; extra cards stay blank.
function bindTrayCards() {
    const pool = trayPool();
    const last = trayCards.length - 1;
    cardListing.clear();
    trayCards.forEach((card, i) => {
        const face = card.querySelector('g[transform]');
        face.querySelectorAll('.tray-live').forEach(n => n.remove());
        const item = pool[last - i];
        card.classList.toggle('is-linked', Boolean(item));
        if (!item) return;
        cardListing.set(card, item);
        const img = imageUrl(item.image);
        if (img) {
            face.append(svgEl('rect', { class: 'tray-live tray-thumb-frame', x: 10, y: 34, width: 100, height: 60, rx: 4 }));
            face.append(svgEl('image', {
                class: 'tray-live', href: img, x: 10, y: 34, width: 100, height: 60,
                preserveAspectRatio: 'xMidYMid meet'
            }));
        }
        const title = svgEl('text', { class: 'tray-live tray-card-title', x: 12, y: 29 });
        title.textContent = shorten(item.productName, 18);
        const price = svgEl('text', { class: 'tray-live tray-card-price', x: 12, y: img ? 108 : 46 });
        price.textContent = item.listingType === 'Sell' && item.price != null ? formatPrice(item.price) : 'Open to swap';
        face.append(title, price);
    });
    const n = cardListing.size;
    canvas.setAttribute('aria-label', n
        ? `Tray of the ${n} newest listings. ${TOUCH ? 'Tap a card to see it, tap again to open it.' : 'Hover or use the arrow keys to flip through them, Enter or click to open one.'}`
        : 'Tray of listing cards (no listings yet).');
}

// The footer under the tray describes the lifted card, or the tab when nothing is lifted
function showCardInfo() {
    const item = activeListing();
    const cta = document.getElementById('tray-cta');
    if (!item) {
        renderTray();
        cta.textContent = 'Browse Products';
        cta.setAttribute('href', '#marketplace');
        cta.classList.add('hidden', 'sm:inline-flex');
        return;
    }
    const price = item.listingType === 'Sell' && item.price != null ? formatPrice(item.price) : 'Open to swap';
    document.getElementById('tray-title').textContent = item.productName;
    document.getElementById('tray-subtitle').textContent = [price, item.category, item.location].filter(Boolean).join(' · ')
        + (TOUCH ? ' — tap again to open' : '');
    cta.textContent = 'View listing';
    cta.setAttribute('href', productHref(item));
    cta.classList.remove('hidden');
}

function trayCopy(tab) {
    const s = trayStats;
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    return {
        listings: ['Verified Peer Trading', s.total ? `${plural(s.total, 'live listing')} from verified students — ${TRAY_ACTION}` : TRAY_HINT, 'All'],
        sell: ['Textbooks, Calculators & Kits', `${plural(s.sell, 'item')} for sale, priced in taka`, 'Sell'],
        exchange: ['Swap Instead of Spend', `${plural(s.exchange, 'item')} open to exchange`, 'Exchange'],
        spots: ['Meet on Campus', s.spots.length ? `Popular spots: ${s.spots.slice(0, 3).join(', ')}` : 'SAC Lobby, NSU Plaza, Library Entrance', 'All'],
    }[tab];
}

function renderTray() {
    const [title, subtitle] = trayCopy(activeTab);
    document.getElementById('tray-title').textContent = title;
    document.getElementById('tray-subtitle').textContent = subtitle;
}

function updateTray(items) {
    // Only count the public marketplace view
    if (filters.mine || filters.search || filters.type !== 'All' || filters.category !== 'All') return;
    const counts = new Map();
    items.forEach(i => { if (i.location) counts.set(i.location, (counts.get(i.location) || 0) + 1); });
    trayStats = {
        total: items.length,
        sell: items.filter(i => i.listingType === 'Sell').length,
        exchange: items.filter(i => i.listingType === 'Exchange').length,
        spots: [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k),
    };
    trayItems = items;
    bindTrayCards();
    setActiveCard(-1);
}

slider.addEventListener('input', () => {
    const v = Number(slider.value);
    layoutTray();
    if (activeCard < 0) trayState.textContent = v > 60 ? 'expanded' : v > 20 ? 'rest' : 'compact';
});

const openCard = (i) => {
    const item = cardListing.get(trayCards[i]);
    if (item) location.href = productHref(item);
};
trayCards.forEach((el, i) => {
    el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') setActiveCard(i, 'hover'); });
    el.addEventListener('pointerup', (e) => {
        if (e.pointerType === 'mouse') { if (e.button === 0) openCard(i); return; }
        // Touch: first tap lifts the card and shows its details, a second tap opens the listing
        if (activeCard === i && cardListing.has(el)) openCard(i);
        else setActiveCard(i);
    });
});
canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') setActiveCard(-1); });
canvas.addEventListener('keydown', (e) => {
    const last = trayCards.length - 1;
    // Right/Down move toward the back of the tray, Left/Up toward the front
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') setActiveCard(activeCard < 0 ? last : Math.max(0, activeCard - 1));
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') setActiveCard(activeCard < 0 ? last : Math.min(last, activeCard + 1));
    else if (e.key === 'Escape') setActiveCard(-1);
    else if (e.key === 'Enter' && activeCard >= 0) openCard(activeCard);
    else return;
    e.preventDefault();
});
canvas.addEventListener('blur', () => setActiveCard(-1));

const tabs = [...document.querySelectorAll('[data-tray-tab]')];
tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
        activeTab = tab.dataset.trayTab;
        tabs.forEach(t => { t.setAttribute('aria-selected', String(t === tab)); t.tabIndex = t === tab ? 0 : -1; });
        bindTrayCards();
        setActiveCard(-1, { listings: 'rest', sell: 'ready', exchange: 'active', spots: 'synced' }[activeTab]);
    });
    tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
        next.focus();
        next.click();
    });
    tab.tabIndex = i === 0 ? 0 : -1;
});

// "Browse Products" jumps to the marketplace with the tab's filter applied
document.getElementById('tray-cta').addEventListener('click', () => {
    if (activeListing()) return;   // "View listing" just follows its link
    const type = trayCopy(activeTab)[2];
    const pill = document.querySelector(`[data-type-filter="${type}"]`);
    if (pill && filters.type !== type) pill.click();
});
layoutTray();
renderTray();

// ======================
//   CONTACT FORM
// ======================

const contactForm = document.getElementById('contact-form');
contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (id) => document.getElementById(id).value.trim();
    const status = document.getElementById('contact-status');
    const header = [
        `From: ${val('c-first')} ${val('c-last')}`,
        val('c-phone') && `Phone: ${val('c-phone')}`,
        val('c-subject') && `Subject: ${val('c-subject')}`,
    ].filter(Boolean).join('\n');
    const message = `${header}\n\n${val('c-message')}`;

    const btn = contactForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Sending…';
    status.hidden = true;
    try {
        const { ok, data } = await api('/contact', jsonBody({ email: val('c-email'), message }));
        if (!ok) { showToast(data.error || 'Message could not be sent.', 'danger'); return; }
        status.textContent = "Message sent to the Campus Market moderators. We'll reply by email within 24 hours.";
        status.hidden = false;
        contactForm.reset();
        prefillContact();
    } catch {
        showToast('Could not reach the server. Message not sent.', 'danger');
    } finally {
        btn.disabled = false;
        btn.textContent = 'Send Message';
    }
});

function prefillContact() {
    const u = state.user;
    if (!u) return;
    const email = document.getElementById('c-email');
    if (!email.value) email.value = u.email;
    const [first, ...rest] = u.name.split(/\s+/);
    const f = document.getElementById('c-first');
    const l = document.getElementById('c-last');
    if (!f.value) f.value = first || '';
    if (!l.value) l.value = rest.join(' ');
}

// ======================
//   LIVE UPDATES & INIT
// ======================

if (socket) {
    const refresh = debounce(loadListings, 300);
    socket.on('newListing', (listing) => {
        if (!state.user || listing.owner !== state.user.id) showToast(`New listing: "${listing.productName}"`, 'info');
        refresh();
    });
    socket.on('updatedListing', refresh);
    socket.on('deletedListing', refresh);
}

let firstAuth = true;
onAuthChange((user) => {
    mineToggle.hidden = !user;
    if (!user && filters.mine) {
        filters.mine = false;
        mineToggle.setAttribute('aria-pressed', 'false');
        document.getElementById('market-heading').textContent = 'Marketplace';
    }
    prefillContact();
    // Reload so phone numbers and owner controls match the new login state
    if (!firstAuth) loadListings();
    firstAuth = false;
});

initCommon().then(loadListings).then(() => {
    // Links like ./#marketplace arrive before the grid has content, so scroll again once it's there
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView();
});
