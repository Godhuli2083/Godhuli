import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, CLOUDINARY_CLOUD_NAME, CLOUDINARY_UPLOAD_PRESET } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const TABLE_NAME = 'Goods_Data_Table'; 

const goodsTableBody = document.getElementById('goodsTableBody');
const tableMsg = document.getElementById('tableMsg');
const itemModal = document.getElementById('itemModal');
const viewModal = document.getElementById('viewModal');
const itemForm = document.getElementById('itemForm');
const modalMsg = document.getElementById('modalMsg');

const cropModal = document.getElementById('cropModal');
const cropImage = document.getElementById('cropImage');
let cropper = null;
let croppedBlob = null;

let allGoods = []; 

console.log("Script loaded. Starting initialization...");

// Helper to calculate discount for the view modal
function getDiscountPercentage(prev, pres) {
  const p1 = parseFloat(prev);
  const p2 = parseFloat(pres);
  if (!p1 || !p2 || p1 <= p2) return 0;
  return (((p1 - p2) / p1) * 100).toFixed(1);
}

// ---------- 1. Load Data ----------
async function loadGoods() {
  tableMsg.textContent = 'Loading items...';
  tableMsg.className = 'msg';
  
  const { data, error } = await supabase.from(TABLE_NAME).select('*').order('created_at', { ascending: false });

  if (error) {
    console.error("DB Error:", error);
    tableMsg.textContent = 'Error loading data: ' + error.message;
    tableMsg.classList.add('error');
    return;
  }

  allGoods = data;
  tableMsg.textContent = '';
  goodsTableBody.innerHTML = '';

  if (data.length === 0) {
    goodsTableBody.innerHTML = '<tr><td colspan="6" style="text-align:center;">No items found.</td></tr>';
    return;
  }

  data.forEach(item => {
    const tr = document.createElement('tr');
    const stringId = String(item.id);
    const shortId = stringId.substring(0, 8);

    tr.innerHTML = `
      <td style="font-family: monospace; font-size: 0.85rem; color: #555;" title="${item.id}">
        ${shortId}...
      </td>
      <td><img src="${item.PhotoURL || 'https://via.placeholder.com/40x53'}" class="table-img" alt="img"></td>
      <td>${item.Goods_Name}</td>
      <td>Rs. ${item.Present_Price}</td>
      <td>${item.RemainingAmount} ${item.Unit || ''}</td>
      <td>
        <button class="btn-sm btn-view" data-action="view" data-id="${item.id}">View</button>
        <button class="btn-sm btn-edit" data-action="edit" data-id="${item.id}">Edit</button>
        <button class="btn-sm btn-danger" data-action="delete" data-id="${item.id}">Delete</button>
      </td>
    `;
    goodsTableBody.appendChild(tr);
  });
}

// ---------- 2. Handle Button Clicks ----------
goodsTableBody.addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;

  const action = btn.dataset.action;
  const id = btn.dataset.id;

  if (action === 'view') openViewModal(id);
  if (action === 'edit') openEditModal(id);
  if (action === 'delete') handleDelete(id);
});

// ---------- 3. View Item ----------
function openViewModal(id) {
  const item = allGoods.find(g => String(g.id) === String(id));
  if (!item) return;

  document.getElementById('viewImg').src = item.PhotoURL || 'https://via.placeholder.com/300x400';
  document.getElementById('viewName').textContent = item.Goods_Name;
  document.getElementById('viewShortDesc').textContent = item.Short_Description || 'N/A';
  document.getElementById('viewDetailDesc').textContent = item.DetailDescription || 'N/A';
  
  document.getElementById('viewPreviousPrice').textContent = item.PreviousPrice || 'N/A';
  document.getElementById('viewPrice').textContent = item.Present_Price;
  document.getElementById('viewDiscount').textContent = getDiscountPercentage(item.PreviousPrice, item.Present_Price);
  
  document.getElementById('viewStock').textContent = item.RemainingAmount;
  document.getElementById('viewUnit').textContent = item.Unit || '';

  viewModal.classList.remove('hidden');
}

// ---------- 4. Edit Item ----------
function openEditModal(id) {
  const item = allGoods.find(g => String(g.id) === String(id));
  if (!item) return;

  document.getElementById('itemId').value = item.id;
  document.getElementById('goodsName').value = item.Goods_Name;
  document.getElementById('shortDesc').value = item.Short_Description || '';
  document.getElementById('detailDesc').value = item.DetailDescription || '';
  document.getElementById('previousPrice').value = item.PreviousPrice || '';
  document.getElementById('presentPrice').value = item.Present_Price;
  document.getElementById('remainingAmount').value = item.RemainingAmount;
  document.getElementById('goodsUnit').value = item.Unit || '';
  document.getElementById('existingPhotoUrl').value = item.PhotoURL || '';
  
  document.getElementById('modalTitle').textContent = 'Edit Item';
  if (item.PhotoURL) {
    document.getElementById('previewImg').src = item.PhotoURL;
    document.getElementById('currentImagePreview').style.display = 'block';
  } else {
    document.getElementById('currentImagePreview').style.display = 'none';
  }
  
  document.getElementById('photoFile').value = '';
  croppedBlob = null;
  modalMsg.textContent = '';
  
  itemModal.classList.remove('hidden');
}

