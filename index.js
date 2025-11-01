// Supabase Configuration
const SUPABASE_URL = 'https://byfepptofipnkjosbnqr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ5ZmVwcHRvZmlwbmtqb3NibnFyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjA0OTQ3MTYsImV4cCI6MjA3NjA3MDcxNn0.yF5m75M-PR8Ajcbic5dgfGfvDv4KiQWpGxrBdn9gc8c';

// Initialize Supabase client
const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// State management
let currentUser = null;
let categories = [];
let products = [];
let brands = [];
let dollarRates = [];
let currentDollarRate = 0;

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const app = document.getElementById('app');
const loginForm = document.getElementById('loginForm');
const logoutBtn = document.getElementById('logoutBtn');
const navLinks = document.querySelectorAll('.nav-link');
const tabContents = document.querySelectorAll('.tab-content');
const notification = document.getElementById('notification');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    try {
        // Check if user is already logged in
        checkAuthState();
        
        // Setup event listeners
        setupEventListeners();
    } catch (error) {
        console.log(error.message);
    }
    
    // Initialize service worker for PWA
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js')
            .then(registration => {
                console.log('Service Worker registered with scope:', registration.scope);
            })
            .catch(error => {
                console.error('Service Worker registration failed:', error);
            });
    }
});

// Check authentication state
async function checkAuthState() {
    const { data: { session } } = await supabase.auth.getSession();
    
    if (session) {
        currentUser = session.user;
        showApp();
        loadInitialData();
    } else {
        showLogin();
    }
}

// Setup event listeners
function setupEventListeners() {
    // Login form
    loginForm.addEventListener('submit', handleLogin);
    
    // Logout button
    logoutBtn.addEventListener('click', handleLogout);
    
    // Navigation tabs
    navLinks.forEach(link => {
        link.addEventListener('click', function(e) {
            e.preventDefault();
            switchTab(this.dataset.tab);
        });
    });
    
    // Forms
    document.getElementById('categoryForm').addEventListener('submit', handleAddCategory);
    document.getElementById('productForm').addEventListener('submit', handleAddProduct);
    document.getElementById('brandForm').addEventListener('submit', handleAddBrand);
    document.getElementById('exchangeForm').addEventListener('submit', handleUpdateExchangeRate);
    
    // Search
    document.getElementById('searchBtn').addEventListener('click', handleSearch);

    // Export Brands
    document.getElementById('exportBrandsBtn').addEventListener('click', exportBrandsToFile);
}

// Show login screen
function showLogin() {
    loginScreen.style.display = 'flex';
    app.style.display = 'none';
}

// Show main app
function showApp() {
    loginScreen.style.display = 'none';
    app.style.display = 'block';
}

// Switch between tabs
function switchTab(tabId) {
    // Update active nav link
    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.dataset.tab === tabId) {
            link.classList.add('active');
        }
    });
    
    // Show active tab content
    tabContents.forEach(tab => {
        tab.classList.remove('active');
        if (tab.id === tabId) {
            tab.classList.add('active');
        }
    });
    
    // Load data for the tab if needed
    if (tabId === 'categories' && categories.length === 0) {
        loadCategories();
    } else if (tabId === 'products' && products.length === 0) {
        loadProducts();
    } else if (tabId === 'brands' && brands.length === 0) {
        loadBrands();
    } else if (tabId === 'exchange' && dollarRates.length === 0) {
        loadExchangeRates();
    }
}

// Handle login
async function handleLogin(e) {
    e.preventDefault();
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    
    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });
        
        if (error) throw error;
        
        currentUser = data.user;
        showApp();
        loadInitialData();
        showNotification('تم تسجيل الدخول بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في تسجيل الدخول: ' + error.message, 'error');
    }
}

// Handle logout
async function handleLogout() {
    if(confirm("هل تريد تسجيل الخروج؟")) {
        const { error } = await supabase.auth.signOut();
        
        if (error) {
            showNotification('خطأ في تسجيل الخروج: ' + error.message, 'error');
        } else {
            currentUser = null;
            showLogin();
            showNotification('تم تسجيل الخروج بنجاح', 'success');
        }
    }
}

// Load initial data for dashboard
async function loadInitialData() {
    await Promise.all([
        loadCategories(),
        loadProducts(),
        loadBrands(),
        loadExchangeRates()
    ]);
    
    updateDashboardStats();
}

// Load categories
async function loadCategories() {
    try {
        const { data, error } = await supabase
            .from('categories')
            .select('*')
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        categories = data;
        displayCategories();
        updateCategoryDropdown();
    } catch (error) {
        showNotification('خطأ في تحميل الفئات: ' + error.message, 'error');
    }
}

