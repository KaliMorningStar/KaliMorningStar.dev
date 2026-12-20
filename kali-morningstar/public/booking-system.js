// ============================================
// KALI MORNINGSTAR BOOKING SYSTEM
// Authorize.net Integration Ready
// ============================================

// Configuration
const CONFIG = {
    YOUR_EMAIL: 'kingkali@kalimorningstar.dev',
    STORAGE_KEY: 'kaliBookings',
    BLOCKED_DATES_KEY: 'kaliBlockedDates',
    PAYMENT_PAGE: 'authorize-net-test.html',
    TEST_MODE: true
};

let currentBooking = null;
let allDatePickers = [];

document.addEventListener('DOMContentLoaded', function() {
    initializeDatePickers();
});

function initializeDatePickers() {
    const dateInputs = document.querySelectorAll('.datepicker');
    const blockedDates = getBlockedDates();
    
    dateInputs.forEach(input => {
        const picker = flatpickr(input, {
            minDate: 'today',
            dateFormat: 'Y-m-d',
            altInput: true,
            altFormat: 'F j, Y',
            disable: blockedDates,
            
            onDayCreate: function(dObj, dStr, fp, dayElem) {
                const dateStr = dayElem.dateObj.toISOString().split('T')[0];
                if (blockedDates.includes(dateStr)) {
                    dayElem.style.backgroundColor = 'rgba(220, 53, 69, 0.3)';
                    dayElem.style.color = '#999';
                    dayElem.title = 'Already booked';
                }
            }
        });
        
        allDatePickers.push(picker);
    });
}

function getBlockedDates() {
    return JSON.parse(localStorage.getItem(CONFIG.BLOCKED_DATES_KEY)) || [];
}

function blockDate(dateString) {
    const blockedDates = getBlockedDates();
    if (!blockedDates.includes(dateString)) {
        blockedDates.push(dateString);
        localStorage.setItem(CONFIG.BLOCKED_DATES_KEY, JSON.stringify(blockedDates));
        updateAllDatePickers();
    }
}

function updateAllDatePickers() {
    const blockedDates = getBlockedDates();
    allDatePickers.forEach(picker => {
        if (picker) {
            picker.set('disable', blockedDates);
        }
    });
}

function extractPriceAmount(priceString) {
    const matches = priceString.match(/\$?(\d+\.?\d*)/);
    return matches && matches[1] ? parseFloat(matches[1]) : 0;
}

function bookServiceWithDate(serviceName, servicePrice, dateInputId) {
    const dateInput = document.getElementById(dateInputId);
    const selectedDate = dateInput.value;
    
    if (!selectedDate) {
        alert('Please select a preferred service date before booking.');
        dateInput._flatpickr.open();
        return;
    }
    
    const blockedDates = getBlockedDates();
    const dateStr = new Date(selectedDate).toISOString().split('T')[0];
    
    if (blockedDates.includes(dateStr)) {
        alert('This date is already booked. Please select another date.');
        return;
    }
    
    let priceAmount = extractPriceAmount(servicePrice);
    
    currentBooking = {
        serviceName,
        servicePrice,
        priceAmount,
        selectedDate,
        dateStr: dateStr
    };
    
    showBookingModal();
}