// ---------- 5. Delete Item ----------
async function handleDelete(id) {
  if (!confirm('Are you sure you want to delete this item?')) return;

  const item = allGoods.find(g => String(g.id) === String(id));
  if (!item) return;

  tableMsg.textContent = 'Deleting...';
  tableMsg.className = 'msg';

  if (item.PhotoURL) {
    try {
      const urlParts = item.PhotoURL.split('/upload/');
      if (urlParts.length === 2) {
        let publicId = urlParts[1].replace(/^v\d+\//, '').replace(/\.[^/.]+$/, '');
        await supabase.functions.invoke('manage-cloudinary', {
          body: { public_id: publicId, action: 'delete' }
        });
      }
    } catch (err) {
      console.warn('Error deleting image:', err);
    }
  }

  const { error: dbError } = await supabase.from(TABLE_NAME).delete().eq('id', id);
  
  if (dbError) {
    alert('Error deleting from database: ' + dbError.message);
    tableMsg.textContent = '';
    return;
  }

  tableMsg.textContent = 'Item deleted successfully.';
  tableMsg.classList.add('success');
  loadGoods();
}

// ---------- 6. Open Add Modal ----------
document.getElementById('btnAddNew').addEventListener('click', () => {
  itemForm.reset();
  document.getElementById('itemId').value = '';
  document.getElementById('existingPhotoUrl').value = '';
  document.getElementById('modalTitle').textContent = 'Add New Item';
  document.getElementById('currentImagePreview').style.display = 'none';
  document.getElementById('photoFile').value = '';
  croppedBlob = null;
  modalMsg.textContent = '';
  itemModal.classList.remove('hidden');
});

document.querySelectorAll('.close-modal').forEach(btn => {
  btn.addEventListener('click', () => {
    itemModal.classList.add('hidden');
    viewModal.classList.add('hidden');
  });
});

// ---------- 7. Image Cropping ----------
const photoFileInput = document.getElementById('photoFile');
photoFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    cropImage.src = event.target.result;
    cropModal.classList.remove('hidden');

    if (cropper) cropper.destroy();
    cropper = new Cropper(cropImage, {
      aspectRatio: 3 / 4,
      viewMode: 1,
      autoCropArea: 1,
      background: false
    });
  };
  reader.readAsDataURL(file);
});

document.getElementById('btnCancelCrop')?.addEventListener('click', () => {
  cropModal.classList.add('hidden');
  if (cropper) cropper.destroy();
  photoFileInput.value = '';
});

document.getElementById('btnApplyCrop')?.addEventListener('click', () => {
  if (!cropper) return;

  cropper.getCroppedCanvas({ width: 600, height: 800 }).toBlob((blob) => {
    croppedBlob = blob;
    const previewUrl = URL.createObjectURL(blob);
    document.getElementById('previewImg').src = previewUrl;
    document.getElementById('currentImagePreview').style.display = 'block';
    cropModal.classList.add('hidden');
    cropper.destroy();
  }, 'image/jpeg', 0.9);
});

// ---------- 8. Save Item ----------
itemForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  modalMsg.textContent = 'Saving...';
  modalMsg.className = 'msg';
  document.getElementById('btnSaveItem').disabled = true;

  const id = document.getElementById('itemId').value;
  const existingPhotoUrl = document.getElementById('existingPhotoUrl').value;
  let photoUrl = existingPhotoUrl;

  try {
    if (croppedBlob) {
      const formData = new FormData();
      formData.append('file', croppedBlob, 'cropped_image.jpg');
      formData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
        method: 'POST',
        body: formData
      });
      
      const cloudData = await res.json();
      if (!res.ok) throw new Error(cloudData.error?.message || 'Failed to upload image');
      
      photoUrl = cloudData.secure_url;

      if (id && existingPhotoUrl) {
        try {
          const urlParts = existingPhotoUrl.split('/upload/');
          if (urlParts.length === 2) {
            let publicId = urlParts[1].replace(/^v\d+\//, '').replace(/\.[^/.]+$/, '');
            await supabase.functions.invoke('manage-cloudinary', {
              body: { public_id: publicId, action: 'delete' }
            });
          }
        } catch (err) {
          console.warn('Could not delete old image:', err);
        }
      }
    }

    // Prepare Data (No DiscountRate column anymore)
    const itemData = {
      Goods_Name: document.getElementById('goodsName').value.trim(),
      Short_Description: document.getElementById('shortDesc').value.trim(),
      DetailDescription: document.getElementById('detailDesc').value.trim(),
      PreviousPrice: parseFloat(document.getElementById('previousPrice').value) || null, // Use null if empty
      Present_Price: parseFloat(document.getElementById('presentPrice').value),
      RemainingAmount: parseInt(document.getElementById('remainingAmount').value),
      Unit: document.getElementById('goodsUnit').value.trim(),
      PhotoURL: photoUrl
    };

    let dbError;
    if (id) {
      const { error } = await supabase.from(TABLE_NAME).update(itemData).eq('id', id);
      dbError = error;
    } else {
      const { error } = await supabase.from(TABLE_NAME).insert([itemData]);
      dbError = error;
    }

    if (dbError) throw dbError;

    modalMsg.textContent = 'Saved successfully!';
    modalMsg.classList.add('success');
    itemModal.classList.add('hidden');
    croppedBlob = null;
    loadGoods();

  } catch (err) {
    console.error("Save Error:", err);
    modalMsg.textContent = err.message;
    modalMsg.classList.add('error');
  } finally {
    document.getElementById('btnSaveItem').disabled = false;
  }
});

loadGoods();