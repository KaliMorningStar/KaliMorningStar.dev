/**
 * Kali MorningStar - Global JavaScript Functions
 */

// Global configuration
const CONFIG = {
    CLOUDFLARE_API_URL: '/api/bookings',
    API_KEY: 'YOUR_API_KEY_HERE',
    TEST_MODE: true
};

// Show notification toast
function showToast(message, type = 'info', duration = 3000) {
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
            <i class="fas fa-${type === 'success' ? 'check-circle' : 
                              type === 'warning' ? 'exclamation-triangle' : 
                              type === 'error' ? 'times-circle' : 'info-circle'}"></i>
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
    
    // Auto-remove after duration
    setTimeout(() => {
        toast.remove();
    }, duration);
}

// Format currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2
    }).format(amount);
}

// Format date
function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
    });
}

// Format datetime
function formatDateTime(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Validate email
function isValidEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
}

// Validate phone
function isValidPhone(phone) {
    const phoneRegex = /^[\+]?[(]?[0-9]{3}[)]?[-\s\.]?[0-9]{3}[-\s\.]?[0-9]{4,6}$/;
    return phoneRegex.test(phone);
}

// Show loading overlay
function showLoadingOverlay(message = 'Loading...') {
    // Remove existing overlay
    const existingOverlay = document.getElementById('globalLoadingOverlay');
    if (existingOverlay) {
        existingOverlay.remove();
    }
    
    // Create overlay
    const overlay = document.createElement('div');
    overlay.id = 'globalLoadingOverlay';
    overlay.style.position = 'fixed';
    overlay.style.top = '0';
    overlay.style.left = '0';
    overlay.style.width = '100%';
    overlay.style.height = '100%';
    overlay.style.background = 'rgba(0,0,0,0.9)';
    overlay.style.zIndex = '9998';
    overlay.style.display = 'flex';
    overlay.style.alignItems = 'center';
    overlay.style.justifyContent = 'center';
    
    overlay.innerHTML = `
        <div style="text-align:center;">
            <i class="fas fa-spinner fa-spin" style="font-size:3rem; color:#32CD32; margin-bottom:20px;"></i>
            <h3 style="color:#32CD32;">${message}</h3>
        </div>
    `;
    
    document.body.appendChild(overlay);
    return overlay;
}

// Hide loading overlay
function hideLoadingOverlay() {
    const overlay = document.getElementById('globalLoadingOverlay');
    if (overlay) {
        overlay.remove();
    }
}

// Confirm dialog
function showConfirmDialog(message, confirmText = 'Confirm', cancelText = 'Cancel') {
    return new Promise((resolve) => {
        // Remove existing dialog
        const existingDialog = document.getElementById('globalConfirmDialog');
        if (existingDialog) {
            existingDialog.remove();
        }
        
        // Create dialog
        const dialog = document.createElement('div');
        dialog.id = 'globalConfirmDialog';
        dialog.style.position = 'fixed';
        dialog.style.top = '0';
        dialog.style.left = '0';
        dialog.style.width = '100%';
        dialog.style.height = '100%';
        dialog.style.background = 'rgba(0,0,0,0.8)';
        dialog.style.zIndex = '9997';
        dialog.style.display = 'flex';
        dialog.style.alignItems = 'center';
        dialog.style.justifyContent = 'center';
        
        dialog.innerHTML = `
            <div style="background:#111; padding:30px; border-radius:10px; max-width:400px; width:90%; border-left:4px solid #32CD32;">
                <h3 style="color:#32CD32; margin-bottom:20px;">Confirmation</h3>
                <p style="color:#ddd; margin-bottom:30px;">${message}</p>
                <div style="display:flex; gap:15px; justify-content:flex-end;">
                    <button id="confirmCancelBtn" style="padding:10px 20px; background:#333; color:#ddd; border:none; border-radius:5px; cursor:pointer;">
                        ${cancelText}
                    </button>
                    <button id="confirmOkBtn" style="padding:10px 20px; background:#32CD32; color:black; border:none; border-radius:5px; font-weight:bold; cursor:pointer;">
                        ${confirmText}
                    </button>
                </div>
            </div>
        `;
        
        document.body.appendChild(dialog);
        
        // Add event listeners
        document.getElementById('confirmCancelBtn').addEventListener('click', () => {
            dialog.remove();
            resolve(false);
        });
        
        document.getElementById('confirmOkBtn').addEventListener('click', () => {
            dialog.remove();
            resolve(true);
        });
        
        // Close on background click
        dialog.addEventListener('click', (e) => {
            if (e.target === dialog) {
                dialog.remove();
                resolve(false);
            }
        });
    });
}

// Check Cloudflare connection
async function checkCloudflareConnection() {
    try {
        if (!CONFIG.CLOUDFLARE_API_URL || CONFIG.API_KEY === 'YOUR_API_KEY_HERE') {
            return { connected: false, message: 'Cloudflare not configured' };
        }
        
        const response = await fetch(`${CONFIG.CLOUDFLARE_API_URL}/health`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'X-API-Key': CONFIG.API_KEY
            }
        });
        
        if (response.ok) {
            return { connected: true, message: 'Connected to Cloudflare DB' };
        } else {
            return { connected: false, message: `API returned ${response.status}` };
        }
        
    } catch (error) {
        return { 
            connected: false, 
            message: `Connection failed: ${error.message}` 
        };
    }
}

// Initialize page
function initializePage() {
    console.log(`Kali MorningStar Booking System - ${new Date().toLocaleString()}`);
    
    // Add test mode notice if in test mode
    if (CONFIG.TEST_MODE) {
        const testNotice = document.createElement('div');
        testNotice.style.position = 'fixed';
        testNotice.style.bottom = '10px';
        testNotice.style.right = '10px';
        testNotice.style.background = '#ff4444';
        testNotice.style.color = 'white';
        testNotice.style.padding = '8px 15px';
        testNotice.style.borderRadius = '5px';
        testNotice.style.fontSize = '0.8rem';
        testNotice.style.zIndex = '9996';
        testNotice.innerHTML = '<i class="fas fa-flask"></i> TEST MODE';
        
        document.body.appendChild(testNotice);
    }
    
    // Update copyright year
    const copyrightElements = document.querySelectorAll('[data-current-year]');
    copyrightElements.forEach(el => {
        el.textContent = new Date().getFullYear();
    });
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePage);
} else {
    initializePage();
}

// Export functions globally
window.KaliUtils = {
    showToast,
    formatCurrency,
    formatDate,
    formatDateTime,
    isValidEmail,
    isValidPhone,
    showLoadingOverlay,
    hideLoadingOverlay,
    showConfirmDialog,
    checkCloudflareConnection,
    CONFIG
};
