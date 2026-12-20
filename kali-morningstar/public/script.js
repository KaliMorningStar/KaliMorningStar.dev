// Cart Management System
let cart = JSON.parse(localStorage.getItem('kaliCart')) || [];
let services = {
    1: { name: "Drywall Installation", price: 2.5, unit: "per sq.ft" },
    2: { name: "Flooring Installation", price: 5, unit: "per sq.ft" },
    3: { name: "Roof Repair/Replacement", price: 300, unit: "starting at" },
    4: { name: "Interior Painting", price: 3.5, unit: "per sq.ft" },
    5: { name: "Driveway Cleaning", price: 150, unit: "per job" },
    6: { name: "Deck Cleaning", price: 200, unit: "per job" },
    7: { name: "House Exterior Cleaning", price: 250, unit: "per job" },
    8: { name: "Home Deep Cleaning", price: 200, unit: "" },
    9: { name: "Office Cleaning", price: 150, unit: "per week" },
    10: { name: "Move Out Cleaning", price: 250, unit: "per job" }
};

// Update cart count in navigation
function updateCartCount() {
    const count = cart.reduce((total, item) => total + item.quantity, 0);
    document.querySelectorAll('.cart-count').forEach(element => {
        element.textContent = count;
    });
    localStorage.setItem('kaliCart', JSON.stringify(cart));
}

// Add item to cart
function addToCart(serviceId) {
    const existingItem = cart.find(item => item.id === serviceId);
    
    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({
            id: serviceId,
            name: services[serviceId].name,
            price: services[serviceId].price,
            quantity: 1,
            unit: services[serviceId].unit
        });
    }
    
    updateCartCount();
    updateCartDisplay();
    showNotification(`${services[serviceId].name} added to cart!`);
}

// Remove item from cart
function removeFromCart(serviceId) {
    cart = cart.filter(item => item.id !== serviceId);
    updateCartCount();
    updateCartDisplay();
}

// Update quantity
function updateQuantity(serviceId, change) {
    const item = cart.find(item => item.id === serviceId);
    if (item) {
        item.quantity += change;
        if (item.quantity <= 0) {
            removeFromCart(serviceId);
        } else {
            updateCartCount();
            updateCartDisplay();
        }
    }
}

// Update cart display on services page
function updateCartDisplay() {
    const cartItemsEl = document.getElementById('cart-items');
    const cartTotalEl = document.getElementById('cart-total');
    
    if (cartItemsEl) {
        if (cart.length === 0) {
            cartItemsEl.innerHTML = '<p class="empty-cart">Your cart is empty</p>';
        } else {
            cartItemsEl.innerHTML = cart.map(item => `
                <div class="cart-item">
                    <div>
                        <strong>${item.name}</strong>
                        <p>${item.quantity} × $${item.price.toFixed(2)} ${item.unit}</p>
                    </div>
                    <div>
                        <span>$${(item.quantity * item.price).toFixed(2)}</span>
                        <div class="quantity-controls">
                            <button onclick="updateQuantity(${item.id}, -1)">-</button>
                            <span>${item.quantity}</span>
                            <button onclick="updateQuantity(${item.id}, 1)">+</button>
                        </div>
                        <button onclick="removeFromCart(${item.id})" class="remove-btn">Remove</button>
                    </div>
                </div>
            `).join('');
        }
    }
    
    if (cartTotalEl) {
        const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        cartTotalEl.textContent = total.toFixed(2);
    }
    
    // Update checkout page if it exists
    updateCheckoutDisplay();
}

