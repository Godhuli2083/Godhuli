import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY, CLOUDINARY_CLOUD_NAME, USER_PHOTO_PRESET } from '../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM Elements
const loadingCard = document.getElementById('loadingCard');
const profileCard = document.getElementById('profileCard');
const profileForm = document.getElementById('profileForm');
const profileMsg = document.getElementById('profileMsg');
const btnSave = document.getElementById('btnSave');

let currentUser = null;
let cropper = null;
let croppedBlob = null;

// ---------- 1. Load Profile ----------
async function loadProfile() {
  const { data: { session } } = await supabase.auth.getSession();
  
  if (!session) {
    window.location.href = '../LoginPage/LoginIndex.html';
    return;
  }
  currentUser = session.user;
  document.getElementById('emailDisplay').value = currentUser.email;

  // Load from DB
  const { data, error } = await supabase
    .from('UserProfile_Table')
    .select('*')
    .eq('id', currentUser.id)
    .maybeSingle();

  if (data) {
    document.getElementById('fullName').value = data.full_name || '';
    document.getElementById('mobile').value = data.mobile_number || '';
    document.getElementById('altMobile').value = data.alt_mobile_number || '';
    
    // Avatar
    if (data.avatar_url) {
      document.getElementById('avatarPreview').src = data.avatar_url;
    } else {
      document.getElementById('avatarPreview').src = `https://ui-avatars.com/api/?name=${currentUser.email}&background=random&color=fff`;
    }

    // Permanent Address
    document.getElementById('permProvince').value = data.perm_province || '';
    document.getElementById('permDistrict').value = data.perm_district || '';
    document.getElementById('permMunicipality').value = data.perm_municipality || '';
    document.getElementById('permWard').value = data.perm_ward || '';
    document.getElementById('permStreet').value = data.perm_street || '';
    document.getElementById('permTol').value = data.perm_tol || '';

    // Billing Address
    document.getElementById('billProvince').value = data.bill_province || '';
    document.getElementById('billDistrict').value = data.bill_district || '';
    document.getElementById('billMunicipality').value = data.bill_municipality || '';
    document.getElementById('billWard').value = data.bill_ward || '';
    document.getElementById('billStreet').value = data.bill_street || '';
    document.getElementById('billTol').value = data.bill_tol || '';
  }

  loadingCard.classList.add('hidden');
  profileCard.classList.remove('hidden');

  // Initialize Map after UI is visible
  initMap();
}

// ---------- 2. Initialize Map (Leaflet + OpenStreetMap) ----------
function initMap() {
  // Centered on Kathmandu
  const map = L.map('map').setView([27.7172, 85.3240], 12);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap contributors'
  }).addTo(map);

  let marker = null;

  map.on('click', async function(e) {
    const lat = e.latlng.lat;
    const lon = e.latlng.lng;

    if (marker) map.removeLayer(marker);
    marker = L.marker([lat, lon]).addTo(map);

    // Free Reverse Geocoding via OpenStreetMap Nominatim API
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
      const data = await res.json();
      
      if (data.address) {
        // Attempt to auto-fill fields based on OSM data
        if (data.address.road || data.address.pedestrian) {
          document.getElementById('permStreet').value = data.address.road || data.address.pedestrian;
        }
        if (data.address.city || data.address.town || data.address.village) {
          document.getElementById('permMunicipality').value = data.address.city || data.address.town || data.address.village;
        }
        if (data.address.county) {
          document.getElementById('permDistrict').value = data.address.county;
        }
        if (data.address.state) {
           // Try to match OSM state to your dropdown values
           const prov = data.address.state.replace(" Province", "");
           document.getElementById('permProvince').value = prov;
        }
        alert("Address fields partially auto-filled from map. Please verify.");
      }
    } catch (err) {
      console.warn("Reverse geocoding failed", err);
    }
  });
}

// ---------- 3. "Same as Permanent" Checkbox ----------
document.getElementById('sameAddress').addEventListener('change', (e) => {
  const billFields = document.getElementById('billingAddressFields');
  const inputs = billFields.querySelectorAll('input, select');
  
  if (e.target.checked) {
    billFields.style.opacity = '0.5';
    inputs.forEach(input => input.disabled = true);
  } else {
    billFields.style.opacity = '1';
    inputs.forEach(input => input.disabled = false);
  }
});