// Display categories in the UI
function displayCategories() {
    const categoriesList = document.getElementById('categoriesList');
    
    if (categories.length === 0) {
        categoriesList.innerHTML = '<p>لا توجد فئات مضافة بعد</p>';
        return;
    }
    
    let html = `
        <table>
            <thead>
                <tr>
                    <th>الاسم</th>
                    <th>الوصف</th>
                    <th>تاريخ الإضافة</th>
                    <th>الإجراءات</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    categories.forEach(category => {
        html += `
            <tr>
                <td>${category.name}</td>
                <td>${category.description || '-'}</td>
                <td>${new Date(category.created_at).toDateString()}</td>
                <td class="actions">
                    <button class="danger" onclick="deleteCategory('${category.id}')">حذف</button>
                </td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    categoriesList.innerHTML = html;
}

// Update category dropdown in product form
function updateCategoryDropdown() {
    const dropdown = document.getElementById('productCategory');
    dropdown.innerHTML = '<option value="">اختر الفئة</option>';
    
    categories.forEach(category => {
        const option = document.createElement('option');
        option.value = category.id;
        option.textContent = category.name;
        dropdown.appendChild(option);
    });
}

// Handle add category
async function handleAddCategory(e) {
    e.preventDefault();
    
    const name = document.getElementById('categoryName').value;
    const description = document.getElementById('categoryDescription').value;
    
    try {
        const { data, error } = await supabase
            .from('categories')
            .insert([
                { name, description }
            ])
            .select();
        
        if (error) throw error;
        
        categories.unshift(data[0]);
        displayCategories();
        updateCategoryDropdown();
        updateDashboardStats();
        
        document.getElementById('categoryForm').reset();
        showNotification('تم إضافة الفئة بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في إضافة الفئة: ' + error.message, 'error');
    }
}

// Delete category
async function deleteCategory(id) {
    if (!confirm('هل أنت متأكد من حذف هذه الفئة؟')) return;
    
    try {
        const { error } = await supabase
            .from('categories')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        categories = categories.filter(cat => cat.id !== id);
        displayCategories();
        updateCategoryDropdown();
        updateDashboardStats();
        showNotification('تم حذف الفئة بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في حذف الفئة: ' + error.message, 'error');
    }
}

// Load products
async function loadProducts() {
    try {
        const { data, error } = await supabase
            .from('products')
            .select(`
                *,
                categories (name)
            `)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        products = data;
        displayProducts();
        updateProductDropdown();
    } catch (error) {
        showNotification('خطأ في تحميل المنتجات: ' + error.message, 'error');
    }
}

// Display products in the UI
function displayProducts() {
    const productsList = document.getElementById('productsList');
    
    if (products.length === 0) {
        productsList.innerHTML = '<p>لا توجد منتجات مضافة بعد</p>';
        return;
    }
    
    let html = `
        <table>
            <thead>
                <tr>
                    <th>الاسم</th>
                    <th>الفئة</th>
                    <th>الوصف</th>
                    <th>تاريخ الإضافة</th>
                    <th>الإجراءات</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    products.forEach(product => {
        html += `
            <tr>
                <td>${product.name}</td>
                <td>${product.categories.name}</td>
                <td>${product.description || '-'}</td>
                <td>${new Date(product.created_at).toDateString()}</td>
                <td class="actions">
                    <button class="danger" onclick="deleteProduct('${product.id}')">حذف</button>
                </td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    productsList.innerHTML = html;
}

// Update product dropdown in brand form
function updateProductDropdown() {
    const dropdown = document.getElementById('brandProduct');
    dropdown.innerHTML = '<option value="">اختر المنتج</option>';
    
    products.forEach(product => {
        const option = document.createElement('option');
        option.value = product.id;
        option.textContent = product.name;
        dropdown.appendChild(option);
    });
}

// Handle add product
async function handleAddProduct(e) {
    e.preventDefault();
    
    const category_id = document.getElementById('productCategory').value;
    const name = document.getElementById('productName').value;
    const description = document.getElementById('productDescription').value;
    // const image_url = document.getElementById('productImage').value;
    
    try {
        const { data, error } = await supabase
            .from('products')
            .insert([
                { category_id, name, description }
            ])
            .select(`
                *,
                categories (name)
            `);
        
        if (error) throw error;
        
        products.unshift(data[0]);
        displayProducts();
        updateProductDropdown();
        updateDashboardStats();
        
        document.getElementById('productForm').reset();
        showNotification('تم إضافة المنتج بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في إضافة المنتج: ' + error.message, 'error');
    }
}

