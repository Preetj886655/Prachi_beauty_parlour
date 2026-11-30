// frontend/assets/js/admin.js
let currentUser = null;
let siteContentCache = null;
let mediaCache = [];
let categoriesCache = [];
let editingMediaId = null;
let editingItemId = null;
let editingCategoryId = null;
let pendingDeleteCatId = null;
let editingPermsUserId = null;
let mediaPickerTargetId = null;
let availablePermissionsList = [];
let roleDefaultsMap = {};
let categorySlugWasEdited = false;

const API_ORIGIN = API_BASE.replace(/\/api\/?$/, '');

function resolveMediaUrl(url) {
  if (!url) return '';
  if (url.startsWith('/uploads/')) return `${API_ORIGIN}${url}`;
  return url;
}

function setStatus(message, kind = '') {
  const el = document.getElementById('adminStatus');
  el.textContent = message;
  el.className = `admin-status ${kind}`;
  if (message) {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function hasPerm(perm) {
  if (!currentUser) return false;
  if (currentUser.role === 'super_admin') return true;
  return Array.isArray(currentUser.effectivePermissions) && currentUser.effectivePermissions.includes(perm);
}

function confirmAction(title, message) {
  return new Promise(resolve => {
    const dialog = document.getElementById('confirmDialog');
    document.getElementById('confirmTitle').textContent = title;
    document.getElementById('confirmMessage').textContent = message;
    dialog.returnValue = '';

    const onClose = () => {
      const confirmed = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      dialog.removeEventListener('close', onClose);
      resolve(confirmed);
    };
    dialog.addEventListener('close', onClose);
    dialog.showModal();
  });
}

function openDialog(id) {
  document.getElementById(id).showModal();
}

function closeDialog(id) {
  const dlg = document.getElementById(id);
  if (dlg && dlg.open) dlg.close();
}

// ============================================================
// INITIALIZATION & NAVIGATION
// ============================================================
async function initAdmin() {
  document.body.classList.add('admin-locked');
  if (!isLoggedIn()) {
    window.location.href = 'login.html?redirect=admin.html';
    return;
  }

  const me = await api.get('/auth/me');
  const user = me.data?.user;
  if (!me.ok || !user || user.role !== 'super_admin') {
    setStatus('You do not have permission to access the Admin Dashboard.', 'error');
    setTimeout(() => { window.location.href = 'index.html'; }, 1800);
    return;
  }

  currentUser = user;
  document.body.classList.remove('admin-locked');
  document.getElementById('adminIdentity').textContent = `${user.name} · ${user.role.replace('_', ' ')}`;

  if (user.role === 'viewer') {
    document.getElementById('readonlyBanner').hidden = false;
  }

  // Enforce RBAC visibility on nav & action buttons
  document.querySelectorAll('[data-perm]').forEach(el => {
    el.hidden = !hasPerm(el.dataset.perm);
  });
  document.querySelectorAll('[data-requires-perm]').forEach(el => {
    if (!hasPerm(el.dataset.requiresPerm)) {
      el.hidden = true;
    }
  });

  bindGlobalEvents();
  await loadOverview();
}

function switchSection(sectionName) {
  document.querySelectorAll('.admin-section').forEach(sec => {
    sec.hidden = sec.id !== `sec-${sectionName}`;
  });
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.section === sectionName);
  });

  // Close mobile sidebar
  const sidebar = document.getElementById('adminSidebar');
  sidebar.classList.remove('open');
  document.getElementById('sidebarToggle').setAttribute('aria-expanded', 'false');

  // Lazy load section data
  if (sectionName === 'overview') loadOverview();
  if (sectionName === 'orders') loadOrders();
  if (sectionName === 'users') loadUsers();
  if (sectionName === 'media') loadMedia();
  if (sectionName === 'products') loadProducts();
  if (sectionName === 'services') loadServices();
  if (sectionName === 'content' || sectionName === 'settings') loadContent();
  if (sectionName === 'categories') loadCategories();
  if (sectionName === 'logs') loadLogs();
  if (sectionName === 'profile') loadProfile();
}

function bindGlobalEvents() {
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });

  document.getElementById('sidebarToggle').addEventListener('click', () => {
    const sidebar = document.getElementById('adminSidebar');
    const isOpen = sidebar.classList.toggle('open');
    document.getElementById('sidebarToggle').setAttribute('aria-expanded', String(isOpen));
  });

  document.getElementById('topbarLogout').addEventListener('click', logout);
  document.getElementById('refreshOrdersBtn').addEventListener('click', loadOrders);
  document.getElementById('orderStatusFilter').addEventListener('change', loadOrders);
  document.getElementById('orderSearch').addEventListener('keydown', e => {
    if (e.key === 'Enter') loadOrders();
  });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => closeDialog(btn.dataset.close));
  });

  // Media Picker triggers
  document.addEventListener('click', async e => {
    const pickBtn = e.target.closest('.media-pick-btn');
    if (pickBtn) {
      mediaPickerTargetId = pickBtn.dataset.target;
      await openMediaPicker();
    }
  });

  // Content Editor Tabs
  document.querySelectorAll('[data-ctab]').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('[data-ctab]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      document.querySelectorAll('.ctab-panel').forEach(panel => {
        panel.hidden = panel.id !== `ctab-${tab.dataset.ctab}`;
      });
    });
  });

  // Overview
  document.getElementById('refreshOverview').addEventListener('click', loadOverview);

  // Users
  document.getElementById('openInviteUserBtn').addEventListener('click', () => {
    document.getElementById('userCreateForm').reset();
    openDialog('userDialog');
  });
  document.getElementById('userCreateForm').addEventListener('submit', handleCreateUser);
  document.getElementById('permsForm').addEventListener('submit', handleSavePermissions);

  // Media
  document.getElementById('openUploadMediaBtn').addEventListener('click', () => openMediaModal(null));
  document.getElementById('mediaForm').addEventListener('submit', handleSaveMedia);
  document.getElementById('mediaFileInput').addEventListener('change', previewSelectedLocalFile);
  document.getElementById('mediaSearch').addEventListener('input', loadMedia);
  document.getElementById('mediaTypeFilter').addEventListener('change', loadMedia);
  document.getElementById('mediaFolderFilter').addEventListener('change', loadMedia);

  // Products & Services
  document.getElementById('openNewProductBtn').addEventListener('click', () => openItemModal('product', null));
  document.getElementById('openNewServiceBtn').addEventListener('click', () => openItemModal('service', null));
  document.getElementById('itemForm').addEventListener('submit', handleSaveItem);
  document.getElementById('productSearch').addEventListener('input', loadProducts);
  document.getElementById('productStatusFilter').addEventListener('change', loadProducts);

  // Content & Settings
  document.getElementById('saveAllContentBtn').addEventListener('click', handleSaveContent);
  document.getElementById('saveSettingsBtn').addEventListener('click', handleSaveSettings);
  document.getElementById('addHeroSlideBtn').addEventListener('click', () => {
    siteContentCache.heroSlides.push({ badge: '', title: '', subtitle: '', imageUrl: '', ctaText: 'Explore', ctaLink: 'product.html' });
    renderContentEditors();
  });
  document.getElementById('addTestimonialBtn').addEventListener('click', () => {
    siteContentCache.testimonials.push({ name: '', role: 'Bridal Client', quote: '', rating: 5 });
    renderContentEditors();
  });
  document.getElementById('addAnnouncementBtn').addEventListener('click', () => {
    siteContentCache.announcements.push({ title: '', content: '', date: new Date().toISOString().slice(0, 10), isActive: true });
    renderContentEditors();
  });
  document.getElementById('addGalleryBtn').addEventListener('click', () => {
    siteContentCache.galleries.push({ title: '', imageUrl: '', caption: '', category: 'Atelier' });
    renderContentEditors();
  });
  document.getElementById('addSocialBtn').addEventListener('click', () => {
    siteContentCache.socialLinks.push({ platform: 'Instagram', label: 'Instagram', url: '', iconClass: 'fa-brands fa-instagram' });
    renderContentEditors();
  });

  // Categories & Reassignment
  document.getElementById('openNewCategoryBtn').addEventListener('click', () => openCategoryModal(null));
  document.getElementById('categoryForm').addEventListener('submit', handleSaveCategory);
  document.getElementById('catTypeFilter').addEventListener('change', loadCategories);
  document.getElementById('catName').addEventListener('input', () => {
    if (categorySlugWasEdited) return;
    document.getElementById('catSlug').value = document.getElementById('catName').value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  });
  document.getElementById('catSlug').addEventListener('input', () => {
    categorySlugWasEdited = true;
  });
  document.getElementById('itemCategorySelect').addEventListener('change', () => populateSubcategoryOptions(''));
  document.getElementById('reassignForm').addEventListener('submit', handleReassignAndDelete);

  // Logs
  document.getElementById('refreshLogsBtn').addEventListener('click', loadLogs);
  document.getElementById('logSearch').addEventListener('input', loadLogs);
  document.getElementById('logEntityFilter').addEventListener('change', loadLogs);

  // Profile & Security
  document.getElementById('profileForm').addEventListener('submit', handleUpdateProfile);
  document.getElementById('passwordForm').addEventListener('submit', handleChangePassword);
}

