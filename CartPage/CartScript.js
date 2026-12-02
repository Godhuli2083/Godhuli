import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM Elements
const emptyCartMsg = document.getElementById('emptyCartMsg');
const cartContent = document.getElementById('cartContent');
const cartTableBody = document.getElementById('cartTableBody');
const totalItemsEl = document.getElementById('totalItems');
const totalPriceEl = document.getElementById('totalPrice');
const selectAllCheckbox = document.getElementById('selectAll');
const detailModal = document.getElementById('detailModal');
const detailContent = document.getElementById('detailContent');

let globalCart = []; // Store cart data locally for calculations

// ---------- 1. Load Cart from Supabase ----------
async function loadCart() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    window.location.href = '../LoginPage/LoginIndex.html';
    return;
  }

  // Fetch cart items and join with Goods table
  const { data, error } = await supabase
    .from('CartDataTable')
    .select(`
      id,
      quantity,
      goods_id,
      Goods_Data_Table (
        Goods_Name,
        Present_Price,
        Unit,
        PhotoURL,
        RemainingAmount
      )
    `)
    .eq('user_id', session.user.id)
    .order('created_at', { ascending: true });

  if (error) {
    console.error("Error loading cart:", error);
    return;
  }

  if (data.length === 0) {
    emptyCartMsg.classList.remove('hidden');
    cartContent.classList.add('hidden');
    return;
  }

  emptyCartMsg.classList.add('hidden');
  cartContent.classList.remove('hidden');

  // Format data and add default 'selected' state
  globalCart = data.map(item => ({
    cart_row_id: item.id,
    goods_id: item.goods_id,
    qty: item.quantity,
    name: item.Goods_Data_Table.Goods_Name,
    price: parseFloat(item.Goods_Data_Table.Present_Price) || 0,
    photo: item.Goods_Data_Table.PhotoURL,
    unit: item.Goods_Data_Table.Unit || '',
    selected: true // Default to selected
  }));

  renderCart();
}

// ---------- 2. Render Cart UI ----------
function renderCart() {
  cartTableBody.innerHTML = '';
  
  globalCart.forEach(item => {
    const subtotal = item.price * item.qty;
    const unitLabel = item.unit ? `/${item.unit}` : '';

    const tr = document.createElement('tr');
    tr.className = 'clickable-row';
    tr.dataset.id = item.goods_id; 

    tr.innerHTML = `
      <td>
        <input type="checkbox" class="item-checkbox" data-id="${item.goods_id}" ${item.selected ? 'checked' : ''}>
      </td>
      <td>
        <div class="cart-item-info">
          <img src="${item.photo || 'https://via.placeholder.com/50x66'}" alt="${item.name}">
          <div>
            <h4>${item.name}</h4>
            <p>Rs. ${item.price.toFixed(2)}${unitLabel}</p>
          </div>
        </div>
      </td>
      <td>Rs. ${item.price.toFixed(2)}${unitLabel}</td>
      <td>
        <div class="qty-controls">
          <button type="button" class="qty-btn" data-action="minus" data-id="${item.goods_id}">−</button>
          <span class="qty-value">${item.qty}</span>
          <button type="button" class="qty-btn" data-action="plus" data-id="${item.goods_id}">+</button>
        </div>
      </td>
      <td><strong>Rs. ${subtotal.toFixed(2)}</strong></td>
      <td>
        <button type="button" class="btn-danger" data-action="remove" data-id="${item.goods_id}">Remove</button>
      </td>
    `;
    cartTableBody.appendChild(tr);
  });

  // Update Select All Checkbox
  selectAllCheckbox.checked = globalCart.every(i => i.selected);
  
  calculateTotals();
}

// ---------- 3. Calculate Totals ----------
function calculateTotals() {
  let totalQty = 0;
  let totalPrice = 0;

  globalCart.forEach(item => {
    if (item.selected) {
      totalQty += item.qty;
      totalPrice += (item.price * item.qty);
    }
  });

  totalItemsEl.textContent = totalQty;
  totalPriceEl.textContent = `Rs. ${totalPrice.toFixed(2)}`;
}

// ---------- 4. Handle Checkbox Changes ----------
cartTableBody.addEventListener('change', (e) => {
  if (e.target.classList.contains('item-checkbox')) {
    const id = e.target.dataset.id;
    const item = globalCart.find(i => String(i.goods_id) === String(id));
    if (item) {
      item.selected = e.target.checked;
      calculateTotals();
      selectAllCheckbox.checked = globalCart.every(i => i.selected);
    }
  }
});

selectAllCheckbox.addEventListener('change', (e) => {
  const isChecked = e.target.checked;
  globalCart.forEach(item => item.selected = isChecked);
  document.querySelectorAll('.item-checkbox').forEach(cb => cb.checked = isChecked);
  calculateTotals();
});

