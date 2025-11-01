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
let isOnline = navigator.onLine;
let pendingActions = [];

// DOM Elements
const loginScreen = document.getElementById('loginScreen');
const app = document.getElementById('app');
const loginForm = document.getElementById('loginForm');
const logoutBtn = document.getElementById('logoutBtn');
const navLinks = document.querySelectorAll('.nav-link');
const tabContents = document.querySelectorAll('.tab-content');
const notification = document.getElementById('notification');

// Database names for offline storage
const OFFLINE_DB = {
  CATEGORIES: 'offline_categories',
  PRODUCTS: 'offline_products',
  BRANDS: 'offline_brands',
  DOLLAR_RATES: 'offline_dollar_rates',
  PENDING_ACTIONS: 'offline_pending_actions',
  SYNC_QUEUE: 'offline_sync_queue'
};

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    try {
        // Initialize IndexedDB for offline storage
        initIndexedDB().then(() => {
            console.log('IndexedDB initialized for offline storage');
        });
        
        // Check network status
        updateNetworkStatus();
        window.addEventListener('online', handleOnline);
        window.addEventListener('offline', handleOffline);
        
        // Check if user is already logged in
        checkAuthState();
        
        // Setup event listeners
        setupEventListeners();
    } catch (error) {
        console.log('Initialization error:', error.message);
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

// IndexedDB initialization
function initIndexedDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ProductAdminDB', 1);
        
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
        
        request.onupgradeneeded = (event) => {
            const db = event.target.result;
            
            // Create object stores for all data types
            if (!db.objectStoreNames.contains(OFFLINE_DB.CATEGORIES)) {
                db.createObjectStore(OFFLINE_DB.CATEGORIES, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_DB.PRODUCTS)) {
                db.createObjectStore(OFFLINE_DB.PRODUCTS, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_DB.BRANDS)) {
                db.createObjectStore(OFFLINE_DB.BRANDS, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_DB.DOLLAR_RATES)) {
                db.createObjectStore(OFFLINE_DB.DOLLAR_RATES, { keyPath: 'id' });
            }
            if (!db.objectStoreNames.contains(OFFLINE_DB.SYNC_QUEUE)) {
                const syncStore = db.createObjectStore(OFFLINE_DB.SYNC_QUEUE, { 
                    keyPath: 'id', 
                    autoIncrement: true 
                });
                syncStore.createIndex('timestamp', 'timestamp', { unique: false });
            }
        };
    });
}

// Save data to IndexedDB
function saveToIndexedDB(storeName, data) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ProductAdminDB');
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction([storeName], 'readwrite');
            const store = transaction.objectStore(storeName);
            
            // Clear existing data and add new data
            const clearRequest = store.clear();
            clearRequest.onsuccess = () => {
                if (Array.isArray(data)) {
                    data.forEach(item => {
                        store.add(item);
                    });
                } else {
                    store.add(data);
                }
                resolve();
            };
            clearRequest.onerror = () => reject(clearRequest.error);
        };
        request.onerror = () => reject(request.error);
    });
}

// Load data from IndexedDB
function loadFromIndexedDB(storeName) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ProductAdminDB');
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction([storeName], 'readonly');
            const store = transaction.objectStore(storeName);
            const getAllRequest = store.getAll();
            
            getAllRequest.onsuccess = () => resolve(getAllRequest.result);
            getAllRequest.onerror = () => reject(getAllRequest.error);
        };
        request.onerror = () => reject(request.error);
    });
}

// Add action to sync queue
function addToSyncQueue(action) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ProductAdminDB');
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction([OFFLINE_DB.SYNC_QUEUE], 'readwrite');
            const store = transaction.objectStore(OFFLINE_DB.SYNC_QUEUE);
            
            const syncItem = {
                ...action,
                timestamp: new Date().getTime(),
                status: 'pending'
            };
            
            const addRequest = store.add(syncItem);
            addRequest.onsuccess = () => resolve(addRequest.result);
            addRequest.onerror = () => reject(addRequest.error);
        };
        request.onerror = () => reject(request.error);
    });
}