// Delete product
async function deleteProduct(id) {
    if (!confirm('هل أنت متأكد من حذف هذا المنتج؟')) return;
    
    try {
        const { error } = await supabase
            .from('products')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        products = products.filter(prod => prod.id !== id);
        displayProducts();
        updateProductDropdown();
        updateDashboardStats();
        showNotification('تم حذف المنتج بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في حذف المنتج: ' + error.message, 'error');
    }
}

// Load brands
async function loadBrands() {
    try {
        const { data, error } = await supabase
            .from('brands')
            .select(`
                *,
                products (name)
            `)
            .order('created_at', { ascending: false });
        
        if (error) throw error;
        
        brands = data;
        displayBrands();
    } catch (error) {
        showNotification('خطأ في تحميل الماركات: ' + error.message, 'error');
    }
}

// Display brands in the UI
function displayBrands() {
    const brandsList = document.getElementById('brandsList');
    
    if (brands.length === 0) {
        brandsList.innerHTML = '<p>لا توجد ماركات مضافة بعد</p>';
        return;
    }
    
    let html = `
        <table>
            <thead>
                <tr>
                    <th>الاسم</th>
                    <th>المنتج</th>
                    <th>السعر بالدولار</th>
                    <th>السعر بالليرة</th>
                    <th>تاريخ الإضافة</th>
                    <th>الإجراءات</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    brands.forEach(brand => {
        const priceInSYP = currentDollarRate ? (brand.price_in_dollars * currentDollarRate).toFixed(2) : 'غير محسوب';
        
        html += `
            <tr>
                <td>${brand.name}</td>
                <td>${brand.products.name}</td>
                <td>$${brand.price_in_dollars}</td>
                <td>${priceInSYP} ل.س</td>
                <td>${new Date(brand.created_at).toDateString()}</td>
                <td class="actions">
                    <button class="danger" onclick="deleteBrand('${brand.id}')">حذف</button>
                </td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    brandsList.innerHTML = html;
}

// Handle add brand
async function handleAddBrand(e) {
    e.preventDefault();
    
    const product_id = document.getElementById('brandProduct').value;
    const name = document.getElementById('brandName').value;
    const price_in_dollars = parseFloat(document.getElementById('brandPrice').value);
    // const image_url = document.getElementById('brandImage').value;
    
    try {
        const { data, error } = await supabase
            .from('brands')
            .insert([
                { product_id, name, price_in_dollars }
            ])
            .select(`
                *,
                products (name)
            `);
        
        if (error) throw error;
        
        brands.unshift(data[0]);
        displayBrands();
        updateDashboardStats();
        
        document.getElementById('brandForm').reset();
        showNotification('تم إضافة الماركة بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في إضافة الماركة: ' + error.message, 'error');
    }
}

// Delete brand
async function deleteBrand(id) {
    if (!confirm('هل أنت متأكد من حذف هذه الماركة؟')) return;
    
    try {
        const { error } = await supabase
            .from('brands')
            .delete()
            .eq('id', id);
        
        if (error) throw error;
        
        brands = brands.filter(brand => brand.id !== id);
        displayBrands();
        updateDashboardStats();
        showNotification('تم حذف الماركة بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في حذف الماركة: ' + error.message, 'error');
    }
}

// Load exchange rates
async function loadExchangeRates() {
    try {
        const { data, error } = await supabase
            .from('dollar_rates')
            .select('*')
        
        if (error) throw error;
        
        dollarRates = data;
        displayExchangeRates();
        
        // Set current rate
        if (dollarRates.length > 0) {
            currentDollarRate = parseFloat(dollarRates[0].rate);
            document.getElementById('exchangeRateInput').value = currentDollarRate;
        }
    } catch (error) {
        showNotification('خطأ في تحميل أسعار الدولار: ' + error.message, 'error');
    }
}

