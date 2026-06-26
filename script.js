// ============================================================
// FieldTrack Pro - Multitenant Attendance Management System
// ============================================================

// -------------------------------------------------------
// MOCK DATABASE (Simulated Backend with localStorage)
// In production, replace these with API calls to your
// PostgreSQL backend hosted on Railway.com
// -------------------------------------------------------

const STORAGE_KEY = 'fieldtrack_pro_data';

function getDB() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
        return JSON.parse(stored);
    }
    // Initialize with seed data
    const initialDB = {
        tenants: [
            { id: 'acmecorp', name: 'ACME Corporation', adminEmail: 'admin@acmecorp.com', adminPassword: 'demo123', geofence: { lat: 40.7128, lng: -74.0060, radius: 5000 } },
            { id: 'globaltech', name: 'GlobalTech Industries', adminEmail: 'admin@globaltech.com', adminPassword: 'demo123', geofence: { lat: 34.0522, lng: -118.2437, radius: 5000 } },
            { id: 'brightlogistics', name: 'Bright Logistics', adminEmail: 'admin@brightlogistics.com', adminPassword: 'demo123', geofence: { lat: 51.5074, lng: -0.1278, radius: 5000 } },
        ],
        employees: [
            // ACME Corp
            { id: 'EMP001', tenantId: 'acmecorp', name: 'John Mitchell', position: 'Field Sales Rep', email: 'john@acmecorp.com', phone: '+1 555-0101', lat: 40.7128, lng: -74.0060 },
            { id: 'EMP002', tenantId: 'acmecorp', name: 'Sarah Connor', position: 'Delivery Driver', email: 'sarah@acmecorp.com', phone: '+1 555-0102', lat: 40.7300, lng: -74.0200 },
            { id: 'EMP003', tenantId: 'acmecorp', name: 'Mike Thompson', position: 'Field Technician', email: 'mike@acmecorp.com', phone: '+1 555-0103', lat: 40.7000, lng: -73.9900 },
            { id: 'EMP004', tenantId: 'acmecorp', name: 'Lisa Anderson', position: 'Site Inspector', email: 'lisa@acmecorp.com', phone: '+1 555-0104', lat: 40.7150, lng: -74.0100 },
            { id: 'EMP005', tenantId: 'acmecorp', name: 'David Wilson', position: 'Field Engineer', email: 'david@acmecorp.com', phone: '+1 555-0105', lat: 40.7100, lng: -74.0150 },
            // GlobalTech
            { id: 'GT001', tenantId: 'globaltech', name: 'Alex Rivera', position: 'Maintenance Tech', email: 'alex@globaltech.com', phone: '+1 555-0201', lat: 34.0522, lng: -118.2437 },
            { id: 'GT002', tenantId: 'globaltech', name: 'Emma Davis', position: 'Survey Agent', email: 'emma@globaltech.com', phone: '+1 555-0202', lat: 34.0600, lng: -118.2500 },
            // BrightLogistics
            { id: 'BL001', tenantId: 'brightlogistics', name: 'James Brown', position: 'Courier', email: 'james@brightlogistics.com', phone: '+44 7700 9001', lat: 51.5074, lng: -0.1278 },
            { id: 'BL002', tenantId: 'brightlogistics', name: 'Olivia Taylor', position: 'Field Agent', email: 'olivia@brightlogistics.com', phone: '+44 7700 9002', lat: 51.5100, lng: -0.1300 },
        ],
        attendance: [],
        locationHistory: [],
        tasks: [
            { id: 'task1', employeeId: 'EMP001', title: 'Visit Client - Downtown Office', description: 'Meet with client for quarterly review', status: 'pending' },
            { id: 'task2', employeeId: 'EMP001', title: 'Inspect Warehouse B', description: 'Routine inspection of warehouse facility', status: 'pending' },
        ],
    };
    saveDB(initialDB);
    return initialDB;
}

function saveDB(db) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

// -------------------------------------------------------
// SESSION MANAGEMENT
// -------------------------------------------------------
let session = {
    type: null,
    tenantId: null,
    userId: null,
    userName: null,
};

let maps = {}; // Store map references
let liveTrackingInterval = null;
let dutyTimerInterval = null;
let currentEmployeeLocation = null;

// -------------------------------------------------------
// INITIALIZATION
// -------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
    lucide.createIcons();
    getDB();
    populateTenantDropdowns();
    
    // Set today's date for reports
    const today = new Date().toISOString().split('T')[0];
    if (document.getElementById('reportDate')) {
        document.getElementById('reportDate').value = today;
    }

    // PWA: Register Service Worker
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('sw.js').catch(err => console.log('SW reg failed:', err));
    }
});

function populateTenantDropdowns() {
    const db = getDB();
    const adminSelect = document.getElementById('adminTenant');
    const empSelect = document.getElementById('empTenant');
    
    // Clear existing
    adminSelect.innerHTML = '';
    empSelect.innerHTML = '';
    
    db.tenants.forEach(tenant => {
        const opt1 = document.createElement('option');
        opt1.value = tenant.id;
        opt1.textContent = tenant.name;
        adminSelect.appendChild(opt1);
        
        const opt2 = document.createElement('option');
        opt2.value = tenant.id;
        opt2.textContent = tenant.name;
        empSelect.appendChild(opt2);
    });
}

// -------------------------------------------------------
// LOGIN / LOGOUT
// -------------------------------------------------------
function switchLoginTab(tab) {
    const adminForm = document.getElementById('adminLoginForm');
    const empForm = document.getElementById('employeeLoginForm');
    const adminTab = document.getElementById('tabAdmin');
    const empTab = document.getElementById('tabEmployee');
    
    if (tab === 'admin') {
        adminForm.classList.remove('hidden');
        empForm.classList.add('hidden');
        adminTab.classList.add('border-primary', 'text-primary');
        adminTab.classList.remove('border-transparent', 'text-slate-500');
        empTab.classList.remove('border-primary', 'text-primary');
        empTab.classList.add('border-transparent', 'text-slate-500');
    } else {
        empForm.classList.remove('hidden');
        adminForm.classList.add('hidden');
        empTab.classList.add('border-primary', 'text-primary');
        empTab.classList.remove('border-transparent', 'text-slate-500');
        adminTab.classList.remove('border-primary', 'text-primary');
        adminTab.classList.add('border-transparent', 'text-slate-500');
    }
}

