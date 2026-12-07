/**
 * TicaretCore OmniSim v2.0 — Çekirdek Simülasyon Motoru ve Merkezi State Yönetimi
 * Sistemler:
 * 1. Tedarikçi (AnadoluToptan, GlobalTedarik), Depo Kapasitesi/Kira & Kargo Anlaşmaları
 * 2. Canlı Piyasa, Sanal AI Rakipler, Mevsimsellik, Enflasyon & Rastgele Olaylar
 * 3. Nakit Akışı (Valör Havuzu) & NovaBank Ticari Kredi Sistemi
 * 4. Canlı Müşteri Soruları, İade İnceleme (Sağlam/Hasarlı) & Telafi Kuponu
 * 5. Marka Tescili, Ar-Ge, Başarım Rozetleri & Tam JSON Yedekleme
 */

const STORAGE_KEY = 'ticaretcore_omnisim_state_v2';

const SECTORS = {
  elektronik: { id: 'elektronik', name: 'Elektronik', icon: 'cpu', defaultVat: 20, defaultComm: 3.5, baseReturnRate: 0.045, baseDelayRate: 0.04, avgShipping: 85, color: '#4f46e5' },
  giyim: { id: 'giyim', name: 'Giyim & Moda', icon: 'shirt', defaultVat: 10, defaultComm: 4.5, baseReturnRate: 0.11, baseDelayRate: 0.05, avgShipping: 65, color: '#ec4899' },
  kozmetik: { id: 'kozmetik', name: 'Kozmetik & Kişisel Bakım', icon: 'sparkles', defaultVat: 20, defaultComm: 4.0, baseReturnRate: 0.035, baseDelayRate: 0.04, avgShipping: 60, color: '#a855f7' },
  ev: { id: 'ev', name: 'Ev & Yaşam', icon: 'armchair', defaultVat: 20, defaultComm: 3.5, baseReturnRate: 0.05, baseDelayRate: 0.06, avgShipping: 110, color: '#f59e0b' },
  supermarket: { id: 'supermarket', name: 'Süpermarket & Gıda', icon: 'shopping-basket', defaultVat: 1, defaultComm: 2.5, baseReturnRate: 0.015, baseDelayRate: 0.03, avgShipping: 55, color: '#10b981' },
  kitap: { id: 'kitap', name: 'Kitap & Hobi', icon: 'book-open', defaultVat: 0, defaultComm: 3.0, baseReturnRate: 0.02, baseDelayRate: 0.035, avgShipping: 50, color: '#06b6d4' }
};

const CARRIERS = [
  { id: 'hizlikargo', name: 'HızlıKargo', delayFactor: 1.0, costMultiplier: 1.0 },
  { id: 'jetteslimat', name: 'JetTeslimat', delayFactor: 0.55, costMultiplier: 1.18 },
  { id: 'yildizkargo', name: 'YıldızKargo', delayFactor: 1.35, costMultiplier: 0.88 },
  { id: 'velolojistik', name: 'VeloLojistik', delayFactor: 0.9, costMultiplier: 1.05 }
];

const SUPPLIERS = [
  { id: 'anadolutoptan', name: 'AnadoluToptan', desc: 'Yerli üretici ağı • Hızlı tedarik', costFactor: 1.0 },
  { id: 'globaltedarik', name: 'GlobalTedarik', desc: 'İthalat merkezi • Yüksek adet avantajı', costFactor: 0.94 },
  { id: 'egetoptan', name: 'EgeToptan', desc: 'Bölgesel dağıtım • Düşük risk', costFactor: 0.98 }
];

const WAREHOUSE_TIERS = [
  { id: 'starter', name: 'Başlangıç Deposu', capacity: 100, monthlyRent: 1500, upgradeCost: 0 },
  { id: 'medium', name: 'Orta Ölçekli Depo', capacity: 350, monthlyRent: 4200, upgradeCost: 8500 },
  { id: 'large', name: 'Büyük Lojistik Merkezi', capacity: 1000, monthlyRent: 9500, upgradeCost: 24000 },
  { id: 'mega', name: 'Mega Dağıtım Hub', capacity: 3000, monthlyRent: 22000, upgradeCost: 55000 }
];

const CARRIER_CONTRACTS = [
  { tier: 0, name: 'Standart Tarife', minShipped: 0, discountPct: 0 },
  { tier: 1, name: 'Bronz Kargo Anlaşması', minShipped: 10, discountPct: 10 },
  { tier: 2, name: 'Gümüş Kargo Anlaşması', minShipped: 30, discountPct: 18 },
  { tier: 3, name: 'Altın Kargo Anlaşması', minShipped: 75, discountPct: 25 },
  { tier: 4, name: 'Platin Lojistik Protokolü', minShipped: 150, discountPct: 32 }
];

const COMPETITOR_TEMPLATES = {
  elektronik: ['TeknoZirve', 'VoltPazar', 'DijitalKüp'],
  giyim: ['StilAtölye', 'ModaKumaş', 'VitriniPro'],
  kozmetik: ['PırıltıSepeti', 'DoğalÖz', 'BakımMerkezi'],
  ev: ['YuvaTasarım', 'DekorHane', 'KonforEv'],
  supermarket: ['TazeSepet', 'AnadoluMarket', 'HızlıBakkal'],
  kitap: ['SayfaDünyası', 'HobiAtölyesi', 'KültürDurağı']
};

const BANK_OFFERS = [
  { id: 'loan_25k', bank: 'NovaBank', name: 'KOBİ Başlangıç Kredisi', amount: 25000, interestPct: 14, installments: 6 },
  { id: 'loan_50k', bank: 'NovaBank', name: 'Büyüme & Stok Kredisi', amount: 50000, interestPct: 18, installments: 10 },
  { id: 'loan_100k', bank: 'NovaBank', name: 'Ticari Genişleme Paketi', amount: 100000, interestPct: 22, installments: 12 }
];

const HR_ROLES = [
  { id: 'support', name: 'Müşteri Temsilcisi', monthlySalary: 18000, desc: 'Müşteri sorularını otomatik yanıtlar, dönüşümü korur.', icon: 'headphones' },
  { id: 'warehouse_staff', name: 'Depo & Paketleme Personeli', monthlySalary: 19500, desc: 'Sipariş hazırlama ve kargo çıkış hızını 2x artırır.', icon: 'package-check' },
  { id: 'marketing_pro', name: 'Performans Pazarlama Uzmanı', monthlySalary: 24000, desc: 'Kreatif performansını +%18 artırır, CPC maliyetini %10 düşürür.', icon: 'line-chart' }
];

const WORKSHOPS = [
  { id: 'anadolu_atolye', name: 'Anadolu Özel Üretim Atölyesi', costMult: 0.70, leadSec: 45, minQty: 50 },
  { id: 'marmara_fason', name: 'Marmara Fason Üretim Tesisi', costMult: 0.64, leadSec: 75, minQty: 100 },
  { id: 'izmir_butik', name: 'Ege Kalite Üretim Atölyesi', costMult: 0.68, leadSec: 55, minQty: 50 }
];

const ACHIEVEMENTS_DEF = [
  { id: 'first_order', name: 'İlk Satış Heyecanı', desc: 'Mağazada ilk siparişi al', target: 1, metric: 'orders', icon: 'shopping-bag' },
  { id: 'rev_100k', name: 'İlk 100.000 ₺ Ciro', desc: 'Toplam 100.000 TL ciroya ulaş', target: 100000, metric: 'revenue', icon: 'award' },
  { id: 'five_star', name: '5 Yıldızlı Mağaza', desc: 'En az 5 yorumla 4.7+ puan yakala', target: 4.7, metric: 'rating', icon: 'star' },
  { id: 'no_return_50', name: 'İadesiz 50 Sipariş', desc: 'Peş peşe 50 iadesiz sipariş serisi', target: 50, metric: 'streak', icon: 'shield-check' },
  { id: 'brand_owner', name: 'Tescilli Marka', desc: 'Marka Tescili belgesini al', target: 1, metric: 'brand', icon: 'badge-check' },
  { id: 'wholesale_king', name: 'Toptan Kralı', desc: '350+ kapasiteli depoya geç', target: 350, metric: 'capacity', icon: 'warehouse' }
];

const CEO_DECISIONS_POOL = [
  {
    id: 'wholesale_flash',
    title: 'Toptancı Fırsatı (AnadoluToptan)',
    desc: 'AnadoluToptan elinde kalan 60 adet ürünü %35 indirimle teklif ediyor ancak peşin ödeme istiyor.',
    options: [
      { label: 'Peşin Kabul Et (60 Adet)', effect: 'cash_stock_60' },
      { label: 'Yarısını Al (30 Adet)', effect: 'cash_stock_30' },
      { label: 'Reddet', effect: 'none' }
    ]
  },
  {
    id: 'weather_delay',
    title: 'Kargo Gecikmesi Krizi',
    desc: 'Olumsuz hava koşulları nedeniyle gönderiler gecikti ve müşteriler şikayet açtı.',
    options: [
      { label: '%15 Özür Kuponu Gönder (-1.000 TL, +Puan)', effect: 'coupon_save' },
      { label: 'Müşteri Temsilcilerine Arat (-300 TL)', effect: 'call_save' },
      { label: 'Bekle (Puan Riski)', effect: 'rating_drop' }
    ]
  },
  {
    id: 'creator_review',
    title: 'Viral İnceleme Fırsatı',
    desc: 'Bağımsız bir içerik üreticisi ürününü detaylı incelemek istiyor.',
    options: [
      { label: 'Ürün + 1.500 TL Bütçe Gönder (+Büyük Trafik)', effect: 'viral_big' },
      { label: 'Sadece Numune Ürün Gönder (+Orta Trafik)', effect: 'viral_med' },
      { label: 'Reddet', effect: 'none' }
    ]
  },
  {
    id: 'b2b_bulk',
    title: 'Kurumsal Toplu Alım Talebi',
    desc: 'Bir teknoloji ofisi 20 adet toplu alım için %12 iskonto talep ediyor.',
    options: [
      { label: 'Teklifi Onayla (+Hızlı Ciro)', effect: 'b2b_accept' },
      { label: 'İskontosuz Fiyat Öner', effect: 'b2b_counter' },
      { label: 'Reddet', effect: 'none' }
    ]
  },
  {
    id: 'guvenode_promo',
    title: 'GüvenÖde Komisyon İndirimi',
    desc: 'GüvenÖde altyapısı 2.000 TL peşin protokol ile ürün komisyonlarını %0.5 düşürmeyi teklif ediyor.',
    options: [
      { label: 'Protokolü İmzala (-2.000 TL)', effect: 'comm_cut' },
      { label: 'Mevcut Tarifeden Devam Et', effect: 'none' }
    ]
  },
  {
    id: 'raw_crisis',
    title: 'Tedarik Zinciri Aksaması',
    desc: 'GlobalTedarik sevkiyatında gecikme bildirdi. Yerli üretici %10 pahalı ama anında teslim ediyor.',
    options: [
      { label: 'Yerli Üreticiye Geç (-800 TL, +Hız)', effect: 'local_switch' },
      { label: 'Tedarikçiyi Bekle', effect: 'rating_drop' }
    ]
  },
  {
    id: 'ad_review',
    title: 'Reklam Kreatifi İncelemesi',
    desc: 'Otomatik reklam denetimi kreatif başlığınızda güncelleme istiyor.',
    options: [
      { label: 'Hızlı Kreatif Yenile (-500 TL, +Performans)', effect: 'ad_boost' },
      { label: 'Olduğu Gibi Bırak', effect: 'none' }
    ]
  },
  {
    id: 'warehouse_discount',
    title: 'Depo Kira İndirimi Teklifi',
    desc: 'Depo yöneticiniz 3.000 TL ön ödeme karşılığında aylık kiranızı %20 düşürmeyi öneriyor.',
    options: [
      { label: 'Ön Ödeme Yap (-3.000 TL, -%20 Kira)', effect: 'rent_cut' },
      { label: 'Aylık Ödemeye Devam', effect: 'none' }
    ]
  },
  {
    id: 'loyalty_vip',
    title: 'VIP Müşteri Sadakat Kulübü',
    desc: 'Tekrar alışveriş yapan müşteriler için özel puan kulübü kurulsun mu?',
    options: [
      { label: 'VIP Kulübü Kur (-1.200 TL, +Sadakat)', effect: 'vip_club' },
      { label: 'Şimdilik Ertele', effect: 'none' }
    ]
  }
];

const RANDOM_EVENTS_POOL = [
  { id: 'carrier_jam', title: 'Kargo Yoğunluğu', msg: 'Kargo firmalarında bölgesel yoğunluk var, teslimatlar bir süre gecikebilir.', type: 'warn', trafficMult: 0.92, delayBoost: 0.12, costMult: 1.0, durationSec: 90 },
  { id: 'viral_creator', title: 'Organik Fenomen Paylaşımı!', msg: 'Bir sosyal medya içerik üreticisi ürününü organik paylaştı, trafik %200 arttı!', type: 'order', trafficMult: 3.0, delayBoost: 0, costMult: 1.0, durationSec: 60 },
  { id: 'raw_material', title: 'Hammadde Maliyet Krizi', msg: 'Tedarikçilerde hammadde krizi çıktı, toptan maliyetler geçici olarak %8 arttı.', type: 'warn', trafficMult: 1.0, delayBoost: 0, costMult: 1.08, durationSec: 120 },
  { id: 'payday_rush', title: 'Maaş Günü Hareketliliği', msg: 'Ay başı alışveriş dalgası başladı, dönüşüm oranları yükseldi.', type: 'info', trafficMult: 1.45, delayBoost: 0, costMult: 1.0, durationSec: 90 }
];