function showBookingModal() {
    if (!currentBooking) return;
    
    const modalHTML = `
        <div id="bookingModalOverlay" style="position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.85); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 20px;">
            <div style="background: #222; padding: 30px; border-radius: 10px; width: 90%; max-width: 500px; border: 2px solid #32CD32; max-height: 80vh; overflow-y: auto;">
                <h2 style="color: #32CD32; margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
                    <i class="fas fa-calendar-check"></i> 
                    Book ${currentBooking.serviceName}
                </h2>
                
                <div style="background: rgba(50,205,50,0.1); padding: 15px; border-radius: 5px; margin-bottom: 20px;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                        <div style="display: flex; align-items: center;">
                            <i class="fas fa-calendar-alt" style="color: #32CD32; margin-right: 10px;"></i>
                            <strong style="color: #32CD32;">Selected Date:</strong>
                            ${formatDateForDisplay(currentBooking.selectedDate)}
                        </div>
                        <div style="font-size: 1.2rem; font-weight: bold; color: #32CD32;">
                            $${currentBooking.priceAmount.toFixed(2)}
                        </div>
                    </div>
                </div>
                
                ${CONFIG.TEST_MODE ? `
                <div style="background: rgba(255,193,7,0.2); padding: 15px; border-radius: 5px; margin-bottom: 20px; border-left: 3px solid #ffc107;">
                    <i class="fas fa-exclamation-triangle" style="color: #ffc107;"></i>
                    <strong style="color: #ffc107; margin-left: 10px;">TEST MODE</strong>
                    <p style="margin-top: 10px; color: #ddd; font-size: 0.9rem;">
                        Next step will take you to a test payment page. No real charges will be processed.
                        Real payments will be enabled with Authorize.net integration.
                    </p>
                </div>
                ` : ''}
                
                <form id="bookingForm">
                    <div style="margin-bottom: 15px;">
                        <label style="display: block; color: #ddd; margin-bottom: 5px;">Full Name *</label>
                        <input type="text" id="customerName" required 
                               style="width: 100%; padding: 10px; background: #111; border: 1px solid #444; border-radius: 5px; color: white;">
                    </div>
                    
                    <div style="margin-bottom: 15px;">
                        <label style="display: block; color: #ddd; margin-bottom: 5px;">Email Address *</label>
                        <input type="email" id="customerEmail" required 
                               style="width: 100%; padding: 10px; background: #111; border: 1px solid #444; border-radius: 5px; color white;">
                     div>

                     div style= margin-bottom15px >
                         label style= displayblockcolordddmargin-bottom5px >Phone Number */label<
                         input type= tel id= customerPhone required 
                                style= width100%padding10pxbackground#111border1pxsolid#444border-radius5pxcolorwhite >
                     /div>

                     div style= margin-bottom15px >
                         label style= displayblockcolordddmargin-bottom5px >Service Address */label<
                         textarea id= serviceAddress required rows=3
                                   style= width100%padding10pxbackground#111border1pxsolid#444border-radius5pxcolorwhite >/textarea<
                     /div>

                     div style= margin-bottom20px >
                         label style= displayblockcolordddmargin-bottom5px >Project Details */label<
                         textarea id= projectDetails required rows=4
                                   style= width100%padding10pxbackground#111border1pxsolid#444border-radius5pxcolorwhite >/textarea<
                     /div>

                     div style= displayflexgap10px >
                         button type= button onclick= processBooking() 
                                 style= flex1padding12pxbackground#32CD32colorblackbordernoneborder-radius5pxfont-weightboldcursorpointer >
                             Continue to Payment
                         /button<
                         
                         button type= button onclick= closeBookingModal() 
                                 style= padding12pxbackground#666colorwhitebordernoneborder-radius5pxcursorpointer >
                             Cancel
                         /button<
                     /div<
                 /form<
             /div<
         /div<
     `;

     Remove existing modal
     const existingModal = document.getElementById('bookingModalOverlay');
     if (existingModal) {
         existingModal.remove();
     }

     Add modal to page
     document.body.insertAdjacentHTML('beforeend', modalHTML);
}

function processBooking() {
    if (!currentBooking) return;

     Get form data
     const bookingData = {
         id 'KM-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
         timestamp new Date().toISOString(),
         serviceName currentBooking.serviceName,
         servicePrice currentBooking.servicePrice,
         priceAmount currentBooking.priceAmount,
         selectedDate currentBooking.selectedDate,
         customerName document.getElementById('customerName').value.trim(),
         customerEmail document.getElementById('customerEmail').value.trim(),
         customerPhone document.getElementById('customerPhone').value.trim(),
         serviceAddress document.getElementById('serviceAddress').value.trim(),
         projectDetails document.getElementById('projectDetails').value.trim(),
         status 'payment_pending',
         paymentStatus CONFIG.TEST_MODE ? 'test_mode' 'pending'
     };

     Validate required fields
     if (!bookingData.customerName || !bookingData.customerEmail || !bookingData.customerPhone || 
         !bookingData.serviceAddress || !bookingData.projectDetails) {
         alert('Please fill in all required fields.');
         return;
     }

     Save booking temporarily
     saveBooking(bookingData);

     Close modal
     closeBookingModal();

     Redirect to payment page
     redirectToPaymentPage(bookingData);
}

function saveBooking(booking) {
     const bookings = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)) || [];

     Remove any existing booking with same ID (update)
     const filteredBookings = bookings.filter(b => b.id !== booking.id);
     filteredBookings.push(booking);

     localStorage.setItem(CONFIG.STORAGE_KEY, JSON.stringify(filteredBookings));
}