async function loadOrders() {
  const tbody = document.getElementById('ordersTableBody');
  if (!tbody) return;
  const params = new URLSearchParams();
  const search = document.getElementById('orderSearch').value.trim();
  const status = document.getElementById('orderStatusFilter').value;
  if (search) params.set('search', search);
  if (status !== 'all') params.set('status', status);

  const result = await api.get(`/admin/orders?${params.toString()}`);
  if (!result.ok) {
    tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(result.data.message || 'Could not load orders.')}</td></tr>`;
    return;
  }

  const orders = result.data.orders || [];
  tbody.replaceChildren();
  if (orders.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7">No matching orders.</td></tr>';
    return;
  }

  orders.forEach(order => {
    const row = document.createElement('tr');
    const id = document.createElement('td');
    id.textContent = String(order._id).slice(-8).toUpperCase();
    id.title = order._id;

    const customer = document.createElement('td');
    const address = order.shippingAddress || {};
    customer.textContent = `${address.name || order.user?.name || 'Customer'} · ${address.phone || ''}`;
    if (order.user?.email) customer.title = order.user.email;

    const items = document.createElement('td');
    items.textContent = (order.items || []).map(item => `${item.name} × ${item.quantity}`).join(', ');

    const total = document.createElement('td');
    total.textContent = `₹${Number(order.totalAmount || 0).toLocaleString('en-IN')}`;

    const placed = document.createElement('td');
    placed.textContent = order.placedAt ? new Date(order.placedAt).toLocaleDateString() : '—';

    const status = document.createElement('td');
    status.textContent = order.orderStatus || 'placed';

    const update = document.createElement('td');
    const select = document.createElement('select');
    select.className = 'user-role-select';
    select.setAttribute('aria-label', `Update order ${id.textContent} status`);
    ['placed', 'confirmed', 'shipped', 'delivered', 'cancelled'].forEach(value => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = value[0].toUpperCase() + value.slice(1);
      select.appendChild(option);
    });
    select.value = order.orderStatus || 'placed';

    const save = document.createElement('button');
    save.type = 'button';
    save.className = 'mini-btn';
    save.textContent = 'Save';
    save.addEventListener('click', async () => {
      save.disabled = true;
      const changed = await api.patch(`/admin/orders/${encodeURIComponent(order._id)}/status`, { status: select.value });
      setStatus(changed.data.message || 'Could not update order.', changed.ok ? 'success' : 'error');
      save.disabled = false;
      if (changed.ok) await loadOrders();
    });
    update.append(select, save);
    row.append(id, customer, items, total, placed, status, update);
    tbody.appendChild(row);
  });
}

// ============================================================
// 1. OVERVIEW
// ============================================================
async function loadOverview() {
  const res = await api.get('/admin/stats');
  if (!res.ok) return setStatus(res.data.message || 'Could not load overview.', 'error');
  const s = res.data.stats;

  document.getElementById('statProducts').textContent = s.totalProducts;
  document.getElementById('statProductsSub').textContent = `${s.publishedProducts} published · ${s.unpublishedProducts} hidden`;
  document.getElementById('statServices').textContent = s.totalServices;
  document.getElementById('statServicesSub').textContent = `${s.publishedServices} published · ${s.unpublishedServices} hidden`;
  document.getElementById('statMedia').textContent = s.totalMedia;
  document.getElementById('statUsers').textContent = s.totalUsers;
  document.getElementById('statCategoriesSub').textContent = `${s.totalCategories} categories`;

  const logsBox = document.getElementById('overviewLogs');
  const logs = res.data.recentLogs || [];
  if (logs.length === 0) {
    logsBox.innerHTML = '<p class="form-hint">No recent administrative activity recorded.</p>';
    return;
  }

  logsBox.replaceChildren();
  logs.forEach(log => {
    const row = document.createElement('div');
    row.className = 'activity-item';
    const left = document.createElement('div');
    left.innerHTML = `<strong>${escapeHtml(log.userName)}</strong> · <span>${escapeHtml(log.action)}</span><br><small class="form-hint">${escapeHtml(log.details)}</small>`;
    const right = document.createElement('small');
    right.className = 'form-hint';
    right.textContent = new Date(log.createdAt).toLocaleString();
    row.append(left, right);
    logsBox.appendChild(row);
  });
}

// ============================================================
// 2. USERS & PERMISSIONS
// ============================================================
async function loadUsers() {
  if (!hasPerm('manage_users')) return;
  const tbody = document.getElementById('usersTableBody');
  tbody.innerHTML = '<tr><td colspan="5">Loading users…</td></tr>';

  const res = await api.get('/admin/users');
  if (!res.ok) {
    tbody.innerHTML = `<tr><td colspan="5">${escapeHtml(res.data.message)}</td></tr>`;
    return;
  }

  availablePermissionsList = res.data.availablePermissions || [];
  roleDefaultsMap = res.data.roleDefaults || {};
  const users = res.data.users || [];

  tbody.replaceChildren();
  users.forEach(u => {
    const tr = document.createElement('tr');
    const isSelf = u._id === currentUser._id;
    const isSuper = u.role === 'super_admin';

    const userTd = document.createElement('th');
    userTd.innerHTML = `<strong>${escapeHtml(u.name)}</strong><br><small class="form-hint">${escapeHtml(u.email)}</small>`;

    const roleTd = document.createElement('td');
    if (isSelf || isSuper) {
      roleTd.innerHTML = `<span class="perm-pill">${escapeHtml(u.role.replace('_', ' '))}</span>`;
    } else {
      const sel = document.createElement('select');
      sel.innerHTML = `
        <option value="admin">Admin</option>
        <option value="content_manager">Content Manager</option>
        <option value="viewer">Viewer (Read-Only)</option>
        <option value="user">Customer</option>
      `;
      sel.value = u.role === 'editor' ? 'content_manager' : u.role;
      sel.addEventListener('change', async () => {
        const up = await api.patch(`/admin/users/${encodeURIComponent(u._id)}`, { role: sel.value });
        setStatus(up.data.message, up.ok ? 'success' : 'error');
        if (up.ok) loadUsers();
      });
      roleTd.appendChild(sel);
    }

    const statusTd = document.createElement('td');
    const active = u.isActive !== false;
    statusTd.innerHTML = `<span class="status-badge ${active ? 'status-active' : 'status-disabled'}">${active ? 'Active' : 'Disabled'}</span>`;

    const loginTd = document.createElement('td');
    loginTd.textContent = u.lastLogin ? new Date(u.lastLogin).toLocaleDateString() : 'Never';

    const actionsTd = document.createElement('td');
    actionsTd.className = 'table-actions';
    if (!isSelf && !isSuper) {
      const permBtn = document.createElement('button');
      permBtn.type = 'button';
      permBtn.className = 'mini-btn';
      permBtn.textContent = 'Permissions';
      permBtn.addEventListener('click', () => openPermsModal(u));

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'mini-btn';
      toggleBtn.textContent = active ? 'Disable' : 'Enable';
      toggleBtn.addEventListener('click', async () => {
        const up = await api.patch(`/admin/users/${encodeURIComponent(u._id)}`, { isActive: !active });
        setStatus(up.data.message, up.ok ? 'success' : 'error');
        if (up.ok) loadUsers();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (await confirmAction('Delete User', `Remove account for ${u.email}?`)) {
          const del = await api.delete(`/admin/users/${encodeURIComponent(u._id)}`);
          setStatus(del.data.message, del.ok ? 'success' : 'error');
          if (del.ok) loadUsers();
        }
      });

      actionsTd.append(permBtn, toggleBtn, delBtn);
    }

    tr.append(userTd, roleTd, statusTd, loginTd, actionsTd);
    tbody.appendChild(tr);
  });
}

async function handleCreateUser(e) {
  e.preventDefault();
  const payload = {
    name: document.getElementById('newUserName').value.trim(),
    email: document.getElementById('newUserEmail').value.trim(),
    password: document.getElementById('newUserPassword').value,
    role: document.getElementById('newUserRole').value
  };
  const res = await api.post('/admin/users', payload);
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) {
    closeDialog('userDialog');
    loadUsers();
  }
}

function openPermsModal(user) {
  editingPermsUserId = user._id;
  document.getElementById('permsUserLabel').textContent = `Customizing permissions for ${user.name} (${user.role})`;
  const box = document.getElementById('permsCheckboxes');
  box.replaceChildren();
  const current = user.effectivePermissions || roleDefaultsMap[user.role] || [];

  availablePermissionsList.forEach(perm => {
    const label = document.createElement('label');
    label.className = 'checkbox-inline';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = perm;
    cb.checked = current.includes(perm);
    label.append(cb, document.createTextNode(perm.replace('_', ' ')));
    box.appendChild(label);
  });

  openDialog('permsDialog');
}

async function handleSavePermissions(e) {
  e.preventDefault();
  const checked = Array.from(document.querySelectorAll('#permsCheckboxes input:checked')).map(i => i.value);
  const res = await api.patch(`/admin/users/${encodeURIComponent(editingPermsUserId)}`, { permissions: checked });
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) {
    closeDialog('permsDialog');
    loadUsers();
  }
}

// ============================================================
// 3. MEDIA LIBRARY
// ============================================================
async function loadMedia() {
  const grid = document.getElementById('mediaGrid');
  const params = new URLSearchParams();
  const search = document.getElementById('mediaSearch').value.trim();
  const type = document.getElementById('mediaTypeFilter').value;
  const folder = document.getElementById('mediaFolderFilter').value;
  if (search) params.set('search', search);
  if (type !== 'All') params.set('resourceType', type);
  if (folder !== 'All') params.set('folder', folder);

  const res = await api.get(`/admin/media?${params.toString()}`);
  if (!res.ok) {
    grid.innerHTML = `<p class="form-hint">${escapeHtml(res.data.message)}</p>`;
    return;
  }

  mediaCache = res.data.media || [];
  const folderSelect = document.getElementById('mediaFolderFilter');
  const currentFolder = folderSelect.value;
  folderSelect.innerHTML = '<option value="All">All Folders</option>';
  (res.data.folders || []).forEach(f => {
    const opt = document.createElement('option');
    opt.value = f;
    opt.textContent = f;
    folderSelect.appendChild(opt);
  });
  folderSelect.value = currentFolder || 'All';

  grid.replaceChildren();
  if (mediaCache.length === 0) {
    grid.innerHTML = '<p class="form-hint">No media files found. Upload images, videos, or PDFs to build your library.</p>';
    return;
  }

  const canEdit = hasPerm('manage_media');
  mediaCache.forEach(item => {
    const card = document.createElement('article');
    card.className = 'media-card';
    const fullUrl = resolveMediaUrl(item.url);

    const thumb = document.createElement('div');
    thumb.className = 'media-thumb-box';
    if (item.resourceType === 'video') {
      thumb.innerHTML = `<video src="${escapeAttr(fullUrl)}" controls preload="metadata"></video>`;
    } else if (item.resourceType === 'document') {
      thumb.innerHTML = `<a href="${escapeAttr(fullUrl)}" target="_blank" rel="noopener" class="media-doc-icon" title="Open PDF"><i class="fa-solid fa-file-pdf"></i></a>`;
    } else {
      thumb.innerHTML = `<img src="${escapeAttr(fullUrl)}" alt="${escapeAttr(item.altText || item.title)}" loading="lazy">`;
    }

    const body = document.createElement('div');
    body.className = 'media-card-body';
    body.innerHTML = `
      <div class="media-card-title">${escapeHtml(item.title)}</div>
      <div class="media-card-meta">${escapeHtml(item.folder)} · ${escapeHtml(item.resourceType)}</div>
    `;

    const actions = document.createElement('div');
    actions.className = 'media-card-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-btn';
    copyBtn.textContent = 'Copy URL';
    copyBtn.addEventListener('click', () => {
      navigator.clipboard?.writeText(item.url);
      setStatus(`Copied URL: ${item.url}`, 'success');
    });
    actions.appendChild(copyBtn);

    if (canEdit) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openMediaModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (await confirmAction('Delete Media', `Delete "${item.title}" from your library?`)) {
          const del = await api.delete(`/admin/media/${encodeURIComponent(item._id)}`);
          setStatus(del.data.message, del.ok ? 'success' : 'error');
          if (del.ok) loadMedia();
        }
      });
      actions.append(editBtn, delBtn);
    }

    body.appendChild(actions);
    card.append(thumb, body);
    grid.appendChild(card);
  });
}

function openMediaModal(item) {
  editingMediaId = item ? item._id : null;
  document.getElementById('mediaForm').reset();
  document.getElementById('mediaDialogTitle').textContent = item ? 'Edit Media Details' : 'Upload Media';
  document.getElementById('mediaFileWrap').hidden = Boolean(item);
  document.getElementById('saveMediaBtn').textContent = item ? 'Save Changes' : 'Upload & Save';

  const preview = document.getElementById('mediaPreviewBox');
  preview.hidden = true;
  preview.innerHTML = '';

  if (item) {
    document.getElementById('mediaTitle').value = item.title || '';
    document.getElementById('mediaFolder').value = item.folder || 'General';
    document.getElementById('mediaCategory').value = item.category || 'Uncategorized';
    document.getElementById('mediaAltText').value = item.altText || '';
    document.getElementById('mediaTags').value = (item.tags || []).join(', ');
    document.getElementById('mediaDescription').value = item.description || '';
    preview.hidden = false;
    const url = resolveMediaUrl(item.url);
    preview.innerHTML = item.resourceType === 'image'
      ? `<img src="${escapeAttr(url)}" style="max-height:140px;border-radius:8px;">`
      : `<p class="form-hint">Current file: ${escapeHtml(item.url)}</p>`;
  }

  openDialog('mediaDialog');
}

function previewSelectedLocalFile() {
  const file = document.getElementById('mediaFileInput').files[0];
  const preview = document.getElementById('mediaPreviewBox');
  if (!file) { preview.hidden = true; return; }
  if (!document.getElementById('mediaTitle').value) {
    document.getElementById('mediaTitle').value = file.name.replace(/\.[^.]+$/, '');
  }
  preview.hidden = false;
  if (file.type.startsWith('image/')) {
    const url = URL.createObjectURL(file);
    preview.innerHTML = `<img src="${url}" style="max-height:140px;border-radius:8px;">`;
  } else {
    preview.innerHTML = `<p class="form-hint">Selected: ${escapeHtml(file.name)} (${(file.size / 1024 / 1024).toFixed(2)} MB)</p>`;
  }
}

async function handleSaveMedia(e) {
  e.preventDefault();
  const title = document.getElementById('mediaTitle').value.trim();
  const folder = document.getElementById('mediaFolder').value.trim() || 'General';
  const category = document.getElementById('mediaCategory').value.trim() || 'Uncategorized';
  const altText = document.getElementById('mediaAltText').value.trim();
  const tags = document.getElementById('mediaTags').value.split(',').map(s => s.trim()).filter(Boolean);
  const description = document.getElementById('mediaDescription').value.trim();

  if (editingMediaId) {
    const res = await api.put(`/admin/media/${encodeURIComponent(editingMediaId)}`, {
      title, folder, category, altText, tags, description
    });
    setStatus(res.data.message, res.ok ? 'success' : 'error');
    if (res.ok) { closeDialog('mediaDialog'); loadMedia(); }
    return;
  }

  const file = document.getElementById('mediaFileInput').files[0];
  const externalUrl = document.getElementById('mediaExternalUrl').value.trim();

  if (!file && !externalUrl) {
    return setStatus('Select a file or enter an external media URL.', 'error');
  }

  if (externalUrl && !file) {
    const res = await api.post('/admin/media', {
      title, url: externalUrl, folder, category, altText, tags, description,
      resourceType: externalUrl.endsWith('.pdf') ? 'document' : externalUrl.endsWith('.mp4') ? 'video' : 'image'
    });
    setStatus(res.data.message, res.ok ? 'success' : 'error');
    if (res.ok) { closeDialog('mediaDialog'); loadMedia(); }
    return;
  }

  if (file.size > 15 * 1024 * 1024) {
    return setStatus('File size must be 15 MB or less.', 'error');
  }

  const btn = document.getElementById('saveMediaBtn');
  btn.disabled = true;
  btn.textContent = 'Uploading…';

  try {
    let uploaded = false;
    // Try Cloudinary signed upload first
    const sig = await api.get('/admin/upload-signature');
    if (sig.ok) {
      try {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('api_key', sig.data.apiKey);
        fd.append('timestamp', sig.data.timestamp);
        fd.append('folder', sig.data.folder);
        fd.append('signature', sig.data.signature);

        const cloudRes = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.data.cloudName)}/auto/upload`, {
          method: 'POST',
          body: fd
        });
        const cloudData = await cloudRes.json();
        if (cloudRes.ok && cloudData.secure_url) {
          let rType = 'image';
          if (cloudData.resource_type === 'video') rType = 'video';
          else if (file.type === 'application/pdf') rType = 'document';

          const saveRes = await api.post('/admin/media', {
            title,
            filename: file.name,
            url: cloudData.secure_url,
            publicId: cloudData.public_id,
            mimeType: file.type,
            resourceType: rType,
            size: file.size,
            folder, category, altText, tags, description
          });
          setStatus(saveRes.data.message, saveRes.ok ? 'success' : 'error');
          uploaded = saveRes.ok;
        }
      } catch (_) {
        // Fallback to local disk storage below
      }
    }

    if (!uploaded) {
      const dataBase64 = await readFileAsBase64(file);
      const localRes = await api.post('/admin/media/upload-local', {
        title,
        filename: file.name,
        mimeType: file.type,
        dataBase64,
        folder, category, altText, tags, description
      });
      setStatus(localRes.data.message, localRes.ok ? 'success' : 'error');
      uploaded = localRes.ok;
    }

    if (uploaded) {
      closeDialog('mediaDialog');
      loadMedia();
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Upload & Save';
  }
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function openMediaPicker() {
  if (mediaCache.length === 0) {
    const res = await api.get('/admin/media');
    if (res.ok) mediaCache = res.data.media || [];
  }
  const grid = document.getElementById('mediaPickerGrid');
  grid.replaceChildren();
  if (mediaCache.length === 0) {
    grid.innerHTML = '<p class="form-hint">No media uploaded yet. Go to Media Library to upload files first.</p>';
  } else {
    mediaCache.forEach(m => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-item';
      const url = resolveMediaUrl(m.url);
      btn.innerHTML = m.resourceType === 'image'
        ? `<img src="${escapeAttr(url)}" alt=""><div style="font-size:12px;font-weight:600;margin-top:6px;">${escapeHtml(m.title)}</div>`
        : `<div style="padding:18px;text-align:center;"><i class="fa-solid fa-file" style="font-size:28px;"></i></div><div style="font-size:12px;font-weight:600;">${escapeHtml(m.title)}</div>`;
      btn.addEventListener('click', () => {
        const target = document.getElementById(mediaPickerTargetId);
        if (target) {
          if (target.id === 'itemImages') {
            const current = target.value.trim();
            target.value = current ? `${current}\n${m.url}` : m.url;
          } else {
            target.value = m.url;
          }
        }
        closeDialog('mediaPickerDialog');
      });
      grid.appendChild(btn);
    });
  }
  openDialog('mediaPickerDialog');
}