const CUSTOMER_QUESTIONS_POOL = [
  { q: 'Kargom bugün içinde kargoya verilir mi?', goodReply: 'Evet, saat 16:00 öncesi siparişler aynı gün kargolanır.' },
  { q: 'Ürünün kalıbı ve ölçüleri standart mı?', goodReply: 'Evet, tam kalıptır ve ürün sayfasındaki ölçü tablosuyla birebir uyumludur.' },
  { q: 'Paketleme hasar görmemesi için özenli mi yapılıyor?', goodReply: 'Tüm gönderilerimiz çift kat koruyucu ambalaj ile sevk edilmektedir.' },
  { q: 'Garanti ve iade koşulları nasıl işliyor?', goodReply: '14 gün koşulsuz iade ve resmi üretici garantisi kapsamındadır.' }
];

const AD_OBJECTIVES = [
  { id: 'sales', name: 'Satış Dönüşümü' },
  { id: 'awareness', name: 'Marka Bilinirliği' },
  { id: 'recovery', name: 'Sepet Kurtarma' }
];

const AD_SET_AUDIENCES = [
  { id: 'young_18_30', name: '18-30 Yaş Genç Kitle', cpcMult: 0.90, convMult: 1.08 },
  { id: 'tech_interest', name: 'Sektör & Teknoloji İlgilileri', cpcMult: 1.05, convMult: 1.25 },
  { id: 'cart_abandoners', name: 'Sepeti Terk Edenler (Retargeting)', cpcMult: 1.25, convMult: 1.48 },
  { id: 'broad', name: 'Geniş Keşif Kitlesi', cpcMult: 0.80, convMult: 0.88 }
];

const AD_FORMATS_V3 = {
  short_video: { id: 'short_video', name: 'Kısa Video Reklamı', ctrMult: 1.45, convMult: 1.15, prodCost: 400, ticketMult: 1.0, returnMult: 1.0, desc: 'Yüksek CTR, 400 TL üretim maliyeti' },
  catalog: { id: 'catalog', name: 'Ürün Kartı / Katalog Reklamı', ctrMult: 1.12, convMult: 1.22, prodCost: 150, ticketMult: 1.0, returnMult: 1.0, desc: 'Dengeli dönüşüm, 150 TL üretim' },
  discount: { id: 'discount', name: 'İndirim & Fırsat Görseli', ctrMult: 1.28, convMult: 1.32, prodCost: 100, ticketMult: 0.90, returnMult: 1.0, desc: 'Hızlı sipariş, düşük sepet ort., 100 TL' },
  ugc_review: { id: 'ugc_review', name: 'Kullanıcı Deneyimi / Yorum Reklamı', ctrMult: 1.20, convMult: 1.35, prodCost: 250, ticketMult: 1.0, returnMult: 0.70, desc: 'Yüksek güven, düşük iade, 250 TL' }
};

const AD_CHANNELS = {
  sosyal: { id: 'sosyal', name: 'Sosyal Medya Reklamları', baseCtr: 0.018, cpcBase: 3.2, icon: 'share-2' },
  arama: { id: 'arama', name: 'Arama Motoru Reklamları', baseCtr: 0.034, cpcBase: 5.5, icon: 'search' },
  fenomen: { id: 'fenomen', name: 'Fenomen (Influencer) İşbirliği', baseCtr: 0.026, cpcBase: 4.1, icon: 'users' },
  kupon: { id: 'kupon', name: 'İndirim Kuponu Kampanyası', baseCtr: 0.022, cpcBase: 3.6, icon: 'ticket' }
};

const CREATIVE_FORMATS = {
  ugc: { id: 'ugc', name: 'UGC (Kullanıcı Deneyimi Videosu)', ctrMult: 1.35, convMult: 1.25 },
  reels: { id: 'reels', name: 'Kısa Video / Reels', ctrMult: 1.28, convMult: 1.1 },
  carousel: { id: 'carousel', name: 'Ürün Karuseli (Carousel)', ctrMult: 1.12, convMult: 1.18 },
  statik: { id: 'statik', name: 'Statik Görsel', ctrMult: 0.92, convMult: 0.95 }
};

const CREATIVE_HOOKS = {
  fiyat: { id: 'fiyat', name: 'Fiyat & İndirim Odaklı' },
  problem: { id: 'problem', name: 'Problem & Çözüm Odaklı' },
  sosyal_kanit: { id: 'sosyal_kanit', name: 'Sosyal Kanıt & Yorum Odaklı' },
  kalite: { id: 'kalite', name: 'Premium & Kalite Odaklı' }
};

const AUDIENCES = {
  genis: { id: 'genis', name: 'Geniş Kitle', cpcMult: 0.85, convMult: 0.9 },
  ilgi: { id: 'ilgi', name: 'Sektöre Özel İlgi Alanı', cpcMult: 1.0, convMult: 1.2 },
  retargeting: { id: 'retargeting', name: 'Yeniden Pazarlama (Retargeting)', cpcMult: 1.25, convMult: 1.45 }
};

const ORDER_STATUSES = ['Yeni Sipariş', 'Hazırlanıyor', 'Kargoya Verildi', 'Teslim Edildi', 'İade Talebi', 'İptal'];

const TURKISH_FIRST_NAMES = ['Ayşe', 'Mehmet', 'Zeynep', 'Caner', 'Elif', 'Burak', 'Selin', 'Emre', 'Deniz', 'Merve', 'Kerem', 'Gamze', 'Onur', 'Büşra', 'Tolga', 'Ece', 'Hakan', 'İrem', 'Arda', 'Damla'];
const TURKISH_LAST_NAMES = ['Yılmaz', 'Kaya', 'Demir', 'Öztürk', 'Şahin', 'Aydın', 'Çelik', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Çetin', 'Kara', 'Koç', 'Kurt', 'Özkan', 'Şimşek', 'Polat'];
const POSITIVE_COMMENTS = ['Ürün tam beklediğim gibi, paketleme çok özenliydi.', 'Fiyat/performans harika, ertesi gün elime ulaştı.', 'Satıcı çok ilgili, güvenle alışveriş yapabilirsiniz.', 'Kalitesi gerçekten çok iyi, tavsiye ederim.'];
const NEUTRAL_COMMENTS = ['Ürün fena değil ama kargo biraz gecikti.', 'İdare eder, fiyatına göre normal kalite.'];
const NEGATIVE_COMMENTS = ['Kargo çok geç geldi, teslimat sürecinden memnun kalmadım.', 'Beklentimin altında kaldı, iade etmeyi düşünüyorum.'];

function generateId(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function formatTRY(amount) {
  const val = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);
}

function formatCompactTRY(amount) {
  const val = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.round(val)) + ' TL';
}

function getCurrentSeason() {
  const now = new Date();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  if (m === 11) return { name: 'Efsane Kasım Dönemi', demandMult: 2.5, cpcMult: 1.55, badge: 'bg-rose-100 text-rose-700' };
  if (m === 12 && d >= 15) return { name: 'Yılbaşı Alışveriş Sezonu', demandMult: 2.2, cpcMult: 1.4, badge: 'bg-amber-100 text-amber-800' };
  if (m === 9) return { name: 'Okula Dönüş Sezonu', demandMult: 1.8, cpcMult: 1.25, badge: 'bg-sky-100 text-sky-700' };
  if (m === 4 || m === 6) return { name: 'Bayram Alışveriş Dönemi', demandMult: 2.1, cpcMult: 1.35, badge: 'bg-emerald-100 text-emerald-700' };
  return { name: 'Normal Piyasa Sezonu', demandMult: 1.0, cpcMult: 1.0, badge: 'bg-slate-100 text-slate-700' };
}

const STOREFRONT_THEMES = [
  { id: 'standard', name: 'Standart Izgara', cost: 0, convBonus: 0, score: 20, bestSectors: ['supermarket', 'kitap'], desc: 'Ücretsiz temel ürün ızgarası' },
  { id: 'minimalist', name: 'Modern Minimalist', cost: 2500, convBonus: 8, score: 40, bestSectors: ['elektronik', 'kitap'], desc: '+%8 dönüşüm, ferah kart yapısı' },
  { id: 'luxury', name: 'Lüks Butik Vitrini', cost: 7500, convBonus: 18, score: 55, bestSectors: ['giyim', 'kozmetik'], desc: '+%18 dönüşüm, editoryal görünüm' },
  { id: 'ultra', name: 'Ultra Akıllı Dinamik Vitrin', cost: 15000, convBonus: 30, score: 65, bestSectors: ['elektronik', 'ev', 'giyim', 'kozmetik'], desc: '+%30 dönüşüm, tam dinamik vitrin' }
];

const STOREFRONT_PALETTES = [
  { id: 'petrol', name: 'Derin Petrol', grad: 'linear-gradient(135deg, #111827 0%, #0F766E 100%)', accent: '#0D9488' },
  { id: 'obsidian', name: 'Obsidyen & Altın', grad: 'linear-gradient(135deg, #090D16 0%, #92400E 100%)', accent: '#D97706' },
  { id: 'emerald', name: 'Zümrüt Vadi', grad: 'linear-gradient(135deg, #064E3B 0%, #10B981 100%)', accent: '#059669' },
  { id: 'coral', name: 'Sıcak Mercan', grad: 'linear-gradient(135deg, #881337 0%, #F43F5E 100%)', accent: '#E11D48' },
  { id: 'royal', name: 'Gece Safiri', grad: 'linear-gradient(135deg, #1E1B4B 0%, #3B82F6 100%)', accent: '#2563EB' }
];

function getTimeOfDayMultiplier() {
  const h = new Date().getHours();
  if (h >= 19 && h <= 23) return { mult: 1.45, label: 'Zirve Akşam Saati (1.45x)' };
  if (h >= 9 && h < 19) return { mult: 1.0, label: 'Normal Gün İçi (1.0x)' };
  if (h >= 2 && h <= 6) return { mult: 0.45, label: 'Sakin Gece Saati (0.45x)' };
  return { mult: 0.75, label: 'Geçiş Saati (0.75x)' };
}

function getBulkDiscountPct(qty) {
  if (qty >= 100) return 15;
  if (qty >= 50) return 10;
  if (qty >= 20) return 5;
  return 0;
}

function calculateUnitEconomics(product, store = null) {
  const salePrice = Math.max(0, Number(product.salePrice) || 0);
  const rawCost = Math.max(0, Number(product.costPrice) || 0);
  const costPrice = store?.businessModel === 'dropshipping' ? rawCost * 1.18 : rawCost;
  const vatRate = Math.max(0, Number(product.vatRate) || 0);
  const commRate = Math.min(5, Math.max(2, Number(product.commRate) || 3.5));
  const rawShipping = Math.max(0, Number(product.shippingCost) || 0);
  const discountPct = store?.carrierContract?.discountPct || 0;
  const shippingCost = rawShipping * (1 - discountPct / 100);
  const marketAvg = Math.max(1, Number(product.marketAvg) || salePrice || 1);

  const vatAmount = salePrice - (salePrice / (1 + vatRate / 100));
  const commAmount = salePrice * (commRate / 100);
  const netProfit = salePrice - costPrice - vatAmount - commAmount - shippingCost;
  const marginPct = salePrice > 0 ? (netProfit / salePrice) * 100 : 0;

  const priceRatio = salePrice / marketAvg;
  let priceScore = 1.0;
  if (priceRatio <= 0.85) priceScore = 1.45;
  else if (priceRatio <= 1.0) priceScore = 1.0 + (1.0 - priceRatio) * 1.8;
  else if (priceRatio <= 1.25) priceScore = Math.max(0.22, 1.0 - (priceRatio - 1.0) * 2.8);
  else priceScore = 0.08;

  return { salePrice, costPrice, vatRate, vatAmount, commRate, commAmount, shippingCost, netProfit, marginPct, priceRatio, priceScore };
}

function evaluateCreativePerformance(store, campaign) {
  const format = CREATIVE_FORMATS[campaign.creativeFormat] || CREATIVE_FORMATS.statik;
  const aud = AUDIENCES[campaign.audience] || AUDIENCES.genis;
  const activeProducts = store.products.filter(p => p.active && p.stock > 0);

  let avgPriceRatio = 1.0;
  if (activeProducts.length > 0) {
    avgPriceRatio = activeProducts.reduce((sum, p) => sum + calculateUnitEconomics(p, store).priceRatio, 0) / activeProducts.length;
  }

  let hookMult = 1.0;
  if (campaign.creativeHook === 'fiyat') hookMult = avgPriceRatio <= 1.0 ? 1.35 : avgPriceRatio <= 1.15 ? 0.85 : 0.45;
  else if (campaign.creativeHook === 'problem') hookMult = (store.sector === 'elektronik' || store.sector === 'ev' || store.sector === 'kozmetik') ? 1.3 : 1.05;
  else if (campaign.creativeHook === 'sosyal_kanit') hookMult = (store.reviews.length >= 2 && store.rating >= 4.2) ? 1.35 : 0.72;
  else if (campaign.creativeHook === 'kalite') hookMult = avgPriceRatio >= 0.95 ? 1.18 : 0.95;

  let audienceMult = aud.convMult;
  if (campaign.audience === 'retargeting' && (store.funnel?.clicks || 0) < 15) audienceMult = 0.55;

  const hasCreativeImg = Boolean(campaign.creativeImage);
  const visualCtrMult = hasCreativeImg ? 1.28 : 0.72;
  const visualConvMult = hasCreativeImg ? 1.15 : 0.80;

  const photoRatio = activeProducts.length > 0 ? activeProducts.filter(p => Boolean(p.image)).length / activeProducts.length : 0;
  const productPhotoMult = 0.85 + (photoRatio * 0.30);

  const hasMarketingPro = store.hr?.hired?.includes('marketing_pro');
  const hrCreativeMult = hasMarketingPro ? 1.18 : 1.0;
  const creativeScore = Number((format.ctrMult * format.convMult * hookMult * audienceMult * visualCtrMult * visualConvMult * productPhotoMult * hrCreativeMult).toFixed(2));
  return { creativeScore, ctrMult: format.ctrMult * visualCtrMult, cpcMult: aud.cpcMult * (hasMarketingPro ? 0.90 : 1.0), hookMult, hasCreativeImg };
}