function loginAdmin() {
    const db = getDB();
    const tenantId = document.getElementById('adminTenant').value;
    const email = document.getElementById('adminEmail').value;
    const password = document.getElementById('adminPassword').value;
    
    const tenant = db.tenants.find(t => t.id === tenantId);
    if (!tenant || tenant.adminEmail !== email || tenant.adminPassword !== password) {
        showToast('Invalid credentials', 'error');
        return;
    }
    
    session = { type: 'admin', tenantId: tenant.id, userId: email, userName: 'Admin' };
    
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('adminDashboard').classList.remove('hidden');
    document.getElementById('tenantNameDisplay').textContent = tenant.name;
    
    showToast('Welcome back, Admin!', 'success');
    initAdminDashboard();
}

function loginEmployee() {
    const db = getDB();
    const tenantId = document.getElementById('empTenant').value;
    const empId = document.getElementById('empId').value;
    
    const tenant = db.tenants.find(t => t.id === tenantId);
    const employee = db.employees.find(e => e.id === empId && e.tenantId === tenantId);
    
    if (!employee) {
        showToast('Employee not found', 'error');
        return;
    }
    
    session = { type: 'employee', tenantId: tenantId, userId: empId, userName: employee.name };
    
    document.getElementById('loginScreen').classList.add('hidden');
    document.getElementById('employeeApp').classList.remove('hidden');
    document.getElementById('empAppTenantName').textContent = tenant.name;
    document.getElementById('empAppEmployeeName').textContent = employee.name + ' (' + empId + ')';
    
    showToast('Welcome, ' + employee.name + '!', 'success');
    initEmployeeApp();
}

function logout() {
    // Stop any running intervals
    if (liveTrackingInterval) {
        clearInterval(liveTrackingInterval);
        liveTrackingInterval = null;
    }
    if (dutyTimerInterval) {
        clearInterval(dutyTimerInterval);
        dutyTimerInterval = null;
    }
    
    session = { type: null, tenantId: null, userId: null, userName: null };
    
    document.getElementById('loginScreen').classList.remove('hidden');
    document.getElementById('adminDashboard').classList.add('hidden');
    document.getElementById('employeeApp').classList.add('hidden');
    
    // Clear maps
    maps = {};
    
    showToast('Logged out successfully', 'success');
}

function toggleUserMenu() {
    document.getElementById('userMenu').classList.toggle('hidden');
}

// -------------------------------------------------------
// ADMIN DASHBOARD
// -------------------------------------------------------
function initAdminDashboard() {
    switchAdminTab('overview');
    loadStats();
    loadRecentActivity();
    loadEmployees();
    loadLiveEmployees();
    setTimeout(() => initOverviewMap(), 100);
}

function switchAdminTab(tab) {
    // Hide all
    document.getElementById('tabContentOverview').classList.add('hidden');
    document.getElementById('tabContentEmployees').classList.add('hidden');
    document.getElementById('tabContentLive').classList.add('hidden');
    document.getElementById('tabContentReports').classList.add('hidden');
    
    // Show selected
    document.getElementById('tabContent' + tab.charAt(0).toUpperCase() + tab.slice(1)).classList.remove('hidden');
    
    // Update nav (desktop + mobile)
    ['Overview', 'Employees', 'Live', 'Reports'].forEach(t => {
        const isActive = t.toLowerCase() === tab;
        const btn = document.getElementById('nav' + t);
        const btnMobile = document.getElementById('nav' + t + 'Mobile');
        
        [btn, btnMobile].forEach(b => {
            if (b) {
                if (isActive) {
                    b.classList.add('bg-primary', 'text-white');
                    b.classList.remove('text-slate-500');
                } else {
                    b.classList.remove('bg-primary', 'text-white');
                    b.classList.add('text-slate-500');
                }
            }
        });
    });
    
    // Tab-specific actions
    if (tab === 'live') {
        setTimeout(() => initLiveMap(), 100);
        startLiveTracking();
    } else {
        stopLiveTracking();
    }
    
    if (tab === 'reports') {
        loadReports();
    }
    
    if (tab === 'overview') {
        setTimeout(() => initOverviewMap(), 100);
    }
}

// -------------------------------------------------------
// STATS
// -------------------------------------------------------
function loadStats() {
    const db = getDB();
    const employees = db.employees.filter(e => e.tenantId === session.tenantId);
    const today = new Date().toDateString();
    
    const todayAttendance = db.attendance.filter(a => 
        a.tenantId === session.tenantId && 
        new Date(a.checkInTime).toDateString() === today
    );
    
    const checkedIn = todayAttendance.filter(a => !a.checkOutTime);
    const absent = employees.length - todayAttendance.length;
    
    document.getElementById('statTotalEmployees').textContent = employees.length;
    document.getElementById('statCheckedIn').textContent = checkedIn.length;
    document.getElementById('statNotCheckedIn').textContent = employees.length - checkedIn.length;
    document.getElementById('statAbsent').textContent = Math.max(0, absent);
    
    lucide.createIcons();
}

