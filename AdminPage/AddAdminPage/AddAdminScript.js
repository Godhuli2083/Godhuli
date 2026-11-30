import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../../SupabaseConfig.js';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// DOM Elements
const addAdminForm = document.getElementById('addAdminForm');
const addMsg = document.getElementById('addMsg');
const adminTableBody = document.getElementById('adminTableBody');
const tableMsg = document.getElementById('tableMsg');
const btnSubmit = addAdminForm.querySelector('button[type="submit"]');

let currentUserId = null;

// ---------- 1. Initialization & Security Check ----------
async function init() {
  try {
    const { data: { session }, error } = await supabase.auth.getSession();
    
    if (error || !session) {
      window.location.href = '../../LoginPage/LoginIndex.html';
      return;
    }

    currentUserId = session.user.id;

    // Verify Role
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', currentUserId)
      .maybeSingle();

    if (profileError || profile?.role !== 'admin_manager') {
      alert('Access denied. Only Admin Managers can view this page.');
      window.location.href = '../../LoginPage/LoginIndex.html';
      return;
    }

    // Load admins if authorized
    loadAdmins();
  } catch (err) {
    console.error("Initialization error:", err);
    window.location.href = '../../LoginPage/LoginIndex.html';
  }
}

// ---------- 2. Load Admins List ----------
async function loadAdmins() {
  tableMsg.textContent = 'Loading admins...';
  tableMsg.className = 'msg';

  // Call the custom RPC function we created in SQL
  const { data, error } = await supabase.rpc('get_all_admins');

  if (error) {
    tableMsg.textContent = 'Error loading admins: ' + error.message;
    tableMsg.classList.add('error');
    return;
  }

  tableMsg.textContent = '';
  adminTableBody.innerHTML = '';

  if (!data || data.length === 0) {
    adminTableBody.innerHTML = '<tr><td colspan="3" style="text-align:center;">No admins found.</td></tr>';
    return;
  }

  data.forEach(admin => {
    const tr = document.createElement('tr');
    
    // Prevent manager from demoting/deleting themselves via UI
    const isSelf = admin.id === currentUserId;
    const disableSelect = isSelf ? 'disabled' : '';
    const disableDelete = isSelf ? 'disabled' : '';
    
    tr.innerHTML = `
      <td>${admin.email} ${isSelf ? '<strong>(You)</strong>' : ''}</td>
      <td>
        <select class="role-select" data-id="${admin.id}" ${disableSelect}>
          <option value="admin_editor" ${admin.role === 'admin_editor' ? 'selected' : ''}>Admin Editor</option>
          <option value="admin_manager" ${admin.role === 'admin_manager' ? 'selected' : ''}>Admin Manager</option>
        </select>
      </td>
      <td>
        <button class="btn-danger delete-btn" data-id="${admin.id}" ${disableDelete}>Delete</button>
      </td>
    `;
    adminTableBody.appendChild(tr);
  });

  // Attach event listeners for role changes
  document.querySelectorAll('.role-select').forEach(select => {
    select.addEventListener('change', async (e) => {
      const targetId = e.target.dataset.id;
      const newRole = e.target.value;
      await updateRole(targetId, newRole, e.target);
    });
  });

  // Attach event listeners for delete buttons
  document.querySelectorAll('.delete-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const targetId = e.target.dataset.id;
      if (confirm('Are you sure you want to delete this admin? This cannot be undone.')) {
        await deleteAdmin(targetId);
      }
    });
  });
}

// ---------- 3. Add New Admin (With Timeout & Error Handling) ----------
addAdminForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  // 1. Set loading state
  addMsg.textContent = 'Creating admin... (Please wait)';
  addMsg.className = 'msg';
  btnSubmit.disabled = true;
  btnSubmit.textContent = 'Creating...';

  const email = document.getElementById('newEmail').value.trim();
  const password = document.getElementById('newPassword').value;
  const role = document.getElementById('newRole').value;

  // 2. Setup timeout to prevent page freeze if Edge Function hangs
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000); // 8 second limit

  let data = null;
  let error = null;

  try {
    const response = await supabase.functions.invoke('create-admin', {
      body: { email, password, role },
      signal: controller.signal
    });
    data = response.data;
    error = response.error;
  } catch (err) {
    error = err;
  } finally {
    clearTimeout(timeoutId);
    
    // 3. Reset loading state
    btnSubmit.disabled = false;
    btnSubmit.textContent = 'Add Admin';
  }

  // 4. Handle Errors
  if (error) {
    let errorMsg = 'Failed to create admin.';
    
    if (error.name === 'AbortError') {
      errorMsg = 'Request timed out. The Edge Function is not responding.';
    } else if (error.context && typeof error.context.json === 'function') {
      try {
        const errBody = await error.context.json();
        errorMsg = errBody.error || errorMsg;
      } catch (e) { /* ignore json parse error */ }
    } else if (error.message) {
      errorMsg = error.message;
    }
    
    addMsg.textContent = errorMsg;
    addMsg.classList.add('error');
    console.error('Edge Function Error:', error);
    return;
  }

  // 5. Handle Custom Function Errors
  if (data?.error) {
    addMsg.textContent = data.error;
    addMsg.classList.add('error');
    return;
  }

  // 6. Success!
  addMsg.textContent = `Admin created successfully as ${role}!`;
  addMsg.classList.add('success');
  addAdminForm.reset();
  loadAdmins(); // Refresh the table
});

// ---------- 4. Update Role ----------
async function updateRole(targetId, newRole, selectEl) {
  selectEl.disabled = true;
  selectEl.style.opacity = '0.5';
  
  const { error } = await supabase.rpc('update_admin_role', {
    target_id: targetId,
    new_role: newRole
  });

  if (error) {
    alert('Failed to update role: ' + error.message);
  }
  // Reload to show updated state (or revert if failed)
  loadAdmins(); 
}

// ---------- 5. Delete Admin ----------
async function deleteAdmin(targetId) {
  const { error } = await supabase.rpc('delete_admin', {
    target_id: targetId
  });

  if (error) {
    alert('Failed to delete admin: ' + error.message);
  } else {
    loadAdmins(); // Refresh list
  }
}

// ---------- Password Show/Hide Toggle ----------
document.querySelector('.toggle-password').addEventListener('click', (e) => {
  const input = e.target.previousElementSibling;
  const type = input.getAttribute('type') === 'password' ? 'text' : 'password';
  input.setAttribute('type', type);
  e.target.textContent = type === 'password' ? '👁️' : '🙈';
});

// Run
init();