// ============================================================
// 4 & 5. PRODUCTS & SERVICES
// ============================================================
async function loadProducts() {
  const tbody = document.getElementById('productsTableBody');
  const params = new URLSearchParams({ type: 'product' });
  const search = document.getElementById('productSearch').value.trim();
  const status = document.getElementById('productStatusFilter').value;
  if (search) params.set('search', search);
  if (status !== 'all') params.set('status', status);

  const res = await api.get(`/admin/items?${params.toString()}`);
  if (!res.ok) {
    tbody.innerHTML = `<tr><td colspan="6">${escapeHtml(res.data.message)}</td></tr>`;
    return;
  }
  renderItemsTable(tbody, res.data.items || [], 'product');
}

async function loadServices() {
  const tbody = document.getElementById('servicesTableBody');
  const res = await api.get('/admin/items?type=service');
  if (!res.ok) {
    tbody.innerHTML = `<tr><td colspan="5">${escapeHtml(res.data.message)}</td></tr>`;
    return;
  }
  renderItemsTable(tbody, res.data.items || [], 'service');
}

function renderItemsTable(tbody, items, type) {
  tbody.replaceChildren();
  const cols = type === 'product' ? 6 : 5;
  if (items.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${cols}">No ${type}s found.</td></tr>`;
    return;
  }

  const canEdit = hasPerm(type === 'service' ? 'manage_services' : 'manage_products');

  items.forEach(item => {
    const tr = document.createElement('tr');
    const imgUrl = resolveMediaUrl(item.imageUrl || (item.images && item.images[0]) || '');
    const statusVal = item.status || (item.isAvailable ? 'published' : 'archived');

    const nameCell = document.createElement('th');
    nameCell.innerHTML = `<div class="cell-flex">${imgUrl ? `<img class="row-thumb" src="${escapeAttr(imgUrl)}" alt="">` : ''}<div><strong>${escapeHtml(item.name)}</strong></div></div>`;

    const catCell = document.createElement('td');
    catCell.textContent = type === 'product'
      ? `${item.sku ? item.sku + ' · ' : ''}${item.category}${item.subcategory ? ' / ' + item.subcategory : ''}`
      : `${item.category}${item.subcategory ? ' / ' + item.subcategory : ''}`;

    const priceCell = document.createElement('td');
    priceCell.textContent = item.pricingLabel || (item.price > 0 ? `₹${Number(item.price).toLocaleString('en-IN')}` : 'Quote / Optional');

    const statusCell = document.createElement('td');
    statusCell.innerHTML = `<span class="status-badge status-${escapeAttr(statusVal)}">${escapeHtml(statusVal)}</span>`;

    const actionsCell = document.createElement('td');
    actionsCell.className = 'table-actions';

    if (canEdit) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openItemModal(type, item));

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'mini-btn';
      dupBtn.textContent = 'Duplicate';
      dupBtn.addEventListener('click', async () => {
        const res = await api.post(`/admin/items/${encodeURIComponent(item._id)}/duplicate?type=${encodeURIComponent(type)}`, {});
        setStatus(res.data.message, res.ok ? 'success' : 'error');
        if (res.ok) (type === 'product' ? loadProducts() : loadServices());
      });

      const pubBtn = document.createElement('button');
      pubBtn.type = 'button';
      pubBtn.className = 'mini-btn';
      const nextStatus = statusVal === 'published' ? 'draft' : 'published';
      pubBtn.textContent = statusVal === 'published' ? 'Unpublish' : 'Publish';
      pubBtn.addEventListener('click', async () => {
        const res = await api.put(`/admin/items/${encodeURIComponent(item._id)}`, { type, status: nextStatus });
        setStatus(res.data.message, res.ok ? 'success' : 'error');
        if (res.ok) (type === 'product' ? loadProducts() : loadServices());
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', async () => {
        if (await confirmAction(`Delete ${type}`, `Permanently delete "${item.name}"?`)) {
          const res = await api.delete(`/admin/items/${encodeURIComponent(item._id)}?type=${encodeURIComponent(type)}&permanent=true`);
          setStatus(res.data.message, res.ok ? 'success' : 'error');
          if (res.ok) (type === 'product' ? loadProducts() : loadServices());
        }
      });

      actionsCell.append(editBtn, dupBtn, pubBtn, delBtn);
    }

    if (type === 'product') {
      const stockCell = document.createElement('td');
      stockCell.textContent = item.stock ?? 0;
      tr.append(nameCell, catCell, priceCell, stockCell, statusCell, actionsCell);
    } else {
      tr.append(nameCell, catCell, priceCell, statusCell, actionsCell);
    }

    tbody.appendChild(tr);
  });
}

