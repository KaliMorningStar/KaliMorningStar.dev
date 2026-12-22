/**
 * Kali MorningStar Dashboard - Cloudflare DB Version
 * Stores all data in Cloudflare Workers/KV/D1 Database
 */

// Configuration - Update these with your Cloudflare Worker URL
const CLOUDFLARE_API_URL = '/api/bookings'; // Your Cloudflare Worker endpoint
const API_KEY = 'YOUR_API_KEY_HERE'; // Set this in your Cloudflare Worker

// Global variables
let calendar = null;
let bookings = [];
let lastSyncTime = null;

// DOM Elements
const elements = {
    totalBookings: document.getElementById('totalBookings'),
    confirmedBookings: document.getElementById('confirmedBookings'),
    pendingBookings: document.getElementById('pendingBookings'),
    totalRevenue: document.getElementById('totalRevenue'),
    bookingList: document.getElementById('bookingList'),
    calendarEl: document.getElementById('calendar'),
    cloudflareStatus: document.getElementById('cloudflareStatus'),
    apiStatusEl: document.getElementById('apiStatus'),
    syncStatusEl: document.getElementById('syncStatus'),
    lastApiCallEl: document.getElementById('lastApiCall'),
    lastRefreshEl: document.getElementById('lastRefresh'),
    lastBackupEl: document.getElementById('lastBackup'),
    apiEndpointEl: document.getElementById('apiEndpoint'),
    statsDateEl: document.getElementById('statsDate')
};

// Initialize the dashboard
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Dashboard initializing...');
    
    // Check URL for success message
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('payment') === 'success') {
        showSuccessMessage();
    }
    
    // Initialize event listeners
    initEventListeners();
    
    // Initialize FullCalendar
    initCalendar();
    
    // Check API connection
    await checkApiConnection();
    
    // Load bookings from Cloudflare DB
    await loadBookings();
    
    // Update dashboard stats
    updateStats();
    
    // Set up auto-refresh every 30 seconds
    setInterval(async () => {
        await loadBookings();
        updateLastRefreshTime();
    }, 30000);
});

/**
 * Initialize event listeners
 */
function initEventListeners() {
    // Refresh buttons
    document.getElementById('refreshBookings').addEventListener('click', () => loadBookings());
    document.getElementById('refreshCalendar').addEventListener('click', () => refreshCalendar());
    document.getElementById('syncDataBtn').addEventListener('click', () => forceSync());
    
    // Export buttons
    document.getElementById('exportDataBtn').addEventListener('click', () => showExportModal());
    document.getElementById('exportCSVBtn').addEventListener('click', () => exportToCSV());
    document.getElementById('exportJSONBtn').addEventListener('click', () => exportToJSON());
    document.getElementById('printScheduleBtn').addEventListener('click', () => printSchedule());
    document.getElementById('backupDataBtn').addEventListener('click', () => backupToCloudflare());
    
    // Clear data button
    document.getElementById('clearDataBtn').addEventListener('click', () => showClearModal());
    
    // Calendar navigation
    document.getElementById('prevMonth').addEventListener('click', () => calendar.prev());
    document.getElementById('nextMonth').addEventListener('click', () => calendar.next());
    document.getElementById('todayBtn').addEventListener('click', () => calendar.today());
    
    // View all bookings
    document.getElementById('viewAllBookings').addEventListener('click', () => showAllBookings());
    
    // Modal close buttons
    document.getElementById('closeExportModal').addEventListener('click', () => hideExportModal());
    document.getElementById('closeClearModal').addEventListener('click', () => hideClearModal());
    document.getElementById('cancelClear').addEventListener('click', () => hideClearModal());
    
    // Confirm clear data
    document.getElementById('confirmClear').addEventListener('click', () => clearAllData());
    
    // Export form submit
    document.getElementById('exportForm').addEventListener('submit', (e) => {
        e.preventDefault();
        handleExport();
    });
    
    // Date range toggle
    document.getElementById('exportDateRange').addEventListener('change', (e) => {
        const customRange = document.getElementById('customDateRange');
        customRange.style.display = e.target.value === 'custom' ? 'block' : 'none';
    });
}