// Display exchange rates in the UI
function displayExchangeRates() {
    const currentRateElement = document.getElementById('currentRate');
    const ratesHistoryElement = document.getElementById('ratesHistory');
    
    // Current rate
    if (dollarRates.length > 0) {
        const currentRate = dollarRates[0];
        currentRateElement.innerHTML = `
            <p><strong>السعر الحالي:</strong> ${currentRate.rate} ليرة سورية للدولار</p>
        `;
    } else {
        currentRateElement.innerHTML = '<p>لا يوجد سعر دولار محدد</p>';
    }
    
    // Rates history
    if (dollarRates.length === 0) {
        ratesHistoryElement.innerHTML = '<p>لا توجد أسعار سابقة</p>';
        return;
    }
    
    let html = `
        <table>
            <thead>
                <tr>
                    <th>السعر</th>
                    <th>تاريخ الإضافة</th>
                </tr>
            </thead>
            <tbody>
    `;
    
    dollarRates.forEach(rate => {
        html += `
            <tr>
                <td>${rate.rate} ل.س</td>
                <td>${new Date(rate.created_at).toDateString()}</td>
            </tr>
        `;
    });
    
    html += '</tbody></table>';
    ratesHistoryElement.innerHTML = html;
}

// Handle update exchange rate
async function handleUpdateExchangeRate(e) {
    e.preventDefault();
    
    const rateInput = parseFloat(document.getElementById('exchangeRateInput').value);

    if (!rateInput) {
        showNotification('يرجى إدخال سعر الدولار', 'error');
        return;
    }
    
    const rate = parseFloat(rateInput);
    
    // التحقق من أن الرقم صحيح
    if (isNaN(rate) || rate <= 0) {
        showNotification('يرجى إدخال سعر دولار صحيح', 'error');
        return;
    }
    
    try {
        const { data, error } = await supabase
            .from('dollar_rates')
            .insert([
                { rate }
            ])
            .select();
        
        if (error) throw error;
        
        dollarRates.unshift(data[0]);
        currentDollarRate = rate;
        displayExchangeRates();
        displayBrands(); // Update brand prices in SYP
        updateDashboardStats();
        
        showNotification('تم تحديث سعر الدولار بنجاح', 'success');
    } catch (error) {
        showNotification('خطأ في تحديث سعر الدولار: ' + error.message, 'error');
    }
}

// Handle search
function handleSearch() {
    const query = document.getElementById('searchInput').value.toLowerCase();
    const searchResults = document.getElementById('searchResults');
    
    if (!query) {
        searchResults.innerHTML = '<p>الرجاء إدخال كلمة للبحث</p>';
        return;
    }
    
    // Search in products and brands
    const productResults = products.filter(product => 
        product.name.toLowerCase().includes(query) || 
        (product.description && product.description.toLowerCase().includes(query))
    );
    
    const brandResults = brands.filter(brand => 
        brand.name.toLowerCase().includes(query) ||
        (brand.products && brand.products.name.toLowerCase().includes(query))
    );
    
    let html = '<h3>نتائج البحث</h3>';
    
    if (productResults.length === 0 && brandResults.length === 0) {
        html += '<p>لا توجد نتائج للبحث</p>';
    } else {
        if (productResults.length > 0) {
            html += '<h4>المنتجات</h4><ul>';
            productResults.forEach(product => {
                html += `<li>${product.name} - ${product.categories.name}</li>`;
            });
            html += '</ul>';
        }
        
        if (brandResults.length > 0) {
            html += '<h4>الماركات</h4><ul>';
            brandResults.forEach(brand => {
                html += `<li>${brand.name} - ${brand.products.name} - $${brand.price_in_dollars}</li>`;
            });
            html += '</ul>';
        }
    }
    
    searchResults.innerHTML = html;
}

// Update dashboard statistics
function updateDashboardStats() {
    document.getElementById('categoriesCount').textContent = categories.length;
    document.getElementById('productsCount').textContent = products.length;
    document.getElementById('brandsCount').textContent = brands.length;
    document.getElementById('exchangeRate').textContent = currentDollarRate || 'غير محدد';
}

// Show notification
function showNotification(message, type = 'info') {
    notification.textContent = message;
    notification.className = `notification ${type} show`;
    
    setTimeout(() => {
        notification.classList.remove('show');
    }, 3000);
}