async function ensureCategoriesCache() {
  if (categoriesCache.length === 0) {
    const res = await api.get('/admin/categories');
    if (res.ok) categoriesCache = res.data.categories || [];
  }
  return categoriesCache;
}

function populateItemCategorySelects(type, selectedCatId, selectedCatName, selectedSubId, selectedSubName) {
  const catSelect = document.getElementById('itemCategorySelect');
  catSelect.replaceChildren();

  const eligible = categoriesCache.filter(c =>
    type === 'service' ? c.type === 'service' : ['collection', 'product'].includes(c.type)
  );

  if (eligible.length === 0) {
    const fallback = document.createElement('option');
    fallback.value = '';
    fallback.textContent = selectedCatName || 'Other';
    catSelect.appendChild(fallback);
  } else {
    eligible.forEach(c => {
      const opt = document.createElement('option');
      opt.value = c._id;
      opt.textContent = c.parentCategory ? `${c.parentCategory.name} → ${c.name}` : c.name;
      opt.dataset.catName = c.matchKey || c.name;
      catSelect.appendChild(opt);
    });
  }

  let matchedOpt = null;
  if (selectedCatId) {
    matchedOpt = Array.from(catSelect.options).find(o => o.value === selectedCatId);
  }
  if (!matchedOpt && selectedCatName) {
    const lower = selectedCatName.toLowerCase();
    matchedOpt = Array.from(catSelect.options).find(o => {
      const c = categoriesCache.find(x => x._id === o.value);
      return c && [c.name, c.matchKey, c.slug].filter(Boolean).some(v => v.toLowerCase() === lower);
    });
  }
  if (matchedOpt) {
    catSelect.value = matchedOpt.value;
  } else if (selectedCatName) {
    const customOpt = document.createElement('option');
    customOpt.value = '';
    customOpt.textContent = selectedCatName;
    customOpt.dataset.catName = selectedCatName;
    catSelect.prepend(customOpt);
    catSelect.value = '';
  }

  populateSubcategoryOptions(selectedSubId || selectedSubName || '');
}