/**
 * Initialize FullCalendar
 */
function initCalendar() {
    calendar = new FullCalendar.Calendar(elements.calendarEl, {
        initialView: 'dayGridMonth',
        headerToolbar: {
            left: 'prev,next today',
            center: 'title',
            right: 'dayGridMonth,timeGridWeek,timeGridDay'
        },
        themeSystem: 'bootstrap5',
        events: [], // Will be populated with bookings
        eventColor: '#32CD32',
        eventTextColor: '#000',
        eventDisplay: 'block',
        dayMaxEvents: true,
        slotMinTime: '08:00:00',
        slotMaxTime: '18:00:00',
        businessHours: {
            daysOfWeek: [1, 2, 3, 4, 5], // Monday - Friday
            startTime: '09:00',
            endTime: '17:00'
        },
        eventClick: function(info) {
            showBookingDetails(info.event.id);
        },
        eventDidMount: function(info) {
            // Color coding based on status
            const status = info.event.extendedProps.status || 'confirmed';
            if (status === 'pending') {
                info.el.style.backgroundColor = '#ffc107';
                info.el.style.borderColor = '#ffc107';
                info.el.style.color = '#000';
            } else if (status === 'completed') {
                info.el.style.backgroundColor = '#2196f3';
                info.el.style.borderColor = '#2196f3';
                info.el.style.color = '#fff';
            } else if (status === 'cancelled') {
                info.el.style.backgroundColor = '#ff4444';
                info.el.style.borderColor = '#ff4444';
                info.el.style.color = '#fff';
                info.el.style.opacity = '0.6';
                info.el.style.textDecoration = 'line-through';
            }
            
            // Add tooltip
            info.el.title = `${info.event.title}\n${info.event.extendedProps.service || ''}\n${info.event.extendedProps.customer || ''}`;
        }
    });
    
    calendar.render();
}

/**
 * Check Cloudflare API connection
 */
async function checkApiConnection() {
    try {
        elements.apiStatusEl.textContent = 'Checking...';
        
        // Try to fetch from Cloudflare Worker
        const response = await fetch(`${CLOUDFLARE_API_URL}/health`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': API_KEY
            }
        });
        
        if (response.ok) {
            elements.apiStatusEl.textContent = 'Connected ✓';
            elements.apiStatusEl.style.color = '#32CD32';
            
            elements.cloudflareStatus.className = 'connection-status status-online';
            
            // Update endpoint display
            elements.apiEndpointEl.textContent = CLOUDFLARE_API_URL || '/api/bookings';
            
            updateLastApiCall();
            
        } else {
            throw new Error(`API returned ${response.status}`);
        }
        
    } catch (error) {
        console.error('Cloudflare API connection failed:', error);
        
        elements.apiStatusEl.textContent = 'Offline (Using Local Storage)';
        elements.apiStatusEl.style.color = '#ff4444';
        
        elements.cloudflareStatus.className = 'connection-status status-offline';
        elements.cloudflareStatus.innerHTML = '<i class="fas fa-cloud-slash"></i> Cloudflare Offline';
        
        // Show warning message
        showToast('Cloudflare DB offline - using local storage', 'warning');
        
        // Fallback to localStorage
        await loadFromLocalStorage();
    }
}

/**
 * Load bookings from Cloudflare DB
 */
