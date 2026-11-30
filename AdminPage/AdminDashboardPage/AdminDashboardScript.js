import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const ADMIN_ROLES = ['admin_manager', 'admin_editor'];

// DOM Elements
const userInfoEl = document.getElementById('userInfo');
const btnAddAdmin = document.getElementById('btnAddAdmin');
const btnLogout = document.getElementById('btnLogout');
const btnChangePassword = document.getElementById('btnChangePassword');

// Modal Elements
const passwordModal = document.getElementById('passwordModal');
const btnCancelPassword = document.getElementById('btnCancelPassword');
const changePasswordForm = document.getElementById('changePasswordForm');
const passwordMsg = document.getElementById('passwordMsg');

// ---------- 1. Verify Session and Role ----------
async function initDashboard() {
  const { data: { session }, error: sessionError } = await supabase.auth.getSession();
  
  if (sessionError || !session) {
    // Not logged in, redirect to admin login
    window.location.href = '../AdminLoginPage/AdminLoginIndex.html';
    return;
  }

  const user = session.user;

  // Fetch role from profiles table
  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  const role = data?.role || 'user';

  // Block non-admins
  if (!ADMIN_ROLES.includes(role)) {
    await supabase.auth.signOut();
    window.location.href = '../AdminLoginPage/AdminLoginIndex.html';
    return;
  }

  // Update UI with user info
  userInfoEl.textContent = `Signed in as ${user.email} (${role === 'admin_manager' ? 'Admin Manager' : 'Admin Editor'})`;

  // Show Add Admin button ONLY for managers
  if (role === 'admin_manager') {
    btnAddAdmin.classList.remove('hidden');
  }
}

// ---------- 2. Logout ----------
btnLogout.addEventListener('click', async () => {
  await supabase.auth.signOut();
  window.location.href = '../AdminLoginPage/AdminLoginIndex.html';
});

// ---------- 3. Change Password Modal ----------
btnChangePassword.addEventListener('click', () => {
  changePasswordForm.reset();
  passwordMsg.textContent = '';
  passwordMsg.className = 'msg';
  passwordModal.classList.remove('hidden');
});

btnCancelPassword.addEventListener('click', () => {
  passwordModal.classList.add('hidden');
});

// Password Show/Hide Toggles
document.querySelectorAll('.toggle-password').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const input = e.target.previousElementSibling;
    const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
    input.setAttribute('type', type);
    e.target.textContent = type === 'password' ? '👁️' : '🙈';
  });
});

// Submit new password
changePasswordForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  passwordMsg.textContent = 'Updating...';
  passwordMsg.className = 'msg';

  const newPass = document.getElementById('newPassword').value;
  const confirmPass = document.getElementById('confirmPassword').value;

  if (newPass !== confirmPass) {
    passwordMsg.textContent = 'Passwords do not match.';
    passwordMsg.classList.add('error');
    return;
  }

  const { error } = await supabase.auth.updateUser({ password: newPass });

  if (error) {
    passwordMsg.textContent = error.message;
    passwordMsg.classList.add('error');
  } else {
    passwordMsg.textContent = 'Password updated successfully!';
    passwordMsg.classList.add('success');
    setTimeout(() => passwordModal.classList.add('hidden'), 2000);
  }
});

// Run initialization
initDashboard();