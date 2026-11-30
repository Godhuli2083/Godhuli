import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- 3-dot menu ----------
const menuToggle = document.getElementById('MenuToggle');
const menuSelect = document.getElementById('MenuSelect');
if (menuToggle && menuSelect) {
  menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = menuSelect.classList.toggle('show');
    menuToggle.classList.toggle('open', isOpen);
    menuToggle.setAttribute('aria-expanded', isOpen);
  });
  menuSelect.addEventListener('click', (e) => {
    const li = e.target.closest('li[data-href]');
    if (li) window.location.href = li.dataset.href;
  });
  document.addEventListener('click', (e) => {
    if (!menuSelect.contains(e.target) && !menuToggle.contains(e.target)) {
      menuSelect.classList.remove('show');
      menuToggle.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
    }
  });
}

// ---------- Supabase Auth & Profile ----------
async function checkUserSession() {
  const { data: { session } } = await supabase.auth.getSession();
  
  const profileWrapper = document.getElementById('user-profile-wrapper');
  const avatar = document.getElementById('userAvatar');
  const menuLoginBtn = document.getElementById('menuLoginBtn');
  const menuLogoutBtn = document.getElementById('menuLogoutBtn');
  const footerAuthLink = document.getElementById('footerAuthLink');

  if (session && session.user) {
    // --- User is LOGGED IN ---
    profileWrapper.classList.remove('hidden');
    menuLoginBtn.classList.add('hidden');
    menuLogoutBtn.classList.remove('hidden');

    footerAuthLink.textContent = 'Logout';
    footerAuthLink.href = '#';
    footerAuthLink.style.color = '#e74c3c';

    const user = session.user;
    const defaultAvatar = `https://ui-avatars.com/api/?name=${user.email}&background=random&color=fff`;
    avatar.src = user.user_metadata?.avatar_url || user.user_metadata?.picture || defaultAvatar;
    avatar.title = user.email;

  } else {
    // --- User is NOT LOGGED IN ---
    profileWrapper.classList.add('hidden');
    menuLoginBtn.classList.remove('hidden');
    menuLogoutBtn.classList.add('hidden');

    footerAuthLink.textContent = 'Login';
    footerAuthLink.href = 'LoginPage/LoginIndex.html';
    footerAuthLink.style.color = '';
  }
}

async function handleLogout(e) {
  if (e) e.preventDefault();
  await supabase.auth.signOut();
  window.location.reload();
}

document.getElementById('menuLogoutBtn')?.addEventListener('click', handleLogout);
document.getElementById('footerAuthLink')?.addEventListener('click', (e) => {
  if (e.target.textContent === 'Logout') handleLogout(e);
});

checkUserSession();

// ---------- Cart helpers ----------
const CART_KEY = 'godhuli_cart';
function getCart() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { return []; } }
function saveCart(cart) { localStorage.setItem(CART_KEY, JSON.stringify(cart)); updateCartCount(); }
function updateCartCount() {
  const total = getCart().reduce((s, i) => s + (i.qty || 1), 0);
  const badge = document.getElementById('CartCount');
  if (badge) { badge.textContent = total; badge.style.display = total ? 'flex' : 'none'; }
}
function addToCart(item, qty = 1) {
  const cart = getCart();
  const ex = cart.find(c => c.id === item.id);
  if (ex) ex.qty = (ex.qty || 1) + qty;
  else cart.push({ ...item, qty });
  saveCart(cart);
}
updateCartCount();

document.getElementById('CartButton')?.addEventListener('click', async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    if (confirm("You must be logged in to view your cart. Go to Login page?")) {
      window.location.href = './LoginPage/LoginIndex.html';
    }
    return;
  }
  window.location.href = './CartPage/CartIndex.html';
});

// ---------- Block toggling ----------
const generalBlock = document.getElementById('general-block');
const detailBlock  = document.getElementById('detail-block');
const detailContent = document.getElementById('detail-content');

function showGeneral() { detailBlock.classList.add('hidden'); generalBlock.classList.remove('hidden'); }
function showDetail() { generalBlock.classList.add('hidden'); detailBlock.classList.remove('hidden'); }

document.getElementById('btnCloseDetail')?.addEventListener('click', showGeneral);

// Helper function to calculate discount safely
function calculateDiscount(prevPrice, presPrice) {
  const prev = parseFloat(prevPrice);
  const pres = parseFloat(presPrice);
  if (!prev || !pres || prev <= pres) return null;
  const discount = ((prev - pres) / prev) * 100;
  return discount.toFixed(1); // Returns string like "12.5"
}