async function loadBookings() {
    try {
        showLoadingState();
        
        let data = [];
        
        if (CLOUDFLARE_API_URL && API_KEY !== 'YOUR_API_KEY_HERE') {
            // Try to fetch from Cloudflare
            const response = await fetch(`${CLOUDFLARE_API_URL}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': API_KEY
                }
            });
            
            if (response.ok) {
                const result = await response.json();
                data = result.bookings || result.data || [];
                
                // Store in localStorage as backup
                localStorage.setItem('bookings_backup', JSON.stringify(data));
                
                elements.syncStatusEl.textContent = 'Synced';
                elements.syncStatusEl.style.color = '#32CD32';
                
                updateLastApiCall();
                
            } else {
                throw new Error(`API returned ${response.status}`);
            }
            
        } else {
            // Use localStorage fallback
            const stored = localStorage.getItem('bookings_backup');
            data = stored ? JSON.parse(stored) : [];
            
            elements.syncStatusEl.textContent = 'Local Only';
            elements.syncStatusEl.style.color = '#ffc107';
            
            showToast('Using local storage - set up Cloudflare API for cloud sync', 'warning');
        }
        
        bookings = data.sort((a, b) => new Date(b.createdAt || b.date) - new Date(a.createdAt || a.date));
        
        renderBookings();
        updateCalendarEvents();
        
    } catch (error) {
        console.error('Failed to load bookings:', error);
        
        // Fallback to any locally stored bookings
        const stored = localStorage.getItem('bookings');
        if (stored) {
            bookings = JSON.parse(stored);
            renderBookings();
            updateCalendarEvents();
            
            showToast('Loaded from local backup', 'info');
        } else {
            showEmptyState();
        }
        
        elements.syncStatusEl.textContent = 'Offline';
        elements.syncStatusEl.style.color = '#ff4444';
    }
}

/**
 * Save booking to Cloudflare DB
 */
async function saveBooking(bookingData) {
    try {
        const response = await fetch(`${CLOUDFLARE_API_URL}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': API_KEY
            },
            body: JSON.stringify(bookingData)
        });
        
        if (response.ok) {
            const result = await response.json();
            
            // Also store locally as backup
            storeBookingLocally(result);
            
            // Refresh the list
            await loadBookings();
            
            showToast('Booking saved to Cloudflare DB', 'success');
            
            return result;
            
        } else {
            throw new Error(`Save failed with status ${response.status}`);
        }
        
    } catch (error) {
        console.error('Failed to save to Cloudflare:', error);
        
        // Fallback to local storage
        bookingData.id = `local_${Date.now()}`;
        bookingData.createdAt = new Date().toISOString();
        
        storeBookingLocally(bookingData);
        
        showToast('Saved locally (Cloudflare offline)', 'warning');
        
        return bookingData;
    }
}

/**
 * Store booking in localStorage as backup
 */
function storeBookingLocally(booking) {
    const stored = localStorage.getItem('bookings');
    const bookings = stored ? JSON.parse(stored) : [];
    
    // Remove if exists (update scenario)
    const index = bookings.findIndex(b => b.id === booking.id);
    if (index > -1) {
        bookings[index] = booking;
    } else {
        bookings.push(booking);
    }
    
    localStorage.setItem('bookings', JSON.stringify(bookings));
    
    // Also update backup copy
    localStorage.setItem('bookings_backup', JSON.stringify(bookings));
}

/**
 * Load from localStorage as fallback
 */
async function loadFromLocalStorage() {
    const stored = localStorage.getItem('bookings');
    if (stored) {
        bookings = JSON.parse(stored);
        renderBookings();
        updateCalendarEvents();
        updateStats();
        
        showToast('Loaded from local storage', 'info');
    } else {
        showEmptyState();
    }
}

/**
 * Force sync with Cloudflare DB
 */