function populateSubcategoryOptions(selectedSub) {
  const catId = document.getElementById('itemCategorySelect').value;
  const subSelect = document.getElementById('itemSubcategorySelect');
  subSelect.innerHTML = '<option value="">None</option>';

  const children = categoriesCache.filter(c => {
    const pid = c.parentCategory ? (c.parentCategory._id || c.parentCategory) : null;
    return pid && pid === catId;
  });

  children.forEach(ch => {
    const opt = document.createElement('option');
    opt.value = ch._id;
    opt.textContent = ch.name;
    subSelect.appendChild(opt);
  });

  if (selectedSub) {
    const match = Array.from(subSelect.options).find(o => o.value === selectedSub || o.textContent === selectedSub);
    if (match) subSelect.value = match.value;
  }
}

async function openItemModal(type, item) {
  editingItemId = item ? item._id : null;
  document.getElementById('itemForm').reset();
  document.getElementById('itemTypeInput').value = type;
  document.getElementById('itemDialogTitle').textContent = item
    ? `Edit ${type === 'service' ? 'Service' : 'Product'}`
    : `Add ${type === 'service' ? 'Service' : 'Product'}`;

  const isService = type === 'service';
  document.getElementById('itemStockWrap').hidden = isService;
  document.getElementById('itemOrigPriceWrap').hidden = isService;
  document.getElementById('itemPricingLabelWrap').hidden = !isService;
  document.getElementById('itemBookingLinkWrap').hidden = !isService;
  document.getElementById('itemDisplayOrderWrap').hidden = !isService;
  document.getElementById('itemSizesWrap').hidden = isService;
  document.getElementById('itemColorsWrap').hidden = isService;
  document.getElementById('itemFeaturedWrap').hidden = isService;

  await ensureCategoriesCache();
  populateItemCategorySelects(
    type,
    item?.categoryId || '',
    item?.category || '',
    item?.subcategoryId || '',
    item?.subcategory || ''
  );

  if (item) {
    document.getElementById('itemName').value = item.name || '';
    document.getElementById('itemSku').value = item.sku || '';
    document.getElementById('itemPrice').value = item.price ?? 0;
    document.getElementById('itemOriginalPrice').value = item.originalPrice ?? 0;
    document.getElementById('itemStock').value = item.stock ?? 0;
    document.getElementById('itemPricingLabel').value = item.pricingLabel || '';
    document.getElementById('itemBookingLink').value = item.bookingLink || '';
    document.getElementById('itemDisplayOrder').value = item.displayOrder ?? 0;
    document.getElementById('itemStatus').value = item.status || (item.isAvailable ? 'published' : 'archived');
    document.getElementById('itemTags').value = (item.tags || []).join(', ');
    document.getElementById('itemFeatured').value = String(Boolean(item.isFeatured));
    document.getElementById('itemDescription').value = item.description || '';
    document.getElementById('itemImageUrl').value = item.imageUrl || '';
    document.getElementById('itemImages').value = (item.images || []).join('\n');
    document.getElementById('itemVideoUrl').value = item.videoUrl || '';
    document.getElementById('itemBrochureUrl').value = item.brochureUrl || '';
    document.getElementById('itemFeatures').value = (item.features || []).join('\n');
    document.getElementById('itemSizes').value = (item.sizes || []).join(', ');
    document.getElementById('itemColors').value = (item.colors || []).join(', ');
    document.getElementById('itemSpecs').value = objToLines(item.specifications);
    document.getElementById('itemCustomFields').value = objToLines(item.customFields);
  }

  openDialog('itemDialog');
}

async function handleSaveItem(e) {
  e.preventDefault();
  const type = document.getElementById('itemTypeInput').value;
  const catSelect = document.getElementById('itemCategorySelect');
  const selectedOpt = catSelect.options[catSelect.selectedIndex];
  const categoryId = catSelect.value || null;
  const categoryName = selectedOpt?.dataset?.catName || selectedOpt?.textContent || 'Other';

  const subSelect = document.getElementById('itemSubcategorySelect');
  const subOpt = subSelect.options[subSelect.selectedIndex];
  const subcategoryId = subSelect.value || null;
  const subcategoryName = subcategoryId ? subOpt.textContent : '';

  const payload = {
    type,
    name: document.getElementById('itemName').value.trim(),
    sku: document.getElementById('itemSku').value.trim(),
    categoryId,
    category: categoryName,
    subcategoryId,
    subcategory: subcategoryName,
    price: document.getElementById('itemPrice').value || 0,
    originalPrice: document.getElementById('itemOriginalPrice').value || 0,
    stock: type === 'service' ? 0 : (document.getElementById('itemStock').value || 0),
    pricingLabel: document.getElementById('itemPricingLabel').value.trim(),
    bookingLink: document.getElementById('itemBookingLink').value.trim(),
    displayOrder: Number(document.getElementById('itemDisplayOrder').value) || 0,
    status: document.getElementById('itemStatus').value,
    tags: document.getElementById('itemTags').value.split(',').map(s => s.trim()).filter(Boolean),
    description: document.getElementById('itemDescription').value.trim(),
    imageUrl: document.getElementById('itemImageUrl').value.trim(),
    images: document.getElementById('itemImages').value.split('\n').map(s => s.trim()).filter(Boolean),
    videoUrl: document.getElementById('itemVideoUrl').value.trim(),
    brochureUrl: document.getElementById('itemBrochureUrl').value.trim(),
    features: document.getElementById('itemFeatures').value.split('\n').map(s => s.trim()).filter(Boolean),
    sizes: document.getElementById('itemSizes').value.split(',').map(s => s.trim()).filter(Boolean),
    colors: document.getElementById('itemColors').value.split(',').map(s => s.trim()).filter(Boolean),
    specifications: linesToObj(document.getElementById('itemSpecs').value),
    customFields: linesToObj(document.getElementById('itemCustomFields').value),
    isFeatured: type === 'product' && document.getElementById('itemFeatured').value === 'true'
  };

  const res = editingItemId
    ? await api.put(`/admin/items/${encodeURIComponent(editingItemId)}`, payload)
    : await api.post('/admin/items', payload);

  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) {
    closeDialog('itemDialog');
    type === 'service' ? loadServices() : loadProducts();
  }
}

// ============================================================
// 6 & 8. WEBSITE CONTENT & SETTINGS
// ============================================================
async function loadContent() {
  const res = await api.get('/admin/content');
  if (!res.ok) return setStatus(res.data.message || 'Could not load content.', 'error');
  siteContentCache = res.data.content;
  renderContentEditors();
  renderSettingsEditor();
}