// Process sync queue when online
async function processSyncQueue() {
    if (!isOnline) return;
    
    try {
        const pendingActions = await loadFromIndexedDB(OFFLINE_DB.SYNC_QUEUE);
        
        for (const action of pendingActions) {
            try {
                let result;
                
                switch (action.type) {
                    case 'ADD_CATEGORY':
                        result = await supabase
                            .from('categories')
                            .insert([action.data])
                            .select();
                        break;
                        
                    case 'ADD_PRODUCT':
                        result = await supabase
                            .from('products')
                            .insert([action.data])
                            .select();
                        break;
                        
                    case 'ADD_BRAND':
                        result = await supabase
                            .from('brands')
                            .insert([action.data])
                            .select();
                        break;
                        
                    case 'UPDATE_EXCHANGE_RATE':
                        result = await supabase
                            .from('dollar_rates')
                            .insert([action.data])
                            .select();
                        break;
                        
                    case 'DELETE_CATEGORY':
                        result = await supabase
                            .from('categories')
                            .delete()
                            .eq('id', action.id);
                        break;
                        
                    case 'DELETE_PRODUCT':
                        result = await supabase
                            .from('products')
                            .delete()
                            .eq('id', action.id);
                        break;
                        
                    case 'DELETE_BRAND':
                        result = await supabase
                            .from('brands')
                            .delete()
                            .eq('id', action.id);
                        break;
                }
                
                if (result.error) throw result.error;
                
                // Remove successful action from queue
                await removeFromSyncQueue(action.id);
                
            } catch (error) {
                console.error('Failed to sync action:', action, error);
                // Keep in queue for retry
            }
        }
        
        // Reload data after sync
        if (pendingActions.length > 0) {
            await loadInitialData();
            showNotification('تم مزامنة البيانات مع الخادم', 'success');
        }
        
    } catch (error) {
        console.error('Error processing sync queue:', error);
    }
}

// Remove action from sync queue
function removeFromSyncQueue(actionId) {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('ProductAdminDB');
        request.onsuccess = (event) => {
            const db = event.target.result;
            const transaction = db.transaction([OFFLINE_DB.SYNC_QUEUE], 'readwrite');
            const store = transaction.objectStore(OFFLINE_DB.SYNC_QUEUE);
            
            const deleteRequest = store.delete(actionId);
            deleteRequest.onsuccess = () => resolve();
            deleteRequest.onerror = () => reject(deleteRequest.error);
        };
        request.onerror = () => reject(request.error);
    });
}

// Network status handlers
function updateNetworkStatus() {
    const statusElement = document.getElementById('networkStatus') || createNetworkStatusElement();
    statusElement.textContent = isOnline ? '🟢 متصل بالإنترنت' : '🔴 غير متصل';
    statusElement.className = `network-status ${isOnline ? 'online' : 'offline'}`;
}

function createNetworkStatusElement() {
    const statusElement = document.createElement('div');
    statusElement.id = 'networkStatus';
    statusElement.className = 'network-status';
    document.body.appendChild(statusElement);
    return statusElement;
}

function handleOnline() {
    isOnline = true;
    updateNetworkStatus();
    showNotification('تم استعادة الاتصال بالإنترنت', 'success');
    processSyncQueue();
}

function handleOffline() {
    isOnline = false;
    updateNetworkStatus();
    showNotification('أنت غير متصل بالإنترنت، سيتم حفظ البيانات محلياً', 'warning');
}

// Check authentication state
async function checkAuthState() {
    if (isOnline) {
        const { data: { session } } = await supabase.auth.getSession();
        
        if (session) {
            currentUser = session.user;
            showApp();
            await loadInitialData();
        } else {
            showLogin();
        }
    } else {
        // Offline mode - try to load from local storage
        const offlineUser = localStorage.getItem('offline_user');
        if (offlineUser) {
            currentUser = JSON.parse(offlineUser);
            showApp();
            await loadInitialDataFromOffline();
        } else {
            showLogin();
        }
    }
}

// Load initial data from offline storage
async function loadInitialDataFromOffline() {
    try {
        categories = await loadFromIndexedDB(OFFLINE_DB.CATEGORIES) || [];
        products = await loadFromIndexedDB(OFFLINE_DB.PRODUCTS) || [];
        brands = await loadFromIndexedDB(OFFLINE_DB.BRANDS) || [];
        dollarRates = await loadFromIndexedDB(OFFLINE_DB.DOLLAR_RATES) || [];
        
        if (dollarRates.length > 0) {
            currentDollarRate = parseFloat(dollarRates[0].rate);
        }
        
        updateDashboardStats();
        displayCategories();
        displayProducts();
        displayBrands();
        displayExchangeRates();
        updateCategoryDropdown();
        updateProductDropdown();
        
        showNotification('جاري العمل في وضع عدم الاتصال', 'warning');
    } catch (error) {
        console.error('Error loading offline data:', error);
        showNotification('خطأ في تحميل البيانات المحلية', 'error');
    }
}