async function forceSync() {
    try {
        showLoadingState('Syncing with Cloudflare...');
        
        // Get local bookings
        const localBookings = JSON.parse(localStorage.getItem('bookings') || '[]');
        
        if (localBookings.length > 0 && CLOUDFLARE_API_URL && API_KEY !== 'YOUR_API_KEY_HERE') {
            
            // Sync each booking to Cloudflare
            let syncedCount = 0;
            
            for (const booking of localBookings) {
                // Skip if already has a non-local ID
                if (!booking.id || !booking.id.startsWith('local_')) continue;
                
                try {
                    await fetch(`${CLOUDFLARE_API_URL}`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-API-Key': API_KEY
                        },
                        body: JSON.stringify(booking)
                    });
                    
                    syncedCount++;
                    
                } catch (error) {
                    console.warn(`Failed to sync booking ${booking.id}:`, error);
                }
            }
            
            showToast(`Synced ${syncedCount} bookings to Cloudflare`, 'success');
            
        } else if (!CLOUDFLARE_API_URL || API_KEY === 'YOUR_API_KEY_HERE') {
            showToast('Please configure Cloudflare API URL and Key', 'warning');
            
        } else {
            showToast('No local bookings to sync', 'info');
        }
        
        // Reload from Cloudflare
        await loadBookings();
        
    } catch (error) {
        console.error('Sync failed:', error);
        showToast('Sync failed', 'error');
    }
}

/**
 * Render bookings list
 */
function renderBookings() {
    if (!bookings || bookings.length === 0) {
        showEmptyState();
        return;
    }
    
    // Show only recent bookings (last 10)
    const recentBookings = bookings.slice(0, 10);
    
    let html = '';
    
    recentBookings.forEach(booking => {
        const date = new Date(booking.date || booking.createdAt);
        const formattedDate = date.toLocaleDateString('en-US', { 
            weekday: 'short', 
            month: 'short', 
            day: 'numeric',
            year: 'numeric'
        });
        
        const statusClass = `status-${booking.status || 'confirmed'}`;
        
        html += `
        <div class="booking-item" data-booking-id="${booking.id}">
            <div class="booking-header">
                <span class="booking-service">${booking.service || 'Professional Painting'}</span>
                <span class="booking-status ${statusClass}">${booking.status || 'confirmed'}</span>
            </div>
            
            <div class="booking-date">
                ${formattedDate} • ${booking.customerName || 'Customer'}
                ${booking.id && booking.id.startsWith('local_') ? 
                  '<span style="color:#ffc107; margin-left:10px;"><i class="fas fa-laptop-house"></i> Local</span>' : 
                  '<span style="color:#32CD32; margin-left:10px;"><i class="fas fa-cloud"></i> Cloud</span>'}
            </div>
            
            <div class="booking-details">
                <div class="booking-detail">
                    <strong>Deposit:</strong> $${booking.depositAmount || booking.amount || '350.00'}
                </div>
                <div class="booking-detail">
                    <strong>Email:</strong> ${booking.customerEmail || booking.email || 'N/A'}
                </div>
                ${booking.phone ? `
                <div class="booking-detail">
                    <strong>Phone:</strong> ${booking.phone}
                </div>` : ''}
                ${booking.address ? `
                <div class="booking-detail">
                    <strong>Location:</strong> ${booking.address.substring(0, 30)}...
                </div>` : ''}
            </div>
            
            ${booking.notes ? `
            <div style="margin-top:10px; padding-top:10px; border-top:1px solid #333;">
                <strong>Notes:</strong> ${booking.notes.substring(0, 100)}...
            </div>` : ''}
                        <div style="margin-top:15px; display:flex; gap:10px; justify-content:flex-end;">
                <button class="dashboard-btn" style="padding:5px 10px; font-size:0.8rem;" onclick="viewBooking('${booking.id}')">
                    <i class="fas fa-eye"></i> View
                </button>
                <button class="dashboard-btn btn-secondary" style="padding:5px 10px; font-size:0.8rem;" onclick="editBooking('${booking.id}')">
                    <i class="fas fa-edit"></i> Edit
                </button>
                <button class="dashboard-btn btn-danger" style="padding:5px 10px; font-size:0.8rem;" onclick="deleteBooking('${booking.id}')">
                    <i class="fas fa-trash"></i> Delete
                </button>
            </div>
        </div>
        `;
    });
    
    elements.bookingList.innerHTML = html;
    
    // Update last refresh time
    updateLastRefreshTime();
}

/**
 * Show empty state
 */