function migrateStore(store) {
  if (!store.funnel) store.funnel = { impressions: 0, clicks: 0, addToCart: 0, _impAcc: 0, _clickAcc: 0 };
  if (!store.finance) store.finance = { availableBalance: 25000, pendingBalance: 0, personalWealth: 0, valorQueue: [], loans: [], ledger: [] };
  if (typeof store.finance.personalWealth !== 'number') store.finance.personalWealth = 0;
  if (!Array.isArray(store.finance.ledger)) store.finance.ledger = [];
  if (!Array.isArray(store.storefrontFeed)) store.storefrontFeed = [];
  if (!store.warehouse) store.warehouse = { tierId: 'starter', capacity: 100, monthlyRent: 1500, rentAccrued: 0 };
  if (!store.carrierContract) store.carrierContract = { tier: 0, discountPct: 0, shippedCount: 0 };
  if (!store.market) {
    const names = COMPETITOR_TEMPLATES[store.sector] || COMPETITOR_TEMPLATES.elektronik;
    store.market = {
      inflationIndex: 1.0,
      competitors: names.map((n, idx) => ({ name: n, priceIndex: Number((0.94 + Math.random() * 0.14).toFixed(2)), inStock: true, revenue: 18000 + idx * 14000, rating: Number((4.1 + idx * 0.2).toFixed(1)) })),
      activeEvent: null,
      eventEndsAt: 0
    };
  }
  if (!store.experience) store.experience = { questions: [], brandRegistered: false, rndLevel: 0, streakNoReturn: 0 };
  if (!store.achievements) store.achievements = [];
  if (!store.hr) store.hr = { hired: [], salaryAccrued: 0 };
  if (!store.exportConfig) store.exportConfig = { enabled: false, region: 'Avrupa Bölgesi', exportOrdersCount: 0 };
  if (!store.tax) store.tax = { deductibleVat: 0, paidTotal: 0, onTimeCount: 0, loanInterestDiscount: 0 };
  if (!store.productionQueue) store.productionQueue = [];
  if (!store.conversion) store.conversion = { freeShippingThreshold: 0, bundles: [], flashSaleEndsAt: 0, flashDiscountPct: 15 };
  if (!store.algorithm) store.algorithm = { studioLevel: 0, cpcBid: 3.5, aiAvgBid: 4.2 };
  if (!store.crm) store.crm = { abandonedCarts: 0, autoRecovery: false, lastBlastAt: 0, repeatOrders: 0 };
  if (!store.unboxing) store.unboxing = { fastApprovedCount: 0, fastSellerBadge: false, customBox: false };
  if (!store.liveShopping) store.liveShopping = { active: false, endsAt: 0, viewers: 0, title: '' };
  if (!store.showroom) store.showroom = { opened: false, monthlyRent: 12000 };
  if (!store.valuation) store.valuation = { investorTaken: false, investorEquityPct: 0 };
  if (!store.businessModel) store.businessModel = 'stocked';
  if (!store.lastBoardReportAt) store.lastBoardReportAt = store.createdAt || Date.now();
  if (!store.ceoBoostUntil) store.ceoBoostUntil = 0;
  if (!store.storefrontDesign) {
    store.storefrontDesign = {
      themeId: 'standard',
      unlockedThemes: ['standard'],
      paletteId: 'petrol',
      bannerText: 'Yeni Sezon Özel Seçkisi & Hızlı Teslimat',
      badges: { reviewsShowcase: false, liveSaleBubble: false, trustStrip: false },
      speedOptimized: false
    };
  }
  (store.market?.competitors || []).forEach((c, idx) => {
    if (typeof c.revenue !== 'number') c.revenue = 18000 + idx * 14000;
    if (typeof c.rating !== 'number') c.rating = Number((4.1 + idx * 0.2).toFixed(1));
  });
  if (Array.isArray(store.campaigns)) {
    store.campaigns.forEach(c => {
      if (!Array.isArray(c.adSets)) {
        c.objective = c.objective || 'sales';
        c.pausedReason = c.pausedReason || '';
        c.expanded = c.expanded !== false;
        c.adSets = [{
          id: generateId('aset'),
          name: 'Varsayılan Reklam Seti',
          audience: 'tech_interest',
          dailyLimit: c.dailyBudget || 300,
          targetProductId: '',
          active: c.active !== false,
          expanded: true,
          ads: [{
            id: generateId('ad'),
            name: c.creativeTitle || 'Ana Kreatif',
            format: 'catalog',
            headline: c.creativeTitle || c.name,
            image: c.creativeImage || '',
            active: true,
            learningSecondsLeft: c.learningSecondsLeft || 0,
            spent: c.spent || 0,
            impressions: c.impressions || 0,
            clicks: c.clicks || 0,
            ordersCount: 0,
            revenue: 0
          }]
        }];
      }
    });
  }
  return store;
}

function createInitialState() {
  return {
    activeStoreId: null,
    lastTimestamp: Date.now(),
    settings: { viewMode: 'desktop', theme: 'light', soundEnabled: true, browserNotifications: false },
    totalExitedWealth: 0,
    stores: [],
    notifications: []
  };
}

class SimulationEngine {
  constructor() {
    this.state = this.loadState();
    this.listeners = new Set();
    this.orderCallbacks = new Set();
    this.offlineCallbacks = new Set();
    this.ceoCallbacks = new Set();
    this.tickTimer = null;
    this.audioCtx = null;
    this.orderSeq = 1000;
  }

  loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.stores)) {
          parsed.stores = parsed.stores.map(migrateStore);
          return parsed;
        }
      }
    } catch (e) {}
    const fresh = createInitialState();
    this.saveState(fresh);
    return fresh;
  }

  saveState(targetState = this.state) {
    try {
      targetState.lastTimestamp = Date.now();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(targetState));
    } catch (e) {}
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onNewOrder(fn) {
    this.orderCallbacks.add(fn);
    return () => this.orderCallbacks.delete(fn);
  }

  onOfflineSummary(fn) {
    this.offlineCallbacks.add(fn);
    return () => this.offlineCallbacks.delete(fn);
  }

  onCeoDecision(fn) {
    this.ceoCallbacks.add(fn);
    return () => this.ceoCallbacks.delete(fn);
  }

  notifyUI() {
    this.saveState();
    this.listeners.forEach(fn => {
      try { fn(this.state); } catch (e) {}
    });
  }

  getActiveStore() {
    if (!this.state.stores || this.state.stores.length === 0) return null;
    return this.state.stores.find(s => s.id === this.state.activeStoreId) || this.state.stores[0];
  }

  setActiveStore(storeId) {
    if (this.state.stores.some(s => s.id === storeId)) {
      this.state.activeStoreId = storeId;
      this.notifyUI();
    }
  }

  getTotalStock(store) {
    return store.products.reduce((sum, p) => sum + (p.stock || 0), 0);
  }

  createStore({ name, sector, defaultCarrier, initialBalance = 25000, businessModel = 'stocked' }) {
    const sec = SECTORS[sector] || SECTORS.elektronik;
    const startBal = Math.max(0, Number(initialBalance) || 0);
    const newStore = migrateStore({
      id: generateId('store'),
      name: name.trim(),
      sector: sec.id,
      defaultCarrier: defaultCarrier || 'hizlikargo',
      businessModel: businessModel === 'dropshipping' ? 'dropshipping' : 'stocked',
      warehouse: businessModel === 'dropshipping'
        ? { tierId: 'dropship', capacity: 9999, monthlyRent: 0, rentAccrued: 0 }
        : { tierId: 'starter', capacity: 100, monthlyRent: 1500, rentAccrued: 0 },
      rating: 5.0,
      ratingCount: 0,
      createdAt: Date.now(),
      finance: { availableBalance: startBal, pendingBalance: 0, personalWealth: 0, valorQueue: [], loans: [], ledger: [] },
      stats: { revenue: 0, netProfit: 0, adSpend: 0, cogs: 0, vatTotal: 0, commTotal: 0, shippingTotal: 0, returnLoss: 0, ordersCount: 0, returnsCount: 0 },
      products: [],
      campaigns: [],
      orders: [],
      reviews: [],
      chartHistory: [{ label: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }), revenue: 0, expense: 0 }]
    });
    this.state.stores.push(newStore);
    this.state.activeStoreId = newStore.id;
    this.addNotification(newStore.id, newStore.name, 'Mağaza Kuruldu', `${newStore.name} (${sec.name}) ${formatCompactTRY(startBal)} başlangıç sermayesi ile kuruldu.`, 'info');
    this.notifyUI();
    return newStore;
  }

  addProduct(storeId, productData) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return null;
    const qty = Math.max(0, parseInt(productData.stock, 10) || 0);
    if (this.getTotalStock(store) + qty > store.warehouse.capacity) {
      return { error: 'Depo kapasitesi dolu! Daha fazla stok eklemek için deponuzu büyütün.' };
    }
    const isDropship = store.businessModel === 'dropshipping';
    const unitCost = Math.max(0, Number(productData.costPrice) || 0);
    const totalProcurementCost = isDropship ? 0 : (unitCost * qty);
    if (store.finance.availableBalance < totalProcurementCost) {
      return { error: `Yetersiz Bakiye! Bu stok alımı için ${formatTRY(totalProcurementCost)} gerekiyor.` };
    }
    if (totalProcurementCost > 0) {
      store.finance.availableBalance -= totalProcurementCost;
      store.finance.ledger.unshift({
        id: generateId('ldg'),
        type: 'expense',
        title: 'Stok / Tedarik Gideri',
        detail: `${qty} adet ${productData.name.trim()}`,
        amount: -totalProcurementCost,
        createdAt: Date.now()
      });
      if (store.finance.ledger.length > 80) store.finance.ledger.pop();
    }
    const prod = {
      id: generateId('prod'),
      name: productData.name.trim(),
      sector: productData.sector || store.sector,
      costPrice: Number(productData.costPrice) || 0,
      salePrice: Number(productData.salePrice) || 0,
      marketAvg: Number(productData.marketAvg) || Number(productData.salePrice) || 100,
      vatRate: Number(productData.vatRate) || 0,
      commRate: Math.min(5, Math.max(2, Number(productData.commRate) || 3.5)),
      shippingCost: Number(productData.shippingCost) || 0,
      stock: qty,
      image: productData.image || '',
      active: productData.active !== false
    };
    store.products.unshift(prod);
    this.notifyUI();
    return prod;
  }

  updateProduct(storeId, productId, updates) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    const idx = store.products.findIndex(p => p.id === productId);
    if (idx !== -1) {
      store.products[idx] = { ...store.products[idx], ...updates };
      this.notifyUI();
    }
  }

  deleteProduct(storeId, productId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.products = store.products.filter(p => p.id !== productId);
    this.notifyUI();
  }

  buyWholesaleStock(storeId, productId, supplierId, quantity) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const prod = store.products.find(p => p.id === productId);
    if (!prod) return { error: 'Ürün bulunamadı.' };

    const qty = Math.max(1, parseInt(quantity, 10) || 0);
    if (this.getTotalStock(store) + qty > store.warehouse.capacity) {
      return { error: `Depo kapasitesi yetersiz (${this.getTotalStock(store)}/${store.warehouse.capacity}). Önce deponuzu yükseltin.` };
    }

    const sup = SUPPLIERS.find(s => s.id === supplierId) || SUPPLIERS[0];
    const discountPct = getBulkDiscountPct(qty);
    const eventCostMult = store.market?.activeEvent?.costMult || 1.0;
    const unitWholesale = prod.costPrice * sup.costFactor * (store.market?.inflationIndex || 1.0) * eventCostMult * (1 - discountPct / 100);
    const totalCost = unitWholesale * qty;

    if (store.finance.availableBalance < totalCost) {
      return { error: `Kullanılabilir bakiye yetersiz (${formatTRY(store.finance.availableBalance)}). NovaBank'tan ticari kredi çekebilirsiniz.` };
    }

    store.finance.availableBalance -= totalCost;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'expense',
      title: 'Stok / Tedarik Gideri',
      detail: `${sup.name}: ${qty} adet ${prod.name}`,
      amount: -totalCost,
      createdAt: Date.now()
    });
    store.tax.deductibleVat = (store.tax.deductibleVat || 0) + (totalCost * (prod.vatRate / 100));
    prod.stock += qty;
    prod.costPrice = Number(unitWholesale.toFixed(2));
    this.addNotification(store.id, store.name, 'Toptan Alım Tamamlandı', `${sup.name} üzerinden ${qty} adet ${prod.name} (%${discountPct} iskonto) alındı.`, 'info');
    this.notifyUI();
    return { ok: true, totalCost, discountPct };
  }

  upgradeWarehouse(storeId, tierId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const tier = WAREHOUSE_TIERS.find(t => t.id === tierId);
    if (!store || !tier) return { error: 'Geçersiz depo seçimi.' };
    if (store.finance.availableBalance < tier.upgradeCost) {
      return { error: `Yetersiz bakiye. Geçiş maliyeti: ${formatTRY(tier.upgradeCost)}` };
    }
    store.finance.availableBalance -= tier.upgradeCost;
    store.warehouse.tierId = tier.id;
    store.warehouse.capacity = tier.capacity;
    store.warehouse.monthlyRent = tier.monthlyRent;
    this.checkAchievements(store);
    this.notifyUI();
    return { ok: true };
  }

  signCarrierContract(storeId, tierNum) {
    const store = this.state.stores.find(s => s.id === storeId);
    const contract = CARRIER_CONTRACTS.find(c => c.tier === tierNum);
    if (!store || !contract) return { error: 'Anlaşma bulunamadı.' };
    if (store.carrierContract.shippedCount < contract.minShipped) {
      return { error: `Bu anlaşma için en az ${contract.minShipped} kargolanmış sipariş gerekir.` };
    }
    store.carrierContract.tier = contract.tier;
    store.carrierContract.discountPct = contract.discountPct;
    this.addNotification(store.id, store.name, 'Kargo Anlaşması İmzalandı', `${contract.name} ile birim kargoda %${contract.discountPct} indirim aktif!`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  takeBankLoan(storeId, offerId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const offer = BANK_OFFERS.find(o => o.id === offerId);
    if (!store || !offer) return { error: 'Kredi paketi bulunamadı.' };
    const discount = store.tax?.loanInterestDiscount || 0;
    const effectiveInterest = Math.max(5, offer.interestPct - discount);
    const totalRepay = offer.amount * (1 + effectiveInterest / 100);
    const perInstallment = totalRepay / offer.installments;

    store.finance.availableBalance += offer.amount;
    store.finance.loans.push({
      id: generateId('loan'),
      bank: offer.bank,
      name: offer.name,
      principal: offer.amount,
      remainingTotal: totalRepay,
      installmentAmount: perInstallment,
      remainingInstallments: offer.installments
    });
    this.addNotification(store.id, store.name, 'Ticari Kredi Kullanıldı', `${offer.bank} üzerinden ${formatTRY(offer.amount)} kredi hesabınıza aktarıldı.`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  payLoanInstallment(storeId, loanId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const loan = store.finance.loans.find(l => l.id === loanId);
    if (!loan || loan.remainingInstallments <= 0) return { error: 'Aktif taksit yok.' };
    if (store.finance.availableBalance < loan.installmentAmount) {
      return { error: 'Taksit ödemesi için kullanılabilir bakiye yetersiz.' };
    }
    store.finance.availableBalance -= loan.installmentAmount;
    loan.remainingTotal = Math.max(0, loan.remainingTotal - loan.installmentAmount);
    loan.remainingInstallments -= 1;
    if (loan.remainingInstallments === 0) {
      store.finance.loans = store.finance.loans.filter(l => l.id !== loanId);
    }
    this.notifyUI();
    return { ok: true };
  }

  releaseValorEarly(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store || store.finance.pendingBalance <= 0) return;
    // Erken tahsilat %2.5 finansman kesintisi ile hemen kullanılabilir bakiyeye geçer
    const net = store.finance.pendingBalance * 0.975;
    store.finance.availableBalance += net;
    store.finance.pendingBalance = 0;
    store.finance.valorQueue = [];
    this.notifyUI();
  }

  answerCustomerQuestion(storeId, qId, answerText) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    const q = store.experience.questions.find(item => item.id === qId);
    if (q && q.status === 'pending') {
      q.status = 'answered';
      q.answer = answerText || q.goodReply;
      // Hızlı cevap sipariş dönüşüm şansı doğurur
      if (store.products.some(p => p.active && p.stock > 0) && Math.random() < 0.7) {
        this.generateOrderForStore(store, Date.now(), false);
      }
      this.notifyUI();
    }
  }

  inspectReturn(storeId, orderId, decision) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    const order = store.orders.find(o => o.id === orderId);
    if (!order || order.status !== 'İade Talebi') return;

    if (decision === 'healthy') {
      const prod = store.products.find(p => p.id === order.productId);
      if (prod && this.getTotalStock(store) + order.quantity <= store.warehouse.capacity) {
        prod.stock += order.quantity;
      }
      order.status = 'İade (Sağlam - Stoğa Alındı)';
    } else {
      store.stats.returnLoss += order.amount * 0.4;
      store.stats.netProfit -= order.amount * 0.4;
      order.status = 'İade (Hasarlı - Zarar)';
    }
    this.notifyUI();
  }

  sendCompensationCoupon(storeId, reviewId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const rev = store.reviews.find(r => r.id === reviewId);
    if (!rev || rev.compensated) return;
    if (store.finance.availableBalance < 100) return { error: 'Telafi kuponu için 100 TL bakiye gerekir.' };

    store.finance.availableBalance -= 100;
    store.stats.netProfit -= 100;
    rev.compensated = true;
    rev.rating = Math.min(5, rev.rating + 1);
    store.rating = Math.min(5, Number(((store.rating * store.ratingCount + 1) / Math.max(1, store.ratingCount)).toFixed(2)));
    this.notifyUI();
    return { ok: true };
  }

  registerBrand(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store || store.experience.brandRegistered) return { error: 'Marka zaten tescilli.' };
    if (store.finance.availableBalance < 15000) return { error: 'Marka Tescili için 15.000 TL bakiye gerekir.' };
    store.finance.availableBalance -= 15000;
    store.experience.brandRegistered = true;
    this.checkAchievements(store);
    this.addNotification(store.id, store.name, 'Marka Tescillendi!', `${store.name} artık tescilli bir marka! Müşteri güveni arttı, iadeler azaldı.`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  upgradeRnD(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const cost = 12000 * (store.experience.rndLevel + 1);
    if (store.finance.availableBalance < cost) return { error: `Ar-Ge yükseltmesi için ${formatTRY(cost)} gerekir.` };
    store.finance.availableBalance -= cost;
    store.experience.rndLevel += 1;
    this.notifyUI();
    return { ok: true };
  }

  hireOrFireHR(storeId, roleId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const role = HR_ROLES.find(r => r.id === roleId);
    if (!store || !role) return;
    const idx = store.hr.hired.indexOf(roleId);
    if (idx === -1) {
      store.hr.hired.push(roleId);
      this.addNotification(store.id, store.name, 'Personel İşe Alındı', `${role.name} ekibinize katıldı.`, 'info');
    } else {
      store.hr.hired.splice(idx, 1);
    }
    this.notifyUI();
  }

  toggleExport(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    if (!store.exportConfig.enabled) {
      if (store.stats.ordersCount < 10 && !store.experience.brandRegistered) {
        return { error: 'Mikro İhracat için en az 10 sipariş veya Marka Tescili gerekir.' };
      }
      if (store.finance.availableBalance < 5000) {
        return { error: 'İhracat gümrük aktivasyonu için 5.000 TL bakiye gerekir.' };
      }
      store.finance.availableBalance -= 5000;
      store.exportConfig.enabled = true;
      this.addNotification(store.id, store.name, 'Mikro İhracat Açıldı', `${store.exportConfig.region} için döviz bazlı yurt dışı satışları aktif!`, 'info');
    } else {
      store.exportConfig.enabled = false;
    }
    this.notifyUI();
    return { ok: true };
  }

  payTaxes(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const netVat = Math.max(0, store.stats.vatTotal - (store.tax.deductibleVat || 0) - (store.tax.paidTotal || 0));
    const incomeTax = Math.max(0, store.stats.netProfit * 0.15);
    const totalTax = netVat + incomeTax;
    if (totalTax < 10) return { error: 'Ödenecek vergi tahakkuku henüz oluşmadı.' };
    if (store.finance.availableBalance < totalTax) {
      return { error: `Vergi ödemesi için ${formatTRY(totalTax)} bakiye gerekir.` };
    }
    store.finance.availableBalance -= totalTax;
    store.tax.paidTotal += netVat;
    store.stats.netProfit -= incomeTax;
    store.tax.onTimeCount += 1;
    store.tax.loanInterestDiscount = Math.min(4, store.tax.onTimeCount * 1.5);
    this.addNotification(store.id, store.name, 'Vergi Ödendi', `${formatTRY(totalTax)} vergi ödendi. NovaBank kredi faiz indiriminiz: %${store.tax.loanInterestDiscount}`, 'info');
    this.notifyUI();
    return { ok: true, totalTax };
  }

  startFasonProduction(storeId, productId, workshopId, quantity) {
    const store = this.state.stores.find(s => s.id === storeId);
    const prod = store?.products.find(p => p.id === productId);
    const ws = WORKSHOPS.find(w => w.id === workshopId);
    if (!store || !prod || !ws) return { error: 'Geçersiz üretim seçimi.' };

    const qty = Math.max(ws.minQty, parseInt(quantity, 10) || ws.minQty);
    if (this.getTotalStock(store) + qty > store.warehouse.capacity) {
      return { error: `Depo kapasitesi yetersiz (${this.getTotalStock(store)}/${store.warehouse.capacity}).` };
    }
    const unitProdCost = prod.costPrice * ws.costMult * (store.market?.inflationIndex || 1.0);
    const totalCost = unitProdCost * qty;
    if (store.finance.availableBalance < totalCost) {
      return { error: `Fason üretim için ${formatTRY(totalCost)} bakiye gerekir.` };
    }

    store.finance.availableBalance -= totalCost;
    store.tax.deductibleVat = (store.tax.deductibleVat || 0) + (totalCost * (prod.vatRate / 100));
    store.productionQueue.push({
      id: generateId('fason'),
      productId: prod.id,
      productName: prod.name,
      workshopName: ws.name,
      quantity: qty,
      unitCost: Number(unitProdCost.toFixed(2)),
      totalSeconds: ws.leadSec,
      remainingSeconds: ws.leadSec
    });
    this.addNotification(store.id, store.name, 'Fason Üretim Başladı', `${ws.name} bandında ${qty} adet ${prod.name} üretimine başlandı.`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  setFreeShippingThreshold(storeId, threshold) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.conversion.freeShippingThreshold = Math.max(0, Number(threshold) || 0);
    this.notifyUI();
  }

  createBundle(storeId, prodId1, prodId2) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const p1 = store.products.find(p => p.id === prodId1);
    const p2 = store.products.find(p => p.id === prodId2);
    if (!p1 || !p2 || p1.id === p2.id) return { error: 'İki farklı ürün seçmelisiniz.' };
    const bundlePrice = Number(((p1.salePrice + p2.salePrice) * 0.90).toFixed(2));
    store.conversion.bundles.unshift({
      id: generateId('bnd'),
      name: `${p1.name} + ${p2.name} Avantajlı Paket`,
      prod1Id: p1.id,
      prod2Id: p2.id,
      bundlePrice
    });
    this.addNotification(store.id, store.name, 'Avantajlı Paket Oluşturuldu', `${p1.name} + ${p2.name} (%10 Paket İndirimi) yayında!`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  startFlashSale(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.conversion.flashSaleEndsAt = Date.now() + 2 * 3600 * 1000;
    this.addNotification(store.id, store.name, 'Flaş İndirim Başladı!', '2 saatlik geri sayımlı %15 Flaş İndirim kampanyası aktif!', 'order');
    this.notifyUI();
  }

  upgradeStudio(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const cost = 4000 * (store.algorithm.studioLevel + 1);
    if (store.finance.availableBalance < cost) return { error: `Stüdyo çekimi için ${formatTRY(cost)} bakiye gerekir.` };
    store.finance.availableBalance -= cost;
    store.algorithm.studioLevel += 1;
    this.addNotification(store.id, store.name, 'Stüdyo & Video Yükseltildi', `Organik vitrin sıralamanız Seviye ${store.algorithm.studioLevel} oldu!`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  setCpcBid(storeId, bid) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.algorithm.cpcBid = Math.min(15, Math.max(1.5, Number(bid) || 3.5));
    this.notifyUI();
  }

  toggleAutoCartRecovery(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.crm.autoRecovery = !store.crm.autoRecovery;
    this.notifyUI();
  }

  sendCrmBlast(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    if (store.stats.ordersCount < 3) return { error: 'CRM E-posta/SMS için en az 3 geçmiş sipariş gerekir.' };
    if (store.finance.availableBalance < 250) return { error: 'Kampanya gönderimi için 250 TL gerekir.' };
    if (!store.products.some(p => p.active && p.stock > 0)) return { error: 'Satışta aktif ürün yok.' };
    store.finance.availableBalance -= 250;
    store.crm.lastBlastAt = Date.now();
    const repeatCount = 1 + (Math.random() < 0.55 ? 1 : 0);
    for (let i = 0; i < repeatCount; i++) {
      const ord = this.generateOrderForStore(store, Date.now(), false);
      if (ord) store.crm.repeatOrders += 1;
    }
    this.addNotification(store.id, store.name, 'CRM Tekrar Satış!', `E-posta/SMS kampanyası ile reklamsız ${repeatCount} tekrar sipariş alındı!`, 'order');
    this.notifyUI();
    return { ok: true };
  }

  toggleCustomBox(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    store.unboxing.customBox = !store.unboxing.customBox;
    this.notifyUI();
  }

  startLiveShopping(storeId, title) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    if (store.liveShopping.active) return { error: 'Zaten aktif bir canlı yayın var.' };
    if (!store.products.some(p => p.active && p.stock > 0)) return { error: 'Canlı yayın için aktif ve stoklu ürün gerekir.' };
    if (store.finance.availableBalance < 1500) return { error: 'Canlı yayın duyurusu için 1.500 TL bakiye gerekir.' };
    store.finance.availableBalance -= 1500;
    store.liveShopping = {
      active: true,
      endsAt: Date.now() + 90 * 1000,
      viewers: 140 + Math.floor(Math.random() * 120),
      title: (title || '').trim() || 'Özel Canlı Yayın Fırsatları'
    };
    this.addNotification(store.id, store.name, 'Canlı Yayın Başladı!', `${store.liveShopping.title} yayında! İzleyiciler katılıyor.`, 'order');
    this.notifyUI();
    return { ok: true };
  }

  withdrawToBank(storeId, amount) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const reqAmount = Number(amount) || 0;
    if (reqAmount <= 0) return { error: 'Geçerli bir tutar girin.' };
    if (reqAmount > store.finance.availableBalance) {
      return { error: `Yetersiz çekilebilir bakiye (${formatTRY(store.finance.availableBalance)}).` };
    }
    store.finance.availableBalance -= reqAmount;
    store.finance.personalWealth = (store.finance.personalWealth || 0) + reqAmount;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'payout',
      title: 'Banka Hesabına Para Çekimi',
      detail: 'NovaBank Ticari Hesap (TR00...9001)',
      amount: -reqAmount,
      createdAt: Date.now()
    });
    if (store.finance.ledger.length > 80) store.finance.ledger.pop();
    this.addNotification(store.id, store.name, 'Para Çekimi Tamamlandı', `${formatTRY(reqAmount)} NovaBank hesabınıza aktarıldı.`, 'info');
    this.notifyUI();
    return { ok: true, amount: reqAmount };
  }

  placeTestOrder(storeId, cartItems) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store || !Array.isArray(cartItems) || cartItems.length === 0) {
      return { error: 'Sepetiniz boş.' };
    }
    let createdCount = 0;
    let totalAmount = 0;
    const now = Date.now();
    cartItems.forEach(item => {
      const prod = store.products.find(p => p.id === item.productId && p.stock >= item.quantity);
      if (!prod) return;
      const econ = calculateUnitEconomics(prod, store);
      const qty = item.quantity;
      prod.stock = Math.max(0, prod.stock - qty);
      const amount = econ.salePrice * qty;
      const netProfit = econ.netProfit * qty;
      const dropCost = store.businessModel === 'dropshipping' ? (econ.costPrice * quantity) : 0;
    const payoutAmount = Math.max(0, amount - dropCost - econ.vatAmount - econ.commAmount - econ.shippingCost);
      const carrierObj = CARRIERS.find(c => c.id === store.defaultCarrier) || CARRIERS[0];

      this.orderSeq += 1;
      const order = {
        id: generateId('ord'),
        orderNo: `TC-${this.orderSeq}`,
        customerName: 'Vitrin Test Müşterisi',
        productId: prod.id,
        productName: prod.name,
        quantity: qty,
        amount,
        netProfit,
        carrier: carrierObj.name,
        isExport: false,
        status: 'Yeni Sipariş',
        isDelayed: false,
        createdAt: now
      };
      store.orders.unshift(order);
      store.stats.revenue += amount;
      store.stats.netProfit += netProfit;
      store.stats.cogs += econ.costPrice * qty;
      store.stats.vatTotal += econ.vatAmount * qty;
      store.stats.commTotal += econ.commAmount * qty;
      store.stats.shippingTotal += econ.shippingCost * qty;
      store.stats.ordersCount += 1;
    const activeAdsPool = [];
    (store.campaigns || []).forEach(c => {
      if (!c.active) return;
      (c.adSets || []).forEach(aset => {
        if (!aset.active) return;
        (aset.ads || []).forEach(ad => {
          if (ad.active) activeAdsPool.push({ ad, weight: (AD_FORMATS_V3[ad.format]?.convMult || 1) * (ad.image ? 1.2 : 0.9) });
        });
      });
    });
    if (activeAdsPool.length > 0) {
      const tw = activeAdsPool.reduce((s, x) => s + x.weight, 0);
      let rr = Math.random() * tw;
      let picked = activeAdsPool[0].ad;
      for (const item of activeAdsPool) {
        rr -= item.weight;
        if (rr <= 0) { picked = item.ad; break; }
      }
      picked.ordersCount = (picked.ordersCount || 0) + 1;
      picked.revenue = (picked.revenue || 0) + amount;
    }
      store.finance.availableBalance += payoutAmount;
      store.finance.ledger.unshift({
        id: generateId('ldg'),
        type: 'income',
        title: 'Sipariş Hak Edişi (Vitrin)',
        detail: `${order.orderNo} • ${prod.name} x${qty}`,
        amount: payoutAmount,
        createdAt: now
      });
      createdCount += 1;
      totalAmount += amount;
      this.orderCallbacks.forEach(cb => { try { cb({ store, order }); } catch (e) {} });
    });

    if (createdCount === 0) return { error: 'Sepetteki ürünlerin stoğu yetersiz.' };
    this.playOrderChime();
    this.addNotification(store.id, store.name, 'Test Siparişi Oluşturuldu', `Canlı vitrinden ${formatTRY(totalAmount)} tutarında test siparişi alındı.`, 'order');
    this.checkAchievements(store);
    this.notifyUI();
    return { ok: true, totalAmount };
  }

  getSectorLeaderboard(store) {
    const comps = (store.market?.competitors || []).map(c => ({
      name: c.name,
      revenue: c.revenue || 15000,
      rating: c.rating || 4.2,
      isUser: false
    }));
    const all = [
      ...comps,
      { name: store.name, revenue: store.stats.revenue, rating: store.ratingCount > 0 ? store.rating : 4.5, isUser: true }
    ].sort((a, b) => b.revenue - a.revenue);

    const totalRev = Math.max(1, all.reduce((s, x) => s + x.revenue, 0));
    return all.map((item, idx) => ({
      ...item,
      rank: idx + 1,
      sharePct: Number(((item.revenue / totalRev) * 100).toFixed(1))
    }));
  }

  calculateStoreValuation(store) {
    const base = 25000;
    const revScore = store.stats.revenue * 3.2;
    const profitScore = Math.max(0, store.stats.netProfit) * 5.0;
    const brandBonus = store.experience?.brandRegistered ? 45000 : 0;
    const showroomBonus = store.showroom?.opened ? 60000 : 0;
    const ratingBonus = store.ratingCount >= 5 && store.rating >= 4.5 ? 25000 : 0;
    return Math.round(base + revScore + profitScore + brandBonus + showroomBonus + ratingBonus);
  }

  toggleAutoPricing(storeId, productId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const prod = store?.products.find(p => p.id === productId);
    if (!prod) return;
    prod.autoPricing = !prod.autoPricing;
    if (!prod.minMarginPct) prod.minMarginPct = 15;
    this.notifyUI();
  }

  refurbishReturn(storeId, orderId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const order = store?.orders.find(o => o.id === orderId);
    if (!store || !order || order.status !== 'İade Talebi') return;
    const repairCost = 80;
    if (store.finance.availableBalance < repairCost) {
      return { error: 'Onarım maliyeti için 80 TL bakiye gerekiyor.' };
    }
    store.finance.availableBalance -= repairCost;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'expense',
      title: 'Yenilenmiş Ürün Onarımı',
      detail: `${order.productName} onarıldı`,
      amount: -repairCost,
      createdAt: Date.now()
    });
    const orig = store.products.find(p => p.id === order.productId);
    const refName = `${order.productName} (Yenilenmiş)`;
    let refProd = store.products.find(p => p.name === refName);
    if (refProd) {
      refProd.stock += order.quantity;
    } else if (orig) {
      store.products.unshift({
        ...orig,
        id: generateId('prod'),
        name: refName,
        salePrice: Math.round(orig.salePrice * 0.72),
        costPrice: Math.round(orig.costPrice * 0.50) + repairCost,
        stock: order.quantity,
        isRefurbished: true,
        active: true
      });
    }
    order.status = 'Onarıldı (Yenilenmiş Stok)';
    this.addNotification(store.id, store.name, 'Yenilenmiş Ürün Hazır', `${refName} uygun fiyatla tekrar satışa açıldı.`, 'info');
    this.notifyUI();
    return { ok: true };
  }

  openShowroom(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store || store.showroom.opened) return { error: 'Showroom zaten açık.' };
    if (store.finance.availableBalance < 35000) return { error: 'Fiziksel Showroom kurulumu için 35.000 TL gerekir.' };
    store.finance.availableBalance -= 35000;
    store.showroom.opened = true;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'expense',
      title: 'Fiziksel Showroom Kurulumu',
      detail: 'Deneyim mağazası açılışı',
      amount: -35000,
      createdAt: Date.now()
    });
    this.addNotification(store.id, store.name, 'Showroom Açıldı!', 'Fiziksel deneyim mağazanız açıldı (+%30 Online Güven & Dönüşüm)!', 'info');
    this.notifyUI();
    return { ok: true };
  }

  raiseInvestment(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    if (store.valuation.investorTaken) return { error: 'Bu mağazada yatırım turu zaten tamamlandı.' };
    const val = this.calculateStoreValuation(store);
    const cashIn = Math.round(val * 0.15);
    store.finance.availableBalance += cashIn;
    store.valuation.investorTaken = true;
    store.valuation.investorEquityPct = 15;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'income',
      title: 'Yatırım Turu (%15 Hisse)',
      detail: 'Anadolu Girişim Sermayesi yatırımı',
      amount: cashIn,
      createdAt: Date.now()
    });
    this.addNotification(store.id, store.name, 'Yatırım Alındı!', `%15 hisse karşılığı ${formatTRY(cashIn)} sermaye kasaya aktarıldı!`, 'order');
    this.notifyUI();
    return { ok: true, cashIn };
  }

  exitStore(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const val = this.calculateStoreValuation(store);
    const ownerShare = (100 - (store.valuation.investorEquityPct || 0)) / 100;
    const payout = Math.round(val * ownerShare) + (store.finance.personalWealth || 0);
    this.state.totalExitedWealth = (this.state.totalExitedWealth || 0) + payout;
    const soldName = store.name;
    this.state.stores = this.state.stores.filter(s => s.id !== storeId);
    this.state.activeStoreId = this.state.stores[0]?.id || null;
    this.addNotification('system', 'TicaretCore Exit', 'Büyük Satış (Exit)!', `${soldName} başarıyla satıldı! Kişisel servetinize ${formatTRY(payout)} eklendi.`, 'order');
    this.notifyUI();
    return { ok: true, payout };
  }

  switchToStockedModel(storeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store || store.businessModel === 'stocked') return;
    if (store.finance.availableBalance < 5000) return { error: 'Stoklu modele geçiş (depo aktivasyonu) için 5.000 TL gerekir.' };
    store.finance.availableBalance -= 5000;
    store.businessModel = 'stocked';
    store.warehouse = { tierId: 'starter', capacity: 100, monthlyRent: 1500, rentAccrued: 0 };
    this.addNotification(store.id, store.name, 'Stoklu Ticarete Geçildi', 'Artık kendi deponuzdan yüksek kâr marjı ve hızlı kargo ile satış yapıyorsunuz!', 'info');
    this.notifyUI();
    return { ok: true };
  }

  resolveCeoDecision(storeId, scenarioId, optionIdx) {
    const store = this.state.stores.find(s => s.id === storeId);
    const scen = CEO_DECISIONS_POOL.find(s => s.id === scenarioId);
    if (!store || !scen) return;
    const opt = scen.options[optionIdx];
    if (!opt) return;
    const now = Date.now();
    const prod = store.products[0];

    if (opt.effect === 'cash_stock_60' || opt.effect === 'cash_stock_30') {
      const qty = opt.effect === 'cash_stock_60' ? 60 : 30;
      if (prod) {
        const cost = Math.round(prod.costPrice * 0.65 * qty);
        if (store.finance.availableBalance >= cost) {
          store.finance.availableBalance -= cost;
          prod.stock += qty;
          store.finance.ledger.unshift({ id: generateId('ldg'), type: 'expense', title: 'CEO Toptan Fırsatı', detail: `${qty} adet ${prod.name}`, amount: -cost, createdAt: now });
        }
      }
    } else if (opt.effect === 'coupon_save') {
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - 1000);
      store.rating = Math.min(5, Number((store.rating + 0.15).toFixed(2)));
    } else if (opt.effect === 'call_save') {
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - 300);
      store.rating = Math.min(5, Number((store.rating + 0.05).toFixed(2)));
    } else if (opt.effect === 'rating_drop') {
      store.rating = Math.max(1, Number((store.rating - 0.25).toFixed(2)));
    } else if (opt.effect === 'viral_big') {
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - 1500);
      store.ceoBoostUntil = now + 120 * 1000;
    } else if (opt.effect === 'viral_med') {
      if (prod && prod.stock > 0) prod.stock -= 1;
      store.ceoBoostUntil = now + 75 * 1000;
    } else if (opt.effect === 'b2b_accept' && prod) {
      const rev = Math.round(prod.salePrice * 0.88 * 20);
      store.finance.availableBalance += rev;
      store.stats.revenue += rev;
      store.stats.netProfit += Math.round(rev * 0.22);
      store.stats.ordersCount += 1;
    } else if (opt.effect === 'b2b_counter' && prod && Math.random() < 0.5) {
      const rev = Math.round(prod.salePrice * 20);
      store.finance.availableBalance += rev;
      store.stats.revenue += rev;
      store.stats.netProfit += Math.round(rev * 0.30);
    } else if (opt.effect === 'comm_cut' && store.finance.availableBalance >= 2000) {
      store.finance.availableBalance -= 2000;
      store.products.forEach(p => { p.commRate = Math.max(2, Number((p.commRate - 0.5).toFixed(1))); });
    } else if (opt.effect === 'local_switch') {
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - 800);
      store.ceoBoostUntil = now + 60 * 1000;
    } else if (opt.effect === 'ad_boost') {
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - 500);
      store.ceoBoostUntil = now + 90 * 1000;
    } else if (opt.effect === 'rent_cut' && store.finance.availableBalance >= 3000) {
      store.finance.availableBalance -= 3000;
      store.warehouse.monthlyRent = Math.round(store.warehouse.monthlyRent * 0.8);
    } else if (opt.effect === 'vip_club' && store.finance.availableBalance >= 1200) {
      store.finance.availableBalance -= 1200;
      store.ceoBoostUntil = now + 150 * 1000;
    }
    this.addNotification(store.id, store.name, 'CEO Kararı Uygulandı', `${scen.title}: "${opt.label}" seçildi.`, 'info');
    this.notifyUI();
  }

  generateBoardReport(store) {
    const s = store.stats;
    const starProduct = [...store.products].sort((a, b) => b.salePrice - a.salePrice)[0];
    let topSet = null;
    let topSetSpend = -1;
    (store.campaigns || []).forEach(c => {
      (c.adSets || []).forEach(aset => {
        const sp = (aset.ads || []).reduce((sum, a) => sum + (a.spent || 0), 0);
        if (sp > topSetSpend) { topSetSpend = sp; topSet = aset; }
      });
    });

    const tips = [];
    const lowStock = store.products.find(p => p.stock < 10);
    if (lowStock && store.businessModel === 'stocked') {
      tips.push(`"${lowStock.name}" ürününün stoğu kritik seviyede (${lowStock.stock} ad). Toptan alım yapmalısınız.`);
    }
    if (store.businessModel === 'dropshipping' && store.finance.availableBalance >= 15000) {
      tips.push('Sermayeniz güçlendi! Daha yüksek kâr marjı için Stoklu Ticaret modeline geçebilirsiniz.');
    }
    if (topSet && topSetSpend > 50) {
      tips.push(`"${topSet.name}" seti en yüksek bütçeyi tüketiyor (${formatTRY(topSetSpend)}). A/B testindeki düşük ROAS reklamları kapatın.`);
    }
    if (!store.experience?.brandRegistered) {
      tips.push('Marka Tescili alarak müşteri güvenini %20 artırabilir ve iadeleri %35 azaltabilirsiniz.');
    }
    if (tips.length < 3) {
      tips.push('Sektör liderliğine yükselmek için Oto Fiyatlandırma ve Flaş İndirim taktiklerini birleştirin.');
    }

    store.lastBoardReportAt = Date.now();
    this.saveState();
    return {
      revenue: s.revenue,
      netProfit: s.netProfit,
      ordersCount: s.ordersCount,
      starProductName: starProduct ? starProduct.name : 'Henüz ürün yok',
      topSetName: topSet ? topSet.name : 'Aktif reklam seti yok',
      topSetSpend: Math.max(0, topSetSpend),
      tips: tips.slice(0, 3)
    };
  }

  calculateDesignScore(store) {
    const d = store.storefrontDesign || { themeId: 'standard', badges: {}, speedOptimized: false };
    const theme = STOREFRONT_THEMES.find(t => t.id === d.themeId) || STOREFRONT_THEMES[0];
    let score = theme.score;
    if (d.badges?.reviewsShowcase) score += 10;
    if (d.badges?.liveSaleBubble) score += 10;
    if (d.badges?.trustStrip) score += 8;
    if (d.speedOptimized) score += 12;
    score = Math.min(100, score);
    const sectorMatch = theme.bestSectors.includes(store.sector);
    return { score, sectorMatch, theme };
  }

  selectStorefrontTheme(storeId, themeId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const theme = STOREFRONT_THEMES.find(t => t.id === themeId);
    if (!store || !theme) return { error: 'Tema bulunamadı.' };
    const d = store.storefrontDesign;
    if (!d.unlockedThemes.includes(themeId)) {
      if (store.finance.availableBalance < theme.cost) {
        return { error: `Bu vitrin teması için ${formatTRY(theme.cost)} bakiye gerekiyor.` };
      }
      store.finance.availableBalance -= theme.cost;
      d.unlockedThemes.push(themeId);
      store.finance.ledger.unshift({ id: generateId('ldg'), type: 'expense', title: 'Vitrin Teması Yatırımı', detail: theme.name, amount: -theme.cost, createdAt: Date.now() });
    }
    d.themeId = themeId;
    this.notifyUI();
    return { ok: true };
  }

  updateStorefrontStyle(storeId, { paletteId, bannerText }) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    if (paletteId) store.storefrontDesign.paletteId = paletteId;
    if (typeof bannerText === 'string') store.storefrontDesign.bannerText = bannerText.slice(0, 80);
    this.notifyUI();
  }

  buyStorefrontAddon(storeId, addonKey, cost) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return { error: 'Mağaza bulunamadı.' };
    const d = store.storefrontDesign;
    if (addonKey === 'speedOptimized') {
      if (d.speedOptimized) return;
      if (store.finance.availableBalance < cost) return { error: `Hız optimizasyonu için ${formatTRY(cost)} gerekir.` };
      store.finance.availableBalance -= cost;
      d.speedOptimized = true;
    } else {
      if (d.badges[addonKey]) return;
      if (store.finance.availableBalance < cost) return { error: `Bu vitrin bileşeni için ${formatTRY(cost)} gerekir.` };
      store.finance.availableBalance -= cost;
      d.badges[addonKey] = true;
    }
    store.finance.ledger.unshift({ id: generateId('ldg'), type: 'expense', title: 'Vitrin Tasarım Eklentisi', detail: addonKey, amount: -cost, createdAt: Date.now() });
    this.notifyUI();
    return { ok: true };
  }

  addCampaign(storeId, campData) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return null;
    if (store.finance.availableBalance < 50) {
      return { error: 'Kampanya başlatmak için yeterli nakit bakiye yok.' };
    }
    const fmt = AD_FORMATS_V3[campData.adFormat] || AD_FORMATS_V3.catalog;
    if (store.finance.availableBalance < fmt.prodCost) {
      return { error: `Kreatif üretim maliyeti için ${formatTRY(fmt.prodCost)} bakiye gerekiyor.` };
    }
    store.finance.availableBalance -= fmt.prodCost;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'expense',
      title: 'Kreatif Üretim Gideri',
      detail: `${fmt.name} (${campData.adName || campData.name})`,
      amount: -fmt.prodCost,
      createdAt: Date.now()
    });

    const dailyBudget = Math.max(100, Number(campData.dailyBudget) || 400);
    const camp = {
      id: generateId('camp'),
      name: campData.name.trim(),
      objective: campData.objective || 'sales',
      channel: campData.channel || 'sosyal',
      dailyBudget,
      active: true,
      pausedReason: '',
      expanded: true,
      createdAt: Date.now(),
      adSets: [{
        id: generateId('aset'),
        name: (campData.adSetName || '').trim() || 'Set A: Ana Hedef Kitle',
        audience: campData.audience || 'tech_interest',
        dailyLimit: dailyBudget,
        targetProductId: campData.targetProductId || '',
        active: true,
        expanded: true,
        ads: [{
          id: generateId('ad'),
          name: (campData.adName || '').trim() || 'Reklam A (İlk Kreatif)',
          format: fmt.id,
          headline: (campData.creativeTitle || '').trim() || campData.name.trim(),
          image: campData.creativeImage || '',
          active: true,
          learningSecondsLeft: 45,
          spent: 0,
          impressions: 0,
          clicks: 0,
          ordersCount: 0,
          revenue: 0
        }]
      }]
    };
    store.campaigns.unshift(camp);
    this.addNotification(store.id, store.name, 'Kampanya Yayında', `"${camp.name}" 3 katmanlı yapıyla yayına alındı.`, 'info');
    this.notifyUI();
    return camp;
  }

  addAdSet(storeId, campaignId, setData) {
    const store = this.state.stores.find(s => s.id === storeId);
    const camp = store?.campaigns.find(c => c.id === campaignId);
    if (!store || !camp) return { error: 'Kampanya bulunamadı.' };
    camp.adSets.push({
      id: generateId('aset'),
      name: setData.name.trim(),
      audience: setData.audience || 'young_18_30',
      dailyLimit: Math.max(50, Number(setData.dailyLimit) || 250),
      targetProductId: setData.targetProductId || '',
      active: true,
      expanded: true,
      ads: []
    });
    camp.expanded = true;
    this.notifyUI();
    return { ok: true };
  }

  addAdToSet(storeId, campaignId, adSetId, adData) {
    const store = this.state.stores.find(s => s.id === storeId);
    const camp = store?.campaigns.find(c => c.id === campaignId);
    const aset = camp?.adSets.find(s => s.id === adSetId);
    if (!store || !aset) return { error: 'Reklam seti bulunamadı.' };
    const fmt = AD_FORMATS_V3[adData.format] || AD_FORMATS_V3.catalog;
    if (store.finance.availableBalance < fmt.prodCost) {
      return { error: `Bu reklam formatı için ${formatTRY(fmt.prodCost)} üretim maliyeti gerekiyor.` };
    }
    store.finance.availableBalance -= fmt.prodCost;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'expense',
      title: 'Kreatif Üretim Gideri (A/B)',
      detail: `${fmt.name}: ${adData.name}`,
      amount: -fmt.prodCost,
      createdAt: Date.now()
    });
    aset.ads.push({
      id: generateId('ad'),
      name: adData.name.trim(),
      format: fmt.id,
      headline: (adData.headline || '').trim() || adData.name.trim(),
      image: adData.image || '',
      active: true,
      learningSecondsLeft: 35,
      spent: 0,
      impressions: 0,
      clicks: 0,
      ordersCount: 0,
      revenue: 0
    });
    aset.expanded = true;
    this.notifyUI();
    return { ok: true };
  }

  toggleCampaign(storeId, campId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const camp = store?.campaigns.find(c => c.id === campId);
    if (!camp) return;
    if (!camp.active && store.finance.availableBalance < 5) {
      camp.pausedReason = 'Bakiye Yetersiz - Duraklatıldı';
      return;
    }
    camp.active = !camp.active;
    if (camp.active) camp.pausedReason = '';
    this.notifyUI();
  }

  toggleAdSet(storeId, campId, setId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const aset = store?.campaigns.find(c => c.id === campId)?.adSets.find(s => s.id === setId);
    if (aset) { aset.active = !aset.active; this.notifyUI(); }
  }

  toggleAd(storeId, campId, setId, adId) {
    const store = this.state.stores.find(s => s.id === storeId);
    const ad = store?.campaigns.find(c => c.id === campId)?.adSets.find(s => s.id === setId)?.ads.find(a => a.id === adId);
    if (ad) { ad.active = !ad.active; this.notifyUI(); }
  }

  toggleExpandNode(storeId, campId, setId = null) {
    const store = this.state.stores.find(s => s.id === storeId);
    const camp = store?.campaigns.find(c => c.id === campId);
    if (!camp) return;
    if (setId) {
      const aset = camp.adSets.find(s => s.id === setId);
      if (aset) aset.expanded = !aset.expanded;
    } else {
      camp.expanded = !camp.expanded;
    }
    this.notifyUI();
  }

  updateCampaignBudget(storeId, campId, newBudget) {
    const store = this.state.stores.find(s => s.id === storeId);
    const camp = store?.campaigns.find(c => c.id === campId);
    if (camp) { camp.dailyBudget = Math.max(50, Number(newBudget) || 50); this.notifyUI(); }
  }

  updateOrderStatus(storeId, orderId, newStatus, newCarrier) {
    const store = this.state.stores.find(s => s.id === storeId);
    if (!store) return;
    const order = store.orders.find(o => o.id === orderId);
    if (!order) return;

    const prevStatus = order.status;
    order.status = newStatus;
    if (prevStatus === 'Yeni Sipariş' && (newStatus === 'Hazırlanıyor' || newStatus === 'Kargoya Verildi')) {
      store.unboxing.fastApprovedCount += 1;
      if (!store.unboxing.fastSellerBadge && store.unboxing.fastApprovedCount >= 5) {
        store.unboxing.fastSellerBadge = true;
        this.addNotification(store.id, store.name, 'Hızlı Satıcı Rozeti!', '5 siparişi hızlı onaylayarak Hızlı Satıcı rozetini kazandınız (+%15 Güven)!', 'info');
      }
    }
    if (newCarrier) order.carrier = newCarrier;

    if (newStatus === 'Kargoya Verildi' && prevStatus !== 'Kargoya Verildi') {
      store.carrierContract.shippedCount += 1;
    } else if (newStatus === 'Teslim Edildi' && prevStatus !== 'Teslim Edildi') {
      store.experience.streakNoReturn += 1;
      this.maybeGenerateReview(store, order);
      this.checkAchievements(store);
    } else if ((newStatus === 'İade Talebi' || newStatus === 'İptal') && prevStatus !== 'İade Talebi' && prevStatus !== 'İptal') {
      store.experience.streakNoReturn = 0;
      this.processReturnImpact(store, order);
    }
    this.notifyUI();
  }

  processReturnImpact(store, order) {
    store.stats.returnsCount += 1;
    const loss = Math.max(0, order.netProfit) + 65;
    store.stats.returnLoss += loss;
    store.stats.netProfit -= loss;
    const prod = store.products.find(p => p.id === order.productId);
    if (prod && order.status === 'İptal') prod.stock += order.quantity;
  }

  maybeGenerateReview(store, order) {
    if (Math.random() > 0.7) return;
    let stars = 5;
    let pool = POSITIVE_COMMENTS;
    if (order.isDelayed) {
      stars = Math.random() < 0.6 ? 2 : 3;
      pool = Math.random() < 0.5 ? NEGATIVE_COMMENTS : NEUTRAL_COMMENTS;
    } else if (!store.unboxing?.customBox && Math.random() < 0.22) {
      stars = 4;
    } else if (Math.random() < 0.08) {
      stars = 3;
      pool = NEUTRAL_COMMENTS;
    }
    const comment = pool[Math.floor(Math.random() * pool.length)];
    store.reviews.unshift({ id: generateId('rev'), customerName: order.customerName, rating: stars, comment, compensated: false, createdAt: Date.now() });
    if (store.reviews.length > 30) store.reviews.pop();

    const totalScore = store.rating * store.ratingCount + stars;
    store.ratingCount += 1;
    store.rating = Math.min(5, Math.max(1, Number((totalScore / store.ratingCount).toFixed(2))));
  }

  checkAchievements(store) {
    ACHIEVEMENTS_DEF.forEach(a => {
      if (store.achievements.includes(a.id)) return;
      let ok = false;
      if (a.metric === 'orders' && store.stats.ordersCount >= a.target) ok = true;
      if (a.metric === 'revenue' && store.stats.revenue >= a.target) ok = true;
      if (a.metric === 'rating' && store.ratingCount >= 5 && store.rating >= a.target) ok = true;
      if (a.metric === 'streak' && store.experience.streakNoReturn >= a.target) ok = true;
      if (a.metric === 'brand' && store.experience.brandRegistered) ok = true;
      if (a.metric === 'capacity' && store.warehouse.capacity >= a.target) ok = true;
      if (ok) {
        store.achievements.push(a.id);
        this.addNotification(store.id, store.name, 'Başarım Kazanıldı!', `${a.name} rozetini kazandınız!`, 'info');
      }
    });
  }

  addNotification(storeId, storeName, title, message, type = 'info') {
    this.state.notifications.unshift({ id: generateId('notif'), storeId, storeName, title, message, type, read: false, createdAt: Date.now() });
    if (this.state.notifications.length > 40) this.state.notifications.pop();
  }

  markAllNotificationsRead() {
    this.state.notifications.forEach(n => { n.read = true; });
    this.notifyUI();
  }

  updateSettings(partial) {
    this.state.settings = { ...this.state.settings, ...partial };
    this.notifyUI();
  }

  exportStateJSON() {
    return JSON.stringify(this.state, null, 2);
  }

  importStateJSON(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    if (!parsed || !Array.isArray(parsed.stores)) throw new Error('Geçersiz yedek dosyası.');
    parsed.stores = parsed.stores.map(migrateStore);
    this.state = parsed;
    this.notifyUI();
  }

  resetSimulation() {
    this.state = createInitialState();
    this.notifyUI();
  }

  playOrderChime() {
    if (!this.state.settings.soundEnabled) return;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!this.audioCtx) this.audioCtx = new AudioContext();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
      const now = this.audioCtx.currentTime;
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(987.77, now); // B5
      osc.frequency.setValueAtTime(1318.51, now + 0.08); // E6 kasa zili
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.37);
    } catch (e) {}
  }

  sendBrowserNotification(title, body, { force = false } = {}) {
    if (!this.state.settings.browserNotifications) return;
    if (!force && typeof document !== 'undefined' && document.visibilityState === 'visible') return;
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(title, {
            body,
            vibrate: [120, 60, 120],
            tag: 'ticaretcore-live-alert',
            renotify: true
          }))
          .catch(() => new Notification(title, { body }));
      } else {
        new Notification(title, { body });
      }
    } catch (e) {}
  }

  computeStoreTrafficMultiplier(store) {
    let totalDailyBudget = 0;
    let totalCreativePower = 0;
    let anyActive = false;

    (store.campaigns || []).forEach(c => {
      if (!c.active) return;
      (c.adSets || []).forEach(aset => {
        if (!aset.active) return;
        const activeAds = (aset.ads || []).filter(a => a.active);
        if (activeAds.length === 0) return;
        anyActive = true;
        const setBudget = Math.min(c.dailyBudget || 300, aset.dailyLimit || 200);
        totalDailyBudget += setBudget;
        const perAdBudget = setBudget / activeAds.length;
        const aud = AD_SET_AUDIENCES.find(x => x.id === aset.audience) || AD_SET_AUDIENCES[0];

        activeAds.forEach(ad => {
          const fmt = AD_FORMATS_V3[ad.format] || AD_FORMATS_V3.catalog;
          const imgBonus = ad.image ? 1.25 : 0.85;
          // Öğrenme fazında veya yeterli tıklama birikmeden (ilk 5 tıklama) sipariş üretilmez — gerçekçi huni
          const learnPenalty = (ad.learningSecondsLeft > 0 || (ad.clicks || 0) < 5) ? 0.0 : 1.0;
          const hrBoost = store.hr?.hired?.includes('marketing_pro') ? 1.18 : 1.0;
          // Gerçekçi azalan verim (sqrt) ve reklam yorgunluğu (impressions arttıkça CTR hafif düşer)
          const fatigue = Math.max(0.65, 1 - ((ad.impressions || 0) / 25000) * 0.35);
          totalCreativePower += Math.sqrt(Math.max(0.1, perAdBudget / 350)) * fmt.ctrMult * fmt.convMult * aud.convMult * imgBonus * learnPenalty * hrBoost * fatigue;
        });
      });
    });

    let ratingFactor = 1.0;
    if (store.ratingCount > 0) {
      if (store.rating >= 4.6) ratingFactor = 1.22;
      else if (store.rating >= 4.0) ratingFactor = 1.05;
      else if (store.rating < 3.5) ratingFactor = 0.5;
      else ratingFactor = 0.78;
    }

    const brandBonus = (store.experience?.brandRegistered ? 1.2 : 1.0) * (1 + (store.experience?.rndLevel || 0) * 0.08);
    const pendingQuestions = (store.experience?.questions || []).filter(q => q.status === 'pending').length;
    const qaPenalty = Math.max(0.6, 1 - pendingQuestions * 0.08);
    const comps = store.market?.competitors || [];
    const outOfStockBoost = comps.filter(c => !c.inStock).length * 0.15;
    const season = getCurrentSeason();
    const eventMult = store.market?.activeEvent?.trafficMult || 1.0;
    const now = Date.now();
    const flashBonus = (store.conversion?.flashSaleEndsAt > now) ? 1.45 : 1.0;
    const studioBonus = 1 + (store.algorithm?.studioLevel || 0) * 0.14;
    const bidWinBonus = (store.algorithm?.cpcBid || 0) >= (store.algorithm?.aiAvgBid || 4.2) ? 1.35 : 0.92;
    const fastBadgeBonus = store.unboxing?.fastSellerBadge ? 1.15 : 1.0;
    const liveShoppingBonus = store.liveShopping?.active ? 2.6 : 1.0;
    const showroomBonus = store.showroom?.opened ? 1.30 : 1.0;
    const ceoBoost = (store.ceoBoostUntil > now) ? 1.65 : 1.0;
    const tod = getTimeOfDayMultiplier();
    const designEval = this.calculateDesignScore(store);
    const designConvMult = (0.65 + (designEval.score / 100) * 1.15) * (designEval.sectorMatch ? 1.10 : 1.0);
    const lb = this.getSectorLeaderboard(store);
    const leaderBonus = (lb[0]?.isUser && store.stats.ordersCount > 0) ? 1.25 : 1.0;
    const bundleBonus = (store.conversion?.bundles?.length || 0) > 0 ? 1.12 : 1.0;
    const hasOrganicRep = store.ratingCount >= 5 && store.rating >= 4.2;
    const organicBase = hasOrganicRep ? 0.08 : 0.0;

    return {
      totalDailyBudget,
      hasActiveAds: anyActive || Boolean(store.liveShopping?.active),
      multiplier: (organicBase + totalCreativePower) * ratingFactor * brandBonus * qaPenalty * (1 + outOfStockBoost) * season.demandMult * eventMult * flashBonus * studioBonus * bidWinBonus * fastBadgeBonus * liveShoppingBonus * bundleBonus * showroomBonus * leaderBonus * ceoBoost * tod.mult * designConvMult
    };
  }

  generateOrderForStore(store, timestamp = Date.now(), isOffline = false) {
    const activeProducts = store.products.filter(p => p.active && p.stock > 0);
    if (activeProducts.length === 0) return null;

    const weights = activeProducts.map(p => calculateUnitEconomics(p, store).priceScore);
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalWeight;
    let chosen = activeProducts[0];
    for (let i = 0; i < activeProducts.length; i++) {
      r -= weights[i];
      if (r <= 0) { chosen = activeProducts[i]; break; }
    }

    const econ = calculateUnitEconomics(chosen, store);
    if (econ.priceRatio > 1.35 && Math.random() > 0.15) return null;

    const freeShipThresh = store.conversion?.freeShippingThreshold || 0;
    const wantsFreeShip = freeShipThresh > 0 && econ.salePrice < freeShipThresh && chosen.stock >= 2 && Math.random() < 0.55;
    const quantity = (wantsFreeShip || (Math.random() < 0.16 && chosen.stock >= 2)) ? 2 : 1;
    if (store.businessModel !== 'dropshipping') chosen.stock = Math.max(0, chosen.stock - quantity);

    const carrierObj = CARRIERS.find(c => c.id === store.defaultCarrier) || CARRIERS[0];
    const sec = SECTORS[store.sector] || SECTORS.elektronik;
    const delayBoost = store.market?.activeEvent?.delayBoost || 0;
    const isDelayed = Math.random() < (sec.baseDelayRate * carrierObj.delayFactor + delayBoost);

    const isExport = store.exportConfig?.enabled && Math.random() < 0.25;
    if (isExport) store.exportConfig.exportOrdersCount += 1;
    const exportMarginBonus = isExport ? econ.salePrice * 0.18 : 0;
    const isFlash = store.conversion?.flashSaleEndsAt > Date.now();
    const flashCut = isFlash ? (econ.salePrice * quantity * 0.15) : 0;
    const boxCost = store.unboxing?.customBox ? 18 : 0;
    const amount = Math.max(0, (econ.salePrice * quantity) - flashCut) + (isExport ? econ.salePrice * 0.15 : 0);
    const netProfit = (econ.netProfit * quantity) - flashCut - boxCost + (exportMarginBonus * quantity);
    const customerName = `${TURKISH_FIRST_NAMES[Math.floor(Math.random() * TURKISH_FIRST_NAMES.length)]} ${TURKISH_LAST_NAMES[Math.floor(Math.random() * TURKISH_LAST_NAMES.length)]}`;

    this.orderSeq += 1;
    const order = {
      id: generateId('ord'),
      orderNo: `TC-${this.orderSeq}`,
      customerName,
      productId: chosen.id,
      productName: chosen.name,
      quantity,
      amount,
      netProfit,
      carrier: isExport ? 'GlobalExpres (İhracat)' : carrierObj.name,
      isExport,
      status: 'Yeni Sipariş',
      isDelayed,
      createdAt: timestamp
    };

    store.orders.unshift(order);
    if (store.orders.length > 150) store.orders.pop();

    store.stats.revenue += amount;
    store.stats.netProfit += netProfit;
    store.stats.cogs += econ.costPrice * quantity;
    store.stats.vatTotal += econ.vatAmount * quantity;
    store.stats.commTotal += econ.commAmount * quantity;
    store.stats.shippingTotal += econ.shippingCost * quantity;
    store.stats.ordersCount += 1;

    // Net satış hak edişi doğrudan çekilebilir mağaza bakiyesine yatırılır
    const payoutAmount = Math.max(0, amount - econ.vatAmount - econ.commAmount - econ.shippingCost);
    store.finance.availableBalance += payoutAmount;
    store.finance.ledger.unshift({
      id: generateId('ldg'),
      type: 'income',
      title: 'Sipariş Hak Edişi',
      detail: `${order.orderNo} • ${chosen.name} x${quantity}`,
      amount: payoutAmount,
      createdAt: timestamp
    });
    if (store.finance.ledger.length > 80) store.finance.ledger.pop();

    const d = new Date(timestamp);
    const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const lastPoint = store.chartHistory[store.chartHistory.length - 1];
    const orderExpense = amount - netProfit;
    if (lastPoint && lastPoint.label === label) {
      lastPoint.revenue += amount;
      lastPoint.expense += orderExpense;
    } else {
      store.chartHistory.push({ label, revenue: amount, expense: orderExpense });
      if (store.chartHistory.length > 12) store.chartHistory.shift();
    }

    this.checkAchievements(store);

    if (!isOffline) {
      this.addNotification(store.id, store.name, 'Yeni Sipariş!', `${customerName} - ${chosen.name} (${formatTRY(amount)})`, 'order');
      this.playOrderChime();
      this.sendBrowserNotification('Yeni siparişiniz var!', `${store.name}: ${customerName} (${formatTRY(amount)})`);
      this.orderCallbacks.forEach(cb => { try { cb({ store, order }); } catch (e) {} });
    }

    return order;
  }

  progressOrdersForStore(store, secondsElapsed) {
    const sec = SECTORS[store.sector] || SECTORS.elektronik;
    const brandReturnCut = store.experience?.brandRegistered ? 0.65 : 1.0;
    const hrSpeed = store.hr?.hired?.includes('warehouse_staff') ? 2.2 : 1.0;
    const stepProb = Math.min(0.92, secondsElapsed * 0.012 * hrSpeed);

    store.orders.forEach(order => {
      if (order.status === 'Yeni Sipariş' && Math.random() < stepProb) {
        order.status = 'Hazırlanıyor';
      } else if (order.status === 'Hazırlanıyor' && Math.random() < stepProb * 0.8) {
        order.status = 'Kargoya Verildi';
        store.carrierContract.shippedCount += 1;
      } else if (order.status === 'Kargoya Verildi' && Math.random() < stepProb * 0.7) {
        if (Math.random() < sec.baseReturnRate * brandReturnCut) {
          order.status = 'İade Talebi';
          store.experience.streakNoReturn = 0;
          this.processReturnImpact(store, order);
        } else {
          order.status = 'Teslim Edildi';
          store.experience.streakNoReturn += 1;
          this.maybeGenerateReview(store, order);
          this.checkAchievements(store);
        }
      }
    });
  }

  tick(seconds = 1, isOffline = false) {
    if (this.state.stores.length === 0) return [];
    let anyChanged = false;
    const offlineResults = [];
    const now = Date.now();
    const season = getCurrentSeason();

    this.state.stores.forEach(store => {
      migrateStore(store);

      // 1. Valör serbest bırakma
      const ready = store.finance.valorQueue.filter(v => v.releaseAt <= now);
      if (ready.length > 0) {
        ready.forEach(v => {
          store.finance.availableBalance += v.amount;
          store.finance.pendingBalance = Math.max(0, store.finance.pendingBalance - v.amount);
        });
        store.finance.valorQueue = store.finance.valorQueue.filter(v => v.releaseAt > now);
        anyChanged = true;
      }

      // 1b. Fason Üretim Bantları & İK Maaş / Otomasyon
      if (store.productionQueue.length > 0) {
        const finished = [];
        store.productionQueue.forEach(job => {
          job.remainingSeconds = Math.max(0, job.remainingSeconds - seconds);
          if (job.remainingSeconds === 0) finished.push(job);
        });
        if (finished.length > 0) {
          finished.forEach(job => {
            const p = store.products.find(x => x.id === job.productId);
            if (p) {
              p.stock += job.quantity;
              p.costPrice = job.unitCost;
            }
            this.addNotification(store.id, store.name, 'Üretim Tamamlandı', `${job.quantity} adet ${job.productName} depoya teslim edildi.`, 'info');
          });
          store.productionQueue = store.productionQueue.filter(j => j.remainingSeconds > 0);
          anyChanged = true;
        }
      }
      if (store.hr.hired.length > 0) {
        const monthlyPayroll = store.hr.hired.reduce((s, rid) => s + ((HR_ROLES.find(r => r.id === rid)?.monthlySalary) || 0), 0);
        const payrollDelta = (monthlyPayroll / (30 * 86400)) * seconds;
        store.hr.salaryAccrued += payrollDelta;
        store.finance.availableBalance = Math.max(0, store.finance.availableBalance - payrollDelta);
        if (store.hr.hired.includes('support')) {
          const pendingQ = store.experience.questions.find(q => q.status === 'pending');
          if (pendingQ && Math.random() < 0.25 * seconds) this.answerCustomerQuestion(store.id, pendingQ.id);
        }
      }

      // 1c. Canlı Yayın Satışı & AI Açık Artırma Güncellemesi
      if (store.liveShopping?.active) {
        if (now >= store.liveShopping.endsAt) {
          store.liveShopping.active = false;
          store.liveShopping.viewers = 0;
          this.addNotification(store.id, store.name, 'Canlı Yayın Sona Erdi', 'Canlı yayın satış etkinliğiniz tamamlandı.', 'info');
        } else {
          store.liveShopping.viewers = Math.max(45, store.liveShopping.viewers + Math.floor((Math.random() - 0.42) * 28));
        }
        anyChanged = true;
      }
      if (Math.random() < 0.02 * seconds) {
        store.algorithm.aiAvgBid = Number(Math.min(7.5, Math.max(2.5, store.algorithm.aiAvgBid + (Math.random() - 0.5) * 0.3)).toFixed(2));
      }

      // 2. Depo kirası tahakkuku
      const rentDelta = (store.warehouse.monthlyRent / (30 * 86400)) * seconds;
      store.warehouse.rentAccrued += rentDelta;
      store.finance.availableBalance = Math.max(0, store.finance.availableBalance - rentDelta);

      // 3. Süresi dolan rastgele olayları temizle veya nadiren yeni olay tetikle
      if (store.market.activeEvent && now > store.market.eventEndsAt) {
        store.market.activeEvent = null;
        anyChanged = true;
      } else if (!isOffline && store.products.length > 0 && (now - (store._lastCeoAt || 0) > 90000) && Math.random() < 0.0045 && this.ceoCallbacks.size > 0) {
        store._lastCeoAt = now;
        const scen = CEO_DECISIONS_POOL[Math.floor(Math.random() * CEO_DECISIONS_POOL.length)];
        this.ceoCallbacks.forEach(cb => { try { cb({ store, scenario: scen }); } catch (e) {} });
      } else if (!isOffline && !store.market.activeEvent && store.products.length > 0 && Math.random() < 0.003) {
        const ev = RANDOM_EVENTS_POOL[Math.floor(Math.random() * RANDOM_EVENTS_POOL.length)];
        store.market.activeEvent = ev;
        store.market.eventEndsAt = now + ev.durationSec * 1000;
        this.addNotification(store.id, store.name, ev.title, ev.msg, ev.type);
        anyChanged = true;
      }

      // 4. Enflasyon, Sanal Rakip Cirosu, Dinamik Fiyatlandırma Robotu & Showroom Kirası
      if (store.showroom?.opened) {
        const srRent = (store.showroom.monthlyRent / (30 * 86400)) * seconds;
        store.finance.availableBalance = Math.max(0, store.finance.availableBalance - srRent);
      }
      if (Math.random() < 0.025 * seconds) {
        store.market.inflationIndex = Number((store.market.inflationIndex + 0.001).toFixed(4));
        let avgIdx = 0;
        store.market.competitors.forEach(c => {
          if (Math.random() < 0.25) c.priceIndex = Number(Math.min(1.18, Math.max(0.84, c.priceIndex + (Math.random() - 0.5) * 0.06)).toFixed(2));
          if (Math.random() < 0.08) c.inStock = !c.inStock;
          if (c.inStock) c.revenue = (c.revenue || 15000) + Math.floor(Math.random() * 180);
          avgIdx += c.priceIndex;
        });
        avgIdx = store.market.competitors.length ? avgIdx / store.market.competitors.length : 1.0;

        // Dinamik Fiyatlandırma Robotu: Minimum marjı koruyarak rakip fiyatına göre optimize et
        store.products.forEach(p => {
          if (p.autoPricing && p.active) {
            const targetPrice = Math.round(p.marketAvg * avgIdx * 0.97);
            const econ = calculateUnitEconomics({ ...p, salePrice: targetPrice }, store);
            if (econ.marginPct >= (p.minMarginPct || 15)) {
              p.salePrice = targetPrice;
            }
          }
        });
      }

      // 5. Canlı Müşteri Soruları
      if (!isOffline && store.products.length > 0 && store.experience.questions.filter(q => q.status === 'pending').length < 3 && Math.random() < 0.012) {
        const tpl = CUSTOMER_QUESTIONS_POOL[Math.floor(Math.random() * CUSTOMER_QUESTIONS_POOL.length)];
        const cust = `${TURKISH_FIRST_NAMES[Math.floor(Math.random() * TURKISH_FIRST_NAMES.length)]} ${TURKISH_LAST_NAMES[Math.floor(Math.random() * TURKISH_LAST_NAMES.length)]}`;
        store.experience.questions.unshift({ id: generateId('qa'), customerName: cust, question: tpl.q, goodReply: tpl.goodReply, status: 'pending', answer: '', createdAt: now });
        this.addNotification(store.id, store.name, 'Yeni Müşteri Sorusu', `${cust}: "${tpl.q}"`, 'info');
        anyChanged = true;
      }

      const activeProducts = store.products.filter(p => p.active && p.stock > 0);
      let adSpendDelta = 0;
      let impDelta = 0;
      let clickDelta = 0;

      (store.campaigns || []).forEach(c => {
        if (!c.active) return;
        if (store.finance.availableBalance < 1) {
          c.active = false;
          c.pausedReason = 'Bakiye Yetersiz - Duraklatıldı';
          this.addNotification(store.id, store.name, 'Kampanya Duraklatıldı', `"${c.name}" yetersiz bakiye nedeniyle duraklatıldı.`, 'warn');
          anyChanged = true;
          return;
        }
        const ch = AD_CHANNELS[c.channel] || AD_CHANNELS.sosyal;
        (c.adSets || []).forEach(aset => {
          if (!aset.active) return;
          const activeAds = (aset.ads || []).filter(a => a.active);
          if (activeAds.length === 0) return;
          const aud = AD_SET_AUDIENCES.find(x => x.id === aset.audience) || AD_SET_AUDIENCES[0];
          const setBudget = Math.min(c.dailyBudget || 300, aset.dailyLimit || 200);
          const perAdBudget = setBudget / activeAds.length;

          activeAds.forEach(ad => {
            if (ad.learningSecondsLeft > 0) ad.learningSecondsLeft = Math.max(0, ad.learningSecondsLeft - seconds);
            const spentNow = Math.min(store.finance.availableBalance, (perAdBudget / 86400) * seconds * season.cpcMult);
            ad.spent += spentNow;
            adSpendDelta += spentNow;
            store.finance.availableBalance = Math.max(0, store.finance.availableBalance - spentNow);

            const fmt = AD_FORMATS_V3[ad.format] || AD_FORMATS_V3.catalog;
            const imgBoost = ad.image ? 1.25 : 0.88;
            const hrCpc = store.hr?.hired?.includes('marketing_pro') ? 0.90 : 1.0;
            const clicksPerSec = (perAdBudget / 1100) * (1 / (ch.cpcBase * aud.cpcMult * season.cpcMult * hrCpc)) * fmt.ctrMult * imgBoost * 1.8;
            const impsPerSec = clicksPerSec / Math.max(0.005, ch.baseCtr * fmt.ctrMult * imgBoost);

            const cImp = impsPerSec * seconds;
            const cClk = clicksPerSec * seconds;
            ad.impressions = (ad.impressions || 0) + cImp;
            ad.clicks = (ad.clicks || 0) + cClk;
            impDelta += cImp;
            clickDelta += cClk;
            anyChanged = true;
          });
        });
      });

      if (adSpendDelta > 0) {
        store.stats.adSpend += adSpendDelta;
        store.stats.netProfit -= adSpendDelta;
      }

      if (impDelta > 0 || clickDelta > 0) {
        store.funnel._impAcc = (store.funnel._impAcc || 0) + impDelta;
        store.funnel._clickAcc = (store.funnel._clickAcc || 0) + clickDelta;
        const wholeImp = Math.floor(store.funnel._impAcc);
        const wholeClk = Math.floor(store.funnel._clickAcc);
        if (wholeImp > 0) { store.funnel.impressions += wholeImp; store.funnel._impAcc -= wholeImp; }
        if (wholeClk > 0) {
          store.funnel.clicks += wholeClk;
          store.funnel._clickAcc -= wholeClk;
          if (activeProducts.length > 0 && Math.random() < 0.28) {
            store.funnel.addToCart += 1;
            const sampleProd = activeProducts[Math.floor(Math.random() * activeProducts.length)];
            const fName = TURKISH_FIRST_NAMES[Math.floor(Math.random() * TURKISH_FIRST_NAMES.length)];
            const lInit = TURKISH_LAST_NAMES[Math.floor(Math.random() * TURKISH_LAST_NAMES.length)][0];
            store.storefrontFeed.unshift({
              id: generateId('feed'),
              text: `${fName} ${lInit}. az önce '${sampleProd.name}' ürününü sepete ekledi`,
              createdAt: now
            });
            if (store.storefrontFeed.length > 20) store.storefrontFeed.pop();
            if (Math.random() < 0.45) {
              store.crm.abandonedCarts += 1;
              if (store.crm.autoRecovery && Math.random() < 0.28) {
                store.crm.abandonedCarts = Math.max(0, store.crm.abandonedCarts - 1);
                this.generateOrderForStore(store, now, isOffline);
              }
            }
          }
        }
      }

      const { multiplier } = this.computeStoreTrafficMultiplier(store);
      let newOrdersInStore = 0;
      let netProfitInStore = -adSpendDelta;

      if (activeProducts.length > 0 && multiplier > 0) {
        const basePerSec = 0.0045 * multiplier;
        if (seconds <= 5) {
          if (Math.random() < basePerSec * seconds) {
            const ord = this.generateOrderForStore(store, now, isOffline);
            if (ord) { newOrdersInStore += 1; netProfitInStore += ord.netProfit; anyChanged = true; }
          }
        } else {
          const expected = basePerSec * seconds;
          const guaranteed = Math.floor(expected);
          const totalToGen = Math.min(80, guaranteed + (Math.random() < (expected - guaranteed) ? 1 : 0));
          for (let i = 0; i < totalToGen; i++) {
            const ord = this.generateOrderForStore(store, now - Math.floor(Math.random() * seconds * 1000), true);
            if (ord) { newOrdersInStore += 1; netProfitInStore += ord.netProfit; anyChanged = true; }
          }
        }
      }

      if (store.orders.length > 0 && (seconds >= 10 || Math.random() < 0.08)) {
        this.progressOrdersForStore(store, seconds);
        anyChanged = true;
      }

      if (isOffline && (newOrdersInStore > 0 || adSpendDelta > 0.5)) {
        offlineResults.push({ storeId: store.id, storeName: store.name, ordersCount: newOrdersInStore, netProfit: netProfitInStore, adSpend: adSpendDelta });
      }
    });

    if (anyChanged && !isOffline) this.notifyUI();
    return offlineResults;
  }

  processOfflineCatchUp() {
    if (this.state.stores.length === 0) return;
    const now = Date.now();
    const last = this.state.lastTimestamp || now;
    const rawElapsed = Math.floor((now - last) / 1000);

    if (rawElapsed >= 10) {
      const cappedElapsed = Math.min(rawElapsed, 86400 * 7);
      const storeSummaries = this.tick(cappedElapsed, true);
      this.saveState();
      const totalOrders = storeSummaries.reduce((sum, s) => sum + s.ordersCount, 0);
      const totalNetProfit = storeSummaries.reduce((sum, s) => sum + s.netProfit, 0);

      if (totalOrders > 0 || storeSummaries.length > 0) {
        storeSummaries.forEach(s => {
          if (s.ordersCount > 0) {
            this.addNotification(s.storeId, s.storeName, 'Çevrimdışı Özet', `Siz yokken ${s.ordersCount} yeni sipariş geldi (${formatTRY(s.netProfit)} net kâr).`, 'info');
          }
        });
        this.saveState();
        this.offlineCallbacks.forEach(cb => { try { cb({ elapsedSeconds: rawElapsed, storeSummaries, totalOrders, totalNetProfit }); } catch (e) {} });
      }
    }
  }

  start() {
    this.processOfflineCatchUp();
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.tickTimer = setInterval(() => this.tick(1, false), 1000);

    // Arka plan uyku geciktirme (Web Locks API) ve ekran uyandığında anında yakalama
    try {
      if (navigator.locks && typeof navigator.locks.request === 'function') {
        navigator.locks.request('ticaretcore_bg_keepalive', () => new Promise(() => {})).catch(() => {});
      }
    } catch (e) {}

    if (!this._visBound) {
      this._visBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          this.processOfflineCatchUp();
          this.notifyUI();
        }
      });
    }
  }
}

window.TicaretSim = {
  SECTORS, CARRIERS, SUPPLIERS, WAREHOUSE_TIERS, CARRIER_CONTRACTS, BANK_OFFERS, ACHIEVEMENTS_DEF, HR_ROLES, WORKSHOPS,
  STOREFRONT_THEMES, STOREFRONT_PALETTES, CEO_DECISIONS_POOL, AD_OBJECTIVES, AD_SET_AUDIENCES, AD_FORMATS_V3, AD_CHANNELS, CREATIVE_FORMATS, CREATIVE_HOOKS, AUDIENCES, ORDER_STATUSES,
  formatTRY, formatCompactTRY, getCurrentSeason, getTimeOfDayMultiplier, getBulkDiscountPct,
  calculateUnitEconomics, evaluateCreativePerformance,
  engine: new SimulationEngine()
};
