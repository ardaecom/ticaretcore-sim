/**
 * TicaretCore OmniSim v2.0 — Arayüz Kontrolcüsü (Masaüstü SaaS + Mobil Uygulama Çerçevesi)
 */

(function () {
  const {
    SECTORS, CARRIERS, SUPPLIERS, WAREHOUSE_TIERS, CARRIER_CONTRACTS, BANK_OFFERS, ACHIEVEMENTS_DEF, HR_ROLES, WORKSHOPS,
    STOREFRONT_THEMES, STOREFRONT_PALETTES, AD_OBJECTIVES, AD_SET_AUDIENCES, AD_FORMATS_V3, AD_CHANNELS, CREATIVE_FORMATS, CREATIVE_HOOKS, AUDIENCES, ORDER_STATUSES,
    formatTRY, formatCompactTRY, getCurrentSeason, getTimeOfDayMultiplier, getBulkDiscountPct,
    calculateUnitEconomics, evaluateCreativePerformance, engine
  } = window.TicaretSim;

  let currentTab = 'dashboard';
  let orderStatusFilter = 'ALL';
  let adViewTab = 'tree';
  let storefrontSubTab = 'preview';
  let notifDropdownOpen = false;
  let salesChartInstance = null;
  let waterfallChartInstance = null;
  let modalState = null;
  let pendingProductImage = '';
  let pendingCreativeImage = '';
  let testCart = []; // { productId, quantity }

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'Ana Panel', shortLabel: 'Özet', icon: 'layout-dashboard', group: 'main' },
    { id: 'stores', label: 'Tüm Mağazalar', shortLabel: 'Mağazalar', icon: 'layout-grid', group: 'main' },
    { id: 'products', label: 'Ürün & Depo', shortLabel: 'Ürünler', icon: 'package', group: 'main' },
    { id: 'orders', label: 'Sipariş & Müşteri', shortLabel: 'Siparişler', icon: 'truck', group: 'main' },
    { id: 'marketing', label: 'Pazarlama', shortLabel: 'Pazarlama', icon: 'megaphone', group: 'main' },
    { id: 'storefront', label: 'Canlı Mağaza & Sepet', shortLabel: 'Vitrin', icon: 'store', group: 'main' },
    { id: 'finance', label: 'Finans & İK', shortLabel: 'Finans', icon: 'bar-chart-3', group: 'main' },
    { id: 'settings', label: 'Ayarlar', shortLabel: 'Menü', icon: 'settings', group: 'bottom' }
  ];

  const MOBILE_BOTTOM_TABS = [
    { id: 'dashboard', label: 'Özet', icon: 'layout-dashboard' },
    { id: 'products', label: 'Ürünler', icon: 'package' },
    { id: 'orders', label: 'Siparişler', icon: 'truck' },
    { id: 'marketing', label: 'Pazarlama', icon: 'megaphone' },
    { id: 'settings', label: 'Menü', icon: 'menu' }
  ];

  const BRAND_LOGO_SVG = `
    <svg viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" class="w-full h-full">
      <rect width="36" height="36" rx="10" fill="url(#tc_grad)"/>
      <path d="M18 7L27.5 12.5V23.5L18 29L8.5 23.5V12.5L18 7Z" stroke="white" stroke-width="2" stroke-linejoin="round"/>
      <path d="M18 13L23 16V21.5L18 24.5L13 21.5V16L18 13Z" fill="#F59E0B"/>
      <circle cx="18" cy="18.5" r="2.2" fill="white"/>
      <defs>
        <linearGradient id="tc_grad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stop-color="#27272A"/>
          <stop offset="1" stop-color="#000000"/>
        </linearGradient>
      </defs>
    </svg>`;

  let lastOrderFlashAt = 0;
  const storeFlashMap = {};
  let isUserScrolling = false;
  let scrollIdleTimer = null;

  const LEGAL_TEXT = 'Yasal Bilgilendirme: Bu platform tamamen eğitim ve simülasyon amaçlı geliştirilmiş açık kaynaklı bir yazılımdır. Gerçek bir ticari faaliyeti, para akışı veya gerçek ürün satışı bulunmamaktadır.';

  function compressImageToDataURL(file, maxWidth = 420, quality = 0.72) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('Geçersiz görsel'));
        return;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const scale = Math.min(1, maxWidth / img.width);
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = reject;
        img.src = ev.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function formatLiveDateTime() {
    const now = new Date();
    return {
      datePart: now.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', weekday: 'long' }),
      timePart: now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    };
  }

  function escapeHTML(str) {
    return String(str ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatDuration(seconds) {
    if (seconds < 60) return `${seconds} saniye`;
    const mins = Math.floor(seconds / 60);
    if (mins < 60) return `${mins} dakika`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs} saat ${mins % 60} dk`;
    return `${Math.floor(hrs / 24)} gün ${hrs % 24} saat`;
  }

  function showToast(title, message, type = 'order') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const colors = { order: 'border-emerald-500 bg-white', info: 'border-indigo-500 bg-white', warn: 'border-amber-500 bg-white' };
    const iconColor = type === 'order' ? 'text-emerald-600 bg-emerald-50' : type === 'warn' ? 'text-amber-600 bg-amber-50' : 'text-zinc-900 bg-zinc-100';
    const iconName = type === 'order' ? 'shopping-bag' : type === 'warn' ? 'alert-triangle' : 'bell';

    const el = document.createElement('div');
    el.className = `toast-enter pointer-events-auto flex items-start gap-3 p-3.5 rounded-xl border-l-4 shadow-lg border border-slate-200 max-w-sm ${colors[type] || colors.info}`;
    el.innerHTML = `
      <div class="p-2 rounded-lg shrink-0 ${iconColor}"><i data-lucide="${iconName}" class="w-4 h-4"></i></div>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-bold text-slate-900">${escapeHTML(title)}</p>
        <p class="text-xs text-slate-600 mt-0.5 leading-snug">${escapeHTML(message)}</p>
      </div>
      <button type="button" class="text-slate-400 hover:text-slate-600 p-0.5" data-action="dismiss-toast"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>
    `;
    container.appendChild(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
    setTimeout(() => { if (el.parentElement) el.remove(); }, 4800);
  }

  // ==================== DIŞA AKTARMA (SheetJS) ====================
  function downloadWorkbook(filename, sheetName, rows) {
    if (typeof XLSX === 'undefined') {
      showToast('Dışa Aktarma Hatası', 'Tablo dışa aktarma kütüphanesi yüklenemedi.', 'warn');
      return;
    }
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, filename);
    showToast('Dışa Aktarıldı', `${filename} başarıyla indirildi.`, 'info');
  }

  function exportProductsExcel() {
    const store = engine.getActiveStore();
    if (!store) return;
    const rows = store.products.map(p => {
      const econ = calculateUnitEconomics(p, store);
      return {
        'Ürün Adı': p.name, 'Sektör': (SECTORS[p.sector] || {}).name || p.sector,
        'Alış Maliyeti (TL)': Number(p.costPrice.toFixed(2)), 'Satış Fiyatı (TL)': Number(p.salePrice.toFixed(2)),
        'Piyasa Ortalaması (TL)': Number(p.marketAvg.toFixed(2)), 'KDV (%)': p.vatRate,
        'GüvenÖde Komisyon (%)': p.commRate, 'Kargo Maliyeti (TL)': Number(econ.shippingCost.toFixed(2)),
        'Net Kâr (TL)': Number(econ.netProfit.toFixed(2)), 'Kâr Marjı (%)': Number(econ.marginPct.toFixed(1)),
        'Stok Adedi': p.stock, 'Durum': p.active ? 'Aktif' : 'Pasif'
      };
    });
    if (rows.length === 0) rows.push({ 'Bilgi': 'Bu mağazada henüz ürün bulunmuyor.' });
    downloadWorkbook(`${store.name.replace(/\s+/g, '_')}_Urunler.xlsx`, 'Ürünler', rows);
  }

  function exportOrdersExcel() {
    const store = engine.getActiveStore();
    if (!store) return;
    const rows = store.orders.map(o => ({
      'Sipariş No': o.orderNo, 'Müşteri Adı': o.customerName, 'Ürün': o.productName,
      'Adet': o.quantity, 'Tutar (TL)': Number(o.amount.toFixed(2)),
      'Net Kâr (TL)': Number(o.netProfit.toFixed(2)), 'Kargo': o.carrier,
      'Durum': o.status, 'Tarih': new Date(o.createdAt).toLocaleString('tr-TR')
    }));
    if (rows.length === 0) rows.push({ 'Bilgi': 'Henüz sipariş kaydı bulunmuyor.' });
    downloadWorkbook(`${store.name.replace(/\s+/g, '_')}_Siparisler.xlsx`, 'Siparişler', rows);
  }

  function exportFinancialsExcel() {
    const store = engine.getActiveStore();
    if (!store) return;
    const s = store.stats;
    const roas = s.adSpend > 0 ? (s.revenue / s.adSpend) : 0;
    const rows = [
      { 'Kalem': 'Brüt Ciro', 'Tutar (TL)': Number(s.revenue.toFixed(2)), 'Açıklama': `${s.ordersCount} sipariş` },
      { 'Kalem': 'Ürün Maliyeti (COGS)', 'Tutar (TL)': Number((-s.cogs).toFixed(2)), 'Açıklama': 'Birim maliyet toplamı' },
      { 'Kalem': 'KDV Gideri', 'Tutar (TL)': Number((-s.vatTotal).toFixed(2)), 'Açıklama': 'Sektörel KDV' },
      { 'Kalem': 'GüvenÖde Komisyonu', 'Tutar (TL)': Number((-s.commTotal).toFixed(2)), 'Açıklama': '%2-%5 ödeme kesintisi' },
      { 'Kalem': 'Kargo Maliyeti', 'Tutar (TL)': Number((-s.shippingTotal).toFixed(2)), 'Açıklama': 'Anlaşmalı kargo gideri' },
      { 'Kalem': 'Reklam Harcaması', 'Tutar (TL)': Number((-s.adSpend).toFixed(2)), 'Açıklama': `ROAS: ${roas.toFixed(2)}x` },
      { 'Kalem': 'İade & Telafi Kaybı', 'Tutar (TL)': Number((-s.returnLoss).toFixed(2)), 'Açıklama': `${s.returnsCount} iade` },
      { 'Kalem': 'GERÇEK NET KÂR', 'Tutar (TL)': Number(s.netProfit.toFixed(2)), 'Açıklama': 'Tüm giderler düşülmüş net kâr' }
    ];
    downloadWorkbook(`${store.name.replace(/\s+/g, '_')}_Finansal_Rapor.xlsx`, 'Finansal Rapor', rows);
  }

  function exportMarketingExcel() {
    const store = engine.getActiveStore();
    if (!store) return;
    const rows = [];
    (store.campaigns || []).forEach(c => {
      const obj = (AD_OBJECTIVES.find(o => o.id === c.objective) || {}).name || c.objective;
      (c.adSets || []).forEach(aset => {
        const aud = (AD_SET_AUDIENCES.find(a => a.id === aset.audience) || {}).name || aset.audience;
        (aset.ads || []).forEach(ad => {
          const fmt = AD_FORMATS_V3[ad.format] || AD_FORMATS_V3.catalog;
          const imps = Math.floor(ad.impressions || 0);
          const clks = Math.floor(ad.clicks || 0);
          const ctr = imps > 0 ? (clks / imps) * 100 : 0;
          const cpc = clks > 0 ? (ad.spent / clks) : 0;
          const roas = ad.spent > 0 ? ((ad.revenue || 0) / ad.spent) : 0;
          rows.push({
            'Kampanya': c.name,
            'Amaç': obj,
            'Reklam Seti': aset.name,
            'Hedef Kitle': aud,
            'Reklam (A/B)': ad.name,
            'Format': fmt.name,
            'Durum': (c.active && aset.active && ad.active) ? 'Yayında' : (c.pausedReason || 'Duraklatıldı'),
            'Gösterim': imps,
            'Tıklama': clks,
            'CTR (%)': Number(ctr.toFixed(2)),
            'CPC (TL)': Number(cpc.toFixed(2)),
            'Sipariş': ad.ordersCount || 0,
            'Harcanan (TL)': Number((ad.spent || 0).toFixed(2)),
            'Gelir (TL)': Number((ad.revenue || 0).toFixed(2)),
            'ROAS': Number(roas.toFixed(2))
          });
        });
      });
    });
    if (rows.length === 0) rows.push({ 'Bilgi': 'Henüz reklam kampanyası bulunmuyor.' });
    downloadWorkbook(`${store.name.replace(/\s+/g, '_')}_Reklam_Yoneticisi.xlsx`, 'Reklam Yöneticisi', rows);
  }

  // ==================== TÜM MAĞAZALAR CANLI WIDGET EKRANI ====================
  function buildMiniSalesSparkline(history) {
    const pts = (history || []).slice(-7).map(p => Number(p.revenue) || 0);
    while (pts.length < 5) pts.unshift(0);
    const maxVal = Math.max(100, ...pts);
    const w = 140;
    const h = 34;
    const coords = pts.map((v, i) => {
      const x = Math.round((i / (pts.length - 1)) * w);
      const y = Math.round(h - 4 - ((v / maxVal) * (h - 8)));
      return `${x},${y}`;
    });
    const polyPoints = coords.join(' ');
    const areaPoints = `0,${h} ${polyPoints} ${w},${h}`;
    return `
      <svg viewBox="0 0 ${w} ${h}" class="w-full h-9 overflow-visible" preserveAspectRatio="none">
        <polygon points="${areaPoints}" fill="rgba(24,24,27,0.08)" />
        <polyline points="${polyPoints}" fill="none" stroke="#18181B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    `;
  }

  function renderAllStores(isMobile) {
    const stores = engine.state.stores || [];
    if (stores.length === 0) return renderOnboarding(isMobile);

    const activeId = engine.state.activeStoreId;
    const totalAllRev = stores.reduce((s, st) => s + st.stats.revenue, 0);
    const totalAllOrders = stores.reduce((s, st) => s + st.stats.ordersCount, 0);

    return `
      <div class="space-y-4 ${isMobile ? '' : 'max-w-3xl mx-auto'}">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div>
            <h2 class="${isMobile ? 'text-sm' : 'text-lg'} font-extrabold text-slate-900">Mağaza Merkezi (${stores.length} Mağaza)</h2>
            <p class="text-[11px] text-slate-500">Toplam Ciro: <strong class="text-zinc-900 tabular-nums">${formatTRY(totalAllRev)}</strong> • ${totalAllOrders} Sipariş</p>
          </div>
          <button data-action="open-modal" data-modal="newStore" class="h-9 px-3.5 rounded-xl btn-primary-grad text-xs font-semibold inline-flex items-center gap-1.5">
            <i data-lucide="plus" class="w-3.5 h-3.5"></i> Mağaza Aç
          </button>
        </div>

        <!-- Her sırada 2 kare oval köşeli kutucuk -->
        <div class="grid grid-cols-2 ${isMobile ? 'gap-2.5' : 'gap-5'}">
          ${stores.map(st => {
            const sec = SECTORS[st.sector] || SECTORS.elektronik;
            const isSelected = st.id === activeId;
            const flashed = (Date.now() - (storeFlashMap[st.id] || 0)) < 2200;
            const perfPct = st.ratingCount > 0 ? Math.round((st.rating / 5) * 100) : 100;
            const circ = 2 * Math.PI * 12;
            const dashOffset = circ - (perfPct / 100) * circ;
            const lastOrd = st.orders[0];

            return `
              <div data-action="select-store-card" data-id="${st.id}" class="store-widget-card aspect-square ${flashed ? 'shimmer-flash' : ''} ${isMobile ? 'p-3' : 'p-5'} cursor-pointer flex flex-col justify-between ${isSelected ? 'ring-2 ring-zinc-900' : ''}">
                <!-- Üst: Sektör + Ad + Dairesel Halka -->
                <div class="flex items-start justify-between gap-1.5">
                  <div class="min-w-0">
                    <span class="inline-flex px-2 py-0.5 rounded-full text-[9px] font-bold bg-zinc-100 text-zinc-900">${escapeHTML(sec.name)}</span>
                    <h3 class="${isMobile ? 'text-xs' : 'text-base'} font-extrabold text-slate-900 mt-1 truncate">${escapeHTML(st.name)}</h3>
                  </div>
                  <div class="relative w-7 h-7 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center">
                    <svg class="w-full h-full -rotate-90" viewBox="0 0 30 30">
                      <circle cx="15" cy="15" r="12" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="3" />
                      <circle cx="15" cy="15" r="12" fill="none" stroke="#18181B" stroke-width="3" stroke-linecap="round" stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${dashOffset.toFixed(1)}" />
                    </svg>
                    <span class="absolute text-[8px] font-extrabold text-slate-800 tabular-nums">${perfPct}%</span>
                  </div>
                </div>

                <!-- Orta: Satış Rakamı + Mini Satış Grafiği -->
                <div class="space-y-1">
                  <div>
                    <span class="${isMobile ? 'text-sm' : 'text-xl'} font-extrabold text-slate-900 tabular-nums block truncate">${formatCompactTRY(st.stats.revenue)}</span>
                    <span class="text-[10px] font-semibold text-emerald-600 tabular-nums">${st.stats.ordersCount} Satış</span>
                  </div>
                  <div class="pt-1">
                    ${buildMiniSalesSparkline(st.chartHistory)}
                  </div>
                </div>

                <!-- Alt: Son İşlem & Canlı Durum -->
                <div class="flex items-center justify-between gap-1 text-[10px] pt-1.5 border-t border-slate-100">
                  <span class="text-slate-400 truncate">${lastOrd ? escapeHTML(lastOrd.orderNo) : (st.businessModel === 'dropshipping' ? 'Dropship' : 'Stoklu')}</span>
                  <span class="inline-flex items-center gap-1 text-emerald-600 font-semibold shrink-0">
                    <span class="w-1.5 h-1.5 rounded-full bg-green-500 live-dot"></span> Canlı
                  </span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
  }

  // ==================== ONBOARDING ====================
  function renderOnboarding(isMobile) {
    return `
      <div class="${isMobile ? 'p-2' : 'max-w-xl mx-auto py-8'}">
        <div class="bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden">
          <div class="bg-gradient-to-r from-zinc-900 via-neutral-900 to-black px-6 py-6 text-white">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center"><i data-lucide="rocket" class="w-5 h-5"></i></div>
              <div>
                <h2 class="text-lg font-extrabold tracking-tight">İlk Mağazanı Kur</h2>
                <p class="text-xs text-zinc-300">Başlangıç sermayeni seç ve 0 TL ciro ile gerçekçi başla</p>
              </div>
            </div>
          </div>
          <form id="form-new-store" class="p-6 space-y-4">
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1.5">Mağaza Adı</label>
              <input type="text" name="name" required placeholder="Örn: Vadi Teknoloji veya Nova Butik" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1.5">Faaliyet Sektörü</label>
              <select name="sector" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white">
                ${Object.values(SECTORS).map(s => `<option value="${s.id}">${s.name} (KDV %${s.defaultVat} • GüvenÖde %${s.defaultComm})</option>`).join('')}
              </select>
            </div>
            <div>
              <label class="block text-xs font-bold text-slate-700 mb-1.5">Ticaret İş Modeli</label>
              <select name="businessModel" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white font-semibold">
                <option value="stocked">Stoklu Klasik Ticaret (Depo Kirası + Yüksek Kâr Marjı)</option>
                <option value="dropshipping">Dropshipping / Stoksuz Satış (0 TL Ön Stok + Düşük Marj)</option>
              </select>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Anlaşmalı Kargo Firması</label>
                <select name="carrier" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white">
                  ${CARRIERS.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}
                </select>
              </div>
              <div>
                <label class="block text-xs font-bold text-slate-700 mb-1.5">Başlangıç Bakiyesi (TL)</label>
                <select name="initialBalance" class="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white font-semibold">
                  <option value="10000">10.000 TL (Mikro Girişim)</option>
                  <option value="25000" selected>25.000 TL (Standart)</option>
                  <option value="50000">50.000 TL (Orta Ölçek)</option>
                  <option value="100000">100.000 TL (Güçlü Sermaye)</option>
                  <option value="250000">250.000 TL (Büyük Yatırım)</option>
                </select>
              </div>
            </div>
            <button type="submit" class="w-full py-3 px-4 rounded-xl btn-primary-grad text-sm font-bold transition flex items-center justify-center gap-2">
              <i data-lucide="store" class="w-4 h-4"></i> Mağazayı Aç ve Başla
            </button>
          </form>
        </div>
      </div>
    `;
  }

  // ==================== DASHBOARD & PİYASA (4'LÜ BENTO + 8/4 ASİMETRİK) ====================
  function renderDashboard(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const s = store.stats;
    const f = store.funnel || { impressions: 0, clicks: 0, addToCart: 0 };
    const season = getCurrentSeason();
    const roas = s.adSpend > 0 ? (s.revenue / s.adSpend).toFixed(2) : '0.00';
    const pendingCount = store.orders.filter(o => o.status === 'Yeni Sipariş' || o.status === 'Hazırlanıyor').length;
    const { multiplier, hasActiveAds } = engine.computeStoreTrafficMultiplier(store);
    const ctr = f.impressions > 0 ? ((f.clicks / f.impressions) * 100).toFixed(2) : '0.00';
    const totalStock = engine.getTotalStock(store);
    const capPct = Math.min(100, Math.round((totalStock / store.warehouse.capacity) * 100));
    const marginPct = s.revenue > 0 ? ((s.netProfit / s.revenue) * 100).toFixed(1) : '0.0';
    const pendingQuestions = store.experience.questions.filter(q => q.status === 'pending');

    const statusBadge = {
      'Yeni Sipariş': 'bg-sky-50 text-sky-700 border-sky-200',
      'Hazırlanıyor': 'bg-amber-50 text-amber-700 border-amber-200',
      'Kargoya Verildi': 'bg-zinc-100 text-zinc-900 border-zinc-300',
      'Teslim Edildi': 'bg-emerald-50 text-emerald-700 border-emerald-200',
      'İade Talebi': 'bg-rose-50 text-rose-700 border-rose-200',
      'İptal': 'bg-slate-100 text-slate-600 border-slate-200'
    };

    const flashCls = (Date.now() - lastOrderFlashAt < 1800) ? 'shimmer-flash' : '';

    return `
      <div class="space-y-6">
        ${store.market.activeEvent ? `
          <div class="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-xs text-amber-900">
            <i data-lucide="zap" class="w-4 h-4 text-amber-600 shrink-0"></i>
            <div><strong>${escapeHTML(store.market.activeEvent.title)}:</strong> ${escapeHTML(store.market.activeEvent.msg)}</div>
          </div>
        ` : ''}

        ${(store.products.length === 0 || !hasActiveAds) ? `
          <div class="saas-card p-4 flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-zinc-900">
            <div class="text-xs text-slate-600">
              <span class="font-bold text-zinc-900 uppercase text-[10px] tracking-wider block">Kurulum Adımı</span>
              ${store.products.length === 0 ? 'Sipariş akışı için önce ürün ekleyin, ardından reklam kreatifi yayınlayın.' : 'Ürünleriniz hazır! Trafik ve sipariş başlatmak için ilk kampanyanızı oluşturun.'}
            </div>
            <button data-action="open-modal" data-modal="${store.products.length === 0 ? 'product' : 'campaign'}" class="h-10 px-4 rounded-xl btn-primary-grad text-xs font-semibold">
              ${store.products.length === 0 ? '+ Yeni Ürün Ekle' : '+ Reklam Başlat'}
            </button>
          </div>
        ` : ''}

        <!-- 4'lü Bento Grid KPI Kartları -->
        <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6'}">
          <div class="kpi-card ${flashCls} balance-hero-card p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-zinc-300">Kullanılabilir Bakiye</span>
              <div class="p-2 rounded-xl bg-white/10 text-amber-300"><i data-lucide="landmark" class="w-4 h-4"></i></div>
            </div>
            <p class="text-2xl font-extrabold balance-hero-gold tabular-nums tracking-tight">${formatTRY(store.finance.availableBalance)}</p>
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-medium text-zinc-300/90">Servet: <strong class="text-white tabular-nums">${formatCompactTRY(store.finance.personalWealth || 0)}</strong></span>
              <button data-action="open-modal" data-modal="withdraw" class="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-900 text-[10px] font-extrabold hover:bg-amber-300 transition">Para Çek</button>
            </div>
          </div>

          <div class="kpi-card ${flashCls} saas-card p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">Toplam Ciro</span>
              <div class="p-2 rounded-xl bg-zinc-100 text-zinc-900"><i data-lucide="wallet" class="w-4 h-4"></i></div>
            </div>
            <p class="text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">${formatTRY(s.revenue)}</p>
            <span class="text-[11px] font-semibold text-emerald-600">+${s.ordersCount} sipariş • ${season.demandMult}x sezon</span>
          </div>

          <div class="kpi-card ${flashCls} saas-card p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">Gerçek Net Kâr</span>
              <div class="p-2 rounded-xl bg-emerald-50 text-emerald-600"><i data-lucide="trending-up" class="w-4 h-4"></i></div>
            </div>
            <p class="text-2xl font-extrabold ${s.netProfit >= 0 ? 'text-slate-900' : 'text-rose-600'} tabular-nums tracking-tight">${formatTRY(s.netProfit)}</p>
            <span class="text-[11px] font-semibold ${s.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">%${marginPct} net kâr marjı</span>
          </div>

          <div class="kpi-card ${flashCls} saas-card p-5 flex flex-col justify-between gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs font-medium text-slate-500">Aktif Siparişler</span>
              <div class="p-2 rounded-xl bg-amber-50 text-amber-600"><i data-lucide="shopping-bag" class="w-4 h-4"></i></div>
            </div>
            <p class="text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">${pendingCount}</p>
            <span class="text-[11px] font-semibold text-slate-500">ROAS: <strong class="text-zinc-900">${roas}x</strong> • Trafik ${multiplier.toFixed(2)}x</span>
          </div>
        </div>

        <!-- Asimetrik 8/4 Dashboard Düzeni -->
        <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 lg:grid-cols-12 gap-6'}">
          <!-- Sol 8 Birim: Grafik + Son Siparişler -->
          <div class="${isMobile ? '' : 'lg:col-span-8'} space-y-6">
            <div class="saas-card p-5">
              <div class="flex items-center justify-between mb-4">
                <div>
                  <h3 class="text-sm font-semibold text-slate-900">Satış & Nakit Akışı Grafiği</h3>
                  <p class="text-xs text-slate-500 mt-0.5">Gerçek zamanlı ciro ve toplam maliyet hareketleri</p>
                </div>
                <span class="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                  <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 live-dot"></span> 1x Canlı
                </span>
              </div>
              <div class="relative ${isMobile ? 'h-52' : 'h-72'}"><canvas id="salesChart"></canvas></div>
            </div>

            <div class="saas-card overflow-hidden">
              <div class="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 class="text-sm font-semibold text-slate-900">Son Siparişler</h3>
                  <p class="text-xs text-slate-500">En güncel müşteri siparişleri ve kargo durumları</p>
                </div>
                <button data-action="nav" data-tab="orders" class="text-xs font-semibold text-zinc-900 hover:text-zinc-900">Tümünü Gör →</button>
              </div>
              ${store.orders.length === 0 ? `<div class="p-8 text-center text-xs text-slate-400">Henüz sipariş yok.</div>` : `
                <div class="overflow-x-auto">
                  <table class="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr class="text-[11px] font-semibold text-slate-400 uppercase border-b border-slate-100">
                        <th class="py-3 px-5">Sipariş</th>
                        <th class="py-3 px-3">Müşteri</th>
                        ${!isMobile ? '<th class="py-3 px-3">Ürün</th>' : ''}
                        <th class="py-3 px-3 text-right">Tutar</th>
                        <th class="py-3 px-5 text-right">Durum</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                      ${store.orders.slice(0, 6).map(o => `
                        <tr class="hover:bg-slate-50/80 transition-colors">
                          <td class="py-3 px-5 font-semibold text-slate-900">${escapeHTML(o.orderNo)}</td>
                          <td class="py-3 px-3 text-slate-700">${escapeHTML(o.customerName)}</td>
                          ${!isMobile ? `<td class="py-3 px-3 text-slate-500 max-w-[180px] truncate">${escapeHTML(o.productName)}</td>` : ''}
                          <td class="py-3 px-3 text-right font-semibold tabular-nums text-slate-900">${formatTRY(o.amount)}</td>
                          <td class="py-3 px-5 text-right">
                            <span class="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusBadge[o.status] || 'bg-slate-50 text-slate-600 border-slate-200'}">${escapeHTML(o.status)}</span>
                          </td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `}
            </div>
          </div>

          <!-- Sağ 4 Birim: Mağaza Sağlığı, Depo Doluluğu, Canlı Aktivite & Sorular -->
          <div class="${isMobile ? '' : 'lg:col-span-4'} space-y-6">
            <div class="saas-card p-5 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-semibold text-slate-900">Mağaza Sağlığı & Huni</h3>
                <span class="text-xs font-bold text-amber-500">${store.ratingCount > 0 ? `★ ${store.rating.toFixed(1)}` : 'Yeni'}</span>
              </div>
              <div class="grid grid-cols-2 gap-2.5 text-center">
                <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Gösterim</span><strong class="text-sm tabular-nums">${f.impressions.toLocaleString('tr-TR')}</strong></div>
                <div class="p-2.5 rounded-xl bg-slate-50"><span class="text-[10px] text-slate-500 block">Tıklama (%${ctr})</span><strong class="text-sm text-zinc-900 tabular-nums">${f.clicks.toLocaleString('tr-TR')}</strong></div>
              </div>
              <div class="space-y-2 pt-2 border-t border-slate-100">
                <div class="flex items-center justify-between">
                  <span class="text-[11px] font-semibold text-slate-500">Sektör Pazar Payı & Liderlik</span>
                  ${engine.getSectorLeaderboard(store)[0]?.isUser && store.stats.ordersCount > 0 ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">Lider (+%25 Trafik)</span>' : ''}
                </div>
                ${engine.getSectorLeaderboard(store).map(item => `
                  <div class="space-y-1 text-xs ${item.isUser ? 'p-2 rounded-xl bg-zinc-100/70 border border-zinc-300' : ''}">
                    <div class="flex items-center justify-between">
                      <span class="font-semibold ${item.isUser ? 'text-zinc-900' : 'text-slate-700'}">#${item.rank} ${escapeHTML(item.name)}</span>
                      <span class="text-[11px] tabular-nums font-bold">${item.sharePct}% • ★${item.rating}</span>
                    </div>
                    <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                      <div class="h-full ${item.isUser ? 'bg-zinc-900' : 'bg-slate-400'}" style="width:${item.sharePct}%"></div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <div class="saas-card p-5 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-semibold text-slate-900">Depo Doluluk Oranı</h3>
                <span class="text-xs font-bold text-zinc-900 tabular-nums">${totalStock} / ${store.warehouse.capacity}</span>
              </div>
              <div class="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                <div class="h-full ${capPct > 85 ? 'bg-rose-500' : 'bg-zinc-900'} rounded-full transition-all" style="width:${capPct}%"></div>
              </div>
              <div class="flex items-center justify-between text-[11px] text-slate-500">
                <span>Kira: ${formatCompactTRY(store.warehouse.monthlyRent)}/ay</span>
                <button data-action="nav" data-tab="products" class="font-semibold text-zinc-900 hover:underline">Depo & Tedarik →</button>
              </div>
            </div>

            <div class="saas-card p-5 space-y-3">
              <h3 class="text-sm font-semibold text-slate-900">Canlı Müşteri Soruları & Yorumlar</h3>
              ${pendingQuestions.length > 0 ? `
                <div class="space-y-2">
                  ${pendingQuestions.slice(0, 2).map(q => `
                    <div class="p-3 rounded-xl bg-zinc-100/70 border border-zinc-200 text-xs space-y-1.5">
                      <p class="font-semibold text-slate-800">${escapeHTML(q.customerName)}: "${escapeHTML(q.question)}"</p>
                      <button data-action="answer-qa" data-id="${q.id}" class="h-8 px-3 rounded-lg bg-zinc-900 text-white text-[11px] font-semibold">Hızlı Yanıtla</button>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
              <div class="space-y-2 max-h-56 overflow-y-auto">
                ${store.reviews.length === 0 ? `<p class="text-xs text-slate-400 text-center py-4">Henüz müşteri yorumu yok.</p>` :
                  store.reviews.slice(0, 4).map(r => `
                    <div class="p-2.5 rounded-xl bg-slate-50 text-xs space-y-1">
                      <div class="flex justify-between"><span class="font-semibold">${escapeHTML(r.customerName)}</span><span class="text-amber-500 font-bold">${'★'.repeat(r.rating)}</span></div>
                      <p class="text-[11px] text-slate-600">${escapeHTML(r.comment)}</p>
                      ${r.rating <= 3 && !r.compensated ? `<button data-action="compensate-review" data-id="${r.id}" class="text-[10px] font-bold text-zinc-900 hover:underline">Telafi Kuponu Gönder (100 TL)</button>` : ''}
                    </div>
                  `).join('')
                }
              </div>
            </div>
          </div>
        </div>

        <!-- Başarım Rozetleri -->
        <div class="saas-card p-5">
          <h3 class="text-sm font-semibold text-slate-900 mb-3">Başarım Rozetleri (${store.achievements.length}/${ACHIEVEMENTS_DEF.length})</h3>
          <div class="grid ${isMobile ? 'grid-cols-1 gap-2.5' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3'}">
            ${ACHIEVEMENTS_DEF.map(a => {
              const unlocked = store.achievements.includes(a.id);
              let val = 0;
              if (a.metric === 'orders') val = store.stats.ordersCount;
              if (a.metric === 'revenue') val = store.stats.revenue;
              if (a.metric === 'rating') val = store.ratingCount >= 5 ? store.rating : 0;
              if (a.metric === 'streak') val = store.experience.streakNoReturn;
              if (a.metric === 'brand') val = store.experience.brandRegistered ? 1 : 0;
              if (a.metric === 'capacity') val = store.warehouse.capacity;
              const pct = Math.min(100, Math.round((val / a.target) * 100));
              return `
                <div class="p-3 rounded-xl border ${unlocked ? 'bg-zinc-100/60 border-zinc-300' : 'bg-slate-50 border-slate-100 opacity-80'}">
                  <div class="flex items-center gap-1.5 mb-1"><i data-lucide="${a.icon}" class="w-4 h-4 ${unlocked ? 'text-zinc-900' : 'text-slate-400'}"></i><span class="text-[11px] font-bold truncate">${a.name}</span></div>
                  <p class="text-[10px] text-slate-500 mb-2">${a.desc}</p>
                  <div class="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden"><div class="h-full ${unlocked ? 'bg-emerald-500' : 'bg-zinc-900'}" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      </div>
    `;
  }

  // ==================== ÜRÜN, TEDARİKÇİ & DEPO ====================
  function renderProducts(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const totalStock = engine.getTotalStock(store);
    const capPct = Math.min(100, Math.round((totalStock / store.warehouse.capacity) * 100));
    const currentTier = WAREHOUSE_TIERS.find(t => t.id === store.warehouse.tierId) || WAREHOUSE_TIERS[0];
    const nextTier = WAREHOUSE_TIERS.find(t => t.capacity > store.warehouse.capacity);

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Ürün, Tedarik & Depo</h2>
            <p class="text-xs text-slate-500">AnadoluToptan & GlobalTedarik toptan alım, depo kapasitesi ve birim ekonomisi</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button data-action="export-products" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
              <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Dışa Aktar (.xlsx)
            </button>
            <button data-action="open-modal" data-modal="wholesale" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-amber-600 text-white hover:bg-amber-700">
              <i data-lucide="boxes" class="w-3.5 h-3.5"></i> Toptan Alım
            </button>
            <button data-action="open-modal" data-modal="fason" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-violet-600 text-white hover:bg-violet-700">
              <i data-lucide="factory" class="w-3.5 h-3.5"></i> Fason Üretim
            </button>
            <button data-action="open-modal" data-modal="product" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl btn-primary-grad">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i> Yeni Ürün
            </button>
          </div>
        </div>

        <!-- İş Modeli & Depo Kapasite Kartı -->
        ${store.businessModel === 'dropshipping' ? `
          <div class="saas-card p-4 flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-amber-500">
            <div class="text-xs">
              <span class="font-bold text-slate-900">İş Modeli: Dropshipping (Stoksuz Satış)</span>
              <p class="text-slate-500 mt-0.5">0 TL depo kirası ve 0 TL ön stok maliyeti. Kâr marjını artırmak için Stoklu modele geçebilirsiniz.</p>
            </div>
            <button data-action="switch-stocked" class="h-9 px-3.5 rounded-xl btn-primary-grad text-xs font-bold">Stoklu Modele Geç (5.000 TL)</button>
          </div>
        ` : ''}
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
          <div class="flex-1 min-w-[220px] space-y-1.5">
            <div class="flex items-center justify-between text-xs">
              <span class="font-bold text-slate-900">${escapeHTML(currentTier.name)} (${totalStock} / ${store.warehouse.capacity} Adet)</span>
              <span class="text-slate-500">Aylık Kira: <strong class="text-slate-800">${formatCompactTRY(store.warehouse.monthlyRent)}</strong></span>
            </div>
            <div class="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
              <div class="h-full ${capPct > 85 ? 'bg-rose-500' : 'bg-zinc-900'}" style="width:${capPct}%"></div>
            </div>
          </div>
          ${nextTier ? `
            <button data-action="upgrade-warehouse" data-tier="${nextTier.id}" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition">
              ${escapeHTML(nextTier.name)}'na Geç (${nextTier.capacity} Adet • ${formatCompactTRY(nextTier.upgradeCost)})
            </button>
          ` : `<span class="text-xs font-bold text-emerald-600">Maksimum Depo Kapasitesi</span>`}
        </div>

        ${(store.productionQueue && store.productionQueue.length > 0) ? `
          <div class="bg-violet-50 border border-violet-200 rounded-2xl p-4 space-y-2">
            <h4 class="text-xs font-bold text-violet-900">Aktif Fason Üretim Bantları (${store.productionQueue.length})</h4>
            ${store.productionQueue.map(j => {
              const pct = Math.min(100, Math.round(((j.totalSeconds - j.remainingSeconds) / j.totalSeconds) * 100));
              return `
                <div class="bg-white rounded-xl p-2.5 border border-violet-100 text-xs space-y-1">
                  <div class="flex justify-between"><span><strong>${escapeHTML(j.productName)}</strong> (${j.quantity} ad • ${escapeHTML(j.workshopName)})</span><span class="font-bold text-violet-700">${j.remainingSeconds}s</span></div>
                  <div class="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-violet-600" style="width:${pct}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        ` : ''}

        ${store.products.length === 0 ? `
          <div class="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <p class="text-sm font-bold text-slate-800">Henüz ürün eklenmedi</p>
            <button data-action="open-modal" data-modal="product" class="px-4 py-2 rounded-xl bg-zinc-900 text-white text-xs font-bold">İlk Ürünü Ekle</button>
          </div>
        ` : isMobile ? `
          <div class="space-y-2.5">
            ${store.products.map(p => {
              const econ = calculateUnitEconomics(p, store);
              const sec = SECTORS[p.sector] || SECTORS.elektronik;
              return `
                <div class="bg-white rounded-xl border border-slate-200 p-3 shadow-xs">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                      ${p.image ? `<img src="${p.image}" class="w-10 h-10 rounded-lg object-cover border" />` : `<div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400"><i data-lucide="${sec.icon}" class="w-4 h-4"></i></div>`}
                      <div>
                        <span class="text-[10px] font-semibold text-zinc-900">${escapeHTML(sec.name)} ${p.isRefurbished ? '• Yenilenmiş' : ''}</span>
                        <h4 class="text-xs font-bold text-slate-900">${escapeHTML(p.name)}</h4>
                        <button data-action="toggle-autoprice" data-id="${p.id}" class="text-[10px] font-semibold ${p.autoPricing ? 'text-zinc-900' : 'text-slate-400'}">${p.autoPricing ? 'Oto Fiyat: Açık' : 'Oto Fiyat: Kapalı'}</button>
                      </div>
                    </div>
                    <button data-action="toggle-product" data-id="${p.id}" class="px-2 py-0.5 rounded-full text-[10px] font-semibold ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${p.active ? 'Aktif' : 'Pasif'}</button>
                  </div>
                  <div class="grid grid-cols-3 gap-2 mt-2.5 pt-2 border-t border-slate-100 text-[11px]">
                    <div><span class="text-slate-400 block">Satış</span><span class="font-bold tabular-nums">${formatCompactTRY(p.salePrice)}</span></div>
                    <div><span class="text-slate-400 block">Net Kâr</span><span class="font-bold ${econ.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'} tabular-nums">${formatCompactTRY(econ.netProfit)}</span></div>
                    <div class="text-right"><span class="text-slate-400 block">Stok</span><span class="font-bold tabular-nums">${p.stock} ad</span></div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        ` : `
          <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th class="py-3 px-4">Ürün & Sektör</th>
                    <th class="py-3 px-3 text-right">Alış</th>
                    <th class="py-3 px-3 text-right">Satış (Piyasa)</th>
                    <th class="py-3 px-3 text-right">Net Kâr</th>
                    <th class="py-3 px-3 text-center">Stok</th>
                    <th class="py-3 px-3 text-center">Durum</th>
                    <th class="py-3 px-4 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 text-xs">
                  ${store.products.map(p => {
                    const econ = calculateUnitEconomics(p, store);
                    const sec = SECTORS[p.sector] || SECTORS.elektronik;
                    return `
                      <tr class="hover:bg-slate-50/70">
                        <td class="py-3 px-4">
                          <div class="flex items-center gap-3">
                            ${p.image ? `<img src="${p.image}" class="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0" />` : `<div class="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400 shrink-0"><i data-lucide="${sec.icon}" class="w-4 h-4"></i></div>`}
                            <div>
                              <div class="font-semibold text-slate-900">${escapeHTML(p.name)} ${p.isRefurbished ? '<span class="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Yenilenmiş</span>' : ''}</div>
                              <div class="text-[11px] text-slate-500">${escapeHTML(sec.name)} • <button data-action="toggle-autoprice" data-id="${p.id}" class="font-semibold ${p.autoPricing ? 'text-zinc-900' : 'text-slate-400'} hover:underline">${p.autoPricing ? 'Oto Fiyat: Açık' : 'Oto Fiyat: Kapalı'}</button></div>
                            </div>
                          </div>
                        </td>
                        <td class="py-3 px-3 text-right tabular-nums">${formatTRY(p.costPrice)}</td>
                        <td class="py-3 px-3 text-right tabular-nums">
                          <input type="number" value="${p.salePrice}" min="1" data-action="edit-price" data-id="${p.id}" class="w-24 text-right font-bold border border-slate-200 rounded-lg px-2 py-1" />
                          <span class="text-[10px] text-slate-400 block">Ort: ${formatCompactTRY(p.marketAvg)}</span>
                        </td>
                        <td class="py-3 px-3 text-right tabular-nums">
                          <span class="font-bold ${econ.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${formatTRY(econ.netProfit)}</span>
                          <span class="text-[11px] text-slate-500 block">%${econ.marginPct.toFixed(1)}</span>
                        </td>
                        <td class="py-3 px-3 text-center"><span class="px-2 py-0.5 rounded-md font-semibold bg-slate-100">${p.stock}</span></td>
                        <td class="py-3 px-3 text-center"><button data-action="toggle-product" data-id="${p.id}" class="px-2.5 py-1 rounded-full text-[11px] font-semibold ${p.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${p.active ? 'Aktif' : 'Pasif'}</button></td>
                        <td class="py-3 px-4 text-right"><button data-action="delete-product" data-id="${p.id}" class="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50"><i data-lucide="trash-2" class="w-4 h-4"></i></button></td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>
    `;
  }

  // ==================== 3 KATMANLI REKLAM YÖNETİCİSİ & PAZARLAMA ====================
  function renderMarketing(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const { totalDailyBudget, multiplier } = engine.computeStoreTrafficMultiplier(store);
    const rndCost = 12000 * (store.experience.rndLevel + 1);
    const allSets = [];
    const allAds = [];
    (store.campaigns || []).forEach(c => {
      (c.adSets || []).forEach(aset => {
        allSets.push({ camp: c, aset });
        (aset.ads || []).forEach(ad => allAds.push({ camp: c, aset, ad }));
      });
    });

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Reklam Yöneticisi & Büyüme</h2>
            <p class="text-xs text-slate-500">3 katmanlı Kampanya → Reklam Seti → A/B Test Reklam hiyerarşisi</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button data-action="export-marketing" class="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
              <i data-lucide="file-spreadsheet" class="w-4 h-4"></i> Dışa Aktar (.xlsx)
            </button>
            <button data-action="open-modal" data-modal="campaign" class="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-semibold rounded-xl btn-primary-grad">
              <i data-lucide="plus" class="w-4 h-4"></i> Yeni Kampanya
            </button>
          </div>
        </div>

        <!-- 3 Katmanlı Reklam Yöneticisi (Ağaç & Sekme Görünümü) -->
        <div class="saas-card overflow-hidden">
          <div class="px-5 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-1.5 overflow-x-auto">
              ${[
                { id: 'tree', label: 'Ağaç Görünümü' },
                { id: 'campaigns', label: `Kampanyalar (${store.campaigns.length})` },
                { id: 'adsets', label: `Reklam Setleri (${allSets.length})` },
                { id: 'ads', label: `Reklamlar / A/B (${allAds.length})` }
              ].map(t => `
                <button data-action="ad-tab" data-tab="${t.id}" class="h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap transition ${adViewTab === t.id ? 'btn-primary-grad text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}">${t.label}</button>
              `).join('')}
            </div>
            <div class="text-xs text-slate-500">Günlük Limit: <strong class="text-slate-900 tabular-nums">${formatCompactTRY(totalDailyBudget)}</strong> • Trafik: <strong class="text-zinc-900">${multiplier.toFixed(2)}x</strong></div>
          </div>

          <div class="p-5">
            ${store.campaigns.length === 0 ? `
              <div class="py-8 text-center space-y-3">
                <p class="text-sm font-bold text-slate-800">Henüz reklam kampanyası oluşturulmadı</p>
                <p class="text-xs text-slate-500">Kampanya → Reklam Seti → Çoklu Reklam (A/B Testi) oluşturarak trafiği başlatın.</p>
                <button data-action="open-modal" data-modal="campaign" class="h-10 px-4 rounded-xl btn-primary-grad text-xs font-semibold">+ İlk Kampanyayı Oluştur</button>
              </div>
            ` : adViewTab === 'tree' ? `
              <div class="space-y-3">
                ${store.campaigns.map(c => {
                  const objName = (AD_OBJECTIVES.find(o => o.id === c.objective) || {}).name || 'Satış';
                  return `
                    <div class="rounded-2xl border border-slate-200 overflow-hidden">
                      <!-- 1. Katman: Kampanya -->
                      <div class="p-3.5 bg-slate-50/80 flex flex-wrap items-center justify-between gap-2">
                        <div class="flex items-center gap-2 min-w-0">
                          <button data-action="toggle-expand" data-cid="${c.id}" class="p-1 rounded-lg hover:bg-slate-200/70 text-slate-600">
                            <i data-lucide="${c.expanded ? 'chevron-down' : 'chevron-right'}" class="w-4 h-4"></i>
                          </button>
                          <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-1.5">
                              <span class="px-2 py-0.5 rounded-md bg-zinc-200 text-zinc-900 text-[10px] font-bold">KAMPANYA</span>
                              <span class="text-xs font-bold text-slate-900 truncate">${escapeHTML(c.name)}</span>
                              <span class="text-[10px] text-slate-500">(${objName})</span>
                            </div>
                            ${c.pausedReason ? `<span class="text-[10px] font-bold text-rose-600 block">${escapeHTML(c.pausedReason)}</span>` : ''}
                          </div>
                        </div>
                        <div class="flex items-center gap-2">
                          <span class="text-xs font-semibold text-slate-600 tabular-nums">${formatCompactTRY(c.dailyBudget)}/gün</span>
                          <button data-action="open-adset-modal" data-cid="${c.id}" class="h-8 px-2.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-zinc-900 hover:bg-zinc-100">+ Set Ekle</button>
                          <button data-action="toggle-campaign" data-id="${c.id}" class="h-8 px-2.5 rounded-full text-[11px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}">${c.active ? 'Aktif' : 'Durdu'}</button>
                        </div>
                      </div>

                      ${c.expanded ? `
                        <div class="p-3 space-y-2.5 bg-white">
                          ${(c.adSets || []).map(aset => {
                            const audName = (AD_SET_AUDIENCES.find(a => a.id === aset.audience) || {}).name || aset.audience;
                            return `
                              <div class="rounded-xl border border-slate-200/80 ml-2 sm:ml-5 overflow-hidden">
                                <!-- 2. Katman: Reklam Seti -->
                                <div class="px-3.5 py-2.5 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2">
                                  <div class="flex items-center gap-2 min-w-0">
                                    <button data-action="toggle-expand" data-cid="${c.id}" data-sid="${aset.id}" class="p-1 rounded hover:bg-slate-200 text-slate-500">
                                      <i data-lucide="${aset.expanded ? 'chevron-down' : 'chevron-right'}" class="w-3.5 h-3.5"></i>
                                    </button>
                                    <div>
                                      <span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">SET</span>
                                      <span class="text-xs font-semibold text-slate-800 ml-1">${escapeHTML(aset.name)}</span>
                                      <span class="text-[10px] text-slate-500 block sm:inline sm:ml-1.5">${escapeHTML(audName)} • Limit: ${formatCompactTRY(aset.dailyLimit)}</span>
                                    </div>
                                  </div>
                                  <div class="flex items-center gap-2">
                                    <button data-action="open-ad-modal" data-cid="${c.id}" data-sid="${aset.id}" class="h-7 px-2.5 rounded-lg bg-zinc-100 text-zinc-900 text-[11px] font-bold hover:bg-zinc-200">+ Reklam (A/B)</button>
                                    <button data-action="toggle-adset" data-cid="${c.id}" data-sid="${aset.id}" class="h-7 px-2.5 rounded-full text-[10px] font-bold ${aset.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}">${aset.active ? 'Aktif' : 'Pasif'}</button>
                                  </div>
                                </div>

                                <!-- 3. Katman: Reklamlar (A/B Testi) -->
                                ${aset.expanded ? `
                                  <div class="divide-y divide-slate-100">
                                    ${(aset.ads || []).length === 0 ? `<p class="p-3 text-[11px] text-slate-400 text-center">Bu sette henüz reklam yok. A/B testi için "+ Reklam (A/B)" ekleyin.</p>` :
                                      aset.ads.map(ad => {
                                        const fmt = AD_FORMATS_V3[ad.format] || AD_FORMATS_V3.catalog;
                                        const imps = Math.floor(ad.impressions || 0);
                                        const clks = Math.floor(ad.clicks || 0);
                                        const ctr = imps > 0 ? ((clks / imps) * 100).toFixed(2) : '0.00';
                                        const cpc = clks > 0 ? (ad.spent / clks).toFixed(2) : '0.00';
                                        const roas = ad.spent > 0 ? ((ad.revenue || 0) / ad.spent).toFixed(2) : '0.00';
                                        const isProfitable = Number(roas) >= 2.0;
                                        return `
                                          <div class="p-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/60 text-xs">
                                            <div class="flex items-center gap-2.5 min-w-0">
                                              ${ad.image ? `<img src="${ad.image}" class="w-9 h-9 rounded-lg object-cover border shrink-0" />` : `<div class="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400 shrink-0"><i data-lucide="sparkles" class="w-4 h-4"></i></div>`}
                                              <div class="min-w-0">
                                                <div class="flex items-center gap-1.5">
                                                  <span class="font-bold text-slate-900 truncate">${escapeHTML(ad.name)}</span>
                                                  ${ad.learningSecondsLeft > 0 ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">Öğrenme ${ad.learningSecondsLeft}s</span>` : ''}
                                                </div>
                                                <span class="text-[10px] text-slate-500 block truncate">${escapeHTML(fmt.name)}</span>
                                              </div>
                                            </div>
                                            <div class="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                                              <div><span class="text-slate-400 block">Gösterim</span><strong>${imps.toLocaleString('tr-TR')}</strong></div>
                                              <div><span class="text-slate-400 block">CTR</span><strong class="text-zinc-900">%${ctr}</strong></div>
                                              <div><span class="text-slate-400 block">CPC</span><strong>${cpc} ₺</strong></div>
                                              <div><span class="text-slate-400 block">Sipariş</span><strong>${ad.ordersCount || 0}</strong></div>
                                              <div><span class="text-slate-400 block">Harcanan</span><strong class="text-amber-600">${formatCompactTRY(ad.spent)}</strong></div>
                                              <div><span class="text-slate-400 block">ROAS</span><strong class="${ad.spent > 10 ? (isProfitable ? 'text-emerald-600' : 'text-rose-600') : 'text-slate-700'}">${roas}x</strong></div>
                                              <button data-action="toggle-ad" data-cid="${c.id}" data-sid="${aset.id}" data-aid="${ad.id}" class="h-7 px-2.5 rounded-full text-[10px] font-bold ${ad.active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${ad.active ? 'Açık' : 'Kapalı'}</button>
                                            </div>
                                          </div>
                                        `;
                                      }).join('')
                                    }
                                  </div>
                                ` : ''}
                              </div>
                            `;
                          }).join('')}
                        </div>
                      ` : ''}
                    </div>
                  `;
                }).join('')}
              </div>
            ` : adViewTab === 'campaigns' ? `
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead><tr class="text-[11px] text-slate-400 uppercase border-b border-slate-100"><th class="py-2.5 px-3">Kampanya</th><th class="py-2.5 px-3">Amaç</th><th class="py-2.5 px-3 text-right">Günlük Bütçe</th><th class="py-2.5 px-3 text-right">Durum</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">
                    ${store.campaigns.map(c => `
                      <tr class="hover:bg-slate-50/70">
                        <td class="py-3 px-3 font-semibold">${escapeHTML(c.name)}</td>
                        <td class="py-3 px-3 text-slate-500">${(AD_OBJECTIVES.find(o => o.id === c.objective) || {}).name || 'Satış'}</td>
                        <td class="py-3 px-3 text-right tabular-nums font-bold">${formatCompactTRY(c.dailyBudget)}</td>
                        <td class="py-3 px-3 text-right"><button data-action="toggle-campaign" data-id="${c.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${c.active ? 'Yayında' : (c.pausedReason || 'Durdu')}</button></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : adViewTab === 'adsets' ? `
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead><tr class="text-[11px] text-slate-400 uppercase border-b border-slate-100"><th class="py-2.5 px-3">Reklam Seti</th><th class="py-2.5 px-3">Kampanya</th><th class="py-2.5 px-3">Hedef Kitle</th><th class="py-2.5 px-3 text-right">Limit</th><th class="py-2.5 px-3 text-right">Durum</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">
                    ${allSets.map(({ camp, aset }) => `
                      <tr class="hover:bg-slate-50/70">
                        <td class="py-3 px-3 font-semibold">${escapeHTML(aset.name)}</td>
                        <td class="py-3 px-3 text-slate-500">${escapeHTML(camp.name)}</td>
                        <td class="py-3 px-3 text-slate-600">${(AD_SET_AUDIENCES.find(a => a.id === aset.audience) || {}).name || aset.audience}</td>
                        <td class="py-3 px-3 text-right tabular-nums font-bold">${formatCompactTRY(aset.dailyLimit)}</td>
                        <td class="py-3 px-3 text-right"><button data-action="toggle-adset" data-cid="${camp.id}" data-sid="${aset.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${aset.active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${aset.active ? 'Aktif' : 'Pasif'}</button></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : `
              <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-xs">
                  <thead><tr class="text-[11px] text-slate-400 uppercase border-b border-slate-100"><th class="py-2.5 px-3">Reklam (A/B)</th><th class="py-2.5 px-3">Format</th><th class="py-2.5 px-3 text-right">Gösterim</th><th class="py-2.5 px-3 text-right">CTR</th><th class="py-2.5 px-3 text-right">CPC</th><th class="py-2.5 px-3 text-right">Sipariş</th><th class="py-2.5 px-3 text-right">ROAS</th><th class="py-2.5 px-3 text-right">Durum</th></tr></thead>
                  <tbody class="divide-y divide-slate-100">
                    ${allAds.map(({ camp, aset, ad }) => {
                      const fmt = AD_FORMATS_V3[ad.format] || AD_FORMATS_V3.catalog;
                      const imps = Math.floor(ad.impressions || 0);
                      const clks = Math.floor(ad.clicks || 0);
                      const ctr = imps > 0 ? ((clks / imps) * 100).toFixed(2) : '0.00';
                      const cpc = clks > 0 ? (ad.spent / clks).toFixed(2) : '0.00';
                      const roas = ad.spent > 0 ? ((ad.revenue || 0) / ad.spent).toFixed(2) : '0.00';
                      return `
                        <tr class="hover:bg-slate-50/70">
                          <td class="py-3 px-3 font-semibold">${escapeHTML(ad.name)}<span class="block text-[10px] text-slate-400">${escapeHTML(aset.name)}</span></td>
                          <td class="py-3 px-3 text-slate-500">${escapeHTML(fmt.name)}</td>
                          <td class="py-3 px-3 text-right tabular-nums">${imps.toLocaleString('tr-TR')}</td>
                          <td class="py-3 px-3 text-right tabular-nums text-zinc-900 font-semibold">%${ctr}</td>
                          <td class="py-3 px-3 text-right tabular-nums">${cpc} ₺</td>
                          <td class="py-3 px-3 text-right tabular-nums font-bold">${ad.ordersCount || 0}</td>
                          <td class="py-3 px-3 text-right tabular-nums font-bold ${Number(roas) >= 2 ? 'text-emerald-600' : 'text-rose-600'}">${roas}x</td>
                          <td class="py-3 px-3 text-right"><button data-action="toggle-ad" data-cid="${camp.id}" data-sid="${aset.id}" data-aid="${ad.id}" class="px-2.5 py-1 rounded-full text-[11px] font-bold ${ad.active ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}">${ad.active ? 'Açık' : 'Kapalı'}</button></td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>

        <!-- Dönüşüm Psikolojisi, Algoritma, CRM & Canlı Yayın -->
        <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 lg:grid-cols-3 gap-6'}">
          <div class="saas-card p-5 space-y-3">
            <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5"><i data-lucide="shopping-cart" class="w-3.5 h-3.5 text-zinc-900"></i> Sepet Büyütme Taktikleri</h3>
            <div>
              <label class="text-[11px] text-slate-500 block mb-1">Ücretsiz Kargo Barajı</label>
              <select data-action="set-freeship" class="w-full h-10 text-xs border border-slate-200 rounded-xl px-3 bg-slate-50 font-semibold">
                <option value="0" ${store.conversion.freeShippingThreshold === 0 ? 'selected' : ''}>Kapalı</option>
                <option value="500" ${store.conversion.freeShippingThreshold === 500 ? 'selected' : ''}>500 TL Üzeri Ücretsiz</option>
                <option value="1000" ${store.conversion.freeShippingThreshold === 1000 ? 'selected' : ''}>1.000 TL Üzeri Ücretsiz</option>
                <option value="1500" ${store.conversion.freeShippingThreshold === 1500 ? 'selected' : ''}>1.500 TL Üzeri Ücretsiz</option>
              </select>
            </div>
            <div class="flex gap-2">
              <button data-action="open-modal" data-modal="bundle" class="flex-1 h-9 px-2.5 rounded-xl bg-zinc-100 text-zinc-900 text-[11px] font-bold">Bundle (${store.conversion.bundles.length})</button>
              <button data-action="start-flash" class="flex-1 h-9 px-2.5 rounded-xl ${store.conversion.flashSaleEndsAt > Date.now() ? 'bg-rose-600 text-white' : 'bg-amber-100 text-amber-900'} text-[11px] font-bold">${store.conversion.flashSaleEndsAt > Date.now() ? 'Flaş Aktif' : '2s Flaş İndirim'}</button>
            </div>
          </div>

          <div class="saas-card p-5 space-y-3">
            <div class="flex items-center justify-between">
              <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5"><i data-lucide="trophy" class="w-3.5 h-3.5 text-amber-500"></i> Algoritma & Vitrin</h3>
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${store.algorithm.cpcBid >= store.algorithm.aiAvgBid ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${store.algorithm.cpcBid >= store.algorithm.aiAvgBid ? 'Vitrin 1. Sıra' : 'Alt Sıra'}</span>
            </div>
            <div class="space-y-1">
              <div class="flex justify-between text-[11px]"><span>CPC Teklifin: <strong>${formatTRY(store.algorithm.cpcBid)}</strong></span><span class="text-slate-500">AI Ort: ${formatTRY(store.algorithm.aiAvgBid)}</span></div>
              <input type="range" min="1.5" max="15" step="0.5" value="${store.algorithm.cpcBid}" data-action="cpc-slider" class="w-full accent-zinc-900" />
            </div>
            <button data-action="upgrade-studio" class="w-full h-9 px-3 rounded-xl bg-slate-900 text-white text-[11px] font-bold">Stüdyo & Video (Svy ${store.algorithm.studioLevel} • ${formatCompactTRY(4000 * (store.algorithm.studioLevel + 1))})</button>
          </div>

          <div class="saas-card p-5 space-y-3">
            <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5"><i data-lucide="radio" class="w-3.5 h-3.5 text-rose-600"></i> CRM & Canlı Yayın</h3>
            <div class="flex items-center justify-between text-[11px]">
              <span>Terk Sepet: <strong>${store.crm.abandonedCarts}</strong></span>
              <button data-action="toggle-recovery" class="px-2.5 py-1 rounded-full font-bold ${store.crm.autoRecovery ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${store.crm.autoRecovery ? 'Oto Kurtarma Açık' : 'Kapalı'}</button>
            </div>
            <div class="flex gap-2">
              <button data-action="crm-blast" class="flex-1 h-9 px-2.5 rounded-xl bg-emerald-50 text-emerald-700 text-[11px] font-bold">SMS/Mail (250 TL)</button>
              ${store.liveShopping.active ? `<span class="flex-1 h-9 flex items-center justify-center rounded-xl bg-rose-600 text-white text-[11px] font-bold">CANLI • ${store.liveShopping.viewers}</span>` : `<button data-action="start-live" class="flex-1 h-9 px-2.5 rounded-xl bg-rose-600 text-white text-[11px] font-bold">Canlı Yayın (1.500 TL)</button>`}
            </div>
          </div>
        </div>

        <!-- Marka Tescili & Ar-Ge -->
        <div class="grid ${isMobile ? 'grid-cols-1 gap-3' : 'grid-cols-2 gap-6'}">
          <div class="saas-card p-5 flex items-center justify-between gap-3">
            <div><h4 class="text-xs font-bold text-slate-900">Marka Tescili</h4><p class="text-[11px] text-slate-500 mt-0.5">Güveni %20 artırır, iadeleri %35 azaltır.</p></div>
            ${store.experience.brandRegistered ? `<span class="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-700 text-xs font-bold">✓ Tescilli</span>` : `<button data-action="register-brand" class="h-10 px-4 rounded-xl btn-primary-grad text-xs font-bold shrink-0">Tescille (15.000 TL)</button>`}
          </div>
          <div class="saas-card p-5 flex items-center justify-between gap-3">
            <div><h4 class="text-xs font-bold text-slate-900">Ürün Ar-Ge (Seviye ${store.experience.rndLevel})</h4><p class="text-[11px] text-slate-500 mt-0.5">Her seviye dönüşümü kalıcı +%8 artırır.</p></div>
            <button data-action="upgrade-rnd" class="h-10 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0">Geliştir (${formatCompactTRY(rndCost)})</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==================== SİPARİŞ, KARGO ANLAŞMALARI & MÜŞTERİ SORULARI ====================
  function renderOrders(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const filtered = orderStatusFilter === 'ALL' ? store.orders : store.orders.filter(o => o.status === orderStatusFilter);
    const nextContract = CARRIER_CONTRACTS.find(c => c.tier === store.carrierContract.tier + 1);
    const pendingQuestions = store.experience.questions.filter(q => q.status === 'pending');

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Sipariş, Kargo & Müşteri Deneyimi</h2>
            <p class="text-xs text-slate-500">Kargo hacim anlaşmaları, canlı müşteri soruları ve iade inceleme</p>
          </div>
          <button data-action="export-orders" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Dışa Aktar (.xlsx)
          </button>
        </div>

        <!-- Kargo Anlaşması Barı -->
        <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div class="text-xs">
            <span class="font-bold text-slate-900">Kargo Anlaşması: ${(CARRIER_CONTRACTS[store.carrierContract.tier] || CARRIER_CONTRACTS[0]).name} (%${store.carrierContract.discountPct} İndirim)</span>
            <p class="text-slate-500 mt-0.5">Kargolanan Toplam Sipariş: <strong>${store.carrierContract.shippedCount}</strong></p>
          </div>
          ${nextContract ? `
            <button data-action="sign-carrier" data-tier="${nextContract.tier}" ${store.carrierContract.shippedCount < nextContract.minShipped ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl text-xs font-bold transition ${store.carrierContract.shippedCount >= nextContract.minShipped ? 'bg-zinc-900 text-white hover:bg-black' : 'bg-slate-100 text-slate-400 cursor-not-allowed'}">
              ${nextContract.name} (%${nextContract.discountPct}) • Hedef: ${nextContract.minShipped} Kargo
            </button>
          ` : `<span class="text-xs font-bold text-emerald-600">En Üst Kargo Anlaşması Aktif</span>`}
        </div>

        <!-- Mikro İhracat -->
        <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div class="text-xs">
            <span class="font-bold text-slate-900">Mikro İhracat (${escapeHTML(store.exportConfig.region)})</span>
            <p class="text-slate-500 mt-0.5">Döviz bazlı yüksek kâr marjlı yurt dışı siparişleri • İhracat Siparişi: <strong>${store.exportConfig.exportOrdersCount}</strong></p>
          </div>
          <button data-action="toggle-export" class="px-3.5 py-2 rounded-xl text-xs font-bold ${store.exportConfig.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-900 text-white'}">
            ${store.exportConfig.enabled ? '✓ Mikro İhracat Aktif' : 'Mikro İhracatı Aç (5.000 TL)'}
          </button>
        </div>

        <!-- Hızlı Satıcı & Unboxing Deneyimi -->
        <div class="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div class="text-xs">
            <span class="font-bold text-slate-900">Hızlı Kargo & Unboxing Deneyimi</span>
            <p class="text-slate-500 mt-0.5">
              ${store.unboxing.fastSellerBadge
                ? '<span class="text-emerald-700 font-bold">✓ Hızlı Satıcı Rozeti Aktif (+%15 Güven)</span>'
                : `Hızlı Onaylanan Sipariş: <strong>${store.unboxing.fastApprovedCount}/5</strong>`}
            </p>
          </div>
          <button data-action="toggle-custom-box" class="px-3.5 py-2 rounded-xl text-xs font-bold ${store.unboxing.customBox ? 'bg-zinc-900 text-white' : 'bg-slate-100 text-slate-700'}">
            ${store.unboxing.customBox ? '✓ Özel Kutu & Teşekkür Kartı Açık (+18 TL)' : 'Özel Kutu & Kartı Aç (+18 TL/sipariş)'}
          </button>
        </div>

        <!-- Canlı Müşteri Soruları -->
        ${pendingQuestions.length > 0 ? `
          <div class="bg-zinc-100/70 border border-zinc-300 rounded-2xl p-4 space-y-2.5">
            <h3 class="text-xs font-bold text-indigo-900">Cevap Bekleyen Müşteri Soruları (${pendingQuestions.length})</h3>
            <div class="space-y-2">
              ${pendingQuestions.map(q => `
                <div class="bg-white rounded-xl p-3 border border-zinc-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <span class="font-bold text-slate-900">${escapeHTML(q.customerName)}:</span>
                    <span class="text-slate-700">"${escapeHTML(q.question)}"</span>
                  </div>
                  <button data-action="answer-qa" data-id="${q.id}" class="px-3 py-1.5 rounded-lg bg-zinc-900 text-white text-[11px] font-bold hover:bg-black">Hızlı Yanıtla (Satış Şansı)</button>
                </div>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button data-action="filter-orders" data-status="ALL" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${orderStatusFilter === 'ALL' ? 'bg-zinc-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}">Tümü (${store.orders.length})</button>
          ${ORDER_STATUSES.map(st => `<button data-action="filter-orders" data-status="${st}" class="px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${orderStatusFilter === st ? 'bg-zinc-900 text-white' : 'bg-white border border-slate-200 text-slate-600'}">${st} (${store.orders.filter(o => o.status === st).length})</button>`).join('')}
        </div>

        ${filtered.length === 0 ? `<div class="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">Sipariş bulunmuyor.</div>` : `
          <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div class="overflow-x-auto">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase">
                    <th class="py-3 px-4">Sipariş</th>
                    <th class="py-3 px-3">Müşteri & Ürün</th>
                    <th class="py-3 px-3 text-right">Tutar</th>
                    <th class="py-3 px-3">Kargo</th>
                    <th class="py-3 px-4">Durum / İade İnceleme</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-slate-100 text-xs">
                  ${filtered.slice(0, 50).map(o => `
                    <tr>
                      <td class="py-3 px-4 font-bold">${escapeHTML(o.orderNo)} ${o.isExport ? '<span class="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-sky-100 text-sky-700">İhracat</span>' : ''} ${o.isDelayed ? '<span class="ml-1 px-1.5 py-0.5 text-[10px] rounded bg-rose-100 text-rose-700">Gecikme</span>' : ''}</td>
                      <td class="py-3 px-3"><span class="font-semibold block">${escapeHTML(o.customerName)}</span><span class="text-[11px] text-slate-500">${escapeHTML(o.productName)} x${o.quantity}</span></td>
                      <td class="py-3 px-3 text-right font-bold tabular-nums">${formatTRY(o.amount)}</td>
                      <td class="py-3 px-3">
                        <select data-action="order-carrier" data-id="${o.id}" class="text-xs border rounded-lg px-2 py-1 bg-white">
                          ${CARRIERS.map(c => `<option value="${c.name}" ${o.carrier === c.name ? 'selected' : ''}>${c.name}</option>`).join('')}
                        </select>
                      </td>
                      <td class="py-3 px-4">
                        ${o.status === 'İade Talebi' ? `
                          <div class="flex items-center gap-1.5">
                            <button data-action="inspect-return" data-id="${o.id}" data-decision="healthy" class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-bold">Sağlam (Stoğa Al)</button>
                            <button data-action="inspect-return" data-id="${o.id}" data-decision="damaged" class="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 text-[11px] font-bold">Hasarlı (Zarar)</button>
                            <button data-action="refurbish-return" data-id="${o.id}" class="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 text-[11px] font-bold">Onar (80 TL)</button>
                          </div>
                        ` : `
                          <select data-action="order-status" data-id="${o.id}" class="text-xs font-semibold border rounded-lg px-2 py-1 bg-slate-50">
                            ${ORDER_STATUSES.map(st => `<option value="${st}" ${o.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                          </select>
                        `}
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `}
      </div>
    `;
  }

  // ==================== CANLI MAĞAZA VİTRİNİ & TASARIM STÜDYOSU ====================
  function renderStorefront(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const activeProducts = store.products.filter(p => p.active);
    const d = store.storefrontDesign || { themeId: 'standard', unlockedThemes: ['standard'], paletteId: 'petrol', bannerText: 'Yeni Sezon Seçkisi', badges: {}, speedOptimized: false };
    const designEval = engine.calculateDesignScore(store);
    const pal = STOREFRONT_PALETTES.find(p => p.id === d.paletteId) || STOREFRONT_PALETTES[0];
    const cartTotal = testCart.reduce((sum, item) => {
      const p = store.products.find(x => x.id === item.productId);
      return sum + (p ? p.salePrice * item.quantity : 0);
    }, 0);

    return `
      <div class="space-y-6">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Canlı Mağaza Vitrini & Tasarım Stüdyosu</h2>
            <p class="text-xs text-slate-500">Vitrin Puanı: <strong class="text-zinc-900">${designEval.score}/100</strong> ${designEval.sectorMatch ? '• <span class="text-emerald-600 font-bold">Sektör Estetik Uyumu (+%10)</span>' : ''}</p>
          </div>
          <div class="flex items-center gap-2">
            <button data-action="sf-tab" data-tab="preview" class="h-9 px-3.5 rounded-xl text-xs font-semibold ${storefrontSubTab === 'preview' ? 'btn-primary-grad text-white' : 'bg-slate-100 text-slate-700'}">Canlı Vitrin & Sepet</button>
            <button data-action="sf-tab" data-tab="builder" class="h-9 px-3.5 rounded-xl text-xs font-semibold ${storefrontSubTab === 'builder' ? 'btn-primary-grad text-white' : 'bg-slate-100 text-slate-700'}">Mağazayı Tasarla</button>
          </div>
        </div>

        ${storefrontSubTab === 'builder' ? `
          <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 lg:grid-cols-12 gap-6'}">
            <!-- Sol: Tasarım Kontrolleri (7 birim) -->
            <div class="${isMobile ? '' : 'lg:col-span-7'} space-y-5">
              <div class="saas-card p-5 space-y-3">
                <h3 class="text-sm font-bold text-slate-900">1. Vitrin Teması / Düzeni</h3>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  ${STOREFRONT_THEMES.map(t => {
                    const unlocked = d.unlockedThemes.includes(t.id);
                    const active = d.themeId === t.id;
                    const match = t.bestSectors.includes(store.sector);
                    return `
                      <div class="p-3.5 rounded-xl border ${active ? 'border-teal-600 bg-zinc-100/50' : 'border-slate-200 bg-white'} flex flex-col justify-between gap-2">
                        <div>
                          <div class="flex items-center justify-between gap-1">
                            <span class="text-xs font-bold text-slate-900">${t.name}</span>
                            ${match ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-bold">Sektör Uyumu</span>' : ''}
                          </div>
                          <p class="text-[11px] text-slate-500 mt-0.5">${t.desc}</p>
                        </div>
                        <button data-action="select-sf-theme" data-id="${t.id}" class="h-8 px-3 rounded-lg text-[11px] font-bold ${active ? 'bg-zinc-900 text-white' : unlocked ? 'bg-slate-100 text-slate-800' : 'bg-amber-100 text-amber-900'}">
                          ${active ? '✓ Aktif Tema' : unlocked ? 'Seç' : `Satın Al (${formatCompactTRY(t.cost)})`}
                        </button>
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>

              <div class="saas-card p-5 space-y-3">
                <h3 class="text-sm font-bold text-slate-900">2. Marka Renk Paleti & Hero Banner</h3>
                <div class="flex flex-wrap gap-2">
                  ${STOREFRONT_PALETTES.map(p => `
                    <button data-action="select-sf-palette" data-id="${p.id}" class="h-9 px-3 rounded-xl text-xs font-semibold border flex items-center gap-2 ${d.paletteId === p.id ? 'border-slate-900 bg-slate-100' : 'border-slate-200 bg-white'}">
                      <span class="w-3.5 h-3.5 rounded-full" style="background:${p.accent}"></span>${p.name}
                    </button>
                  `).join('')}
                </div>
                <div>
                  <label class="text-[11px] font-semibold text-slate-600 block mb-1">Kampanya Afişi (Hero Banner) Metni</label>
                  <input type="text" id="sf-banner-input" value="${escapeHTML(d.bannerText)}" class="w-full h-10 px-3 text-xs border border-slate-200 rounded-xl" />
                </div>
              </div>

              <div class="saas-card p-5 space-y-3">
                <h3 class="text-sm font-bold text-slate-900">3. Güven Rozetleri & Hız Optimizasyonu</h3>
                <div class="space-y-2 text-xs">
                  <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                    <span>Müşteri Yorumları Vitrini (+10 Puan)</span>
                    ${d.badges?.reviewsShowcase ? '<span class="text-emerald-600 font-bold">✓ Aktif</span>' : '<button data-action="buy-sf-addon" data-key="reviewsShowcase" data-cost="1500" class="px-3 py-1 rounded-lg bg-zinc-900 text-white font-bold">Ekle (1.500 TL)</button>'}
                  </div>
                  <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                    <span>Canlı Satış Bildirim Balonu (+10 Puan)</span>
                    ${d.badges?.liveSaleBubble ? '<span class="text-emerald-600 font-bold">✓ Aktif</span>' : '<button data-action="buy-sf-addon" data-key="liveSaleBubble" data-cost="2000" class="px-3 py-1 rounded-lg bg-zinc-900 text-white font-bold">Ekle (2.000 TL)</button>'}
                  </div>
                  <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                    <span>Güvenli Ödeme & Hızlı Teslimat Şeridi (+8 Puan)</span>
                    ${d.badges?.trustStrip ? '<span class="text-emerald-600 font-bold">✓ Aktif</span>' : '<button data-action="buy-sf-addon" data-key="trustStrip" data-cost="1200" class="px-3 py-1 rounded-lg bg-zinc-900 text-white font-bold">Ekle (1.200 TL)</button>'}
                  </div>
                  <div class="flex items-center justify-between p-2.5 rounded-xl bg-slate-50">
                    <span>Mobil Uyumluluk & Hız Optimizasyonu (+12 Puan)</span>
                    ${d.speedOptimized ? '<span class="text-emerald-600 font-bold">✓ Optimize</span>' : '<button data-action="buy-sf-addon" data-key="speedOptimized" data-cost="3000" class="px-3 py-1 rounded-lg bg-slate-900 text-white font-bold">Optimize Et (3.000 TL)</button>'}
                  </div>
                </div>
              </div>
            </div>

            <!-- Sağ: Canlı Vitrin Önizleme (5 birim) -->
            <div class="${isMobile ? '' : 'lg:col-span-5'}">
              <div class="saas-card overflow-hidden sticky top-20">
                <div class="px-4 py-3 border-b border-slate-100 flex items-center justify-between text-xs">
                  <span class="font-bold text-slate-900">Canlı Vitrin Önizlemesi</span>
                  <span class="px-2.5 py-0.5 rounded-full bg-zinc-100 text-zinc-900 font-bold">Puan: ${designEval.score}/100</span>
                </div>
                <div class="p-4 space-y-3 bg-slate-50">
                  <div class="rounded-xl p-4 text-white" style="background:${pal.grad}">
                    <span class="text-[10px] uppercase tracking-wider opacity-80">${escapeHTML(store.name)} • ${escapeHTML(designEval.theme.name)}</span>
                    <h4 class="text-sm font-extrabold mt-1">${escapeHTML(d.bannerText)}</h4>
                  </div>
                  ${d.badges?.trustStrip ? '<div class="p-2 rounded-lg bg-white border text-[10px] font-semibold text-center text-emerald-700">✓ GüvenÖde Koruması • Aynı Gün Kargo • 14 Gün İade</div>' : ''}
                  <div class="grid ${d.themeId === 'luxury' ? 'grid-cols-1' : 'grid-cols-2'} gap-2">
                    ${(activeProducts.slice(0, 2).length ? activeProducts.slice(0, 2) : [{ name: 'Örnek Vitrin Ürünü', salePrice: 890 }]).map(p => `
                      <div class="p-2.5 rounded-xl bg-white border border-slate-200 text-xs">
                        <div class="h-14 rounded-lg bg-slate-100 mb-2 flex items-center justify-center text-slate-400">${p.image ? `<img src="${p.image}" class="w-full h-full object-cover rounded-lg"/>` : '<i data-lucide="package" class="w-5 h-5"></i>'}</div>
                        <p class="font-bold text-slate-800 truncate">${escapeHTML(p.name)}</p>
                        <p class="font-extrabold mt-0.5" style="color:${pal.accent}">${formatCompactTRY(p.salePrice)}</p>
                      </div>
                    `).join('')}
                  </div>
                  ${d.badges?.reviewsShowcase ? '<div class="p-2.5 rounded-xl bg-white border text-[11px] text-slate-600"><strong class="text-amber-500">★★★★★</strong> "Harika paketleme ve hızlı teslimat!"</div>' : ''}
                  ${d.badges?.liveSaleBubble ? '<div class="p-2 rounded-lg bg-slate-900 text-white text-[10px] flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-emerald-400"></span> Emre K. az önce bu mağazadan sipariş verdi!</div>' : ''}
                </div>
              </div>
            </div>
          </div>
        ` : `
          <div class="rounded-2xl p-5 text-white shadow-sm" style="background:${pal.grad}">
            <span class="text-[11px] uppercase tracking-wider opacity-85">${escapeHTML(designEval.theme.name)} • Tasarım Puanı ${designEval.score}/100</span>
            <h3 class="text-lg font-extrabold mt-0.5">${escapeHTML(d.bannerText)}</h3>
            ${d.badges?.trustStrip ? '<p class="text-xs mt-1.5 opacity-90">✓ GüvenÖde Korumalı Ödeme • Hızlı Kargo • Koşulsuz İade</p>' : ''}
          </div>

          <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 lg:grid-cols-12 gap-6'}">
            <div class="${isMobile ? '' : 'lg:col-span-8'}">
              ${activeProducts.length === 0 ? `
                <div class="saas-card p-10 text-center space-y-2"><p class="text-sm font-bold text-slate-800">Vitrinde aktif ürün bulunmuyor</p></div>
              ` : `
                <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 sm:grid-cols-2 gap-4'}">
                  ${activeProducts.map(p => {
                    const sec = SECTORS[p.sector] || SECTORS.elektronik;
                    return `
                      <div class="saas-card overflow-hidden flex flex-col justify-between">
                        <div class="h-40 bg-slate-100 flex items-center justify-center overflow-hidden relative">
                          ${p.image ? `<img src="${p.image}" alt="${escapeHTML(p.name)}" class="w-full h-full object-cover" />` : `<i data-lucide="${sec.icon}" class="w-10 h-10 text-slate-300"></i>`}
                          ${p.stock === 0 ? `<span class="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-bold">Tükendi</span>` : `<span class="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-white/90 text-slate-800 text-[10px] font-semibold">Stok: ${p.stock}</span>`}
                        </div>
                        <div class="p-4 space-y-3">
                          <div>
                            <span class="text-[10px] font-semibold uppercase tracking-wider" style="color:${pal.accent}">${escapeHTML(sec.name)}</span>
                            <h4 class="text-sm font-bold text-slate-900 mt-0.5">${escapeHTML(p.name)}</h4>
                          </div>
                          <div class="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <span class="text-base font-extrabold text-slate-900 tabular-nums">${formatTRY(p.salePrice)}</span>
                            <button data-action="cart-add" data-id="${p.id}" ${p.stock === 0 ? 'disabled' : ''} class="h-9 px-3.5 rounded-xl text-xs font-semibold ${p.stock === 0 ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'btn-primary-grad'}">Sepete Ekle</button>
                          </div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>
              `}
            </div>

            <div class="${isMobile ? '' : 'lg:col-span-4'} space-y-6">
              <div class="saas-card p-5 space-y-4">
                <div class="flex items-center justify-between">
                  <h3 class="text-sm font-semibold text-slate-900">Test Sepeti (${testCart.reduce((s, i) => s + i.quantity, 0)})</h3>
                  ${testCart.length > 0 ? `<button data-action="cart-clear" class="text-[11px] font-semibold text-rose-600">Temizle</button>` : ''}
                </div>
                ${testCart.length === 0 ? `<p class="text-xs text-slate-400 py-4 text-center">Test siparişi için ürün ekleyin.</p>` : `
                  <div class="space-y-2 divide-y divide-slate-100">
                    ${testCart.map(item => {
                      const p = store.products.find(x => x.id === item.productId);
                      if (!p) return '';
                      return `<div class="pt-2 flex items-center justify-between text-xs"><div class="min-w-0 pr-2"><p class="font-semibold truncate">${escapeHTML(p.name)}</p><p class="text-[11px] text-slate-500">${item.quantity} ad × ${formatCompactTRY(p.salePrice)}</p></div><button data-action="cart-remove" data-id="${p.id}" class="text-rose-500 p-1"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button></div>`;
                    }).join('')}
                  </div>
                  <div class="pt-3 border-t border-slate-100 space-y-3">
                    <div class="flex justify-between text-sm font-bold"><span>Toplam:</span><span class="tabular-nums">${formatTRY(cartTotal)}</span></div>
                    <button data-action="cart-checkout" class="w-full h-10 rounded-xl btn-primary-grad text-xs font-bold">Test Siparişi Oluştur</button>
                  </div>
                `}
              </div>

              <div class="saas-card p-5 space-y-3">
                <h3 class="text-sm font-semibold text-slate-900">Canlı Müşteri Sepet Akışı</h3>
                <div class="space-y-2 max-h-60 overflow-y-auto">
                  ${(store.storefrontFeed || []).length === 0 ? `<p class="text-xs text-slate-400 py-4 text-center">Müşteri hareketleri burada akacak.</p>` :
                    store.storefrontFeed.map(item => `<div class="p-2.5 rounded-xl bg-slate-50 text-xs flex items-start gap-2"><i data-lucide="shopping-cart" class="w-3.5 h-3.5 text-zinc-900 shrink-0 mt-0.5"></i><span>${escapeHTML(item.text)}</span></div>`).join('')}
                </div>
              </div>
            </div>
          </div>
        `}
      </div>
    `;
  }

  // ==================== FİNANS, VALÖR & NOVABANK KREDİ ====================
  function renderFinance(store, isMobile) {
    if (!store) return renderOnboarding(isMobile);

    const s = store.stats;
    const roas = s.adSpend > 0 ? (s.revenue / s.adSpend) : 0;
    const rows = [
      { label: 'Brüt Ciro', val: s.revenue, positive: true },
      { label: 'Ürün Maliyeti (COGS)', val: -s.cogs },
      { label: 'KDV Gideri', val: -s.vatTotal },
      { label: 'GüvenÖde Komisyonu', val: -s.commTotal },
      { label: 'Kargo Gideri', val: -s.shippingTotal },
      { label: 'Reklam Harcaması', val: -s.adSpend },
      { label: 'İade & Telafi Kaybı', val: -s.returnLoss }
    ];

    return `
      <div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Finans, Valör & NovaBank Kredi</h2>
            <p class="text-xs text-slate-500">Nakit akışı, bekleyen valör havuzu ve ticari kredi yönetimi</p>
          </div>
          <button data-action="export-finance" class="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700">
            <i data-lucide="file-spreadsheet" class="w-3.5 h-3.5"></i> Dışa Aktar (.xlsx)
          </button>
        </div>

        <div class="grid ${isMobile ? 'grid-cols-1 gap-3' : 'grid-cols-2 gap-4'}">
          <div class="saas-card p-5 space-y-3">
            <div class="flex items-center justify-between gap-2">
              <div>
                <span class="text-xs text-slate-500 block">Çekilebilir Mağaza Bakiyesi</span>
                <p class="text-2xl font-extrabold text-emerald-600 tabular-nums">${formatTRY(store.finance.availableBalance)}</p>
              </div>
              <button data-action="open-modal" data-modal="withdraw" class="h-10 px-4 rounded-xl btn-primary-grad text-xs font-bold shrink-0">
                Para Çek (Hesaba Aktar)
              </button>
            </div>
            <div class="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
              <span>Girişimci Kişisel Serveti / Çekilen Kâr:</span>
              <strong class="text-amber-600 tabular-nums">${formatTRY(store.finance.personalWealth || 0)}</strong>
            </div>
          </div>

          <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
            <div class="flex items-center justify-between">
              <span class="text-xs font-bold text-slate-900">NovaBank Ticari Kredi</span>
              <span class="text-[11px] text-slate-500">${store.finance.loans.length} aktif kredi</span>
            </div>
            <div class="flex flex-wrap gap-1.5">
              ${BANK_OFFERS.map(o => `<button data-action="take-loan" data-id="${o.id}" class="px-2.5 py-1.5 rounded-lg bg-zinc-100 text-zinc-900 text-[11px] font-bold hover:bg-indigo-100">${formatCompactTRY(o.amount)} (%${o.interestPct})</button>`).join('')}
            </div>
            ${store.finance.loans.map(l => `
              <div class="flex items-center justify-between p-2 rounded-lg bg-slate-50 text-[11px]">
                <span>Kalan: <strong>${formatCompactTRY(l.remainingTotal)}</strong> (${l.remainingInstallments} taksit)</span>
                <button data-action="pay-loan" data-id="${l.id}" class="px-2 py-1 rounded bg-slate-900 text-white font-bold">Taksit Öde (${formatCompactTRY(l.installmentAmount)})</button>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Şirket Değerlemesi, Yatırım Turu, Exit & Fiziksel Showroom -->
        <div class="grid ${isMobile ? 'grid-cols-1 gap-4' : 'grid-cols-1 lg:grid-cols-2 gap-6'}">
          <div class="saas-card p-5 space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-xs text-slate-500 block">Anlık Şirket Değerlemesi</span>
                <p class="text-2xl font-extrabold text-zinc-900 tabular-nums">${formatTRY(engine.calculateStoreValuation(store))}</p>
              </div>
              <span class="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold">Hisse: %${100 - (store.valuation?.investorEquityPct || 0)}</span>
            </div>
            <p class="text-[11px] text-slate-500">Toplam Exit Serveti: <strong class="text-slate-800 tabular-nums">${formatTRY(engine.state.totalExitedWealth || 0)}</strong></p>
            <div class="flex flex-wrap gap-2 pt-1">
              ${!store.valuation?.investorTaken
                ? `<button data-action="raise-investment" class="h-9 px-3.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100">%15 Hisse Yatırımı Al (+${formatCompactTRY(Math.round(engine.calculateStoreValuation(store) * 0.15))})</button>`
                : `<span class="h-9 px-3 rounded-xl bg-slate-100 text-slate-500 text-xs font-semibold flex items-center">✓ %15 Yatırım Alındı</span>`}
              <button data-action="open-modal" data-modal="exitConfirm" class="h-9 px-3.5 rounded-xl bg-amber-500 text-white text-xs font-bold hover:bg-amber-600">Mağazayı Sat (Exit)</button>
            </div>
          </div>

          <div class="saas-card p-5 flex flex-col justify-between gap-3">
            <div>
              <h4 class="text-sm font-bold text-slate-900">Fiziksel Showroom (Omnichannel)</h4>
              <p class="text-xs text-slate-500 mt-1">35.000 TL kurulum & 12.000 TL/ay kira ile mağaza güvenini ve online dönüşümü +%30 kalıcı artırır.</p>
            </div>
            ${store.showroom?.opened
              ? `<span class="h-10 px-4 rounded-xl bg-emerald-100 text-emerald-800 text-xs font-bold flex items-center justify-center">✓ Fiziksel Showroom Açık (+%30 Dönüşüm)</span>`
              : `<button data-action="open-showroom" class="h-10 px-4 rounded-xl btn-primary-grad text-xs font-bold">Showroom Aç (35.000 TL)</button>`}
          </div>
        </div>

        <!-- Kâr Şelalesi Grafiği (Profit Waterfall) -->
        <div class="saas-card p-5">
          <div class="mb-3">
            <h3 class="text-sm font-semibold text-slate-900">Kâr Şelalesi Dökümü (Brüt Ciro → Net Kâr)</h3>
            <p class="text-xs text-slate-500">Satış gelirinden tüm maliyet ve kesintilerin düşülüşü</p>
          </div>
          <div class="relative h-72"><canvas id="waterfallChart"></canvas></div>
        </div>

        <!-- Vergi & Muhasebe Takvimi -->
        <div class="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div class="text-xs space-y-0.5">
            <span class="font-bold text-slate-900">Vergi & Muhasebe Takvimi (KDV Mahsuplaşması + Gelir Vergisi)</span>
            <p class="text-slate-500">İndirilebilir KDV: <strong>${formatTRY(store.tax.deductibleVat)}</strong> • Ödenecek Net Vergi: <strong class="text-rose-600">${formatTRY(Math.max(0, store.stats.vatTotal - store.tax.deductibleVat - store.tax.paidTotal) + Math.max(0, store.stats.netProfit * 0.15))}</strong></p>
            <p class="text-[11px] text-emerald-700 font-semibold">Zamanında Ödeme Primi: NovaBank Kredilerinde -%${store.tax.loanInterestDiscount} Faiz İndirimi</p>
          </div>
          <button data-action="pay-taxes" class="px-3.5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800">Vergi Dönemini Kapat & Öde</button>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <table class="w-full text-left border-collapse text-xs">
            <thead><tr class="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600 uppercase"><th class="py-3 px-4">Kalem</th><th class="py-3 px-4 text-right">Tutar</th></tr></thead>
            <tbody class="divide-y divide-slate-100">
              ${rows.map(r => `<tr><td class="py-2.5 px-4 font-medium">${r.label}</td><td class="py-2.5 px-4 text-right font-semibold tabular-nums ${r.positive ? 'text-zinc-900' : 'text-rose-600'}">${formatTRY(r.val)}</td></tr>`).join('')}
              <tr class="bg-slate-900 text-white font-bold"><td class="py-3 px-4">GERÇEK NET KÂR (ROAS: ${roas.toFixed(2)}x)</td><td class="py-3 px-4 text-right tabular-nums ${s.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${formatTRY(s.netProfit)}</td></tr>
            </tbody>
          </table>
        </div>

        <!-- Finansal Hareketler (Kasa Defteri) -->
        <div class="saas-card overflow-hidden">
          <div class="px-5 py-3.5 border-b border-slate-100">
            <h3 class="text-sm font-semibold text-slate-900">Finansal Hareketler (Tedarik, Hak Ediş & Para Çekimi)</h3>
          </div>
          ${(store.finance.ledger || []).length === 0 ? `<p class="p-6 text-center text-xs text-slate-400">Henüz finansal hareket kaydı yok.</p>` : `
            <div class="overflow-x-auto max-h-72 overflow-y-auto">
              <table class="w-full text-left border-collapse text-xs">
                <tbody class="divide-y divide-slate-100">
                  ${store.finance.ledger.slice(0, 25).map(l => `
                    <tr class="hover:bg-slate-50/70">
                      <td class="py-2.5 px-5 font-semibold text-slate-800">${escapeHTML(l.title)}<span class="block text-[11px] font-normal text-slate-500">${escapeHTML(l.detail)}</span></td>
                      <td class="py-2.5 px-4 text-right font-bold tabular-nums ${l.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'}">${formatTRY(l.amount)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==================== AYARLAR & JSON YEDEKLEME ====================
  function renderSettings(isMobile) {
    const { settings } = engine.state;
    const notifPerm = ('Notification' in window) ? Notification.permission : 'unsupported';

    return `
      <div class="space-y-4 max-w-2xl">
        ${isMobile && engine.getActiveStore() ? `
          <div class="saas-card p-3.5 space-y-2">
            <span class="text-[11px] font-bold text-slate-500 uppercase">Hızlı Sayfa Geçişi</span>
            <div class="grid grid-cols-2 gap-2">
              <button data-action="nav" data-tab="stores" class="h-9 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">Mağazalar</button>
              <button data-action="nav" data-tab="storefront" class="h-9 rounded-xl bg-zinc-100 text-zinc-900 text-xs font-bold">Canlı Vitrin</button>
              <button data-action="nav" data-tab="finance" class="h-9 rounded-xl bg-amber-50 text-amber-800 text-xs font-bold">Finans & İK</button>
              <button data-action="open-board-report" class="h-9 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold">Karne</button>
            </div>
          </div>
        ` : ''}
        <div>
          <h2 class="${isMobile ? 'text-base' : 'text-xl'} font-extrabold text-slate-900">Ayarlar & Tam Yedekleme</h2>
          <p class="text-xs text-slate-500">Görünüm modu, bildirimler ve tüm simülasyon kaydını JSON olarak yedekleme</p>
        </div>

        <div class="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100 shadow-xs">
          <div class="p-4 flex items-center justify-between gap-4">
            <div><h4 class="text-sm font-bold text-slate-900">Tema: Kırık Beyaz / Derin Slate (Karanlık Mod)</h4><p class="text-xs text-slate-500 mt-0.5">Göz yormayan açık (#F8FAFC) veya koyu (#0F172A) SaaS teması.</p></div>
            <button data-action="toggle-theme" class="px-3.5 py-2 rounded-xl text-xs font-bold ${settings.theme === 'dark' ? 'bg-slate-900 text-emerald-400 border border-slate-700' : 'bg-slate-100 text-slate-800'}">${settings.theme === 'dark' ? 'Derin Slate Aktif' : 'Kırık Beyaz Aktif'}</button>
          </div>
          <div class="p-4 flex items-center justify-between gap-4">
            <div><h4 class="text-sm font-bold text-slate-900">Görünüm Modu: Masaüstü / Mobil Uygulama Görünümü</h4><p class="text-xs text-slate-500 mt-0.5">Merkezi state ile %100 senkronize çalışır.</p></div>
            <button data-action="toggle-viewmode" class="px-3.5 py-2 rounded-xl text-xs font-bold ${settings.viewMode === 'mobile' ? 'bg-zinc-900 text-white' : 'bg-slate-100 text-slate-800'}">${settings.viewMode === 'mobile' ? 'Mobil Aktif' : 'Masaüstü Aktif'}</button>
          </div>
          <div class="p-4 flex items-center justify-between gap-4">
            <div><h4 class="text-sm font-bold text-slate-900">Sipariş Bildirim Sesi</h4><p class="text-xs text-slate-500 mt-0.5">Yeni sipariş geldiğinde bildirim sesi çalar.</p></div>
            <button data-action="toggle-sound" class="px-3.5 py-1.5 rounded-full text-xs font-semibold ${settings.soundEnabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${settings.soundEnabled ? 'Açık' : 'Kapalı'}</button>
          </div>
          <div class="p-4 flex flex-wrap items-center justify-between gap-3">
            <div><h4 class="text-sm font-bold text-slate-900">Kilit Ekranı & Tarayıcı Bildirimleri</h4><p class="text-xs text-slate-500 mt-0.5">İzin durumu: <strong>${notifPerm}</strong></p></div>
            <div class="flex items-center gap-2">
              <button data-action="toggle-browser-notif" class="px-3 py-1.5 rounded-xl text-xs font-semibold ${settings.browserNotifications ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}">${settings.browserNotifications ? 'Etkin' : 'Etkinleştir'}</button>
              <button data-action="test-notification" class="px-3 py-1.5 rounded-xl text-xs font-bold bg-zinc-900 text-white hover:bg-black">İzin İste / Test Bildirimi Gönder</button>
            </div>
          </div>
          <div class="p-4 flex flex-wrap items-center justify-between gap-3">
            <div><h4 class="text-sm font-bold text-slate-900">Tam Yedekleme (JSON)</h4><p class="text-xs text-slate-500 mt-0.5">Tüm mağaza ve ilerleme verilerini dışa veya içe aktarın.</p></div>
            <div class="flex items-center gap-2">
              <button data-action="export-json" class="px-3 py-1.5 rounded-xl bg-zinc-100 text-zinc-900 text-xs font-bold hover:bg-indigo-100">Yedeği İndir (.json)</button>
              <label class="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold hover:bg-slate-200 cursor-pointer">
                Geri Yükle (.json)<input type="file" id="import-json-input" accept=".json,application/json" class="hidden" />
              </label>
            </div>
          </div>
          <div class="p-4 flex items-center justify-between gap-4">
            <div><h4 class="text-sm font-bold text-rose-700">Simülasyonu Sıfırla</h4><p class="text-xs text-slate-500 mt-0.5">Tüm verileri siler ve sıfırdan kurulum ekranına döner.</p></div>
            <button data-action="open-modal" data-modal="resetConfirm" class="px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700">Verileri Sıfırla</button>
          </div>
        </div>

        <div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-2.5">
          <i data-lucide="shield-alert" class="w-4 h-4 text-amber-700 shrink-0 mt-0.5"></i>
          <p class="text-xs text-amber-900 leading-relaxed font-medium">${LEGAL_TEXT}</p>
        </div>
      </div>
    `;
  }

  function renderActiveTabContent(store, isMobile) {
    switch (currentTab) {
      case 'products': return renderProducts(store, isMobile);
      case 'marketing': return renderMarketing(store, isMobile);
      case 'orders': return renderOrders(store, isMobile);
      case 'stores': return renderAllStores(isMobile);
      case 'storefront': return renderStorefront(store, isMobile);
      case 'finance': return renderFinance(store, isMobile);
      case 'settings': return renderSettings(isMobile);
      default: return renderDashboard(store, isMobile);
    }
  }

  // ==================== MODALLAR ====================
  function renderModal() {
    if (!modalState) return '';
    let title = '';
    let body = '';
    const store = engine.getActiveStore();

    if (modalState.type === 'newStore') {
      title = 'Yeni Mağaza Aç';
      body = `
        <form id="form-new-store" class="space-y-3.5">
          <div><label class="block text-xs font-semibold mb-1">Mağaza Adı</label><input type="text" name="name" required placeholder="Örn: Aura Kozmetik" class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
          <div><label class="block text-xs font-semibold mb-1">İş Modeli</label><select name="businessModel" class="w-full px-3 py-2 text-xs border rounded-xl bg-white font-semibold"><option value="stocked">Stoklu Klasik Ticaret</option><option value="dropshipping">Dropshipping (Stoksuz)</option></select></div>
          <div><label class="block text-xs font-semibold mb-1">Sektör</label><select name="sector" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${Object.values(SECTORS).map(s => `<option value="${s.id}">${s.name}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Kargo</label><select name="carrier" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${CARRIERS.map(c => `<option value="${c.id}">${c.name}</option>`).join('')}</select></div>
          <div>
            <label class="block text-xs font-semibold mb-1">Başlangıç Bakiyesi (TL)</label>
            <select name="initialBalance" class="w-full px-3 py-2 text-sm border rounded-lg bg-white font-semibold">
              <option value="10000">10.000 TL (Mikro Girişim)</option>
              <option value="25000" selected>25.000 TL (Standart)</option>
              <option value="50000">50.000 TL (Orta Ölçek)</option>
              <option value="100000">100.000 TL (Güçlü Sermaye)</option>
              <option value="250000">250.000 TL (Büyük Yatırım)</option>
            </select>
          </div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100">İptal</button><button type="submit" class="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 text-white">Oluştur</button></div>
        </form>
      `;
    } else if (modalState.type === 'bundle' && store) {
      title = 'Avantajlı Paket (Bundle) Oluştur (%10 İndirim)';
      body = store.products.length < 2 ? `<p class="text-xs text-slate-600">Paket oluşturmak için en az 2 farklı ürününüz olmalıdır.</p>` : `
        <form id="form-bundle" class="space-y-3">
          <div><label class="block text-xs font-semibold mb-1">1. Ürün</label><select name="prod1" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${store.products.map(p => `<option value="${p.id}">${escapeHTML(p.name)} (${formatCompactTRY(p.salePrice)})</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">2. Ürün</label><select name="prod2" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${store.products.map((p, idx) => `<option value="${p.id}" ${idx === 1 ? 'selected' : ''}>${escapeHTML(p.name)} (${formatCompactTRY(p.salePrice)})</option>`).join('')}</select></div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100">İptal</button><button type="submit" class="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 text-white">Paketi Yayınla</button></div>
        </form>
      `;
    } else if (modalState.type === 'withdraw' && store) {
      title = 'Banka Hesabına Para Çek (Payout)';
      body = `
        <form id="form-withdraw" class="space-y-4">
          <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <span class="text-slate-500 block">Alıcı Hesap:</span>
            <strong class="text-slate-900">NovaBank Ticari Hesap • TR00 0000 1234 5678 9000 01</strong>
            <span class="block text-emerald-700 font-semibold pt-1">Çekilebilir Bakiye: ${formatTRY(store.finance.availableBalance)}</span>
          </div>
          <div>
            <div class="flex items-center justify-between mb-1">
              <label class="text-xs font-semibold text-slate-700">Çekilecek Tutar (TL)</label>
              <button type="button" data-action="withdraw-all" class="text-[11px] font-bold text-zinc-900 hover:underline">Tümünü Çek</button>
            </div>
            <input type="number" id="withdraw-amount-input" name="amount" min="1" step="0.01" max="${store.finance.availableBalance.toFixed(2)}" value="${Math.floor(store.finance.availableBalance)}" required class="w-full h-10 px-3 text-sm border rounded-xl font-bold tabular-nums" />
          </div>
          <div class="flex justify-end gap-2 pt-2">
            <button type="button" data-action="close-modal" class="h-10 px-4 text-xs font-semibold rounded-xl bg-slate-100">İptal</button>
            <button type="submit" class="h-10 px-4 text-xs font-semibold rounded-xl btn-primary-grad">Hesaba Aktar</button>
          </div>
        </form>
      `;
    } else if (modalState.type === 'fason' && store) {
      title = 'Fason Üretim Siparişi (Kendi Markan)';
      body = store.products.length === 0 ? `<p class="text-xs text-slate-600">Önce mağazanıza en az bir ürün eklemelisiniz.</p>` : `
        <form id="form-fason" class="space-y-3">
          <div><label class="block text-xs font-semibold mb-1">Üretim Atölyesi</label><select name="workshopId" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${WORKSHOPS.map(w => `<option value="${w.id}">${w.name} (-%${Math.round((1 - w.costMult) * 100)} Maliyet • ${w.leadSec}sn Süre)</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Ürün</label><select name="productId" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${store.products.map(p => `<option value="${p.id}">${escapeHTML(p.name)} (Mevcut Maliyet: ${formatCompactTRY(p.costPrice)})</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Üretim Adedi (Min 50)</label><input type="number" name="quantity" min="50" max="1000" value="100" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100">İptal</button><button type="submit" class="px-4 py-2 text-xs font-semibold rounded-lg bg-violet-600 text-white">Üretimi Başlat</button></div>
        </form>
      `;
    } else if (modalState.type === 'wholesale' && store) {
      title = 'Toptan Ürün Alımı (Kademeli İskonto)';
      body = store.products.length === 0 ? `<p class="text-xs text-slate-600">Önce mağazanıza en az bir ürün eklemelisiniz.</p>` : `
        <form id="form-wholesale" class="space-y-3">
          <div><label class="block text-xs font-semibold mb-1">Tedarikçi</label><select name="supplierId" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${SUPPLIERS.map(s => `<option value="${s.id}">${s.name} — ${s.desc}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Ürün</label><select name="productId" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${store.products.map(p => `<option value="${p.id}">${escapeHTML(p.name)} (Mevcut Stok: ${p.stock})</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Adet (20+: %5 • 50+: %10 • 100+: %15 İndirim)</label><input type="number" name="quantity" min="5" max="500" value="25" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100">İptal</button><button type="submit" class="px-4 py-2 text-xs font-semibold rounded-lg bg-amber-600 text-white">Sipariş Ver</button></div>
        </form>
      `;
    } else if (modalState.type === 'product' && store) {
      const sec = SECTORS[store.sector] || SECTORS.elektronik;
      title = 'Yeni Ürün Ekle & Kâr Marjı Hesaplayıcı';
      body = `
        <form id="form-new-product" class="space-y-3">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div class="sm:col-span-2"><label class="block text-xs font-semibold mb-1">Ürün Adı</label><input type="text" name="name" required placeholder="Örn: Akıllı Saat" class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div class="sm:col-span-2">
              <label class="block text-xs font-semibold mb-1">Ürün Fotoğrafı</label>
              <div class="flex items-center gap-3">
                <div id="prod-img-preview" class="w-12 h-12 rounded-xl border border-dashed bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">${pendingProductImage ? `<img src="${pendingProductImage}" class="w-full h-full object-cover" />` : `<i data-lucide="image-plus" class="w-4 h-4 text-slate-400"></i>`}</div>
                <input type="file" id="prod-image-input" accept="image/*" class="text-xs text-slate-500" />
              </div>
            </div>
            <div><label class="block text-xs font-semibold mb-1">Sektör</label><select name="sector" id="prod-sector" class="w-full px-3 py-2 text-sm border rounded-lg bg-white">${Object.values(SECTORS).map(s => `<option value="${s.id}" ${s.id === store.sector ? 'selected' : ''}>${s.name}</option>`).join('')}</select></div>
            <div><label class="block text-xs font-semibold mb-1">Başlangıç Stoğu</label><input type="number" name="stock" id="calc-stock" min="1" value="30" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">Alış Maliyeti (TL)</label><input type="number" name="costPrice" id="calc-cost" min="1" step="0.01" value="400" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">Satış Fiyatı (TL)</label><input type="number" name="salePrice" id="calc-sale" min="1" step="0.01" value="890" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">Piyasa Ortalaması (TL)</label><input type="number" name="marketAvg" id="calc-market" min="1" step="0.01" value="920" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">Kargo Maliyeti (TL)</label><input type="number" name="shippingCost" id="calc-ship" min="0" step="0.01" value="${sec.avgShipping}" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">KDV (%)</label><input type="number" name="vatRate" id="calc-vat" min="0" max="20" value="${sec.defaultVat}" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
            <div><label class="block text-xs font-semibold mb-1">GüvenÖde Kom. (%2-%5)</label><input type="number" name="commRate" id="calc-comm" min="2" max="5" step="0.1" value="${sec.defaultComm}" required class="w-full px-3 py-2 text-sm border rounded-lg" /></div>
          </div>
          <div id="live-margin-box" class="p-3 rounded-xl bg-slate-50 border text-xs space-y-1"></div>
          <div class="flex justify-end gap-2"><button type="button" data-action="close-modal" class="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-100">İptal</button><button type="submit" class="px-4 py-2 text-xs font-semibold rounded-lg bg-zinc-900 text-white">Kaydet</button></div>
        </form>
      `;
    } else if (modalState.type === 'campaign') {
      title = 'Yeni 3 Katmanlı Kampanya Başlat';
      body = `
        <form id="form-new-campaign" class="space-y-3">
          <div><label class="block text-xs font-semibold mb-1">1. Katman: Kampanya Adı</label><input type="text" name="name" required placeholder="Örn: Q4 Satış Kampanyası" class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block text-xs font-semibold mb-1">Kampanya Amacı</label><select name="objective" class="w-full h-10 px-2.5 text-xs border rounded-xl bg-white">${AD_OBJECTIVES.map(o => `<option value="${o.id}">${o.name}</option>`).join('')}</select></div>
            <div><label class="block text-xs font-semibold mb-1">Günlük Bütçe (TL)</label><input type="number" name="dailyBudget" min="100" step="50" value="500" required class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div><label class="block text-xs font-semibold mb-1">2. Katman: İlk Set Adı</label><input type="text" name="adSetName" value="Set A: Ana Kitle" required class="w-full h-10 px-3 text-xs border rounded-xl" /></div>
            <div><label class="block text-xs font-semibold mb-1">Hedef Kitle</label><select name="audience" class="w-full h-10 px-2.5 text-xs border rounded-xl bg-white">${AD_SET_AUDIENCES.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}</select></div>
          </div>
          <div><label class="block text-xs font-semibold mb-1">3. Katman: İlk Reklam (Kreatif) Adı</label><input type="text" name="adName" value="Reklam A" required class="w-full h-10 px-3 text-xs border rounded-xl" /></div>
          <div><label class="block text-xs font-semibold mb-1">Reklam Formatı</label><select name="adFormat" class="w-full h-10 px-2.5 text-xs border rounded-xl bg-white">${Object.values(AD_FORMATS_V3).map(f => `<option value="${f.id}">${f.name} (${f.desc})</option>`).join('')}</select></div>
          <div>
            <label class="block text-xs font-semibold mb-1">Kreatif Görseli</label>
            <div class="flex items-center gap-3">
              <div id="camp-img-preview" class="w-14 h-12 rounded-xl border border-dashed bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">${pendingCreativeImage ? `<img src="${pendingCreativeImage}" class="w-full h-full object-cover" />` : `<i data-lucide="image-plus" class="w-4 h-4 text-slate-400"></i>`}</div>
              <input type="file" id="camp-image-input" accept="image/*" class="text-xs text-slate-500" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="h-10 px-4 text-xs font-semibold rounded-xl bg-slate-100">İptal</button><button type="submit" class="h-10 px-4 text-xs font-semibold rounded-xl btn-primary-grad">Kampanyayı Başlat</button></div>
        </form>
      `;
    } else if (modalState.type === 'adset' && store) {
      title = 'Yeni Reklam Seti Ekle';
      body = `
        <form id="form-new-adset" class="space-y-3">
          <input type="hidden" name="campaignId" value="${modalState.cid}" />
          <div><label class="block text-xs font-semibold mb-1">Reklam Seti Adı</label><input type="text" name="name" required placeholder="Örn: Set B: Teknoloji İlgilileri" class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          <div><label class="block text-xs font-semibold mb-1">Hedef Kitle</label><select name="audience" class="w-full h-10 px-3 text-xs border rounded-xl bg-white">${AD_SET_AUDIENCES.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Set Günlük Limiti (TL)</label><input type="number" name="dailyLimit" min="50" step="50" value="300" required class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          <div><label class="block text-xs font-semibold mb-1">Hedef Ürün (Opsiyonel)</label><select name="targetProductId" class="w-full h-10 px-3 text-xs border rounded-xl bg-white"><option value="">Tüm Mağaza Ürünleri</option>${store.products.map(p => `<option value="${p.id}">${escapeHTML(p.name)}</option>`).join('')}</select></div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="h-10 px-4 text-xs font-semibold rounded-xl bg-slate-100">İptal</button><button type="submit" class="h-10 px-4 text-xs font-semibold rounded-xl btn-primary-grad">Seti Ekle</button></div>
        </form>
      `;
    } else if (modalState.type === 'ad' && store) {
      title = 'Sete Yeni Reklam Ekle (A/B Testi)';
      body = `
        <form id="form-new-ad" class="space-y-3">
          <input type="hidden" name="campaignId" value="${modalState.cid}" />
          <input type="hidden" name="adSetId" value="${modalState.sid}" />
          <div><label class="block text-xs font-semibold mb-1">Reklam Adı</label><input type="text" name="name" required placeholder="Örn: Reklam B (Fırsat Görseli)" class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          <div><label class="block text-xs font-semibold mb-1">Kreatif Formatı</label><select name="format" class="w-full h-10 px-3 text-xs border rounded-xl bg-white">${Object.values(AD_FORMATS_V3).map(f => `<option value="${f.id}">${f.name} (${f.desc})</option>`).join('')}</select></div>
          <div><label class="block text-xs font-semibold mb-1">Reklam Başlığı</label><input type="text" name="headline" required placeholder="Örn: Bugüne Özel Avantaj!" class="w-full h-10 px-3 text-sm border rounded-xl" /></div>
          <div>
            <label class="block text-xs font-semibold mb-1">Kreatif Görseli</label>
            <div class="flex items-center gap-3">
              <div id="camp-img-preview" class="w-14 h-12 rounded-xl border border-dashed bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">${pendingCreativeImage ? `<img src="${pendingCreativeImage}" class="w-full h-full object-cover" />` : `<i data-lucide="image-plus" class="w-4 h-4 text-slate-400"></i>`}</div>
              <input type="file" id="camp-image-input" accept="image/*" class="text-xs text-slate-500" />
            </div>
          </div>
          <div class="flex justify-end gap-2 pt-2"><button type="button" data-action="close-modal" class="h-10 px-4 text-xs font-semibold rounded-xl bg-slate-100">İptal</button><button type="submit" class="h-10 px-4 text-xs font-semibold rounded-xl btn-primary-grad">Reklamı Ekle</button></div>
        </form>
      `;
    } else if (modalState.type === 'offline') {
      const d = modalState.data;
      title = 'Siz Yokken Neler Oldu?';
      body = `
        <div class="space-y-3 text-xs">
          <div class="p-3 rounded-xl bg-zinc-100 border border-zinc-300">Tarayıcınız <strong>${formatDuration(d.elapsedSeconds)}</strong> kapalıydı:</div>
          ${d.storeSummaries.map(s => `<div class="p-3 rounded-xl border bg-slate-50"><strong>${escapeHTML(s.storeName)}:</strong> ${s.ordersCount} yeni sipariş, <strong>${formatTRY(s.netProfit)}</strong> net kâr.</div>`).join('')}
          <div class="flex justify-end"><button type="button" data-action="close-modal" class="px-4 py-2 rounded-lg bg-zinc-900 text-white font-semibold">Devam Et</button></div>
        </div>
      `;
    } else if (modalState.type === 'exitConfirm' && store) {
      const val = engine.calculateStoreValuation(store);
      const share = (100 - (store.valuation?.investorEquityPct || 0)) / 100;
      const payout = Math.round(val * share) + (store.finance.personalWealth || 0);
      title = 'Mağaza Satışı (Exit) Onayı';
      body = `
        <div class="space-y-4 text-xs">
          <p class="text-slate-600 leading-relaxed"><strong>${escapeHTML(store.name)}</strong> mağazasını mevcut değerleme üzerinden satmak üzeresiniz. Kişisel servetinize net <strong>${formatTRY(payout)}</strong> aktarılacaktır.</p>
          <div class="flex justify-end gap-2"><button type="button" data-action="close-modal" class="h-10 px-4 rounded-xl bg-slate-100 font-semibold">Vazgeç</button><button type="button" data-action="confirm-exit" class="h-10 px-4 rounded-xl bg-amber-500 text-white font-bold">Satışı Onayla (Exit)</button></div>
        </div>
      `;
    } else if (modalState.type === 'ceoDecision') {
      const { store: dStore, scenario } = modalState.data;
      title = `CEO Karar Masası — ${escapeHTML(dStore.name)}`;
      body = `
        <div class="space-y-4">
          <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
            <h4 class="text-sm font-bold text-amber-900">${escapeHTML(scenario.title)}</h4>
            <p class="text-xs text-amber-800 leading-relaxed">${escapeHTML(scenario.desc)}</p>
          </div>
          <div class="space-y-2">
            ${scenario.options.map((opt, idx) => `
              <button type="button" data-action="resolve-ceo" data-sid="${dStore.id}" data-scen="${scenario.id}" data-idx="${idx}" class="w-full h-10 px-4 rounded-xl border border-slate-200 bg-white hover:bg-zinc-100 hover:border-teal-300 text-xs font-bold text-slate-800 text-left flex items-center justify-between transition">
                <span>${escapeHTML(opt.label)}</span>
                <i data-lucide="chevron-right" class="w-4 h-4 text-zinc-900"></i>
              </button>
            `).join('')}
          </div>
        </div>
      `;
    } else if (modalState.type === 'boardReport') {
      const r = modalState.data;
      title = 'Yönetim Kurulu Karnesi & AI Danışman';
      body = `
        <div class="space-y-4 text-xs">
          <div class="grid grid-cols-2 gap-3">
            <div class="p-3 rounded-xl bg-slate-50 border"><span class="text-slate-500 block">Toplam Ciro</span><strong class="text-sm text-slate-900 tabular-nums">${formatTRY(r.revenue)}</strong></div>
            <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200"><span class="text-emerald-700 block">Net Kâr</span><strong class="text-sm text-emerald-800 tabular-nums">${formatTRY(r.netProfit)}</strong></div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 border space-y-1">
            <div>Yıldız Ürün: <strong class="text-slate-900">${escapeHTML(r.starProductName)}</strong></div>
            <div>En Yüksek Harcama Yapan Set: <strong class="text-amber-700">${escapeHTML(r.topSetName)} (${formatCompactTRY(r.topSetSpend)})</strong></div>
          </div>
          <div class="space-y-2">
            <span class="font-bold text-slate-900 block">Akıllı Danışman'ın 3 Aksiyon Önerisi:</span>
            ${r.tips.map(t => `<div class="p-2.5 rounded-xl bg-zinc-100 border border-zinc-300 text-teal-900 font-medium">• ${escapeHTML(t)}</div>`).join('')}
          </div>
          <div class="flex justify-end"><button type="button" data-action="close-modal" class="h-10 px-4 rounded-xl btn-primary-grad font-bold">Anlaşıldı</button></div>
        </div>
      `;
    } else if (modalState.type === 'resetConfirm') {
      title = 'Simülasyonu Sıfırla';
      body = `
        <div class="space-y-4 text-xs">
          <p class="text-slate-600">Tüm mağaza verileri silinecek. Onaylıyor musunuz?</p>
          <div class="flex justify-end gap-2"><button type="button" data-action="close-modal" class="px-4 py-2 rounded-lg bg-slate-100 font-semibold">Vazgeç</button><button type="button" data-action="confirm-reset" class="px-4 py-2 rounded-lg bg-rose-600 text-white font-semibold">Sıfırla</button></div>
        </div>
      `;
    }

    const isDrawer = ['product', 'campaign', 'adset', 'ad', 'wholesale', 'fason', 'bundle', 'newStore'].includes(modalState.type);
    if (isDrawer) {
      return `
        <div class="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex justify-end">
          <div class="drawer-enter bg-white w-full max-w-md h-full shadow-2xl border-l border-slate-200 flex flex-col">
            <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 class="text-base font-semibold text-slate-900">${title}</h3>
              <button type="button" data-action="close-modal" class="h-9 w-9 rounded-xl bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center"><i data-lucide="x" class="w-4 h-4"></i></button>
            </div>
            <div class="p-6 overflow-y-auto flex-1">${body}</div>
          </div>
        </div>
      `;
    }
    return `
      <div class="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
        <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden max-h-[92vh] flex flex-col">
          <div class="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0"><h3 class="text-sm font-bold">${title}</h3><button type="button" data-action="close-modal" class="p-1 text-slate-400"><i data-lucide="x" class="w-4 h-4"></i></button></div>
          <div class="p-6 overflow-y-auto">${body}</div>
        </div>
      </div>
    `;
  }

  function updateMarginCalculatorPreview() {
    const box = document.getElementById('live-margin-box');
    if (!box) return;
    const econ = calculateUnitEconomics({
      costPrice: Number(document.getElementById('calc-cost')?.value) || 0,
      salePrice: Number(document.getElementById('calc-sale')?.value) || 0,
      marketAvg: Number(document.getElementById('calc-market')?.value) || 1,
      shippingCost: Number(document.getElementById('calc-ship')?.value) || 0,
      vatRate: Number(document.getElementById('calc-vat')?.value) || 0,
      commRate: Number(document.getElementById('calc-comm')?.value) || 3.5
    }, engine.getActiveStore());
    const store = engine.getActiveStore();
    const qty = Math.max(0, parseInt(document.getElementById('calc-stock')?.value, 10) || 0);
    const totalProc = store?.businessModel === 'dropshipping' ? 0 : (econ.costPrice * qty);
    const hasCash = store ? store.finance.availableBalance >= totalProc : true;
    box.innerHTML = `
      <div class="flex justify-between"><span>KDV: <strong>${formatTRY(econ.vatAmount)}</strong> • Komisyon: <strong>${formatTRY(econ.commAmount)}</strong></span><strong class="${econ.netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}">Net: ${formatTRY(econ.netProfit)} (%${econ.marginPct.toFixed(1)})</strong></div>
      <div class="flex justify-between pt-1.5 mt-1 border-t border-slate-200 ${hasCash ? 'text-slate-700' : 'text-rose-600 font-bold'}">
        <span>Toplam Tedarik Maliyeti (${qty} ad × ${formatCompactTRY(econ.costPrice)}):</span>
        <strong class="tabular-nums">${formatTRY(totalProc)} ${hasCash ? '' : '(Bakiye Yetersiz!)'}</strong>
      </div>`;
  }



  function renderNotificationDropdown() {
    if (!notifDropdownOpen) return '';
    const notifs = engine.state.notifications;
    return `
      <div class="absolute right-0 mt-2 w-80 bg-white rounded-xl shadow-xl border border-slate-200 z-40 overflow-hidden">
        <div class="px-3.5 py-2.5 border-b flex items-center justify-between"><span class="text-xs font-bold">Bildirimler</span><button data-action="mark-notifs-read" class="text-[11px] font-semibold text-zinc-900">Okundu İşaretle</button></div>
        <div class="max-h-72 overflow-y-auto divide-y divide-slate-100">
          ${notifs.length === 0 ? `<p class="p-4 text-xs text-slate-400 text-center">Bildirim yok.</p>` : notifs.slice(0, 15).map(n => `<div class="p-3 ${n.read ? '' : 'bg-zinc-100/40'}"><span class="text-[10px] font-semibold text-zinc-900">${escapeHTML(n.storeName)}</span><p class="text-xs font-bold">${escapeHTML(n.title)}</p><p class="text-[11px] text-slate-600">${escapeHTML(n.message)}</p></div>`).join('')}
        </div>
      </div>
    `;
  }

  function renderApp() {
    const root = document.getElementById('app-root');
    if (!root) return;
    const prevWinY = window.scrollY;
    const prevWinX = window.scrollX;
    const prevPhoneArea = root.querySelector('.phone-scroll-area');
    const prevPhoneTop = prevPhoneArea ? prevPhoneArea.scrollTop : 0;
    const prevHScrolls = Array.from(root.querySelectorAll('.overflow-x-auto')).map(el => el.scrollLeft);
    const { stores, settings, notifications } = engine.state;
    const activeStore = engine.getActiveStore();
    const unreadCount = notifications.filter(n => !n.read).length;
    const isMobile = settings.viewMode === 'mobile';
    const isDark = settings.theme === 'dark';
    document.body.classList.toggle('theme-dark', isDark);
    const dt = formatLiveDateTime();
    const activeNav = NAV_ITEMS.find(n => n.id === currentTab) || NAV_ITEMS[0];
    const season = getCurrentSeason();

    if ((currentTab !== 'dashboard' || !activeStore) && salesChartInstance) {
      salesChartInstance.destroy();
      salesChartInstance = null;
    }

    if (isMobile) {
      root.innerHTML = `
        <div class="mobile-stage">
          <div class="mb-3 flex items-center gap-3 text-xs text-slate-300">
            <span class="px-3 py-1 rounded-full bg-slate-900/80 border border-slate-700 flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-green-500 live-dot"></span>${dt.datePart} • ${dt.timePart}</span>
            <button data-action="toggle-viewmode" class="h-8 px-3.5 rounded-xl btn-primary-grad text-xs font-semibold">Masaüstü Görünümü</button>
          </div>
          <div class="phone-bezel">
            <div class="phone-screen ${isDark ? 'theme-dark' : ''}">
              <div class="bg-white px-5 pt-2.5 pb-1.5 flex items-center justify-between text-[11px] font-semibold shrink-0">
                <span class="tabular-nums">${dt.timePart.slice(0, 5)}</span>
                <div class="phone-notch"></div>
                <div class="flex items-center gap-1.5"><i data-lucide="signal" class="w-3 h-3"></i><i data-lucide="wifi" class="w-3 h-3"></i><i data-lucide="battery-full" class="w-3.5 h-3.5"></i></div>
              </div>
              <header class="glass-header px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0 relative">
                <div class="flex items-center gap-2 min-w-0">
                  <div class="w-7 h-7 shrink-0">${BRAND_LOGO_SVG}</div>
                  ${stores.length > 0 ? `<select data-action="switch-store" class="h-8 text-xs font-semibold bg-slate-100 rounded-xl px-2 truncate max-w-[165px]">${stores.map(st => `<option value="${st.id}" ${activeStore && st.id === activeStore.id ? 'selected' : ''}>${escapeHTML(st.name)}</option>`).join('')}</select>` : `<span class="text-xs font-bold">TicaretCore</span>`}
                </div>
                <div class="flex items-center gap-1.5">
                  <button data-action="open-modal" data-modal="newStore" class="h-8 w-8 rounded-xl bg-slate-100 flex items-center justify-center"><i data-lucide="store" class="w-3.5 h-3.5"></i></button>
                  <button data-action="toggle-notifs" class="relative h-8 w-8 rounded-xl bg-slate-100 flex items-center justify-center"><i data-lucide="bell" class="w-3.5 h-3.5"></i>${unreadCount > 0 ? `<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">${unreadCount}</span>` : ''}</button>
                </div>
                ${renderNotificationDropdown()}
              </header>
              <main class="phone-scroll-area p-4 space-y-4">
                ${renderActiveTabContent(activeStore, true)}
                <footer class="pt-3 pb-2 border-t text-[10px] text-slate-400 text-center">${LEGAL_TEXT}</footer>
              </main>
              <nav class="bg-white border-t border-slate-200 px-1 py-1.5 grid grid-cols-5 shrink-0">
                ${MOBILE_BOTTOM_TABS.map(item => `<button data-action="nav" data-tab="${item.id}" class="flex flex-col items-center justify-center py-1 rounded-xl ${currentTab === item.id ? 'text-zinc-900 font-bold' : 'text-slate-400'}"><i data-lucide="${item.icon}" class="w-4 h-4"></i><span class="text-[10px] mt-0.5">${item.label}</span></button>`).join('')}
              </nav>
            </div>
          </div>
        </div>
        ${renderModal()}
      `;
    } else {
      root.innerHTML = `
        <div class="min-h-screen flex bg-[#F8FAFC]">
          <!-- Sabit 260px Sidebar -->
          <aside class="hidden md:flex md:w-[260px] md:flex-col bg-[#0B111A] text-slate-200 shrink-0 border-r border-slate-800/80 sticky top-0 h-screen">
            <div class="p-5 space-y-4 border-b border-slate-800/80">
              <div class="flex items-center gap-2.5">
                <div class="w-8 h-8 shrink-0">${BRAND_LOGO_SVG}</div>
                <div>
                  <span class="text-sm font-extrabold text-white block leading-none tracking-tight">TicaretCore</span>
                  <span class="text-[10px] text-amber-400 font-semibold">OmniSim SaaS</span>
                </div>
              </div>
              <div class="space-y-2">
                ${stores.length > 0 ? `
                  <select data-action="switch-store" class="w-full h-10 text-xs font-semibold text-white bg-slate-900 border border-slate-700/80 rounded-xl px-3 outline-none cursor-pointer">
                    ${stores.map(st => `<option value="${st.id}" ${activeStore && st.id === activeStore.id ? 'selected' : ''}>${escapeHTML(st.name)}</option>`).join('')}
                  </select>
                ` : `<div class="text-xs text-slate-400 px-1">Henüz mağaza kurulmadı</div>`}
                <button data-action="open-modal" data-modal="newStore" class="w-full h-9 rounded-xl bg-slate-800/90 hover:bg-slate-800 text-zinc-200 text-xs font-semibold flex items-center justify-center gap-1.5 border border-slate-700/60 transition">
                  <i data-lucide="plus" class="w-3.5 h-3.5"></i> Yeni Mağaza Aç
                </button>
              </div>
            </div>

            <nav class="flex-1 p-3 space-y-1 overflow-y-auto">
              <span class="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1.5">Yönetim</span>
              ${NAV_ITEMS.filter(i => i.group === 'main').map(item => `
                <button data-action="nav" data-tab="${item.id}" class="w-full h-10 flex items-center gap-3 px-3.5 rounded-xl text-xs font-semibold transition ${currentTab === item.id ? 'btn-primary-grad text-white' : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'}">
                  <i data-lucide="${item.icon}" class="w-4 h-4"></i>
                  <span>${item.label}</span>
                </button>
              `).join('')}
            </nav>

            <div class="p-3 border-t border-slate-800/80 space-y-2">
              <button data-action="nav" data-tab="settings" class="w-full h-10 flex items-center gap-3 px-3.5 rounded-xl text-xs font-semibold transition ${currentTab === 'settings' ? 'btn-primary-grad text-white' : 'text-slate-300 hover:bg-slate-800/70'}">
                <i data-lucide="settings" class="w-4 h-4"></i>
                <span>Ayarlar & Yedek</span>
              </button>
              <div class="p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 flex items-center gap-2.5">
                <div class="w-8 h-8 rounded-xl bg-zinc-800 text-zinc-200 flex items-center justify-center font-bold text-xs">TC</div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-semibold text-white truncate">Mağaza Yöneticisi</p>
                  <p class="text-[10px] text-emerald-400 flex items-center gap-1"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 live-dot"></span> 1x Motor Aktif</p>
                </div>
              </div>
            </div>
          </aside>

          <!-- Sağ Ana Sütun -->
          <div class="flex-1 flex flex-col min-w-0">
            <!-- 64px Cam Efektli Topbar -->
            <header class="h-16 glass-header px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
              <div class="flex items-center gap-3 min-w-0">
                <h1 class="text-base sm:text-lg font-semibold text-slate-900 truncate">${activeNav.label}</h1>
                ${activeStore ? `<span class="hidden sm:inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-100 text-zinc-900 border border-zinc-200">${escapeHTML((SECTORS[activeStore.sector] || {}).name || '')}</span>` : ''}
              </div>

              <!-- Orta Canlı Piyasa & Saat Bandı -->
              <div class="hidden xl:flex items-center gap-2.5 px-3.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span class="w-2 h-2 rounded-full bg-green-500 live-dot shrink-0"></span>
                <span class="font-semibold text-slate-700">${season.name} • ${getTimeOfDayMultiplier().label}</span>
                <span class="text-slate-300">•</span>
                <span id="live-date-text" class="text-slate-600">${dt.datePart}</span>
                <span class="text-slate-300">•</span>
                <span id="live-time-text" class="font-bold text-slate-900 tabular-nums">${dt.timePart}</span>
              </div>

              <!-- Sağ Hızlı Aksiyonlar -->
              <div class="flex items-center gap-2 relative">
                <button data-action="toggle-theme" title="Tema Değiştir" class="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center"><i data-lucide="${isDark ? 'sun' : 'moon'}" class="w-4 h-4"></i></button>
                <button data-action="toggle-viewmode" title="Mobil Uygulama Görünümü" class="hidden sm:inline-flex h-10 px-3 rounded-xl text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 items-center gap-1.5"><i data-lucide="smartphone" class="w-4 h-4"></i> Mobil</button>
                <button data-action="toggle-notifs" class="relative h-10 w-10 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 flex items-center justify-center"><i data-lucide="bell" class="w-4 h-4"></i>${unreadCount > 0 ? `<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">${unreadCount}</span>` : ''}</button>
                ${activeStore ? `<button data-action="open-board-report" class="hidden lg:inline-flex h-10 px-3.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-semibold items-center gap-1.5 hover:bg-amber-100"><i data-lucide="clipboard-check" class="w-4 h-4"></i> Haftalık Karne</button>` : ''}
                ${activeStore ? `<button data-action="open-modal" data-modal="product" class="hidden sm:inline-flex h-10 px-4 rounded-xl btn-primary-grad text-xs font-semibold items-center gap-1.5"><i data-lucide="plus" class="w-4 h-4"></i> Hızlı İşlem</button>` : ''}
                ${renderNotificationDropdown()}
              </div>
            </header>

            <div class="md:hidden bg-white border-b px-3 py-2 flex items-center gap-1.5 overflow-x-auto">
              ${NAV_ITEMS.map(item => `<button data-action="nav" data-tab="${item.id}" class="h-9 px-3 rounded-xl text-xs font-semibold whitespace-nowrap ${currentTab === item.id ? 'btn-primary-grad text-white' : 'text-slate-600 bg-slate-100'}">${item.shortLabel}</button>`).join('')}
            </div>

            <main class="flex-1 p-6 max-w-[1400px] w-full mx-auto">
              ${renderActiveTabContent(activeStore, false)}
            </main>

            <footer class="bg-white border-t border-slate-200 px-6 py-4 text-center text-xs text-slate-500">${LEGAL_TEXT}</footer>
          </div>
        </div>
        ${renderModal()}
      `;
    }

    if (window.lucide) window.lucide.createIcons();
    const nextPhoneArea = root.querySelector('.phone-scroll-area');
    if (nextPhoneArea && prevPhoneTop > 0) nextPhoneArea.scrollTop = prevPhoneTop;
    const nextHScrolls = root.querySelectorAll('.overflow-x-auto');
    nextHScrolls.forEach((el, i) => { if (prevHScrolls[i]) el.scrollLeft = prevHScrolls[i]; });
    if (prevWinY > 0 || prevWinX > 0) window.scrollTo(prevWinX, prevWinY);

    if (currentTab === 'dashboard' && activeStore) renderOrUpdateChart(activeStore);
    if (currentTab === 'finance' && activeStore) renderWaterfallChart(activeStore);
    if (currentTab !== 'finance' && waterfallChartInstance) { waterfallChartInstance.destroy(); waterfallChartInstance = null; }
    if (modalState && modalState.type === 'product') updateMarginCalculatorPreview();
  }

  function renderWaterfallChart(store) {
    const canvas = document.getElementById('waterfallChart');
    if (!canvas || typeof Chart === 'undefined') return;
    if (waterfallChartInstance) waterfallChartInstance.destroy();
    const s = store.stats;
    waterfallChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels: ['Brüt Ciro', 'Ürün Maliyeti', 'KDV', 'Komisyon', 'Kargo', 'Reklam', 'İade Kaybı', 'Net Kâr'],
        datasets: [{
          label: 'Tutar (TL)',
          data: [
            Math.round(s.revenue),
            -Math.round(s.cogs),
            -Math.round(s.vatTotal),
            -Math.round(s.commTotal),
            -Math.round(s.shippingTotal),
            -Math.round(s.adSpend),
            -Math.round(s.returnLoss),
            Math.round(s.netProfit)
          ],
          backgroundColor: ['#18181B', '#F43F5E', '#FB7185', '#F59E0B', '#FBBF24', '#EC4899', '#EF4444', s.netProfit >= 0 ? '#16A34A' : '#DC2626'],
          borderRadius: 6
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { legend: { display: false } } }
    });
  }

  function renderOrUpdateChart(store) {
    const canvas = document.getElementById('salesChart');
    if (!canvas || typeof Chart === 'undefined') return;
    if (salesChartInstance) salesChartInstance.destroy();
    salesChartInstance = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: store.chartHistory.map(p => p.label),
        datasets: [
          { label: 'Ciro (TL)', data: store.chartHistory.map(p => Math.round(p.revenue)), borderColor: '#18181B', backgroundColor: 'rgba(24,24,27,0.10)', borderWidth: 2.5, fill: true, tension: 0.35 },
          { label: 'Maliyet & Gider (TL)', data: store.chartHistory.map(p => Math.round(p.expense)), borderColor: '#D97706', backgroundColor: 'rgba(217,119,6,0.10)', borderWidth: 2, fill: true, tension: 0.35 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, animation: false, scales: { y: { beginAtZero: true } } }
    });
  }

  // ==================== OLAY DİNLEYİCİLERİ ====================
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    const store = engine.getActiveStore();

    if (action === 'dismiss-toast') btn.closest('.toast-enter')?.remove();
    else if (action === 'nav') { currentTab = btn.dataset.tab; notifDropdownOpen = false; renderApp(); }
    else if (action === 'open-modal') { pendingProductImage = ''; pendingCreativeImage = ''; modalState = { type: btn.dataset.modal }; notifDropdownOpen = false; renderApp(); }
    else if (action === 'close-modal') { modalState = null; renderApp(); }
    else if (action === 'toggle-viewmode') engine.updateSettings({ viewMode: engine.state.settings.viewMode === 'desktop' ? 'mobile' : 'desktop' });
    else if (action === 'toggle-theme') engine.updateSettings({ theme: engine.state.settings.theme === 'dark' ? 'light' : 'dark' });
    else if (action === 'toggle-sound') engine.updateSettings({ soundEnabled: !engine.state.settings.soundEnabled });
    else if (action === 'test-notification') {
      engine.playOrderChime();
      if (!('Notification' in window)) {
        showToast('Test Bildirimi', 'Sesli bildirim çaldı (tarayıcı Notification API desteklemiyor).', 'info');
      } else if (Notification.permission === 'granted') {
        engine.updateSettings({ browserNotifications: true });
        engine.sendBrowserNotification('TicaretCore Test Bildirimi', 'Kilit ekranı ve kasa sesi bildirimleri sorunsuz çalışıyor!', { force: true });
        showToast('Test Bildirimi Gönderildi', 'Kilit ekranı/tarayıcı bildirimi ve kasa sesi tetiklendi.', 'order');
      } else if (Notification.permission === 'default') {
        Notification.requestPermission().then(p => {
          engine.updateSettings({ browserNotifications: p === 'granted' });
          if (p === 'granted') {
            engine.sendBrowserNotification('TicaretCore Bildirimleri Aktif!', 'Site arka plandayken yeni siparişler kilit ekranına düşecek.', { force: true });
            showToast('İzin Verildi', 'Test bildirimi gönderildi.', 'order');
          } else {
            showToast('İzin Reddedildi', 'Tarayıcı bildirim izni verilmedi.', 'warn');
          }
        });
      } else {
        showToast('Bildirim Engelli', 'Tarayıcı ayarlarından bildirim iznini açabilirsiniz.', 'warn');
      }
    }
    else if (action === 'toggle-browser-notif') {
      if ('Notification' in window) {
        if (Notification.permission === 'default') Notification.requestPermission().then(p => engine.updateSettings({ browserNotifications: p === 'granted' }));
        else if (Notification.permission === 'granted') engine.updateSettings({ browserNotifications: !engine.state.settings.browserNotifications });
      }
    }
    else if (action === 'toggle-notifs') { notifDropdownOpen = !notifDropdownOpen; renderApp(); }
    else if (action === 'mark-notifs-read') engine.markAllNotificationsRead();
    else if (action === 'toggle-product' && store) { const p = store.products.find(x => x.id === btn.dataset.id); if (p) engine.updateProduct(store.id, p.id, { active: !p.active }); }
    else if (action === 'delete-product' && store) engine.deleteProduct(store.id, btn.dataset.id);
    else if (action === 'ad-tab') { adViewTab = btn.dataset.tab; renderApp(); }
    else if (action === 'open-adset-modal') { modalState = { type: 'adset', cid: btn.dataset.cid }; renderApp(); }
    else if (action === 'open-ad-modal') { pendingCreativeImage = ''; modalState = { type: 'ad', cid: btn.dataset.cid, sid: btn.dataset.sid }; renderApp(); }
    else if (action === 'toggle-expand' && store) engine.toggleExpandNode(store.id, btn.dataset.cid, btn.dataset.sid || null);
    else if (action === 'toggle-campaign' && store) engine.toggleCampaign(store.id, btn.dataset.id);
    else if (action === 'toggle-adset' && store) engine.toggleAdSet(store.id, btn.dataset.cid, btn.dataset.sid);
    else if (action === 'toggle-ad' && store) engine.toggleAd(store.id, btn.dataset.cid, btn.dataset.sid, btn.dataset.aid);
    else if (action === 'filter-orders') { orderStatusFilter = btn.dataset.status; renderApp(); }
    else if (action === 'export-products') exportProductsExcel();
    else if (action === 'export-orders') exportOrdersExcel();
    else if (action === 'export-finance') exportFinancialsExcel();
    else if (action === 'export-marketing') exportMarketingExcel();
    else if (action === 'upgrade-warehouse' && store) { const r = engine.upgradeWarehouse(store.id, btn.dataset.tier); if (r?.error) showToast('Depo Hatası', r.error, 'warn'); }
    else if (action === 'sign-carrier' && store) { const r = engine.signCarrierContract(store.id, Number(btn.dataset.tier)); if (r?.error) showToast('Kargo Anlaşması', r.error, 'warn'); }
    else if (action === 'answer-qa' && store) engine.answerCustomerQuestion(store.id, btn.dataset.id);
    else if (action === 'inspect-return' && store) engine.inspectReturn(store.id, btn.dataset.id, btn.dataset.decision);
    else if (action === 'compensate-review' && store) { const r = engine.sendCompensationCoupon(store.id, btn.dataset.id); if (r?.error) showToast('Telafi Hatası', r.error, 'warn'); }
    else if (action === 'register-brand' && store) { const r = engine.registerBrand(store.id); if (r?.error) showToast('Marka Tescili', r.error, 'warn'); }
    else if (action === 'upgrade-rnd' && store) { const r = engine.upgradeRnD(store.id); if (r?.error) showToast('Ar-Ge Hatası', r.error, 'warn'); }
    else if (action === 'release-valor' && store) engine.releaseValorEarly(store.id);
    else if (action === 'take-loan' && store) { const r = engine.takeBankLoan(store.id, btn.dataset.id); if (r?.error) showToast('Kredi Hatası', r.error, 'warn'); }
    else if (action === 'pay-loan' && store) { const r = engine.payLoanInstallment(store.id, btn.dataset.id); if (r?.error) showToast('Ödeme Hatası', r.error, 'warn'); }
    else if (action === 'toggle-hr' && store) engine.hireOrFireHR(store.id, btn.dataset.role);
    else if (action === 'toggle-export' && store) { const r = engine.toggleExport(store.id); if (r?.error) showToast('Mikro İhracat', r.error, 'warn'); }
    else if (action === 'pay-taxes' && store) { const r = engine.payTaxes(store.id); if (r?.error) showToast('Vergi Ödemesi', r.error, 'warn'); }
    else if (action === 'start-flash' && store) engine.startFlashSale(store.id);
    else if (action === 'upgrade-studio' && store) { const r = engine.upgradeStudio(store.id); if (r?.error) showToast('Stüdyo', r.error, 'warn'); }
    else if (action === 'toggle-recovery' && store) engine.toggleAutoCartRecovery(store.id);
    else if (action === 'crm-blast' && store) { const r = engine.sendCrmBlast(store.id); if (r?.error) showToast('CRM Kampanyası', r.error, 'warn'); }
    else if (action === 'start-live' && store) { const r = engine.startLiveShopping(store.id); if (r?.error) showToast('Canlı Yayın', r.error, 'warn'); }
    else if (action === 'toggle-custom-box' && store) engine.toggleCustomBox(store.id);
    else if (action === 'withdraw-all' && store) { const inp = document.getElementById('withdraw-amount-input'); if (inp) inp.value = store.finance.availableBalance.toFixed(2); }
    else if (action === 'cart-add' && store) {
      const pid = btn.dataset.id;
      const existing = testCart.find(i => i.productId === pid);
      if (existing) existing.quantity += 1;
      else testCart.push({ productId: pid, quantity: 1 });
      renderApp();
    }
    else if (action === 'cart-remove') { testCart = testCart.filter(i => i.productId !== btn.dataset.id); renderApp(); }
    else if (action === 'cart-clear') { testCart = []; renderApp(); }
    else if (action === 'sf-tab') { storefrontSubTab = btn.dataset.tab; renderApp(); }
    else if (action === 'select-store-card') { engine.setActiveStore(btn.dataset.id); currentTab = 'dashboard'; renderApp(); }
    else if (action === 'select-sf-theme' && store) { const r = engine.selectStorefrontTheme(store.id, btn.dataset.id); if (r?.error) showToast('Vitrin Teması', r.error, 'warn'); }
    else if (action === 'select-sf-palette' && store) engine.updateStorefrontStyle(store.id, { paletteId: btn.dataset.id });
    else if (action === 'buy-sf-addon' && store) { const r = engine.buyStorefrontAddon(store.id, btn.dataset.key, Number(btn.dataset.cost)); if (r?.error) showToast('Vitrin Eklentisi', r.error, 'warn'); }
    else if (action === 'cart-checkout' && store) {
      const r = engine.placeTestOrder(store.id, testCart);
      if (r?.error) showToast('Sepet Hatası', r.error, 'warn');
      else { testCart = []; renderApp(); }
    }
    else if (action === 'export-json') {
      const blob = new Blob([engine.exportStateJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `TicaretCore_Yedek_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Yedek İndirildi', 'Tüm simülasyon verileri JSON olarak dışa aktarıldı.', 'info');
    }
    else if (action === 'toggle-autoprice' && store) engine.toggleAutoPricing(store.id, btn.dataset.id);
    else if (action === 'refurbish-return' && store) { const r = engine.refurbishReturn(store.id, btn.dataset.id); if (r?.error) showToast('Onarım Hatası', r.error, 'warn'); }
    else if (action === 'open-showroom' && store) { const r = engine.openShowroom(store.id); if (r?.error) showToast('Showroom', r.error, 'warn'); }
    else if (action === 'raise-investment' && store) { const r = engine.raiseInvestment(store.id); if (r?.error) showToast('Yatırım Turu', r.error, 'warn'); }
    else if (action === 'confirm-exit' && store) { modalState = null; currentTab = 'dashboard'; engine.exitStore(store.id); }
    else if (action === 'switch-stocked' && store) { const r = engine.switchToStockedModel(store.id); if (r?.error) showToast('Geçiş Hatası', r.error, 'warn'); }
    else if (action === 'open-board-report' && store) { modalState = { type: 'boardReport', data: engine.generateBoardReport(store) }; renderApp(); }
    else if (action === 'resolve-ceo') {
      engine.resolveCeoDecision(btn.dataset.sid, btn.dataset.scen, Number(btn.dataset.idx));
      modalState = null;
      renderApp();
    }
    else if (action === 'confirm-reset') { modalState = null; currentTab = 'dashboard'; engine.resetSimulation(); showToast('Sıfırlandı', 'Simülasyon sıfırlandı.', 'info'); }
  });

  document.addEventListener('change', (e) => {
    const el = e.target;
    const action = el.dataset.action;
    const store = engine.getActiveStore();

    if (action === 'switch-store') engine.setActiveStore(el.value);
    else if (action === 'order-status' && store) engine.updateOrderStatus(store.id, el.dataset.id, el.value, null);
    else if (action === 'order-carrier' && store) { const o = store.orders.find(x => x.id === el.dataset.id); if (o) engine.updateOrderStatus(store.id, o.id, o.status, el.value); }
    else if (action === 'budget-slider' && store) engine.updateCampaignBudget(store.id, el.dataset.id, el.value);
    else if (action === 'set-freeship' && store) engine.setFreeShippingThreshold(store.id, el.value);
    else if (action === 'cpc-slider' && store) engine.setCpcBid(store.id, el.value);
    else if (action === 'edit-price' && store) engine.updateProduct(store.id, el.dataset.id, { salePrice: Math.max(1, Number(el.value) || 1) });
    else if (el.id === 'prod-image-input' && el.files?.[0]) {
      compressImageToDataURL(el.files[0]).then(url => { pendingProductImage = url; const p = document.getElementById('prod-img-preview'); if (p) p.innerHTML = `<img src="${url}" class="w-full h-full object-cover" />`; }).catch(() => {});
    } else if (el.id === 'camp-image-input' && el.files?.[0]) {
      compressImageToDataURL(el.files[0]).then(url => { pendingCreativeImage = url; const p = document.getElementById('camp-img-preview'); if (p) p.innerHTML = `<img src="${url}" class="w-full h-full object-cover" />`;  }).catch(() => {});
    } else if (el.id === 'import-json-input' && el.files?.[0]) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try { engine.importStateJSON(ev.target.result); showToast('Yedek Yüklendi', 'Simülasyon kaydı başarıyla geri yüklendi.', 'info'); }
        catch (err) { showToast('Yükleme Hatası', 'Geçersiz JSON yedek dosyası.', 'warn'); }
      };
      reader.readAsText(el.files[0]);
    } 
  });

  document.addEventListener('input', (e) => {
    if (e.target.id?.startsWith('calc-')) updateMarginCalculatorPreview();
    if (e.target.id === 'sf-banner-input' && engine.getActiveStore()) {
      engine.updateStorefrontStyle(engine.getActiveStore().id, { bannerText: e.target.value });
    }
  });

  document.addEventListener('submit', (e) => {
    e.preventDefault();
    const form = e.target;
    const fd = new FormData(form);
    const store = engine.getActiveStore();

    if (form.id === 'form-new-store') {
      engine.createStore({ name: fd.get('name'), sector: fd.get('sector'), defaultCarrier: fd.get('carrier'), initialBalance: fd.get('initialBalance'), businessModel: fd.get('businessModel') });
      modalState = null; currentTab = 'dashboard'; renderApp();
    } else if (form.id === 'form-new-product' && store) {
      const res = engine.addProduct(store.id, {
        name: fd.get('name'), sector: fd.get('sector'), stock: fd.get('stock'), costPrice: fd.get('costPrice'),
        salePrice: fd.get('salePrice'), marketAvg: fd.get('marketAvg'), shippingCost: fd.get('shippingCost'),
        vatRate: fd.get('vatRate'), commRate: fd.get('commRate'), image: pendingProductImage, active: true
      });
      if (res?.error) { showToast('Depo Limiti', res.error, 'warn'); return; }
      pendingProductImage = ''; modalState = null; renderApp();
    } else if (form.id === 'form-bundle' && store) {
      const res = engine.createBundle(store.id, fd.get('prod1'), fd.get('prod2'));
      if (res?.error) { showToast('Paket Hatası', res.error, 'warn'); return; }
      modalState = null; renderApp();
    } else if (form.id === 'form-withdraw' && store) {
      const res = engine.withdrawToBank(store.id, fd.get('amount'));
      if (res?.error) { showToast('Para Çekme Hatası', res.error, 'warn'); return; }
      modalState = null; renderApp();
    } else if (form.id === 'form-fason' && store) {
      const res = engine.startFasonProduction(store.id, fd.get('productId'), fd.get('workshopId'), fd.get('quantity'));
      if (res?.error) { showToast('Üretim Hatası', res.error, 'warn'); return; }
      modalState = null; renderApp();
    } else if (form.id === 'form-wholesale' && store) {
      const res = engine.buyWholesaleStock(store.id, fd.get('productId'), fd.get('supplierId'), fd.get('quantity'));
      if (res?.error) { showToast('Toptan Alım Hatası', res.error, 'warn'); return; }
      modalState = null; renderApp();
    } else if (form.id === 'form-new-campaign' && store) {
      const res = engine.addCampaign(store.id, {
        name: fd.get('name'), objective: fd.get('objective'), dailyBudget: fd.get('dailyBudget'),
        adSetName: fd.get('adSetName'), audience: fd.get('audience'),
        adName: fd.get('adName'), adFormat: fd.get('adFormat'),
        creativeImage: pendingCreativeImage
      });
      if (res?.error) { showToast('Kampanya Hatası', res.error, 'warn'); return; }
      pendingCreativeImage = ''; modalState = null; renderApp();
    } else if (form.id === 'form-new-adset' && store) {
      const res = engine.addAdSet(store.id, fd.get('campaignId'), {
        name: fd.get('name'), audience: fd.get('audience'), dailyLimit: fd.get('dailyLimit'), targetProductId: fd.get('targetProductId')
      });
      if (res?.error) { showToast('Set Hatası', res.error, 'warn'); return; }
      modalState = null; renderApp();
    } else if (form.id === 'form-new-ad' && store) {
      const res = engine.addAdToSet(store.id, fd.get('campaignId'), fd.get('adSetId'), {
        name: fd.get('name'), format: fd.get('format'), headline: fd.get('headline'), image: pendingCreativeImage
      });
      if (res?.error) { showToast('Reklam Hatası', res.error, 'warn'); return; }
      pendingCreativeImage = ''; modalState = null; renderApp();
    }
  });

  const markScrolling = () => {
    isUserScrolling = true;
    clearTimeout(scrollIdleTimer);
    scrollIdleTimer = setTimeout(() => { isUserScrolling = false; }, 380);
  };
  window.addEventListener('scroll', markScrolling, { passive: true });
  document.addEventListener('scroll', markScrolling, { passive: true, capture: true });
  document.addEventListener('touchmove', markScrolling, { passive: true });

  engine.subscribe(() => {
    if (isUserScrolling) return;
    const activeTag = document.activeElement?.tagName;
    if (modalState && (activeTag === 'INPUT' || activeTag === 'SELECT')) return;
    renderApp();
  });

  engine.onNewOrder(({ store }) => {
    const now = Date.now();
    lastOrderFlashAt = now;
    if (store?.id) storeFlashMap[store.id] = now;
  });

  engine.onCeoDecision(({ store, scenario }) => {
    if (!modalState) {
      modalState = { type: 'ceoDecision', data: { store, scenario } };
      renderApp();
    }
  });

  engine.onOfflineSummary((summary) => {
    modalState = { type: 'offline', data: summary };
    renderApp();
  });

  window.addEventListener('DOMContentLoaded', () => {
    renderApp();
    engine.start();
    setInterval(() => {
      const dateEl = document.getElementById('live-date-text');
      const timeEl = document.getElementById('live-time-text');
      if (dateEl && timeEl) {
        const dt = formatLiveDateTime();
        dateEl.textContent = dt.datePart;
        timeEl.textContent = dt.timePart;
      }
    }, 1000);
  });
})();