function showEmptyState(message = 'No bookings found') {
    elements.bookingList.innerHTML = `
        <div class="empty-state">
            <i class="fas fa-calendar-times"></i>
            <h3>${message}</h3>
            <p>Create your first booking from the Services page</p>
            <button class="dashboard-btn" onclick="window.location.href='services.html'" style="margin-top:15px;">
                <i class="fas fa-plus"></i> Create Booking
            </button>
        </div>
    `;
}

/**
 * Show loading state
 */
function showLoadingState(message = 'Loading bookings...') {
    elements.bookingList.innerHTML = `
        <div class="loading-spinner">
            <i class="fas fa-spinner fa-spin"></i>
            <p>${message}</p>
        </div>
    `;
}

/**
 * Update calendar events
 */
function updateCalendarEvents() {
    if (!calendar) return;
    
    const events = bookings.map(booking => {
        const date = new Date(booking.date || booking.createdAt);
        
        // Determine event color based on status
        let color = '#32CD32'; // Default green for confirmed
        if (booking.status === 'pending') color = '#ffc107';
        if (booking.status === 'completed') color = '#2196f3';
        if (booking.status === 'cancelled') color = '#ff4444';
        
        return {
            id: booking.id || `booking_${Date.now()}`,
            title: `${booking.service || 'Booking'} - ${booking.customerName || 'Customer'}`,
            start: date.toISOString().split('T')[0],
            allDay: true,
            backgroundColor: color,
            borderColor: color,
            extendedProps: {
                service: booking.service,
                customer: booking.customerName,
                email: booking.customerEmail,
                amount: booking.depositAmount,
                status: booking.status || 'confirmed'
            }
        };
    });
    
    calendar.removeAllEvents();
    calendar.addEventSource(events);
    
    // Refresh calendar display
    calendar.refetchEvents();
}

/**
 * Update dashboard statistics
 */
function updateStats() {
    if (!bookings || bookings.length === 0) {
        elements.totalBookings.textContent = '0';
        elements.confirmedBookings.textContent = '0';
        elements.pendingBookings.textContent = '0';
        elements.totalRevenue.textContent = '$0';
        return;
    }
    
    // Count bookings by status
    const total = bookings.length;
    const confirmed = bookings.filter(b => b.status === 'confirmed').length;
    const pending = bookings.filter(b => b.status === 'pending').length;
    
    // Calculate total revenue
    const revenue = bookings.reduce((sum, booking) => {
        const amount = parseFloat(booking.depositAmount || booking.amount || 0);
        return sum + (isNaN(amount) ? 0 : amount);
    }, 0);
    
    elements.totalBookings.textContent = total;
    elements.confirmedBookings.textContent = confirmed;
    elements.pendingBookings.textContent = pending;
    elements.totalRevenue.textContent = `$${revenue.toFixed(2)}`;
    
    // Update stats date
    const now = new Date();
    elements.statsDateEl.textContent = now.toLocaleDateString('en-US', { 
        month: 'short', 
        day: 'numeric',
        year: 'numeric'
    });
}

/**
 * Refresh calendar
 */
function refreshCalendar() {
    if (calendar) {
        calendar.refetchEvents();
        showToast('Calendar refreshed', 'success');
    }
}

/**
 * Show export modal
 */
function showExportModal() {
    document.getElementById('exportModal').style.display = 'flex';
}

/**
 * Hide export modal
 */
function hideExportModal() {
    document.getElementById('exportModal').style.display = 'none';
}

/**
 * Show clear modal
 */
function showClearModal() {
    document.getElementById('clearModal').style.display = 'flex';
}

/**
 * Hide clear modal
 */
function hideClearModal() {
    document.getElementById('clearModal').style.display = 'none';
}

/**
 * Export to CSV
 */
