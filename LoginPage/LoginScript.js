import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM Elements
const loginForm = document.getElementById('loginForm');
const loginMsg = document.getElementById('loginMsg');
const togglePasswordBtn = document.getElementById('togglePassword');
const passwordInput = document.getElementById('password');
const btnGoogle = document.getElementById('btnGoogle');
const btnFacebook = document.getElementById('btnFacebook');

// ---------- 1. Password Show/Hide ----------
togglePasswordBtn.addEventListener('click', () => {
  const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
  passwordInput.setAttribute('type', type);
  togglePasswordBtn.textContent = type === 'password' ? '👁️' : '🙈';
});

// ---------- 2. Email/Password Login ----------
loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  loginMsg.textContent = 'Signing in...';
  loginMsg.className = 'msg';

  const email = document.getElementById('email').value.trim();
  const password = passwordInput.value;

  const { data, error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    loginMsg.textContent = error.message;
    loginMsg.classList.add('error');
    return;
  }

  // Check role to redirect appropriately
  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle();

  if (profile?.role === 'admin_manager' || profile?.role === 'admin_editor') {
    window.location.href = '../AdminPage/AdminDashboardPage/AdminDashboardIndex.html';
  } else {
    // Redirect normal user to the main store page
    window.location.href = '../../index.html'; 
  }
});

// ---------- 3. Social Logins (Google & Facebook) ----------
// Supabase handles the redirect and callback automatically.
const handleSocialLogin = async (provider) => {
  loginMsg.textContent = `Connecting to ${provider}...`;
  loginMsg.className = 'msg';

  const { error } = await supabase.auth.signInWithOAuth({
    provider: provider,
    options: {
      // After successful login, Supabase will redirect back here.
      // We will handle the redirect logic in the script below.
      redirectTo: window.location.origin + '/LoginPage/LoginIndex.html'
    }
  });

  if (error) {
    loginMsg.textContent = error.message;
    loginMsg.classList.add('error');
  }
};

btnGoogle.addEventListener('click', () => handleSocialLogin('google'));
btnFacebook.addEventListener('click', () => handleSocialLogin('facebook'));

// ---------- 4. Handle OAuth Redirect Back ----------
// When the user returns from Google/Facebook, Supabase appends a code.
// We check for a session and redirect based on role.
supabase.auth.onAuthStateChange(async (event, session) => {
  if (session?.user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', session.user.id)
      .maybeSingle();

    if (profile?.role === 'admin_manager' || profile?.role === 'admin_editor') {
      window.location.href = '../AdminPage/AdminDashboardPage/AdminDashboardIndex.html';
    } else {
      window.location.href = '../../index.html'; 
    }
  }
});