// Load initial data for dashboard
async function loadInitialData() {
    if (isOnline) {
        await Promise.all([
            loadCategories(),
            loadProducts(),
            loadBrands(),
            loadExchangeRates()
        ]);
    } else {
        await loadInitialDataFromOffline();
    }
    
    updateDashboardStats();
}

// Modified load functions with offline support
async function loadCategories() {
    try {
        if (isOnline) {
            const { data, error } = await supabase
                .from('categories')
                .select('*')
                .order('created_at', { ascending: false });
            
            if (error) throw error;
            
            categories = data;
            await saveToIndexedDB(OFFLINE_DB.CATEGORIES, categories);
        } else {
            categories = await loadFromIndexedDB(OFFLINE_DB.CATEGORIES) || [];
        }
        
        displayCategories();
        updateCategoryDropdown();
    } catch (error) {
        console.error('Error loading categories:', error);
        // Fallback to offline data
        categories = await loadFromIndexedDB(OFFLINE_DB.CATEGORIES) || [];
        displayCategories();
        updateCategoryDropdown();
        if (isOnline) {
            showNotification('خطأ في تحميل الفئات: ' + error.message, 'error');
        }
    }
}

// Similar modifications for other load functions (loadProducts, loadBrands, loadExchangeRates)
// ... [Apply the same pattern to all load functions]

// Modified add functions with offline support
async function handleAddCategory(e) {
    e.preventDefault();
    
    const name = document.getElementById('categoryName').value;
    const description = document.getElementById('categoryDescription').value;
    
    const categoryData = { 
        name, 
        description,
        created_at: new Date().toISOString(),
        id: 'local_' + Date.now() // Temporary local ID
    };
    
    try {
        if (isOnline) {
            const { data, error } = await supabase
                .from('categories')
                .insert([{ name, description }])
                .select();
            
            if (error) throw error;
            
            categories.unshift(data[0]);
            await saveToIndexedDB(OFFLINE_DB.CATEGORIES, categories);
        } else {
            // Offline: add to local storage and sync queue
            categories.unshift(categoryData);
            await saveToIndexedDB(OFFLINE_DB.CATEGORIES, categories);
            await addToSyncQueue({
                type: 'ADD_CATEGORY',
                data: { name, description }
            });
        }
        
        displayCategories();
        updateCategoryDropdown();
        updateDashboardStats();
        
        document.getElementById('categoryForm').reset();
        showNotification(
            isOnline ? 'تم إضافة الفئة بنجاح' : 'تم إضافة الفئة محلياً وسيتم المزامنة عند الاتصال',
            'success'
        );
    } catch (error) {
        showNotification('خطأ في إضافة الفئة: ' + error.message, 'error');
    }
}

// Similar modifications for other add functions (handleAddProduct, handleAddBrand, handleUpdateExchangeRate)
// ... [Apply the same pattern to all add functions]

// Modified delete functions with offline support
async function deleteCategory(id) {
    if (!confirm('هل أنت متأكد من حذف هذه الفئة؟')) return;
    
    try {
        if (isOnline) {
            const { error } = await supabase
                .from('categories')
                .delete()
                .eq('id', id);
            
            if (error) throw error;
        } else {
            // Add to sync queue for offline
            await addToSyncQueue({
                type: 'DELETE_CATEGORY',
                id: id
            });
        }
        
        categories = categories.filter(cat => cat.id !== id);
        await saveToIndexedDB(OFFLINE_DB.CATEGORIES, categories);
        displayCategories();
        updateCategoryDropdown();
        updateDashboardStats();
        
        showNotification(
            isOnline ? 'تم حذف الفئة بنجاح' : 'تم حذف الفئة محلياً وسيتم المزامنة عند الاتصال',
            'success'
        );
    } catch (error) {
        showNotification('خطأ في حذف الفئة: ' + error.message, 'error');
    }
}

// Similar modifications for other delete functions (deleteProduct, deleteBrand)
// ... [Apply the same pattern to all delete functions]

// Keep the rest of your existing functions (displayCategories, displayProducts, etc.)
// ... [Your existing display and utility functions remain the same]

// Make functions available globally for onclick handlers
window.deleteCategory = deleteCategory;
window.deleteProduct = deleteProduct;
window.deleteBrand = deleteBrand;