function redirectToPaymentPage(bookingData) {
     Encode data for URL
     const params = new URLSearchParams({
         service encodeURIComponent(bookingData.serviceName),
         amount bookingData.priceAmount.toFixed(2),
         date encodeURIComponent(formatDateForDisplay(bookingData.selectedDate)),
         bookingId bookingData.id,
         customerName encodeURIComponent(bookingData.customerName),
         customerEmail encodeURIComponent(bookingData.customerEmail)
     });

     Redirect to payment page
     window.location.href = `${CONFIG.PAYMENT_PAGE}?${params.toString()}`;
}

function closeBookingModal() {
     const modal = document.getElementById('bookingModalOverlay');
     if (modal) {
         modal.remove();
     }
     currentBooking = null;
}

function formatDateForDisplay(dateString) {
     const options = { weekday 'long', year 'numeric', month 'long', day 'numeric' };
     return new Date(dateString).toLocaleDateString('en-US', options);
}

window.handlePaymentSuccess = function(transactionId, amount) {
     Get the last booking
     const bookings = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEY)) || [];
     if (bookings.length > 0) {
         const lastBooking = bookings[bookings.length - 1];

         Update booking status
         lastBooking.status = 'paid';
         lastBooking.paymentStatus = 'completed';
         lastBooking.transactionId = transactionId;
         lastBooking.paymentDate = new Date().toISOString();

         Block the date
         const dateStr = new Date(lastBooking.selectedDate).toISOString().split('T')[0];
         blockDate(dateStr);

         Send email notification
         sendEmailNotification(lastBooking);

         Save updated booking
         saveBooking(lastBooking);

         Show success message
         alert(`Payment processed successfully!\n\nTransaction ID ${transactionId}\nAmount Paid $${amount}\n\nWe will contact you to confirm the schedule for ${lastBooking.selectedDate}.`);

         Redirect back to services page
         window.location.href = 'services.html?payment=success';
     }
};

function sendEmailNotification(booking) {
     const subject = `NEW BOOKING PAYMENT RECEIVED ${booking.serviceName} - ${booking.id}`;

     let body = `PAYMENT RECEIVED - SERVICE BOOKING\n`;
     body += `================================\n\n`;
     body += `BOOKING ID ${booking.id}\n`;
     body += `TRANSACTION ID ${booking.transactionId || 'N/A'}\n`;
     body += `TIMESTAMP ${new Date(booking.timestamp).toLocaleString()}\n`;
     body += `PAYMENT AMOUNT $${booking.priceAmount.toFixed(2)}\n`;
     body += `================================\n\n`;

     body += `SERVICE DETAILS\n`;
     body += `----------------\n`;
     body += `Service ${booking.serviceName}\n`;
     body += `Price Quote ${booking.servicePrice}\n`;
     body += `Selected Date ${formatDateForDisplay(booking.selectedDate)}\n\n`;

     body += `CUSTOMER INFORMATION\n`;
     body += `-------------------\n`;
     body += `Name ${booking.customerName}\n`;
     body += `Email ${booking.customerEmail}\n`;
     body += `Phone ${booking.customerPhone}\n`;
     body += `Address ${booking.serviceAddress}\n\n`;

     body += `PROJECT DETAILS\n`;
     body += `---------------\n`;
     body += `${booking.projectDetails}\n\n`;

     body += `ACTION REQUIRED\n`;
     body += `---------------\n`;
     body += `1. Contact customer within 24 hours\n`;
     body += `2. Confirm date availability\n`;
     body += `3. Schedule service\n\n`;

     body += `---\n`;
     body += `This booking was submitted via your website.\n`;

     Create mailto link
     const mailtoLink = `mailto${CONFIG.YOUR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}&cc=${encodeURIComponent(booking.customerEmail)}`;

     Open email client
     window.open(mailtoLink, '_blank');
}

document.addEventListener('keydown', function(event) {
     if (event.key === 'Escape') {
         closeBookingModal();

         Also close any confirmation modals
         const confirmationModal = document.getElementById('confirmationModal');
         if (confirmationModal) {
             confirmationModal.remove();
         }
     }
});

document.addEventListener('click', function(event) {
     if (event.target.id === 'bookingModalOverlay') {
         closeBookingModal();
     }
});