// ---------- 5. Handle Buttons & Popup ----------
cartTableBody.addEventListener('click', async (e) => {
  if (e.target.classList.contains('item-checkbox')) return;

  const btn = e.target.closest('button');
  
  if (btn) {
    e.stopPropagation();
    const action = btn.dataset.action;
    const id = btn.dataset.id;
    const item = globalCart.find(i => String(i.goods_id) === String(id));
    if (!item) return;

    if (action === 'plus') {
      await supabase.from('CartDataTable').update({ quantity: item.qty + 1 }).eq('id', item.cart_row_id);
      item.qty += 1;
    } else if (action === 'minus') {
      if (item.qty > 1) {
        await supabase.from('CartDataTable').update({ quantity: item.qty - 1 }).eq('id', item.cart_row_id);
        item.qty -= 1;
      }
    } else if (action === 'remove') {
      if (confirm(`Remove ${item.name} from cart?`)) {
        await supabase.from('CartDataTable').delete().eq('id', item.cart_row_id);
        loadCart(); // Reload everything from DB
        return;
      } else {
        return;
      }
    }
    
    renderCart(); // Re-render UI with updated quantities
    return; 
  }

  // Handle Row Click (Popup)
  const row = e.target.closest('.clickable-row');
  if (row) {
    const id = row.dataset.id;
    await openDetailModal(id);
  }
});

// ---------- 6. Detail Popup Logic ----------
async function openDetailModal(goodsId) {
  detailContent.innerHTML = `<p style="text-align:center; padding: 2rem;">Loading details...</p>`;
  detailModal.classList.remove('hidden');

  const { data: dbItem, error } = await supabase
    .from('Goods_Data_Table')
    .select('*')
    .eq('id', goodsId)
    .single();

  if (error || !dbItem) {
    detailContent.innerHTML = `<p style="text-align:center; padding: 2rem; color:red;">Failed to load details.</p>`;
    return;
  }

  const cartItem = globalCart.find(i => String(i.goods_id) === String(goodsId));
  const unitLabel = dbItem.Unit || 'unit';
  
  const p1 = parseFloat(dbItem.PreviousPrice);
  const p2 = parseFloat(dbItem.Present_Price);
  let calcDiscount = null;
  if (p1 && p2 && p1 > p2) {
    calcDiscount = (((p1 - p2) / p1) * 100).toFixed(1);
  }

  detailContent.innerHTML = `
    <div class="detail-card">
      <img src="${dbItem.PhotoURL || 'https://via.placeholder.com/300x400'}" alt="${dbItem.Goods_Name}">
      <h2>${dbItem.Goods_Name}</h2>
      ${dbItem.Short_Description ? `<p class="desc" style="font-weight: 600;">${dbItem.Short_Description}</p>` : ''}
      ${dbItem.DetailDescription ? `<p class="desc" style="white-space: pre-wrap;">${dbItem.DetailDescription}</p>` : ''}
      
      <div class="price-row" style="margin: 1rem 0; max-width: 300px; display: grid; grid-template-columns: 1fr auto; row-gap: 2px;">
        ${dbItem.PreviousPrice ? `<span style="text-decoration: line-through; color: #999;">Rs. ${dbItem.PreviousPrice}</span>` : '<span></span>'}
        ${calcDiscount ? `<span style="color: #e74c3c; font-weight: bold; text-align: right;">-${calcDiscount}% Off</span>` : '<span></span>'}
        <span style="grid-column: 1 / span 2; font-size: 1.5rem; font-weight: bold;">Rs. ${dbItem.Present_Price}/${unitLabel}</span>
      </div>
      
      <p style="color: #27ae60; margin-bottom: 1rem;">Available: ${dbItem.RemainingAmount} ${dbItem.Unit || ''}</p>
      <p style="border-top: 1px solid #eee; padding-top: 1rem;">Quantity in cart: <strong>${cartItem.qty}</strong></p>
    </div>
  `;
}

document.getElementById('btnCloseDetail').addEventListener('click', () => {
  detailModal.classList.add('hidden');
});

detailModal.addEventListener('click', (e) => {
  if (e.target === detailModal) detailModal.classList.add('hidden');
});

// ---------- 7. Checkout Button ----------
document.getElementById('btnCheckout').addEventListener('click', () => {
  const selectedItems = globalCart.filter(i => i.selected);
  
  if (selectedItems.length === 0) {
    alert("Please select at least one item to checkout.");
    return;
  }

  // Store selected items temporarily for the checkout page
  localStorage.setItem('godhuli_checkout', JSON.stringify(selectedItems));
  window.location.href = '../SellingPage/SellingIndex.html';
});

// Initialize
loadCart();