// Add this function to handle brand export
/* async function exportBrandsToFile() {
    try {
        // Show loading state
        const exportBtn = document.getElementById('exportBrandsBtn');
        const originalText = exportBtn.textContent;
        exportBtn.textContent = 'جاري التصدير...';
        exportBtn.disabled = true;

        // Ensure brands are loaded
        if (brands.length === 0) {
            await loadBrands();
        }

        // Create the text content
        let textContent = `قائمة الماركات - ${new Date().toLocaleDateString('ar-SA')}\n`;
        textContent += '='.repeat(50) + '\n\n';
        
        brands.forEach((brand, index) => {
            const priceInSYP = currentDollarRate ? (brand.price_in_dollars * currentDollarRate).toFixed(2) : 'غير محسوب';
            
            textContent += `الماركة ${index + 1}:\n`;
            textContent += `  الاسم: ${brand.name}\n`;
            textContent += `  المنتج: ${brand.products.name}\n`;
            textContent += `  السعر بالدولار: $${brand.price_in_dollars}\n`;
            textContent += `  السعر بالليرة: ${priceInSYP} ل.س\n`;
            textContent += `  تاريخ الإضافة: ${new Date(brand.created_at).toLocaleDateString('ar-SA')}\n`;
            textContent += '-'.repeat(30) + '\n\n';
        });
        
        textContent += `\nإجمالي عدد الماركات: ${brands.length}\n`;
        textContent += `سعر الدولار المستخدم: ${currentDollarRate} ل.س`;

        // Create and download the file
        const blob = new Blob([textContent], { type: 'text/plain; charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `brands_export_${new Date().toISOString().split('T')[0]}.txt`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        // Restore button state
        exportBtn.textContent = originalText;
        exportBtn.disabled = false;

        showNotification('تم تصدير الماركات بنجاح', 'success');
    } catch (error) {
        console.error('Error exporting brands:', error);
        showNotification('خطأ في تصدير الماركات: ' + error.message, 'error');
        
        // Restore button state even on error
        const exportBtn = document.getElementById('exportBrandsBtn');
        exportBtn.textContent = 'تصدير الماركات إلى ملف نصي';
        exportBtn.disabled = false;
    }
} */

// Enhanced export function with mobile sharing support
async function exportBrandsToFile() {
    try {
        const exportBtn = document.getElementById('exportBrandsBtn');
        const originalText = exportBtn.textContent;
        exportBtn.textContent = 'جاري التصدير...';
        exportBtn.disabled = true;

        if (brands.length === 0) {
            await loadBrands();
        }

        let textContent = `قائمة الماركات - ${new Date().toLocaleDateString('ar-SA')}\n`;
        textContent += '='.repeat(50) + '\n\n';
        
        brands.forEach((brand, index) => {
            const priceInSYP = currentDollarRate ? (brand.price_in_dollars * currentDollarRate).toFixed(2) : 'غير محسوب';
            
            textContent += `الماركة ${index + 1}:\n`;
            textContent += `  الاسم: ${brand.name}\n`;
            textContent += `  المنتج: ${brand.products.name}\n`;
            textContent += `  السعر بالدولار: $${brand.price_in_dollars}\n`;
            textContent += `  السعر بالليرة: ${priceInSYP} ل.س\n`;
            textContent += `  تاريخ الإضافة: ${new Date(brand.created_at).toISOString()}\n`;
            textContent += '-'.repeat(30) + '\n\n';
        });
        
        textContent += `\nإجمالي عدد الماركات: ${brands.length}\n`;
        textContent += `سعر الدولار المستخدم: ${currentDollarRate} ل.س`;

        // Check if Web Share API is available (for mobile devices)
        if (navigator.share) {
            try {
                const blob = new Blob([textContent], { type: 'text/plain' });
                const file = new File([blob], `brands_export_${new Date().toISOString().split('T')[0]}.txt`, { 
                    type: 'text/plain' 
                });
                
                await navigator.share({
                    files: [file],
                    title: 'تصدير الماركات',
                    text: 'ملف تصدير الماركات'
                });
                
                showNotification('تم مشاركة ملف الماركات بنجاح', 'success');
            } catch (shareError) {
                // If sharing fails, fall back to download
                console.log('Sharing failed, falling back to download:', shareError);
                downloadTextFile(textContent);
            }
        } else {
            // Fallback for browsers that don't support Web Share API
            downloadTextFile(textContent);
        }

        exportBtn.textContent = originalText;
        exportBtn.disabled = false;

    } catch (error) {
        console.error('Error exporting brands:', error);
        showNotification('خطأ في تصدير الماركات: ' + error.message, 'error');
        
        const exportBtn = document.getElementById('exportBrandsBtn');
        exportBtn.textContent = 'تصدير الماركات إلى ملف نصي';
        exportBtn.disabled = false;
    }
}

// Helper function for file download
function downloadTextFile(textContent) {
    const blob = new Blob([textContent], { type: 'text/plain; charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brands_export_${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showNotification('تم تحميل ملف الماركات بنجاح', 'success');
}

// Make functions available globally for onclick handlers
window.deleteCategory = deleteCategory;
window.deleteProduct = deleteProduct;
window.deleteBrand = deleteBrand;