// ---------- 4. Image Cropper (1:1 Ratio) ----------
const avatarFileInput = document.getElementById('avatarFile');
const cropModal = document.getElementById('cropModal');
const cropImage = document.getElementById('cropImage');

avatarFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (event) => {
    cropImage.src = event.target.result;
    cropModal.classList.remove('hidden');

    if (cropper) cropper.destroy();
    cropper = new Cropper(cropImage, {
      aspectRatio: 1, // 1:1 Ratio
      viewMode: 1,
      autoCropArea: 1,
      background: false
    });
  };
  reader.readAsDataURL(file);
});

document.getElementById('btnCancelCrop').addEventListener('click', () => {
  cropModal.classList.add('hidden');
  if (cropper) cropper.destroy();
  avatarFileInput.value = '';
});

document.getElementById('btnApplyCrop').addEventListener('click', () => {
  if (!cropper) return;

  cropper.getCroppedCanvas({ width: 400, height: 400 }).toBlob(async (blob) => {
    croppedBlob = blob;
    
    // Upload immediately to Cloudinary
    cropModal.classList.add('hidden');
    profileMsg.textContent = 'Uploading image...';
    profileMsg.className = 'msg';

    try {
      const formData = new FormData();
      formData.append('file', blob, 'profile_pic.jpg');
      formData.append('upload_preset', USER_PHOTO_PRESET);

      const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
        method: 'POST',
        body: formData
      });
      
      const cloudData = await res.json();
      if (!res.ok) throw new Error(cloudData.error?.message || 'Failed to upload');

      // Show new image
      document.getElementById('avatarPreview').src = cloudData.secure_url;
      profileMsg.textContent = 'Image uploaded! Click "Save Profile" to save changes.';
      profileMsg.className = 'msg success';
      
      // Store URL temporarily in the DOM dataset
      document.getElementById('avatarPreview').dataset.url = cloudData.secure_url;

    } catch (err) {
      profileMsg.textContent = err.message;
      profileMsg.classList.add('error');
    }
    
    cropper.destroy();
  }, 'image/jpeg', 0.9);
});

// ---------- 5. Save Profile ----------
profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  profileMsg.textContent = 'Saving...';
  profileMsg.className = 'msg';
  btnSave.disabled = true;

  const isSame = document.getElementById('sameAddress').checked;

  const updates = {
    id: currentUser.id,
    full_name: document.getElementById('fullName').value.trim(),
    mobile_number: document.getElementById('mobile').value.trim(),
    alt_mobile_number: document.getElementById('altMobile').value.trim(),
    avatar_url: document.getElementById('avatarPreview').dataset.url || document.getElementById('avatarPreview').src,
    
    // Permanent
    perm_country: 'Nepal',
    perm_province: document.getElementById('permProvince').value,
    perm_district: document.getElementById('permDistrict').value.trim(),
    perm_municipality: document.getElementById('permMunicipality').value.trim(),
    perm_ward: document.getElementById('permWard').value.trim(),
    perm_street: document.getElementById('permStreet').value.trim(),
    perm_tol: document.getElementById('permTol').value.trim(),
    
    // Billing
    bill_country: 'Nepal',
    bill_province: isSame ? document.getElementById('permProvince').value : document.getElementById('billProvince').value,
    bill_district: isSame ? document.getElementById('permDistrict').value.trim() : document.getElementById('billDistrict').value.trim(),
    bill_municipality: isSame ? document.getElementById('permMunicipality').value.trim() : document.getElementById('billMunicipality').value.trim(),
    bill_ward: isSame ? document.getElementById('permWard').value.trim() : document.getElementById('billWard').value.trim(),
    bill_street: isSame ? document.getElementById('permStreet').value.trim() : document.getElementById('billStreet').value.trim(),
    bill_tol: isSame ? document.getElementById('permTol').value.trim() : document.getElementById('billTol').value.trim(),
    
    updated_at: new Date().toISOString()
  };

  const { error } = await supabase.from('UserProfile_Table').upsert(updates);

  if (error) {
    profileMsg.textContent = error.message;
    profileMsg.classList.add('error');
  } else {
    profileMsg.textContent = 'Profile saved successfully!';
    profileMsg.classList.add('success');
  }

  btnSave.disabled = false;
});

// Initialize
loadProfile();