// -------------------------------------------------------
// RECENT ACTIVITY
// -------------------------------------------------------
function loadRecentActivity() {
    const db = getDB();
    const tenantAttendance = db.attendance
        .filter(a => a.tenantId === session.tenantId)
        .sort((a, b) => new Date(b.checkInTime) - new Date(a.checkInTime))
        .slice(0, 8);
    
    const list = document.getElementById('recentActivityList');
    list.innerHTML = '';
    
    if (tenantAttendance.length === 0) {
        list.innerHTML = '<div class="p-8 text-center text-slate-400 text-sm">No recent activity</div>';
        return;
    }
    
    tenantAttendance.forEach(att => {
        const emp = db.employees.find(e => e.id === att.employeeId);
        if (!emp) return;
        
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        const isDone = att.checkOutTime;
        const time = new Date(att.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        
        const row = document.createElement('div');
        row.className = 'p-4 flex items-center gap-3 hover:bg-surfaceAlt transition-colors';
        row.innerHTML = `
            <div class="w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold ${isDone ? 'bg-slate-200 text-slate-600' : 'bg-success/10 text-success'}">
                ${initials}
            </div>
            <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-slate-800 truncate">${emp.name}</p>
                <p class="text-xs text-slate-400">${isDone ? 'Checked out at ' + new Date(att.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Checked in at ' + time}</p>
            </div>
            <span class="px-2 py-1 text-xs font-medium rounded-lg ${isDone ? 'bg-slate-100 text-slate-500' : 'bg-success/10 text-success'}">
                ${isDone ? 'Done' : 'Active'}
            </span>
        `;
        list.appendChild(row);
    });
    
    lucide.createIcons();
}

// -------------------------------------------------------
// EMPLOYEES TABLE
// -------------------------------------------------------
function loadEmployees() {
    const db = getDB();
    const employees = db.employees.filter(e => e.tenantId === session.tenantId);
    const today = new Date().toDateString();
    
    const tbody = document.getElementById('employeeTableBody');
    tbody.innerHTML = '';
    
    employees.forEach(emp => {
        const todayAtt = db.attendance.find(a => 
            a.employeeId === emp.id && 
            new Date(a.checkInTime).toDateString() === today
        );
        
        const isCheckedIn = todayAtt && !todayAtt.checkOutTime;
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        
        const row = document.createElement('tr');
        row.className = 'hover:bg-surfaceAlt transition-colors';
        row.innerHTML = `
            <td class="px-6 py-4">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">${initials}</div>
                    <div>
                        <p class="text-sm font-semibold text-slate-800">${emp.name}</p>
                        <p class="text-xs text-slate-400">${emp.id} • ${emp.email}</p>
                    </div>
                </div>
            </td>
            <td class="px-6 py-4 hidden md:table-cell">
                <span class="text-sm text-slate-600">${emp.position}</span>
            </td>
            <td class="px-6 py-4">
                <span class="px-3 py-1 text-xs font-medium rounded-lg ${isCheckedIn ? 'bg-success/10 text-success' : 'bg-slate-100 text-slate-500'} flex items-center gap-1.5 w-fit">
                    <span class="w-2 h-2 rounded-full ${isCheckedIn ? 'bg-success animate-pulse' : 'bg-slate-400'}"></span>
                    ${isCheckedIn ? 'Checked In' : 'Off Duty'}
                </span>
            </td>
            <td class="px-6 py-4 text-sm text-slate-600 hidden lg:table-cell">
                ${todayAtt ? new Date(todayAtt.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--'}
            </td>
            <td class="px-6 py-4 text-sm text-slate-600 hidden lg:table-cell">
                ${isCheckedIn ? `${emp.lat.toFixed(4)}, ${emp.lng.toFixed(4)}` : '--'}
            </td>
            <td class="px-6 py-4 text-right">
                <button onclick="removeEmployee('${emp.id}')" class="p-2 text-danger hover:bg-danger/10 rounded-lg transition-colors">
                    <i data-lucide="trash-2" class="w-4 h-4"></i>
                </button>
            </td>
        `;
        row.dataset.employeeName = emp.name;
        row.dataset.employeePosition = emp.position;
        row.dataset.employeeId = emp.id;
        tbody.appendChild(row);
    });
    
    lucide.createIcons();
}

function filterEmployees() {
    const query = document.getElementById('searchEmployee').value.toLowerCase();
    const rows = document.querySelectorAll('#employeeTableBody tr');
    
    rows.forEach(row => {
        const name = (row.dataset.employeeName || '').toLowerCase();
        const position = (row.dataset.employeePosition || '').toLowerCase();
        const id = (row.dataset.employeeId || '').toLowerCase();
        
        if (name.includes(query) || position.includes(query) || id.includes(query)) {
            row.classList.remove('hidden');
        } else {
            row.classList.add('hidden');
        }
    });
}

function openEmployeeModal() {
    document.getElementById('employeeModal').classList.remove('hidden');
}

function closeEmployeeModal() {
    document.getElementById('employeeModal').classList.add('hidden');
    document.getElementById('newEmpName').value = '';
    document.getElementById('newEmpPosition').value = '';
    document.getElementById('newEmpEmail').value = '';
    document.getElementById('newEmpPhone').value = '';
}

function addEmployee() {
    const db = getDB();
    const name = document.getElementById('newEmpName').value.trim();
    const position = document.getElementById('newEmpPosition').value.trim();
    const email = document.getElementById('newEmpEmail').value.trim();
    const phone = document.getElementById('newEmpPhone').value.trim();
    
    if (!name || !position) {
        showToast('Please fill in all fields', 'error');
        return;
    }
    
    const newId = 'EMP' + String(Date.now()).slice(-4);
    
    // Assign default coords near tenant geofence
    const tenant = db.tenants.find(t => t.id === session.tenantId);
    const offsetLat = Math.random() * 0.02 - 0.01;
    const offsetLng = Math.random() * 0.02 - 0.01;
    
    db.employees.push({
        id: newId,
        tenantId: session.tenantId,
        name: name,
        position: position,
        email: email,
        phone: phone,
        lat: tenant ? tenant.geofence.lat + offsetLat : 0,
        lng: tenant ? tenant.geofence.lng + offsetLng : 0,
    });
    
    saveDB(db);
    closeEmployeeModal();
    loadEmployees();
    loadStats();
    showToast('Employee added successfully', 'success');
}

function removeEmployee(empId) {
    if (!confirm('Are you sure you want to remove this employee?')) return;
    
    const db = getDB();
    db.employees = db.employees.filter(e => e.id !== empId);
    saveDB(db);
    
    loadEmployees();
    loadStats();
    loadRecentActivity();
    showToast('Employee removed', 'success');
}

// -------------------------------------------------------
// MAPS
// -------------------------------------------------------
function initOverviewMap() {
    const db = getDB();
    const tenant = db.tenants.find(t => t.id === session.tenantId);
    const employees = db.employees.filter(e => e.tenantId === session.tenantId);
    const today = new Date().toDateString();
    
    if (maps.overview) {
        maps.overview.remove();
    }
    
    const center = tenant ? [tenant.geofence.lat, tenant.geofence.lng] : [40.7128, -74.0060];
    
    maps.overview = L.map('overviewMap').setView(center, 13);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
    }).addTo(maps.overview);
    
    // Draw geofence
    if (tenant) {
        L.circle([tenant.geofence.lat, tenant.geofence.lng], {
            color: '#4f46e5',
            fillColor: '#4f46e5',
            fillOpacity: 0.05,
            radius: tenant.geofence.radius,
        }).addTo(maps.overview);
    }
    
    // Markers
    employees.forEach(emp => {
        const todayAtt = db.attendance.find(a => 
            a.employeeId === emp.id && 
            new Date(a.checkInTime).toDateString() === today
        );
        const isCheckedIn = todayAtt && !todayAtt.checkOutTime;
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        
        const markerIcon = L.divIcon({
            className: '',
            html: `<div class="custom-marker ${isCheckedIn ? 'marker-online' : 'marker-offline'}">${initials}</div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
        });
        
        const marker = L.marker([emp.lat, emp.lng], { icon: markerIcon }).addTo(maps.overview);
        marker.bindPopup(`
            <div class="text-center">
                <p style="font-weight: 700; font-size: 14px; margin-bottom: 2px;">${emp.name}</p>
                <p style="font-size: 12px; color: #64748b; margin-bottom: 6px;">${emp.position}</p>
                <p style="font-size: 12px; color: ${isCheckedIn ? '#10b981' : '#94a3b8'}; font-weight: 600;">
                    ${isCheckedIn ? '● On Duty' : '○ Off Duty'}
                </p>
            </div>
        `);
    });
    
    lucide.createIcons();
}

function initLiveMap() {
    const db = getDB();
    const tenant = db.tenants.find(t => t.id === session.tenantId);
    
    if (maps.live) {
        maps.live.remove();
    }
    
    const center = tenant ? [tenant.geofence.lat, tenant.geofence.lng] : [40.7128, -74.0060];
    
    maps.live = L.map('liveMap').setView(center, 13);
    
    L.tileLayer('https://c.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
    }).addTo(maps.live);
    
    // Draw geofence
    if (tenant) {
        L.circle([tenant.geofence.lat, tenant.geofence.lng], {
            color: '#4f46e5',
            fillColor: '#4f46e5',
            fillOpacity: 0.03,
            radius: tenant.geofence.radius,
            dashArray: '8 4',
        }).addTo(maps.live);
    }
    
    drawLiveMarkers();
}

function drawLiveMarkers() {
    const db = getDB();
    const tenant = db.tenants.find(t => t.id === session.tenantId);
    const today = new Date().toDateString();
    
    const checkedIn = db.attendance.filter(a =>
        a.tenantId === session.tenantId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    if (!maps.live) return;
    
    // Clear existing markers
    maps.live.eachLayer(layer => {
        if (layer instanceof L.Marker) {
            maps.live.removeLayer(layer);
        }
    });
    
    checkedIn.forEach(att => {
        const emp = db.employees.find(e => e.id === att.employeeId);
        if (!emp) return;
        
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        
        const markerIcon = L.divIcon({
            className: '',
            html: `<div class="custom-marker marker-online">${initials}</div>`,
            iconSize: [40, 40],
            iconAnchor: [20, 20],
        });
        
        const marker = L.marker([emp.lat, emp.lng], { icon: markerIcon }).addTo(maps.live);
        marker.bindPopup(`
            <div style="min-width: 180px;">
                <p style="font-weight: 700; font-size: 14px; margin-bottom: 2px;">${emp.name}</p>
                <p style="font-size: 12px; color: #64748b; margin-bottom: 4px;">${emp.position}</p>
                <p style="font-size: 11px; color: #10b981; font-weight: 600; margin-bottom: 6px;">● On Duty since ${new Date(att.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                <div onclick="viewMovementHistory('${emp.id}')" style="text-align: center; padding: 4px 12px; background: #4f46e5; color: white; border-radius: 8px; font-size: 12px; cursor: pointer; font-weight: 600;">View History</div>
            </div>
        `);
    });
}

// -------------------------------------------------------
// LIVE TRACKING
// -------------------------------------------------------
function loadLiveEmployees() {
    const db = getDB();
    const today = new Date().toDateString();
    
    const checkedIn = db.attendance.filter(a =>
        a.tenantId === session.tenantId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    const list = document.getElementById('liveEmployeeList');
    if (!list) return;
    list.innerHTML = '';
    
    document.getElementById('liveCount').textContent = checkedIn.length + ' employees';
    
    if (checkedIn.length === 0) {
        list.innerHTML = '<div class="p-8 text-center text-slate-400 text-sm">No employees currently checked in</div>';
        return;
    }
    
    checkedIn.forEach(att => {
        const emp = db.employees.find(e => e.id === att.employeeId);
        if (!emp) return;
        
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        const duration = calculateDuration(att.checkInTime, Date.now());
        
        const row = document.createElement('div');
        row.className = 'p-4 hover:bg-surfaceAlt transition-colors cursor-pointer';
        row.onclick = () => viewMovementHistory(emp.id);
        row.innerHTML = `
            <div class="flex items-center gap-3 mb-2">
                <div class="w-10 h-10 rounded-full bg-success/10 text-success flex items-center justify-center text-xs font-bold relative">
                    ${initials}
                    <span class="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-success rounded-full border-2 border-white"></span>
                </div>
                <div class="flex-1 min-w-0">
                    <p class="text-sm font-semibold text-slate-800 truncate">${emp.name}</p>
                    <p class="text-xs text-slate-400">${emp.position}</p>
                </div>
            </div>
            <div class="flex items-center gap-2 ml-13">
                <i data-lucide="navigation" class="w-3 h-3 text-slate-400"></i>
                <span class="text-xs text-slate-500">${emp.lat.toFixed(4)}, ${emp.lng.toFixed(4)}</span>
                <span class="text-xs text-success font-medium ml-auto">${duration}</span>
            </div>
        `;
        list.appendChild(row);
    });
    
    lucide.createIcons();
}

function startLiveTracking() {
    if (liveTrackingInterval) clearInterval(liveTrackingInterval);
    
    loadLiveEmployees();
    drawLiveMarkers();
    
    // Simulate live updates every 3 seconds
    liveTrackingInterval = setInterval(() => {
        simulateEmployeeMovement();
        loadLiveEmployees();
        drawLiveMarkers();
    }, 3000);
}

function stopLiveTracking() {
    if (liveTrackingInterval) {
        clearInterval(liveTrackingInterval);
        liveTrackingInterval = null;
    }
}

function simulateEmployeeMovement() {
    const db = getDB();
    const today = new Date().toDateString();
    
    const activeAtt = db.attendance.filter(a =>
        a.tenantId === session.tenantId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    activeAtt.forEach(att => {
        const emp = db.employees.find(e => e.id === att.employeeId);
        if (emp) {
            // Simulate small movement
            emp.lat += (Math.random() - 0.5) * 0.001;
            emp.lng += (Math.random() - 0.5) * 0.001;
            
            db.locationHistory.push({
                employeeId: emp.id,
                tenantId: session.tenantId,
                lat: emp.lat,
                lng: emp.lng,
                timestamp: Date.now(),
            });
            // Keep only last 100 points
            db.locationHistory = db.locationHistory.slice(-500);
        }
    });
    
    saveDB(db);
}

function refreshLiveMap() {
    const icon = document.getElementById('mapRefreshIcon');
    icon.style.transform = 'rotate(360deg)';
    icon.style.transition = 'transform 0.5s ease';
    setTimeout(() => { icon.style.transform = ''; }, 500);
    
    if (maps.overview) maps.overview.invalidateSize();
    if (maps.live) {
        maps.live.invalidateSize();
        drawLiveMarkers();
    }
    loadLiveEmployees();
    loadRecentActivity();
    showToast('Data refreshed', 'success');
}

function viewMovementHistory(empId) {
    const db = getDB();
    const emp = db.employees.find(e => e.id === empId);
    if (!emp) return;
    
    const history = db.locationHistory
        .filter(h => h.employeeId === empId)
        .slice(-20) // Last 20 points
        .reverse();
    
    document.getElementById('selectedEmpName').textContent = ' - ' + emp.name;
    
    // Draw trail on live map
    if (maps.live) {
        // Remove existing polyline
        maps.live.eachLayer(layer => {
            if (layer instanceof L.Polyline) {
                maps.live.removeLayer(layer);
            }
        });
        
        const trailCoords = history.map(h => [h.lat, h.lng]).reverse();
        if (trailCoords.length > 1) {
            L.polyline(trailCoords, {
                color: '#4f46e5',
                weight: 3,
                opacity: 0.6,
                dashArray: '5 5',
            }).addTo(maps.live);
        }
        
        maps.live.setView([emp.lat, emp.lng], 15);
    }
    
    const timeline = document.getElementById('historyTimeline');
    timeline.innerHTML = '';
    
    history.forEach((point, idx) => {
        const time = new Date(point.timestamp).toLocaleTimeString();
        const isLatest = idx === 0;
        const item = document.createElement('div');
        item.className = 'flex items-start gap-3 mb-3';
        item.innerHTML = `
            <div class="w-2 h-2 ${isLatest ? 'bg-success' : 'bg-slate-300'} rounded-full mt-2 ${isLatest ? 'animate-pulse' : ''}"></div>
            <div class="flex-1">
                <p class="text-sm text-slate-700 ${isLatest ? 'font-semibold' : ''}">
                    ${isLatest ? 'Latest' : ''} ${time}
                </p>
                <p class="text-xs text-slate-400">${point.lat.toFixed(5)}, ${point.lng.toFixed(5)}</p>
            </div>
        `;
        timeline.appendChild(item);
    });
    
    document.getElementById('movementHistoryPanel').classList.remove('hidden');
    lucide.createIcons();
}

function closeHistoryPanel() {
    document.getElementById('movementHistoryPanel').classList.add('hidden');
    // Remove trail from map
    if (maps.live) {
        maps.live.eachLayer(layer => {
            if (layer instanceof L.Polyline) {
                maps.live.removeLayer(layer);
            }
        });
    }
}

// -------------------------------------------------------
// REPORTS
// -------------------------------------------------------
function loadReports() {
    const db = getDB();
    const dateStr = document.getElementById('reportDate').value;
    if (!dateStr) return;
    
    const reportDate = new Date(dateStr).toDateString();
    const employees = db.employees.filter(e => e.tenantId === session.tenantId);
    
    const dayAttendance = db.attendance.filter(a =>
        a.tenantId === session.tenantId &&
        new Date(a.checkInTime).toDateString() === reportDate
    );
    
    let present = 0, late = 0, absent = 0, totalHours = 0;
    
    const tbody = document.getElementById('reportTableBody');
    tbody.innerHTML = '';
    
    employees.forEach(emp => {
        const att = dayAttendance.find(a => a.employeeId === emp.id);
        const initials = emp.name.split(' ').map(n => n[0]).join('');
        
        let status = 'absent';
        let checkInTime = '--';
        let checkOutTime = '--';
        let hours = '--';
        let location = '--';
        
        if (att) {
            present++;
            checkInTime = new Date(att.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            
            // Late if after 09:15
            const ciDate = new Date(att.checkInTime);
            if (ciDate.getHours() > 9 || (ciDate.getHours() === 9 && ciDate.getMinutes() > 15)) {
                late++;
                status = 'late';
            } else {
                status = 'present';
            }
            
            if (att.checkOutTime) {
                checkOutTime = new Date(att.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                const diff = (new Date(att.checkOutTime) - new Date(att.checkInTime)) / 1000 / 3600;
                hours = diff.toFixed(1) + 'h';
                totalHours += diff;
            }
            
            location = att.checkInLocation ? `${att.checkInLocation}` : `${emp.lat.toFixed(4)}, ${emp.lng.toFixed(4)}`;
        } else {
            absent++;
        }
        
        const row = document.createElement('tr');
        row.className = 'hover:bg-surfaceAlt transition-colors';
        row.innerHTML = `
            <td class="px-6 py-4">
                <div class="flex items-center gap-3">
                    <div class="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold">${initials}</div>
                    <div>
                        <p class="text-sm font-semibold text-slate-800">${emp.name}</p>
                        <p class="text-xs text-slate-400">${emp.position}</p>
                    </div>
                </div>
            </td>
            <td class="px-6 py-4">
                <span class="px-2.5 py-1 text-xs font-medium rounded-lg ${
                    status === 'present' ? 'bg-success/10 text-success' :
                    status === 'late' ? 'bg-warning/10 text-warning' :
                    'bg-danger/10 text-danger'
                }">${status.charAt(0).toUpperCase() + status.slice(1)}</span>
            </td>
            <td class="px-6 py-4 text-sm text-slate-600">${checkInTime}</td>
            <td class="px-6 py-4 text-sm text-slate-600">${checkOutTime}</td>
            <td class="px-6 py-4 text-sm text-slate-600 hidden md:table-cell">${hours}</td>
            <td class="px-6 py-4 text-xs text-slate-500 hidden lg:table-cell">${location}</td>
        `;
        tbody.appendChild(row);
    });
    
    // Update summary
    document.getElementById('reportPresent').textContent = present;
    document.getElementById('reportLate').textContent = late;
    document.getElementById('reportAbsent').textContent = absent;
    document.getElementById('reportAvgHours').textContent = present > 0 ? (totalHours / present).toFixed(1) + 'h' : '0h';
    
    lucide.createIcons();
}

function exportCSV() {
    const dateStr = document.getElementById('reportDate').value;
    if (!dateStr) return;
    
    const db = getDB();
    const reportDate = new Date(dateStr).toDateString();
    const employees = db.employees.filter(e => e.tenantId === session.tenantId);
    const dayAttendance = db.attendance.filter(a =>
        a.tenantId === session.tenantId &&
        new Date(a.checkInTime).toDateString() === reportDate
    );
    
    let csv = 'Employee ID,Name,Position,Status,Check In,Check Out,Hours,Location\n';
    
    employees.forEach(emp => {
        const att = dayAttendance.find(a => a.employeeId === emp.id);
        const status = att ? 'Present' : 'Absent';
        const checkIn = att ? new Date(att.checkInTime).toLocaleTimeString() : '';
        const checkOut = att?.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString() : '';
        const hours = att?.checkOutTime ? ((new Date(att.checkOutTime) - new Date(att.checkInTime)) / 3600000).toFixed(2) : '';
        const location = att ? `${emp.lat},${emp.lng}` : '';
        
        csv += `${emp.id},${emp.name},${emp.position},${status},${checkIn},${checkOut},${hours},${location}\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `attendance_${dateStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
    showToast('CSV exported successfully', 'success');
}

// -------------------------------------------------------
// EMPLOYEE APP
// -------------------------------------------------------
function initEmployeeApp() {
    switchEmpTab('checkin');
    updateEmployeeStatus();
    loadEmployeeHistory();
    loadEmployeeTasks();
}

function switchEmpTab(tab) {
    document.getElementById('empTabCheckin').classList.add('hidden');
    document.getElementById('empTabHistory').classList.add('hidden');
    
    if (tab === 'checkin') {
        document.getElementById('empTabCheckin').classList.remove('hidden');
        document.getElementById('empNavCheckin').classList.add('bg-success', 'text-white');
        document.getElementById('empNavCheckin').classList.remove('text-slate-500');
        document.getElementById('empNavHistory').classList.remove('bg-success', 'text-white');
        document.getElementById('empNavHistory').classList.add('text-slate-500');
    } else {
        document.getElementById('empTabHistory').classList.remove('hidden');
        document.getElementById('empNavHistory').classList.add('bg-success', 'text-white');
        document.getElementById('empNavHistory').classList.remove('text-slate-500');
        document.getElementById('empNavCheckin').classList.remove('bg-success', 'text-white');
        document.getElementById('empNavCheckin').classList.add('text-slate-500');
    }
}

function updateEmployeeStatus() {
    const db = getDB();
    const today = new Date().toDateString();
    const att = db.attendance.find(a =>
        a.employeeId === session.userId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    if (att) {
        document.getElementById('empStatusCheckedOut').classList.add('hidden');
        document.getElementById('empStatusCheckedIn').classList.remove('hidden');
        document.getElementById('empCheckInTime').textContent = new Date(att.checkInTime).toLocaleTimeString();
        
        startDutyTimer(att.checkInTime);
        getEmployeeLocation();
    } else {
        document.getElementById('empStatusCheckedOut').classList.remove('hidden');
        document.getElementById('empStatusCheckedIn').classList.add('hidden');
        
        if (dutyTimerInterval) {
            clearInterval(dutyTimerInterval);
            dutyTimerInterval = null;
        }
    }
}

function startDutyTimer(startTime) {
    if (dutyTimerInterval) clearInterval(dutyTimerInterval);
    
    const update = () => {
        const duration = calculateDuration(startTime, Date.now());
        document.getElementById('dutyTimer').textContent = duration;
    };
    update();
    dutyTimerInterval = setInterval(update, 1000);
}

function handleCheckIn() {
    const db = getDB();
    const today = new Date().toDateString();
    
    // Check if already checked in
    const existing = db.attendance.find(a =>
        a.employeeId === session.userId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    if (existing) {
        showToast('Already checked in', 'error');
        return;
    }
    
    // Get location (simulate)
    const emp = db.employees.find(e => e.id === session.userId);
    if (!emp) return;
    
    db.attendance.push({
        id: 'ATT' + Date.now(),
        employeeId: session.userId,
        tenantId: session.tenantId,
        checkInTime: new Date().toISOString(),
        checkOutTime: null,
        checkInLocation: emp.lat.toFixed(4) + ', ' + emp.lng.toFixed(4),
    });
    
    saveDB(db);
    updateEmployeeStatus();
    showToast('Checked in successfully!', 'success');
}

function handleCheckOut() {
    const db = getDB();
    const today = new Date().toDateString();
    
    const att = db.attendance.find(a =>
        a.employeeId === session.userId &&
        new Date(a.checkInTime).toDateString() === today &&
        !a.checkOutTime
    );
    
    if (!att) {
        showToast('Not checked in', 'error');
        return;
    }
    
    att.checkOutTime = new Date().toISOString();
    const emp = db.employees.find(e => e.id === session.userId);
    if (emp) {
        att.checkOutLocation = emp.lat.toFixed(4) + ', ' + emp.lng.toFixed(4);
    }
    
    saveDB(db);
    
    if (dutyTimerInterval) {
        clearInterval(dutyTimerInterval);
        dutyTimerInterval = null;
    }
    
    updateEmployeeStatus();
    loadEmployeeHistory();
    showToast('Checked out successfully!', 'success');
}

function getEmployeeLocation() {
    const db = getDB();
    const emp = db.employees.find(e => e.id === session.userId);
    
    if (!emp) return;
    
    // Try browser geolocation
    if ('geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
            (position) => {
                emp.lat = position.coords.latitude;
                emp.lng = position.coords.longitude;
                currentEmployeeLocation = position.coords;
                db.locationHistory.push({
                    employeeId: emp.id,
                    tenantId: session.tenantId,
                    lat: emp.lat,
                    lng: emp.lng,
                    timestamp: Date.now(),
                });
                saveDB(db);
                updateEmpLocationDisplay(emp);
                initMiniMap(emp);
            },
            () => {
                // Fallback to stored location
                updateEmpLocationDisplay(emp);
                initMiniMap(emp);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    } else {
        updateEmpLocationDisplay(emp);
        initMiniMap(emp);
    }
    
    // Simulate movement tracking
    if (!window.empTrackingInterval) {
        window.empTrackingInterval = setInterval(() => {
            const dbLatest = getDB();
            const empLatest = dbLatest.employees.find(e => e.id === session.userId);
            const today = new Date().toDateString();
            const att = dbLatest.attendance.find(a =>
                a.employeeId === session.userId &&
                new Date(a.checkInTime).toDateString() === today &&
                !a.checkOutTime
            );
            
            if (att && empLatest) {
                // Small movement simulation
                empLatest.lat += (Math.random() - 0.5) * 0.0008;
                empLatest.lng += (Math.random() - 0.5) * 0.0008;
                
                dbLatest.locationHistory.push({
                    employeeId: empLatest.id,
                    tenantId: session.tenantId,
                    lat: empLatest.lat,
                    lng: empLatest.lng,
                    timestamp: Date.now(),
                });
                
                saveDB(dbLatest);
                updateEmpLocationDisplay(empLatest);
                
                if (maps.mini) {
                    maps.mini.setView([empLatest.lat, empLatest.lng], 16);
                    if (window.miniMarker) {
                        window.miniMarker.setLatLng([empLatest.lat, empLatest.lng]);
                    }
                }
            }
        }, 5000);
    }
}

function updateEmpLocationDisplay(emp) {
    document.getElementById('empCurrentLocation').textContent = 
        `Lat: ${emp.lat.toFixed(4)}, Lng: ${emp.lng.toFixed(4)}`;
}

function initMiniMap(emp) {
    if (maps.mini) {
        maps.mini.remove();
    }
    
    maps.mini = L.map('empMiniMap').setView([emp.lat, emp.lng], 16);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap',
    }).addTo(maps.mini);
    
    const markerIcon = L.divIcon({
        className: '',
        html: `<div class="custom-marker marker-online" style="width:32px;height:32px;font-size:12px">ME</div>`,
        iconSize: [32, 32],
        iconAnchor: [16, 16],
    });
    
    window.miniMarker = L.marker([emp.lat, emp.lng], { icon: markerIcon }).addTo(maps.mini);
}

function loadEmployeeTasks() {
    const db = getDB();
    const tasks = db.tasks.filter(t => t.employeeId === session.userId);
    
    const list = document.getElementById('taskList');
    list.innerHTML = '';
    
    if (tasks.length === 0) {
        list.innerHTML = '<div class="p-6 text-center text-slate-400 text-sm">No tasks assigned for today</div>';
        return;
    }
    
    tasks.forEach((task, idx) => {
        const row = document.createElement('div');
        row.className = 'p-4 flex items-center gap-3 hover:bg-surfaceAlt transition-colors';
        row.innerHTML = `
            <div class="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                <i data-lucide="${task.status === 'done' ? 'check' : 'circle'}" class="w-5 h-5 ${task.status === 'done' ? 'text-success' : 'text-slate-400'}"></i>
            </div>
            <div class="flex-1">
                <p class="text-sm font-semibold text-slate-800 ${task.status === 'done' ? 'line-through text-slate-400' : ''}">${task.title}</p>
                <p class="text-xs text-slate-400">${task.description}</p>
            </div>
            <button onclick="toggleTaskStatus(${idx})" class="px-3 py-1.5 text-xs font-medium ${task.status === 'done' ? 'bg-slate-100 text-slate-500' : 'bg-success/10 text-success'} rounded-lg hover:opacity-80 transition-opacity">
                ${task.status === 'done' ? 'Undo' : 'Done'}
            </button>
        `;
        list.appendChild(row);
    });
    
    lucide.createIcons();
}

function toggleTaskStatus(idx) {
    const db = getDB();
    const tasks = db.tasks.filter(t => t.employeeId === session.userId);
    if (tasks[idx]) {
        tasks[idx].status = tasks[idx].status === 'done' ? 'pending' : 'done';
        saveDB(db);
        loadEmployeeTasks();
    }
}

function loadEmployeeHistory() {
    const db = getDB();
    const myHistory = db.attendance
        .filter(a => a.employeeId === session.userId)
        .sort((a, b) => new Date(b.checkInTime) - new Date(a.checkInTime));
    
    const list = document.getElementById('empHistoryList');
    list.innerHTML = '';
    
    if (myHistory.length === 0) {
        list.innerHTML = '<div class="bg-white rounded-2xl p-8 text-center text-slate-400 text-sm shadow-sm border border-slate-100">No attendance history yet</div>';
    } else {
        myHistory.forEach(att => {
            const date = new Date(att.checkInTime).toLocaleDateString();
            const checkIn = new Date(att.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            const checkOut = att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '---';
            
            let duration = '---';
            let isLate = false;
            
            if (att.checkOutTime) {
                duration = calculateDuration(att.checkInTime, att.checkOutTime);
            } else if (new Date(att.checkInTime).toDateString() === new Date().toDateString()) {
                duration = calculateDuration(att.checkInTime, Date.now()) + ' (ongoing)';
            }
            
            const checkHour = new Date(att.checkInTime).getHours();
            const checkMin = new Date(att.checkInTime).getMinutes();
            isLate = checkHour > 9 || (checkHour === 9 && checkMin > 15);
            
            const card = document.createElement('div');
            card.className = 'bg-white rounded-2xl p-4 shadow-sm border border-slate-100 flex items-center justify-between';
            card.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center ${att.checkOutTime ? 'bg-slate-100' : 'bg-success/10'}">
                        <i data-lucide="${att.checkOutTime ? 'moon' : 'sun'}" class="w-6 h-6 ${att.checkOutTime ? 'text-slate-400' : 'text-success'}"></i>
                    </div>
                    <div>
                        <p class="font-semibold text-slate-800">${date}</p>
                        <p class="text-sm text-slate-400">In: ${checkIn} → Out: ${checkOut}</p>
                    </div>
                </div>
                <div class="text-right">
                    <p class="text-sm font-bold text-slate-800 tabular-nums">${duration}</p>
                    ${isLate ? '<span class="text-xs text-warning font-medium">Late</span>' : '<span class="text-xs text-success font-medium">On Time</span>'}
                </div>
            `;
            list.appendChild(card);
        });
    }
    
    // Summary
    const completedDays = myHistory.filter(a => a.checkOutTime);
    let totalHours = 0;
    completedDays.forEach(a => {
        totalHours += (new Date(a.checkOutTime) - new Date(a.checkInTime)) / 3600000;
    });
    
    document.getElementById('myTotalDays').textContent = myHistory.filter(a => a.checkOutTime).length;
    document.getElementById('myTotalHours').textContent = totalHours.toFixed(0) + 'h';
    
    const checkIns = myHistory.map(a => new Date(a.checkInTime));
    if (checkIns.length > 0) {
        const avgMinutes = checkIns.reduce((sum, d) => sum + d.getHours() * 60 + d.getMinutes(), 0) / checkIns.length;
        const avgH = Math.floor(avgMinutes / 60);
        const avgM = Math.round(avgMinutes % 60);
        document.getElementById('myAvgCheckIn').textContent = `${String(avgH).padStart(2, '0')}:${String(avgM).padStart(2, '0')}`;
    }
    
    lucide.createIcons();
}

// -------------------------------------------------------
// UTILITIES
// -------------------------------------------------------
function calculateDuration(start, end) {
    const diff = Math.floor((end - new Date(start)) / 1000);
    const h = Math.floor(diff / 3600);
    const m = Math.floor((diff % 3600) / 60);
    const s = diff % 60;
    return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

let toastTimeout = null;
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const icon = document.getElementById('toastIcon');
    const msg = document.getElementById('toastMsg');
    
    msg.textContent = message;
    
    if (type === 'error') {
        icon.setAttribute('data-lucide', 'alert-circle');
        icon.classList.remove('text-success');
        icon.classList.add('text-danger');
        toast.classList.remove('bg-slate-800');
        toast.classList.add('bg-red-600');
    } else {
        icon.setAttribute('data-lucide', 'check-circle');
        icon.classList.remove('text-danger');
        icon.classList.add('text-success');
        toast.classList.remove('bg-red-600');
        toast.classList.add('bg-slate-800');
    }
    
    lucide.createIcons();
    
    toast.classList.remove('hidden');
    toast.classList.add('show');
    
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
        toast.classList.add('hidden');
        toast.classList.remove('show');
    }, 3000);
}

// -------------------------------------------------------
// CLEANUP on page unload
// -------------------------------------------------------
window.addEventListener('beforeunload', () => {
    if (liveTrackingInterval) clearInterval(liveTrackingInterval);
    if (dutyTimerInterval) clearInterval(dutyTimerInterval);
    if (window.empTrackingInterval) clearInterval(window.empTrackingInterval);
});