function exportToCSV() {
    if (bookings.length === 0) {
        showToast('No bookings to export', 'warning');
        return;
    }
    
    // Create CSV content
    const headers = ['Service', 'Customer', 'Email', 'Phone', 'Date', 'Amount', 'Status', 'Created'];
    
    const csvRows = [
        headers.join(','),
        ...bookings.map(booking => [
            `"${booking.service || ''}"`,
            `"${booking.customerName || ''}"`,
            `"${booking.customerEmail || ''}"`,
            `"${booking.phone || ''}"`,
            `"${new Date(booking.date || booking.createdAt).toLocaleDateString()}"`,
            `"${booking.depositAmount || booking.amount || ''}"`,
            `"${booking.status || ''}"`,
            `"${new Date(booking.createdAt).toLocaleString()}"`
        ].join(','))
    ];
    
    const csvContent = csvRows.join('\n');
    
    // Create download link
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kali-bookings-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('CSV exported successfully', 'success');
    hideExportModal();
}

/**
 * Export to JSON
 */
function exportToJSON() {
    if (bookings.length === 0) {
        showToast('No bookings to export', 'warning');
        return;
    }
    
    const dataStr = JSON.stringify(bookings, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kali-bookings-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showToast('JSON exported successfully', 'success');
}

/**
 * Print schedule
 */
function printSchedule() {
    window.print();
}

/**
 * Backup to Cloudflare
 */
async function backupToCloudflare() {
    try {
        if (bookings.length === 0) {
            showToast('No bookings to backup', 'warning');
            return;
        }
        
        // Create backup data
        const backupData = {
            type: 'backup',
            timestamp: new Date().toISOString(),
            count: bookings.length,
            bookings: bookings
        };
        
        // Save to Cloudflare
        const response = await fetch(`${CLOUDFLARE_API_URL}/backup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': API_KEY
            },
            body: JSON.stringify(backupData)
        });
        
        if (response.ok) {
            const result = await response.json();
            
            // Update last backup time
            const now = new Date();
            elements.lastBackupEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            
            showToast(`Backup completed: ${result.message}`, 'success');
            
        } else {
            throw new Error('Backup failed');
        }
        
    } catch (error) {
        console.error('Backup failed:', error);
        
        // Fallback to local download
        exportToJSON();
        
        showToast('Cloudflare backup failed - downloaded locally', 'warning');
    }
}

/**
 * Handle export form submission
 */
function handleExport() {
    const format = document.getElementById('exportFormat').value;
    
    if (format === 'csv') {
        exportToCSV();
    } else if (format === 'json') {
        exportToJSON();
    } else if (format === 'pdf') {
        showToast('PDF export coming soon', 'info');
        // In a real implementation, you would generate PDF here
    }
}

/**
 * Clear all data
 */
async function clearAllData() {
    try {
        if (CLOUDFLARE_API_URL && API_KEY !== 'YOUR_API_KEY_HERE') {
            // Delete from Cloudflare
            const response = await fetch(`${CLOUDFLARE_API_URL}/clear`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    'X-API-Key': API_KEY
                }
            });
            
            if (!response.ok) {
                throw new Error('Cloudflare delete failed');
            }
        }
        
        // Clear local storage
        localStorage.removeItem('bookings');
        localStorage.removeItem('bookings_backup');
        
        // Clear current data
        bookings = [];
        
        // Update UI
        renderBookings();
        updateCalendarEvents();
        updateStats();
        
        hideClearModal();
        
        showToast('All data cleared successfully', 'success');
        
    } catch (error) {
        console.error('Clear failed:', error);
        
        // Still clear local data even if Cloudflare fails
        localStorage.removeItem('bookings');
        localStorage.removeItem('bookings_backup');
        bookings = [];
        
        renderBookings();
        updateCalendarEvents();
        updateStats();
        
        hideClearModal();
        
        showToast('Local data cleared (Cloudflare may still have data)', 'warning');
    }
}

/**
 * Show all bookings
 */
function showAllBookings() {
    // In a real implementation, you might show a paginated list or modal
    showToast('Showing all bookings', 'info');
    
    // For now, just refresh with all bookings
    renderBookings();
}

/**
 * Show success message
 */
function showSuccessMessage() {
    const successMessage = document.getElementById('successMessage');
    successMessage.style.display = 'block';
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
        successMessage.style.display = 'none';
    }, 5000);
}

/**
 * Update last API call time
 */
function updateLastApiCall() {
    const now = new Date();
    elements.lastApiCallEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Update last refresh time
 */
function updateLastRefreshTime() {
    const now = new Date();
    elements.lastRefreshEl.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/**
 * Show toast notification
 */
function showToast(message, type = 'info') {
    // Remove existing toast
    const existingToast = document.querySelector('.toast-notification');
    if (existingToast) {
        existingToast.remove();
    }
    
    // Create toast
    const toast = document.createElement('div');
    toast.className = `toast-notification ${type}`;
    toast.innerHTML = `
        <div style="display:flex; align-items:center; gap:10px;">
            <i class="fas fa-${type === 'success' ? 'check-circle' : type === 'warning' ? 'exclamation-triangle' : type === 'error' ? 'times-circle' : 'info-circle'}"></i>
            <span>${message}</span>
        </div>
    `;
    
    // Style the toast
    toast.style.position = 'fixed';
    toast.style.top = '20px';
    toast.style.right = '20px';
    toast.style.background = type === 'success' ? '#32CD32' : 
                             type === 'warning' ? '#ffc107' : 
                             type === 'error' ? '#ff4444' : '#333';
    toast.style.color = type === 'success' ? 'black' : 'white';
    toast.style.padding = '15px 20px';
    toast.style.borderRadius = '5px';
    toast.style.zIndex = '9999';
    toast.style.boxShadow = '0 4px 12px rgba(0,0,0,0.3)';
    toast.style.minWidth = '300px';
    toast.style.maxWidth = '400px';
    
    document.body.appendChild(toast);
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
        toast.remove();
    }, 3000);
}

/**
 * View booking details (would open a modal in full implementation)
 */
function viewBooking(id) {
    const booking = bookings.find(b => b.id === id);
    if (booking) {
        alert(`Booking Details:\n\nService: ${booking.service}\nCustomer: ${booking.customerName}\nEmail: ${booking.customerEmail}\nDate: ${new Date(booking.date).toLocaleDateString()}\nAmount: $${booking.depositAmount}\nStatus: ${booking.status}`);
    }
}

/**
 * Edit booking (would open edit modal in full implementation)
 */
function editBooking(id) {
    showToast('Edit functionality coming soon', 'info');
}

/**
 * Delete booking
 */
async function deleteBooking(id) {
    if (!confirm('Are you sure you want to delete this booking?')) return;
    
    try {
        if (CLOUDFLARE_API_URL && API_KEY !== 'YOUR_API_KEY_HERE') {
            // Delete from Cloudflare
            await fetch(`${CLOUDFLARE_API_URL}/${id}`, {
                method: 'DELETE',
                headers: {
                    'X-API-Key': API_KEY
                }
            });
        }
        
        // Remove from local arrays
        bookings = bookings.filter(b => b.id !== id);
        
        // Update local storage
        localStorage.setItem('bookings', JSON.stringify(bookings));
        localStorage.setItem('bookings_backup', JSON.stringify(bookings));
        
        // Update UI
        renderBookings();
        updateCalendarEvents();
        updateStats();
        
        showToast('Booking deleted', 'success');
        
    } catch (error) {
        console.error('Delete failed:', error);
        
        // Still delete locally
        bookings = bookings.filter(b => b.id !== id);
        localStorage.setItem('bookings', JSON.stringify(bookings));
        
        renderBookings();
        updateCalendarEvents();
        updateStats();
        
        showToast('Deleted locally (Cloudflare may still have data)', 'warning');
    }
}

/**
 * Show booking details modal (for calendar click)
 */
function showBookingDetails(bookingId) {
    const booking = bookings.find(b => b.id === bookingId);
    if (booking) {
        viewBooking(bookingId);
    }
}

// Global functions for inline event handlers
window.viewBooking = viewBooking;
window.editBooking = editBooking;
window.deleteBooking = deleteBooking;

            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            
            

            
            
            
            

  