function renderContentEditors() {
  const c = siteContentCache;
  if (!c) return;

  // Hero slides
  const heroBox = document.getElementById('heroSlidesEditor');
  heroBox.replaceChildren();
  (c.heroSlides || []).forEach((slide, idx) => {
    const div = document.createElement('div');
    div.className = 'sub-card';
    const imgInputId = `heroImg_${idx}`;
    div.innerHTML = `
      <div class="panel-heading"><strong>Slide #${idx + 1}</strong><button type="button" class="mini-btn danger remove-hero" data-idx="${idx}">Remove</button></div>
      <div class="form-grid">
        <label>Badge <input type="text" data-hero="${idx}" data-key="badge" value="${escapeAttr(slide.badge || '')}"></label>
        <label>Heading <input type="text" data-hero="${idx}" data-key="title" value="${escapeAttr(slide.title || '')}"></label>
        <label class="full-span">Subtitle <textarea rows="2" data-hero="${idx}" data-key="subtitle">${escapeHtml(slide.subtitle || '')}</textarea></label>
        <label class="full-span">Banner Image URL
          <div class="input-with-btn">
            <input type="text" id="${imgInputId}" data-hero="${idx}" data-key="imageUrl" value="${escapeAttr(slide.imageUrl || '')}">
            <button type="button" class="secondary-button media-pick-btn" data-target="${imgInputId}">Pick</button>
          </div>
        </label>
        <label>Primary Button Text <input type="text" data-hero="${idx}" data-key="ctaText" value="${escapeAttr(slide.ctaText || '')}"></label>
        <label>Primary Button Link <input type="text" data-hero="${idx}" data-key="ctaLink" value="${escapeAttr(slide.ctaLink || '')}"></label>
      </div>
    `;
    heroBox.appendChild(div);
  });

  heroBox.querySelectorAll('.remove-hero').forEach(btn => {
    btn.addEventListener('click', () => {
      siteContentCache.heroSlides.splice(Number(btn.dataset.idx), 1);
      renderContentEditors();
    });
  });

  // About Us
  document.getElementById('aboutEyebrow').value = c.aboutUs?.eyebrow || '';
  document.getElementById('aboutHeading').value = c.aboutUs?.heading || '';
  document.getElementById('aboutDescription').value = c.aboutUs?.description || '';
  document.getElementById('aboutImageUrl').value = c.aboutUs?.imageUrl || '';
  document.getElementById('aboutCtaText').value = c.aboutUs?.ctaText || '';
  document.getElementById('aboutCtaLink').value = c.aboutUs?.ctaLink || '';
  document.getElementById('aboutHighlights').value = (c.aboutUs?.highlights || []).join('\n');

  // Company Info
  document.getElementById('compName').value = c.companyInfo?.name || '';
  document.getElementById('compPhone').value = c.companyInfo?.phone || '';
  document.getElementById('compEmail').value = c.companyInfo?.email || '';
  document.getElementById('compHours').value = c.companyInfo?.hours || '';
  document.getElementById('compAddress').value = c.companyInfo?.address || '';
  document.getElementById('compMapUrl').value = c.companyInfo?.mapEmbedUrl || '';

  // Testimonials
  const testBox = document.getElementById('testimonialsEditor');
  testBox.replaceChildren();
  (c.testimonials || []).forEach((t, idx) => {
    const div = document.createElement('div');
    div.className = 'sub-card';
    div.innerHTML = `
      <div class="panel-heading"><strong>Testimonial #${idx + 1}</strong><button type="button" class="mini-btn danger remove-test" data-idx="${idx}">Remove</button></div>
      <div class="form-grid">
        <label>Client Name <input type="text" data-test="${idx}" data-key="name" value="${escapeAttr(t.name || '')}"></label>
        <label>Role / Label <input type="text" data-test="${idx}" data-key="role" value="${escapeAttr(t.role || '')}"></label>
        <label class="full-span">Quote <textarea rows="2" data-test="${idx}" data-key="quote">${escapeHtml(t.quote || '')}</textarea></label>
      </div>
    `;
    testBox.appendChild(div);
  });
  testBox.querySelectorAll('.remove-test').forEach(btn => {
    btn.addEventListener('click', () => {
      siteContentCache.testimonials.splice(Number(btn.dataset.idx), 1);
      renderContentEditors();
    });
  });

  // Announcements
  const annBox = document.getElementById('announcementsEditor');
  annBox.replaceChildren();
  (c.announcements || []).forEach((a, idx) => {
    const div = document.createElement('div');
    div.className = 'sub-card';
    div.innerHTML = `
      <div class="panel-heading"><strong>Announcement #${idx + 1}</strong><button type="button" class="mini-btn danger remove-ann" data-idx="${idx}">Remove</button></div>
      <div class="form-grid">
        <label>Title <input type="text" data-ann="${idx}" data-key="title" value="${escapeAttr(a.title || '')}"></label>
        <label>Date <input type="text" data-ann="${idx}" data-key="date" value="${escapeAttr(a.date || '')}"></label>
        <label class="full-span">Content <textarea rows="2" data-ann="${idx}" data-key="content">${escapeHtml(a.content || '')}</textarea></label>
      </div>
    `;
    annBox.appendChild(div);
  });
  annBox.querySelectorAll('.remove-ann').forEach(btn => {
    btn.addEventListener('click', () => {
      siteContentCache.announcements.splice(Number(btn.dataset.idx), 1);
      renderContentEditors();
    });
  });

  // Galleries
  const galBox = document.getElementById('galleriesEditor');
  galBox.replaceChildren();
  (c.galleries || []).forEach((g, idx) => {
    const div = document.createElement('div');
    div.className = 'sub-card';
    const gid = `galImg_${idx}`;
    div.innerHTML = `
      <div class="panel-heading"><strong>Gallery Item #${idx + 1}</strong><button type="button" class="mini-btn danger remove-gal" data-idx="${idx}">Remove</button></div>
      <div class="form-grid">
        <label>Title <input type="text" data-gal="${idx}" data-key="title" value="${escapeAttr(g.title || '')}"></label>
        <label>Category <input type="text" data-gal="${idx}" data-key="category" value="${escapeAttr(g.category || '')}"></label>
        <label class="full-span">Image URL
          <div class="input-with-btn">
            <input type="text" id="${gid}" data-gal="${idx}" data-key="imageUrl" value="${escapeAttr(g.imageUrl || '')}">
            <button type="button" class="secondary-button media-pick-btn" data-target="${gid}">Pick</button>
          </div>
        </label>
        <label class="full-span">Caption <input type="text" data-gal="${idx}" data-key="caption" value="${escapeAttr(g.caption || '')}"></label>
      </div>
    `;
    galBox.appendChild(div);
  });
  galBox.querySelectorAll('.remove-gal').forEach(btn => {
    btn.addEventListener('click', () => {
      siteContentCache.galleries.splice(Number(btn.dataset.idx), 1);
      renderContentEditors();
    });
  });

  // Footer & Socials
  document.getElementById('footerDesc').value = c.footer?.description || '';
  document.getElementById('footerCopyright').value = c.footer?.copyright || '';
  const socBox = document.getElementById('socialLinksEditor');
  socBox.replaceChildren();
  (c.socialLinks || []).forEach((s, idx) => {
    const div = document.createElement('div');
    div.className = 'sub-card';
    div.innerHTML = `
      <div class="panel-heading"><strong>Social #${idx + 1}</strong><button type="button" class="mini-btn danger remove-soc" data-idx="${idx}">Remove</button></div>
      <div class="form-grid">
        <label>Platform <input type="text" data-soc="${idx}" data-key="platform" value="${escapeAttr(s.platform || '')}"></label>
        <label>URL <input type="url" data-soc="${idx}" data-key="url" value="${escapeAttr(s.url || '')}"></label>
        <label>Icon Class <input type="text" data-soc="${idx}" data-key="iconClass" value="${escapeAttr(s.iconClass || 'fa-solid fa-globe')}"></label>
      </div>
    `;
    socBox.appendChild(div);
  });
  socBox.querySelectorAll('.remove-soc').forEach(btn => {
    btn.addEventListener('click', () => {
      siteContentCache.socialLinks.splice(Number(btn.dataset.idx), 1);
      renderContentEditors();
    });
  });
}

function collectListEdits(attr, targetArr) {
  document.querySelectorAll(`[${attr}]`).forEach(el => {
    const idx = Number(el.getAttribute(attr));
    const key = el.dataset.key;
    if (targetArr[idx]) targetArr[idx][key] = el.value;
  });
}

async function handleSaveContent() {
  if (!siteContentCache) return;
  collectListEdits('data-hero', siteContentCache.heroSlides);
  collectListEdits('data-test', siteContentCache.testimonials);
  collectListEdits('data-ann', siteContentCache.announcements);
  collectListEdits('data-gal', siteContentCache.galleries);
  collectListEdits('data-soc', siteContentCache.socialLinks);

  const payload = {
    heroSlides: siteContentCache.heroSlides,
    aboutUs: {
      eyebrow: document.getElementById('aboutEyebrow').value.trim(),
      heading: document.getElementById('aboutHeading').value.trim(),
      description: document.getElementById('aboutDescription').value.trim(),
      imageUrl: document.getElementById('aboutImageUrl').value.trim(),
      ctaText: document.getElementById('aboutCtaText').value.trim(),
      ctaLink: document.getElementById('aboutCtaLink').value.trim(),
      highlights: document.getElementById('aboutHighlights').value.split('\n').map(s => s.trim()).filter(Boolean)
    },
    companyInfo: {
      name: document.getElementById('compName').value.trim(),
      phone: document.getElementById('compPhone').value.trim(),
      email: document.getElementById('compEmail').value.trim(),
      hours: document.getElementById('compHours').value.trim(),
      address: document.getElementById('compAddress').value.trim(),
      mapEmbedUrl: document.getElementById('compMapUrl').value.trim()
    },
    testimonials: siteContentCache.testimonials,
    announcements: siteContentCache.announcements,
    galleries: siteContentCache.galleries,
    footer: {
      ...siteContentCache.footer,
      description: document.getElementById('footerDesc').value.trim(),
      copyright: document.getElementById('footerCopyright').value.trim()
    },
    socialLinks: siteContentCache.socialLinks
  };

  const res = await api.put('/admin/content', payload);
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) siteContentCache = res.data.content;
}

function renderSettingsEditor() {
  const c = siteContentCache;
  if (!c) return;
  document.getElementById('setSiteName').value = c.branding?.siteName || '';
  document.getElementById('setTagline').value = c.branding?.tagline || '';
  document.getElementById('setLogoUrl').value = c.branding?.logoUrl || '';
  document.getElementById('setAnnouncementText').value = c.announcement?.text || '';
  document.getElementById('setAnnouncementEnabled').checked = c.announcement?.enabled !== false;
  document.getElementById('setCurrency').value = c.settings?.currencySymbol || '₹';
  document.getElementById('setContactEmail').value = c.settings?.contactEmail || '';
  document.getElementById('setAllowSignup').checked = c.settings?.allowSignup !== false;
  document.getElementById('setMaintenanceMode').checked = Boolean(c.settings?.maintenanceMode);
}

