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
    
    // 1. Check if profile exists in our DB
    let { data: profile } = await supabase
      .from('UserProfile_Table')
      .select('avatar_url, full_name')
      .eq('id', user.id)
      .maybeSingle();

    // 2. If NO profile exists, they are a new user (likely just signed up)
    if (!profile) {
      // Get name and picture from OAuth (Google/Facebook) or email
      const socialName = user.user_metadata?.full_name || user.user_metadata?.name || '';
      const socialPic = user.user_metadata?.avatar_url || user.user_metadata?.picture;

      let finalCloudinaryUrl = defaultAvatar;

      // If they have a social picture, move it to your Cloudinary via Edge Function
      if (socialPic) {
        try {
          console.log("Moving social avatar to Cloudinary...");
          const { data, error } = await supabase.functions.invoke('fetch-social-avatar', {
            body: { imageUrl: socialPic }
          });
          if (data?.secure_url) {
            finalCloudinaryUrl = data.secure_url;
            console.log("Avatar saved to Cloudinary:", finalCloudinaryUrl);
          }
        } catch (err) {
          console.error("Failed to move avatar:", err);
        }
      }

      // Insert new profile row into Supabase
      await supabase.from('UserProfile_Table').insert([{
        id: user.id,
        full_name: socialName,
        avatar_url: finalCloudinaryUrl
      }]);

      // Update local state so UI reflects immediately
      profile = { avatar_url: finalCloudinaryUrl, full_name: socialName };
    }

    // 3. Set the avatar image
    avatar.src = profile.avatar_url || defaultAvatar;
    avatar.title = profile.full_name || user.email;

    avatar.addEventListener('click', () => {
      window.location.href = './ProfilePage/ProfileIndex.html';
    });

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

// ---------- Cart helpers (Supabase) ----------
async function updateCartCount() {
  const { data: { session } } = await supabase.auth.getSession();
  
  const badge = document.getElementById('CartCount');
  if (!session) {
    if (badge) badge.style.display = 'none';
    return;
  }

  const { data, error } = await supabase
    .from('CartDataTable')
    .select('quantity')
    .eq('user_id', session.user.id);

  if (badge && !error) {
    const total = data.reduce((sum, item) => sum + item.quantity, 0);
    badge.textContent = total;
    badge.style.display = total ? 'flex' : 'none';
  }
}

async function addToCart(item, qty = 1) {
  const { data: { session } } = await supabase.auth.getSession();
  
  if (!session) {
    if (confirm("You must be logged in to add items to your cart. Go to Login page?")) {
      window.location.href = './LoginPage/LoginIndex.html';
    }
    return;
  }

  // Check if item is already in cart
  const { data: existing, error: fetchError } = await supabase
    .from('CartDataTable')
    .select('id, quantity')
    .eq('user_id', session.user.id)
    .eq('goods_id', item.id)
    .maybeSingle();

  if (fetchError) {
    console.error("Error checking cart:", fetchError);
    return;
  }

  if (existing) {
    // Update quantity
    await supabase.from('CartDataTable')
      .update({ quantity: existing.quantity + qty })
      .eq('id', existing.id);
  } else {
    // Insert new row
    await supabase.from('CartDataTable')
      .insert([{ user_id: session.user.id, goods_id: item.id, quantity: qty }]);
  }
  
  await updateCartCount();
}

// Handle Cart Button Click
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

// Initialize count on load
updateCartCount();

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
  document.getElementById('btnAddToCart').addEventListener('click', async () => {
    await addToCart({ id: item.id }, qty);
    alert(`Added ${qty} × ${item.Goods_Name} to cart.`);
  });

  document.getElementById('btnBuyNow').addEventListener('click', async () => {
    await addToCart({ id: item.id }, qty);
    window.location.href = './CartPage/CartIndex.html';
  });

  showDetail();
  detailBlock.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

loadGoods();