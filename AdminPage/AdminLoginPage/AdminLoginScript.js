import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const ADMIN_ROLES = ['admin_manager', 'admin_editor'];

// ---------- DOM refs ----------
const loginSection  = document.getElementById('login-section');
const panelSection  = document.getElementById('panel-section');
const loginForm     = document.getElementById('adminLoginForm');
const loginMsg      = document.getElementById('loginMsg');
const whoami        = document.getElementById('whoami');
const roleLabel     = document.getElementById('roleLabel');

function setMsg(el, text, type = '') {
  el.textContent = text;
  el.className = 'msg ' + type;
}

// ---------- Password Show/Hide Toggle ----------
const togglePasswordBtn = document.getElementById('togglePassword');
const passwordInput = document.getElementById('password');

togglePasswordBtn.addEventListener('click', () => {
  const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
  passwordInput.setAttribute('type', type);
  
  // Update icon (Eye vs Eye with slash)
  if (type === 'password') {
    togglePasswordBtn.textContent = '👁️';
    togglePasswordBtn.setAttribute('aria-label', 'Show password');
  } else {
    togglePasswordBtn.textContent = '🙈'; // or use '👁️‍🗨️'
    togglePasswordBtn.setAttribute('aria-label', 'Hide password');
  }
});

// ---------- Load current profile role ----------
async function getCurrentRole(user) {
  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (error) console.warn('profiles read failed:', error);
  if (data?.role) return data.role;
  return user.user_metadata?.role || null;
}

// ---------- Show correct UI for role ----------
async function applyRoleUI(user) {
  const role = await getCurrentRole(user);

  // Not an admin → kick back to login
  if (!ADMIN_ROLES.includes(role)) {
    setMsg(loginMsg, 'This account is not an admin. Use the user login.', 'error');
    await supabase.auth.signOut();
    return;
  }

  // Show a brief success state
  whoami.textContent = user.email || user.id;
  roleLabel.textContent = role === 'admin_manager' ? 'Admin Manager' : 'Admin Editor';
  loginSection.classList.add('hidden');
  panelSection.classList.remove('hidden');

  // Redirect to Dashboard
  // Adjust the path if your AdminDashboardPage is located elsewhere
  window.location.href = '../AdminDashboardPage/AdminDashboardIndex.html';
}

// ---------- Login ----------
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  setMsg(loginMsg, 'Signing in…');

  const email    = loginForm.email.value.trim();
  const password = loginForm.password.value;

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    setMsg(loginMsg, error.message, 'error');
    return;
  }
  setMsg(loginMsg, '');
  await applyRoleUI(data.user);
});

// ---------- Logout ----------
document.getElementById('btnLogout').addEventListener('click', async () => {
  await supabase.auth.signOut();
  panelSection.classList.add('hidden');
  loginSection.classList.remove('hidden');
  loginForm.reset();
  passwordInput.setAttribute('type', 'password'); // reset toggle state
});

// ---------- Restore session on page load ----------
(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) {
    await applyRoleUI(session.user);
  }
})();

// React to sign-in/out from other tabs
supabase.auth.onAuthStateChange(async (_event, session) => {
  if (session?.user) {
    // Only redirect if we are not already on the dashboard page
    // (Prevents loop if this script is somehow included there)
    await applyRoleUI(session.user);
  } else {
    panelSection.classList.add('hidden');
    loginSection.classList.remove('hidden');
  }
});

// ---------- Forgot Password Logic ----------
const forgotLink = document.getElementById('forgotPasswordLink');
const resetModal = document.getElementById('forgotPasswordModal');
const cancelResetBtn = document.getElementById('btnCancelReset');
const forgotForm = document.getElementById('forgotPasswordForm');
const resetMsg = document.getElementById('resetMsg');

// Open Modal on link click
if (forgotLink && resetModal) {
  forgotLink.addEventListener('click', (e) => {
    e.preventDefault(); // Stops the page from jumping to the top
    resetModal.classList.remove('hidden'); // Shows the popup
    resetMsg.textContent = '';
    resetMsg.className = 'msg';
  });
}

// Close Modal on Cancel click
if (cancelResetBtn) {
  cancelResetBtn.addEventListener('click', () => {
    resetModal.classList.add('hidden'); // Hides the popup
  });
}

// Handle Form Submission (Send Email)
if (forgotForm) {
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    resetMsg.textContent = 'Sending reset link...';
    resetMsg.className = 'msg';

    const email = document.getElementById('resetEmail').value.trim();
    
    // IMPORTANT: Make sure this URL matches the folder you created for the Reset Page
    const redirectUrl = window.location.origin + '/AdminPage/ResetPasswordPage/ResetPasswordIndex.html';

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: redirectUrl,
    });

    if (error) {
      resetMsg.textContent = error.message;
      resetMsg.classList.add('error');
    } else {
      resetMsg.textContent = 'Success! Check your email for the reset link.';
      resetMsg.classList.add('success');
      forgotForm.reset();
      // Auto-close after 3 seconds
      setTimeout(() => resetModal.classList.add('hidden'), 3000);
    }
  });
}