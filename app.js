import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';

const SUPABASE_URL = 'YOUR_SUPABASE_URL';
const SUPABASE_ANON_KEY = 'YOUR_ANON_KEY';
const CLOUD_NAME = 'YOUR_CLOUD_NAME';
const UPLOAD_PRESET = 'YOUR_UNSIGNED_PRESET';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Auth ----------
const authArea = document.getElementById('auth-area');
const listingForm = document.getElementById('listing-form');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/godhuli/sw.js');
}

async function checkUser() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session) {
    authArea.innerHTML = `Logged in: ${session.user.email} <button id="logout">Logout</button>`;
    listingForm.style.display = 'block';
    document.getElementById('logout').onclick = async () => {
      await supabase.auth.signOut();
      location.reload();
    };
  } else {
    authArea.innerHTML = `
      <input id="email" placeholder="Email">
      <input id="password" type="password" placeholder="Password">
      <button id="login">Login</button>
      <button id="signup">Register</button>
    `;
    document.getElementById('login').onclick = async () => {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.value, password: password.value
      });
      if (error) alert(error.message); else location.reload();
    };
    document.getElementById('signup').onclick = async () => {
      const { error } = await supabase.auth.signUp({
        email: email.value, password: password.value
      });
      if (error) alert(error.message); else alert('Registration successful, please check email for confirmation');
    };
  }
}
checkUser();

// ---------- Load Listings ----------
async function loadListings() {
  const { data } = await supabase.from('listings').select('*').order('created_at', { ascending: false });
  const container = document.getElementById('listings');
  container.innerHTML = (data || []).map(item => `
    <div class="listing">
      <h4>${item.title}</h4>
      <p>${item.description || ''}</p>
      <p>Price: ${item.price || '-'}</p>
      ${item.image_url ? `<img src="${item.image_url}" width="100%">` : ''}
    </div>
  `).join('');
}
loadListings();

// ---------- Publish (Upload Image + Write to Database) ----------
document.getElementById('submit-listing').onclick = async () => {
  const title = document.getElementById('title').value;
  const desc = document.getElementById('desc').value;
  const price = parseFloat(document.getElementById('price').value) || null;
  const file = document.getElementById('image').files[0];

  let imageUrl = null;
  if (file) {
    // Cloudinary unsigned upload
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', UPLOAD_PRESET);
    const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD_NAME}/image/upload`, {
      method: 'POST',
      body: formData
    });
    const cloudRes = await res.json();
    imageUrl = cloudRes.secure_url;
  }

  const { data: { session } } = await supabase.auth.getSession();
  const { error } = await supabase.from('listings').insert({
    title, description: desc, price, image_url: imageUrl, user_id: session.user.id
  });
  if (error) alert(error.message); else { alert('Published successfully'); location.reload(); }
};