async function handleSaveSettings() {
  const payload = {
    branding: {
      siteName: document.getElementById('setSiteName').value.trim(),
      tagline: document.getElementById('setTagline').value.trim(),
      logoUrl: document.getElementById('setLogoUrl').value.trim()
    },
    announcement: {
      text: document.getElementById('setAnnouncementText').value.trim(),
      enabled: document.getElementById('setAnnouncementEnabled').checked
    },
    settings: {
      currencySymbol: document.getElementById('setCurrency').value.trim() || '₹',
      contactEmail: document.getElementById('setContactEmail').value.trim(),
      allowSignup: document.getElementById('setAllowSignup').checked,
      maintenanceMode: document.getElementById('setMaintenanceMode').checked
    }
  };
  const res = await api.put('/admin/content', payload);
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) siteContentCache = res.data.content;
}

// ============================================================
// 7. MANAGE COLLECTIONS & CATEGORIES (with Reordering & Safe Delete)
// ============================================================
function moveRowElement(container, row, referenceNode) {
  if ('moveBefore' in Element.prototype) {
    container.moveBefore(row, referenceNode);
  } else if (referenceNode) {
    referenceNode.before(row);
  } else {
    container.append(row);
  }
}

async function persistCategoryOrder(tbody) {
  const rows = Array.from(tbody.querySelectorAll('tr[data-cat-id]'));
  const items = rows.map((r, idx) => ({ id: r.dataset.catId, order: idx + 1 }));
  if (items.length === 0) return;

  const res = await api.patch('/admin/categories/reorder', { items });
  if (res.ok) {
    setStatus('Collection display order saved.', 'success');
    const ann = document.getElementById('reorderAnnouncement');
    if (ann) ann.textContent = 'Collection order updated.';
    await loadCategories();
  } else {
    setStatus(res.data.message || 'Could not save order.', 'error');
  }
}

function attachDragReorder(handle, row, tbody) {
  let activePointerId = null;
  let startY = 0;

  handle.addEventListener('pointerdown', e => {
    if (e.button !== 0 || activePointerId !== null) return;
    activePointerId = e.pointerId;
    startY = e.clientY;
    handle.setPointerCapture(e.pointerId);
    tbody.classList.add('is-dragging-list');
    row.classList.add('dragging-row');
  });

  handle.addEventListener('pointermove', e => {
    if (e.pointerId !== activePointerId) return;
    const dy = e.clientY - startY;
    row.style.transform = `translateY(${dy}px)`;
  });

  const endDrag = async (e, cancelled) => {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    tbody.classList.remove('is-dragging-list');
    row.classList.remove('dragging-row');
    row.style.transform = '';
    if (cancelled) return;

    const rows = Array.from(tbody.querySelectorAll('tr[data-cat-id]'));
    const pointerY = e.clientY;
    const ref = rows.find(sibling => {
      if (sibling === row) return false;
      const rect = sibling.getBoundingClientRect();
      return pointerY < rect.top + rect.height / 2;
    }) || null;

    if (ref !== row.nextElementSibling) {
      moveRowElement(tbody, row, ref);
      await persistCategoryOrder(tbody);
    }
  };

  handle.addEventListener('pointerup', e => endDrag(e, false));
  handle.addEventListener('pointercancel', e => endDrag(e, true));
  handle.addEventListener('keydown', e => {
    if (e.key === 'Escape' && activePointerId !== null) {
      endDrag(e, true);
    }
  });
}

