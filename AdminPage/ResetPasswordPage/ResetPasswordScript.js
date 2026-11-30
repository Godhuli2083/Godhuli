import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const form = document.getElementById('updatePasswordForm');
const msg = document.getElementById('updateMsg');
const toggleBtn = document.querySelector('.toggle-password');
const passwordInput = document.getElementById('newPassword');
const submitBtn = form.querySelector('button[type="submit"]');

let isRecoverySession = false;

// 1. Check session on page load
async function checkSession() {
  // Disable form initially to prevent submission before verification
  submitBtn.disabled = true;
  submitBtn.textContent = 'Verifying link...';
  
  const { data: { session }, error } = await supabase.auth.getSession();

  // If there's no session at all, they didn't come from the email link
  if (error || !session) {
    denyAccess();
  } else {
    // If a session exists, we allow the update (the link was valid)
    isRecoverySession = true;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Update Password';
    msg.textContent = 'Link verified. Please enter your new password.';
    msg.className = 'msg success';
  }
}

// 2. Listen for the PASSWORD_RECOVERY event (Supabase fires this automatically on page load via URL hash)
supabase.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY' && session) {
    isRecoverySession = true;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Update Password';
    msg.textContent = 'Link verified. Please enter your new password.';
    msg.className = 'msg success';
  }
});

// 3. Function to kick out unauthorized users
function denyAccess() {
  form.innerHTML = `
    <div style="text-align: center; padding: 1rem;">
      <p style="color: #c0392b; font-weight: bold; font-size: 1.1rem; margin-bottom: 1rem;">
        Access Denied
      </p>
      <p style="margin-bottom: 1.5rem;">You must use a valid password reset link from your email to access this page.</p>
      <button type="button" onclick="window.location.href='../AdminLoginPage/AdminLoginIndex.html'" style="background: #2c7be5; color: #fff; border: none; padding: 0.8rem; border-radius: 6px; cursor: pointer; width: 100%;">
        Return to Login
      </button>
    </div>
  `;
  msg.style.display = 'none';
}

// 4. Password show/hide toggle
toggleBtn.addEventListener('click', () => {
  const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
  passwordInput.setAttribute('type', type);
  toggleBtn.textContent = type === 'password' ? '👁️' : '🙈';
});

// 5. Handle Form Submission
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  // Final security check before updating
  if (!isRecoverySession) {
    msg.textContent = 'Invalid session. Please request a new reset link.';
    msg.className = 'msg error';
    return;
  }

  msg.textContent = 'Updating...';
  msg.className = 'msg';
  submitBtn.disabled = true;

  const newPassword = passwordInput.value;

  const { error } = await supabase.auth.updateUser({ password: newPassword });

  if (error) {
    msg.textContent = error.message;
    msg.classList.add('error');
    submitBtn.disabled = false;
  } else {
    msg.textContent = 'Password updated successfully! Redirecting to login...';
    msg.classList.add('success');
    
    // Sign out and send them back to admin login
    await supabase.auth.signOut();
    setTimeout(() => {
      window.location.href = '../AdminLoginPage/AdminLoginIndex.html';
    }, 2000);
  }
});

// Run the check immediately on load
checkSession();