// Update checkout page display
function updateCheckoutDisplay() {
    const checkoutItemsEl = document.getElementById('checkout-items');
    const subtotalEl = document.getElementById('subtotal');
    const taxEl = document.getElementById('tax');
    const grandTotalEl = document.getElementById('grand-total');
    
    if (checkoutItemsEl) {
        const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const tax = subtotal * 0.08; // 8% tax rate (adjust as needed)
        const grandTotal = subtotal + tax;
        
        if (cart.length === 0) {
            checkoutItemsEl.innerHTML = '<p class="empty-cart">No items in cart</p>';
        } else {
            checkoutItemsEl.innerHTML = cart.map(item => `
                <div class="order-item">
                    <span>${item.name} (${item.quantity})</span>
                    <span>$${(item.price * item.quantity).toFixed(2)}</span>
                </div>
            `).join('');
        }
        
        if (subtotalEl) {
            subtotalEl.textContent = subtotal.toFixed(2);
        }
        if (taxEl) {
            taxEl.textContent = tax.toFixed(2);
        }
        if (grandTotalEl) {
            grandTotalEl.textContent = grandTotal.toFixed(2);
        }
    }
}

// Show notification
function showNotification(message) {
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.innerHTML = `
        <i class="fas fa-check-circle"></i>
        <span>${message}</span>
    `;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #27ae60;
        color: white;
        padding: 1rem 2rem;
        border-radius: 5px;
        z-index: 10000;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        box-shadow: 0 3px 10px rgba(0,0,0,0.2);
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.opacity = '0';
        notification.style.transform = 'translateX(100%)';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Generate order number
function generateOrderNumber() {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const random = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return `KM-${year}-${month}-${random}`;
}

// Submit order
document.addEventListener('DOMContentLoaded', function() {
    const checkoutForm = document.getElementById('checkout-form');
    const confirmationModal = document.getElementById('confirmation-modal');
    
    if (checkoutForm) {
        checkoutForm.addEventListener('submit', function(e) {
            e.preventDefault();
            
            if (cart.length === 0) {
                alert('Please add services to your cart before checking out.');
                return;
            }
            
            // Generate order data
            const orderData = {
                customer: {
                    name: document.getElementById('name').value,
                    email: document.getElementById('email').value,
                    phone: document.getElementById('phone').value,
                    address: document.getElementById('address').value,
                    serviceDate: document.getElementById('service-date').value,
                    paymentMethod: document.getElementById('payment-method').value,
                    notes: document.getElementById('notes').value
                },
                services: cart,
                orderNumber: generateOrderNumber(),
                timestamp: new Date().toISOString()
            };
            
            // In a real implementation, you would send this data to your server
            console.log('Order submitted:', orderData);
            
            // Save order to localStorage for demonstration
            const orders = JSON.parse(localStorage.getItem('kaliOrders')) || [];
            orders.push(orderData);
            localStorage.setItem('kaliOrders', JSON.stringify(orders));
            
            // Show confirmation modal
            document.getElementById('order-number').textContent = orderData.orderNumber;
            confirmationModal.style.display = 'flex';
            
            // Clear cart
            cart = [];
            updateCartCount();
            localStorage.removeItem('kaliCart');
            
            // Reset form
            checkoutForm.reset();
        });
    }
    
    // Initialize
    updateCartCount();
    updateCartDisplay();
});

// Modal functions
function closeModal() {
    const modal = document.getElementById('confirmation-modal');
    modal.style.display = 'none';
    window.location.href = 'index.html';
}

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('confirmation-modal');
    if (event.target === modal) {
        closeModal();
    }
};

// Style for quantity controls and remove button
const style = document.createElement('style');
style.textContent = `
    .quantity-controls {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        margin: 0 1rem;
    }
    
    .quantity-controls button {
        background: #3498db;
        color: white;
        border: none;
        width: 25px;
        height: 25px;
        border-radius: 50%;
        cursor: pointer;
    }
    
    .remove-btn {
        background: #e74c3c;
        color: white;
        border: none;
        padding: 0.25rem 0.5rem;
        border-radius: 4px;
        cursor: pointer;
        margin-left: 1rem;
    }
    
    .empty-cart {
        text-align: center;
        color: #7f8c8d;
        font-style: italic;
    }
`;
document.head.appendChild(style);