async function loadCategories() {
  const tbody = document.getElementById('categoriesTableBody');
  const res = await api.get('/admin/categories');
  if (!res.ok) return;

  categoriesCache = res.data.categories || [];
  const typeFilter = document.getElementById('catTypeFilter')?.value || 'all';
  const filtered = typeFilter === 'all'
    ? categoriesCache
    : categoriesCache.filter(c => c.type === typeFilter);

  tbody.replaceChildren();
  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6">No collections or categories found. Click "Add New Collection" to create one.</td></tr>';
    return;
  }

  const canEdit = hasPerm('manage_categories');

  filtered.forEach((cat, idx) => {
    const tr = document.createElement('tr');
    tr.dataset.catId = cat._id;
    const vis = cat.visibility || (cat.isActive ? 'published' : 'hidden');
    const thumb = resolveMediaUrl(cat.thumbnailUrl || cat.imageUrl || cat.bannerUrl || '');

    // 1. Order & Drag cell
    const orderTd = document.createElement('td');
    if (canEdit) {
      const wrap = document.createElement('div');
      wrap.className = 'order-controls';
      const handle = document.createElement('button');
      handle.type = 'button';
      handle.className = 'drag-handle';
      handle.setAttribute('aria-label', `Drag to reorder ${cat.name}`);
      handle.innerHTML = '<i class="fa-solid fa-grip-vertical"></i>';
      attachDragReorder(handle, tr, tbody);

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'mini-btn';
      upBtn.title = 'Move up';
      upBtn.textContent = '↑';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', async () => {
        const prev = tr.previousElementSibling;
        if (prev) {
          moveRowElement(tbody, tr, prev);
          await persistCategoryOrder(tbody);
        }
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'mini-btn';
      downBtn.title = 'Move down';
      downBtn.textContent = '↓';
      downBtn.disabled = idx === filtered.length - 1;
      downBtn.addEventListener('click', async () => {
        const next = tr.nextElementSibling;
        if (next) {
          moveRowElement(tbody, tr, next.nextElementSibling);
          await persistCategoryOrder(tbody);
        }
      });

      wrap.append(handle, upBtn, downBtn);
      orderTd.appendChild(wrap);
    } else {
      orderTd.textContent = String(cat.order ?? idx + 1);
    }

    // 2. Collection Name & Count
    const nameTh = document.createElement('th');
    nameTh.innerHTML = `
      <div class="cell-flex">
        ${thumb ? `<img class="row-thumb" src="${escapeAttr(thumb)}" alt="">` : ''}
        <div>
          <strong>${escapeHtml(cat.name)}</strong>
          <br><small class="form-hint">/${escapeHtml(cat.slug)} · ${cat.listingCount || 0} item(s)</small>
        </div>
      </div>`;

    // 3. Type & Parent
    const typeTd = document.createElement('td');
    typeTd.innerHTML = `${escapeHtml(cat.type)}${cat.parentCategory ? `<br><small class="form-hint">Child of ${escapeHtml(cat.parentCategory.name)}</small>` : ''}`;

    // 4. Nav & Featured
    const navTd = document.createElement('td');
    navTd.innerHTML = `
      ${cat.showInNav !== false ? '<span class="nav-badge-chip">In Nav</span>' : '<span class="form-hint">Hidden in Nav</span>'}
      ${cat.isFeatured ? ' <span class="nav-badge-chip">Featured</span>' : ''}
    `;

    // 5. Visibility
    const visTd = document.createElement('td');
    const badgeClass = vis === 'published' ? 'status-published' : vis === 'draft' ? 'status-draft' : 'status-archived';
    visTd.innerHTML = `<span class="status-badge ${badgeClass}">${escapeHtml(vis)}</span>`;

    // 6. Actions
    const actionsTd = document.createElement('td');
    actionsTd.className = 'table-actions';
    if (canEdit) {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => openCategoryModal(cat));

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'mini-btn';
      dupBtn.textContent = 'Duplicate';
      dupBtn.addEventListener('click', async () => {
        const dup = await api.post(`/admin/categories/${encodeURIComponent(cat._id)}/duplicate`, {});
        setStatus(dup.data.message, dup.ok ? 'success' : 'error');
        if (dup.ok) loadCategories();
      });

      const pubBtn = document.createElement('button');
      pubBtn.type = 'button';
      pubBtn.className = 'mini-btn';
      const nextVis = vis === 'published' ? 'hidden' : 'published';
      pubBtn.textContent = vis === 'published' ? 'Hide' : 'Publish';
      pubBtn.addEventListener('click', async () => {
        const up = await api.put(`/admin/categories/${encodeURIComponent(cat._id)}`, { visibility: nextVis });
        setStatus(up.data.message, up.ok ? 'success' : 'error');
        if (up.ok) loadCategories();
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => initiateCategoryDelete(cat));

      const previewLink = document.createElement('a');
      previewLink.className = 'mini-btn';
      previewLink.textContent = 'Preview';
      const safeCustomUrl = cat.customUrl && /^(https?:\/\/|\/(?!\/)|[a-z0-9_-]+\.html(?:[?#]|$))/i.test(cat.customUrl)
        ? cat.customUrl
        : '';
      previewLink.href = safeCustomUrl || `product.html?collection=${encodeURIComponent(cat.slug)}`;
      previewLink.target = '_blank';
      previewLink.rel = 'noopener';

      actionsTd.append(editBtn, dupBtn, pubBtn, previewLink, delBtn);
    }

    tr.append(orderTd, nameTh, typeTd, navTd, visTd, actionsTd);
    tbody.appendChild(tr);
  });
}

async function initiateCategoryDelete(cat) {
  if (!(await confirmAction('Delete Collection', `Delete "${cat.name}"?`))) return;

  const del = await api.delete(`/admin/categories/${encodeURIComponent(cat._id)}`);
  if (del.ok) {
    setStatus(del.data.message, 'success');
    loadCategories();
    return;
  }

  if (del.status === 409 && del.data.requiresReassignment) {
    pendingDeleteCatId = cat._id;
    document.getElementById('reassignMessage').textContent = del.data.message;
    const sel = document.getElementById('reassignTargetSelect');
    sel.replaceChildren();
    const others = categoriesCache.filter(c => c._id !== cat._id && ['collection', 'product'].includes(c.type));
    if (others.length === 0) {
      setStatus('Create another collection before deleting this one so products can be reassigned.', 'error');
      return;
    }
    others.forEach(o => {
      const opt = document.createElement('option');
      opt.value = o._id;
      opt.textContent = o.name;
      sel.appendChild(opt);
    });
    openDialog('reassignDialog');
  } else {
    setStatus(del.data.message || 'Could not delete collection.', 'error');
  }
}

async function handleReassignAndDelete(e) {
  e.preventDefault();
  const targetId = document.getElementById('reassignTargetSelect').value;
  if (!pendingDeleteCatId || !targetId) return;

  const del = await api.delete(
    `/admin/categories/${encodeURIComponent(pendingDeleteCatId)}?reassignTo=${encodeURIComponent(targetId)}`
  );
  setStatus(del.data.message, del.ok ? 'success' : 'error');
  closeDialog('reassignDialog');
  pendingDeleteCatId = null;
  if (del.ok) loadCategories();
}

function openCategoryModal(cat) {
  editingCategoryId = cat ? cat._id : null;
  categorySlugWasEdited = Boolean(cat);
  document.getElementById('categoryForm').reset();
  document.getElementById('categoryDialogTitle').textContent = cat ? 'Edit Collection / Category' : 'Add New Collection';

  // Populate parent category dropdown
  const parentSelect = document.getElementById('catParent');
  parentSelect.innerHTML = '<option value="">None (Top-Level Navigation Item)</option>';
  categoriesCache
    .filter(c => (!cat || c._id !== cat._id) && !c.parentCategory)
    .forEach(c => {
      const opt = document.createElement('option');
      opt.value = c._id;
      opt.textContent = c.name;
      parentSelect.appendChild(opt);
    });

  if (cat) {
    document.getElementById('catName').value = cat.name || '';
    document.getElementById('catSlug').value = cat.slug || '';
    document.getElementById('catType').value = cat.type || 'collection';
    document.getElementById('catParent').value = cat.parentCategory ? (cat.parentCategory._id || cat.parentCategory) : '';
    document.getElementById('catOrder').value = cat.order ?? 0;
    document.getElementById('catVisibility').value = cat.visibility || (cat.isActive ? 'published' : 'hidden');
    document.getElementById('catFeatured').value = cat.isFeatured ? 'true' : 'false';
    document.getElementById('catCustomUrl').value = cat.customUrl || '';
    document.getElementById('catDesc').value = cat.description || '';
    document.getElementById('catBannerUrl').value = cat.bannerUrl || '';
    document.getElementById('catImageUrl').value = cat.thumbnailUrl || cat.imageUrl || '';
    document.getElementById('catSeoTitle').value = cat.seoTitle || '';
    document.getElementById('catSeoDesc').value = cat.seoDescription || '';
    document.getElementById('catTags').value = (cat.tags || []).join(', ');
    document.getElementById('catShowInNav').checked = cat.showInNav !== false;
  } else {
    document.getElementById('catOrder').value = categoriesCache.length + 1;
    document.getElementById('catShowInNav').checked = true;
    document.getElementById('catVisibility').value = 'published';
  }
  openDialog('categoryDialog');
}

async function handleSaveCategory(e) {
  e.preventDefault();
  const payload = {
    name: document.getElementById('catName').value.trim(),
    slug: document.getElementById('catSlug').value.trim(),
    type: document.getElementById('catType').value,
    parentCategory: document.getElementById('catParent').value || null,
    order: Number(document.getElementById('catOrder').value) || 0,
    visibility: document.getElementById('catVisibility').value,
    isFeatured: document.getElementById('catFeatured').value === 'true',
    customUrl: document.getElementById('catCustomUrl').value.trim(),
    description: document.getElementById('catDesc').value.trim(),
    bannerUrl: document.getElementById('catBannerUrl').value.trim(),
    thumbnailUrl: document.getElementById('catImageUrl').value.trim(),
    imageUrl: document.getElementById('catImageUrl').value.trim() || document.getElementById('catBannerUrl').value.trim(),
    seoTitle: document.getElementById('catSeoTitle').value.trim(),
    seoDescription: document.getElementById('catSeoDesc').value.trim(),
    tags: document.getElementById('catTags').value.split(',').map(s => s.trim()).filter(Boolean),
    showInNav: document.getElementById('catShowInNav').checked
  };
  const res = editingCategoryId
    ? await api.put(`/admin/categories/${encodeURIComponent(editingCategoryId)}`, payload)
    : await api.post('/admin/categories', payload);

  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) {
    closeDialog('categoryDialog');
    await loadCategories();
  }
}

// ============================================================
// 9. ACTIVITY LOGS
// ============================================================
async function loadLogs() {
  if (!hasPerm('view_logs')) return;
  const tbody = document.getElementById('logsTableBody');
  const params = new URLSearchParams();
  const search = document.getElementById('logSearch').value.trim();
  const entityType = document.getElementById('logEntityFilter').value;
  if (search) params.set('search', search);
  if (entityType !== 'all') params.set('entityType', entityType);

  const res = await api.get(`/admin/logs?${params.toString()}`);
  if (!res.ok) return;
  const logs = res.data.logs || [];
  tbody.replaceChildren();
  if (logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5">No matching activity logs.</td></tr>';
    return;
  }
  logs.forEach(l => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${new Date(l.createdAt).toLocaleString()}</td>
      <th>${escapeHtml(l.userName)}<br><small class="form-hint">${escapeHtml(l.userRole)}</small></th>
      <td><code>${escapeHtml(l.action)}</code></td>
      <td>${escapeHtml(l.entityType)}</td>
      <td>${escapeHtml(l.details)}</td>
    `;
    tbody.appendChild(tr);
  });
}

// ============================================================
// 10. PROFILE & SECURITY
// ============================================================
function loadProfile() {
  if (!currentUser) return;
  document.getElementById('profileRoleSummary').textContent =
    `Signed in as ${currentUser.email} · Role: ${currentUser.role.replace('_', ' ')}`;
  document.getElementById('profName').value = currentUser.name || '';
  document.getElementById('profPhone').value = currentUser.phone || '';

  const box = document.getElementById('profilePermsBadges');
  box.replaceChildren();
  (currentUser.effectivePermissions || []).forEach(p => {
    const span = document.createElement('span');
    span.className = 'perm-pill';
    span.textContent = p.replace('_', ' ');
    box.appendChild(span);
  });
}

async function handleUpdateProfile(e) {
  e.preventDefault();
  const res = await api.put('/auth/profile', {
    name: document.getElementById('profName').value.trim(),
    phone: document.getElementById('profPhone').value.trim()
  });
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok && res.data.user) {
    currentUser = res.data.user;
    saveAuth(getToken(), currentUser);
  }
}

async function handleChangePassword(e) {
  e.preventDefault();
  const res = await api.put('/auth/change-password', {
    currentPassword: document.getElementById('currPassword').value,
    newPassword: document.getElementById('newPassword').value
  });
  setStatus(res.data.message, res.ok ? 'success' : 'error');
  if (res.ok) document.getElementById('passwordForm').reset();
}

// ============================================================
// HELPERS
// ============================================================
function objToLines(obj) {
  if (!obj || typeof obj !== 'object') return '';
  return Object.entries(obj).map(([k, v]) => `${k}: ${v}`).join('\n');
}

function linesToObj(str) {
  const out = {};
  str.split('\n').forEach(line => {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      if (k) out[k] = v;
    }
  });
  return out;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[m]));
}

function escapeAttr(str) {
  return escapeHtml(str);
}

document.addEventListener('DOMContentLoaded', initAdmin);