// ---------- Load goods ----------
async function loadGoods() {
  const { data, error } = await supabase
    .from('Goods_Data_Table')
    .select('*')
    .order('created_at', { ascending: false });

  const container = document.getElementById('goods-container');

  if (error) { container.innerHTML = `<p>Error loading market data.</p>`; return; }
  if (!data || data.length === 0) { container.innerHTML = `<p>No goods available in the market right now.</p>`; return; }

    container.innerHTML = data.map(item => {
    const shortDesc = item.Short_Description || '';
    const calcDiscount = calculateDiscount(item.PreviousPrice, item.Present_Price);

    return `
    <div class="goods-card" data-id="${item.id}" role="button" tabindex="0">
      <img src="${item.PhotoURL || 'https://via.placeholder.com/300x400'}" alt="${item.Goods_Name}">
      <div class="goods-info">
        <h3>${item.Goods_Name}</h3>
        <p class="desc">${shortDesc}</p>
        
        <div class="price-row">
          <!-- Previous Price (Top Left) -->
          ${item.PreviousPrice ? `<span class="old-price">Rs. ${item.PreviousPrice}</span>` : '<span></span>'}
          
          <!-- Discount (Top Right) -->
          ${calcDiscount ? `<span class="discount">-${calcDiscount}% Off</span>` : '<span></span>'}
          
          <!-- Present Price (Bottom Line) -->
          <span class="price">Rs. ${item.Present_Price}/${item.Unit || 'unit'}</span>
        </div>
        
        <p class="stock">Available: ${item.RemainingAmount} ${item.Unit || ''}</p>
      </div>
    </div>
  `}).join('');

  container.querySelectorAll('.goods-card').forEach(card => {
    const item = data.find(d => String(d.id) === card.dataset.id);
    if (!item) return;
    const open = () => renderDetail(item);
    card.addEventListener('click', open);
    card.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
}

// ---------- Detail view ----------
function renderDetail(item) {
  let qty = 1;
  const pricePerUnit = parseFloat(item.Present_Price) || 0;

  const shortDesc = item.Short_Description || '';
  const detailDesc = item.DetailDescription || '';
  
  // Using the correct column name "PreviousPrice"
  const calcDiscount = calculateDiscount(item.PreviousPrice, item.Present_Price);

  detailContent.innerHTML = `
    <div class="detail-card">
      <img src="${item.PhotoURL || 'https://via.placeholder.com/300x400'}" alt="${item.Goods_Name}">
      
      <div class="detail-info">
        <h2>${item.Goods_Name}</h2>
        
        <p class="desc" style="font-weight: 600; margin-bottom: 5px;">${shortDesc}</p>
        <p class="desc" style="white-space: pre-wrap; line-height: 1.6; margin-bottom: 15px;">${detailDesc}</p>
        
        <div class="price-row" style="margin: 1rem 0; max-width: 300px;">
          ${item.PreviousPrice ? `<span class="old-price" style="font-size: 1.1rem;">Rs. ${item.PreviousPrice}</span>` : '<span></span>'}
          ${calcDiscount ? `<span class="discount" style="font-size: 1.1rem;">-${calcDiscount}% Off</span>` : '<span></span>'}
          <span class="price" style="font-size: 1.5rem;">Rs. ${item.Present_Price}/${item.Unit || 'unit'}</span>
        </div>
        
        <p class="stock" style="font-size: 1.1rem; margin-bottom: 1rem;">Available: ${item.RemainingAmount} ${item.Unit || ''}</p>

        <div class="qty-row">
          <button id="btnMinus" class="qty-btn" aria-label="Decrease">−</button>
          <span id="QtyValue" class="qty-value">1</span>
          <button id="btnPlus" class="qty-btn" aria-label="Increase">+</button>
        </div>

        <!-- NEW: Total Price Display -->
        <div class="total-price-row">
          <strong>Total Price:</strong>
          <span id="totalPriceDisplay" class="total-price">Rs. ${pricePerUnit.toFixed(2)}</span>
        </div>

        <div class="action-row" style="margin-top: 1.5rem;">
          <button id="btnAddToCart" class="btn-secondary">Add to Cart</button>
          <button id="btnBuyNow" class="btn-primary">Buy Now</button>
        </div>
      </div>
    </div>
  `;

  // --- Quantity and Total Price Logic ---
  const qtyEl = document.getElementById('QtyValue');
  const totalDisplay = document.getElementById('totalPriceDisplay');

  function updateTotal() {
    qtyEl.textContent = qty;
    const total = pricePerUnit * qty;
    // Format to 2 decimal places to handle currency correctly
    totalDisplay.textContent = `Rs. ${total.toFixed(2)}`;
  }

  document.getElementById('btnPlus').addEventListener('click', () => {
    qty += 1; 
    updateTotal();
  });
  
  document.getElementById('btnMinus').addEventListener('click', () => {
    if (qty > 1) { 
      qty -= 1; 
      updateTotal(); 
    }
  });

  // --- Cart Actions ---
  document.getElementById('btnAddToCart').addEventListener('click', () => {
    addToCart({
      id: item.id, name: item.Goods_Name,
      price: item.Present_Price, photo: item.PhotoURL, unit: item.Unit
    }, qty);
    alert(`Added ${qty} × ${item.Goods_Name} to cart.`);
  });

  document.getElementById('btnBuyNow').addEventListener('click', () => {
    addToCart({
      id: item.id, name: item.Goods_Name,
      price: item.Present_Price, photo: item.PhotoURL, unit: item.Unit
    }, qty);
    window.location.href = './SellingPage/SellingIndex.html';
  });

  showDetail();
  detailBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

loadGoods();