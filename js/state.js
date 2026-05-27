/* State Management & Database Operations - state.js */

const DB_KEYS = {
  VEHICLES: 'rescu_vehicles',
  REQUESTS: 'rescu_requests',
  USER: 'rescu_user_profile',
  CHAT: 'rescu_chat_messages',
  THEME: 'rescu_theme'
};

// Initial Seed Data if LocalStorage is empty
const MOCK_VEHICLES = [
  { id: 'veh_1', make: 'Tesla', model: 'Model 3', year: 2021, color: 'Midnight Silver', plate: 'ELEC-99X' },
  { id: 'veh_2', make: 'Ford', model: 'F-150 Raptor', year: 2019, color: 'Ruby Red', plate: 'RAPT-4X4' }
];

const MOCK_REQUESTS = [
  {
    id: 'req_seed_1',
    serviceType: 'battery',
    vehicleId: 'veh_1',
    vehicleDetails: '2021 Tesla Model 3 - Midnight Silver (ELEC-99X)',
    location: { name: 'Sunset Boulevard & Vine St, Los Angeles', x: 280, y: 150 },
    notes: 'Left headlights on, battery completely flat.',
    status: 'completed',
    createdAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days ago
    completedAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000 + 45 * 60 * 1000).toISOString(),
    providerName: 'Marcus Vance',
    providerPhone: '+1 (555) 302-8844',
    rating: 5,
    cost: 85.00
  }
];

const MOCK_USER = {
  name: 'Alex Mercer',
  email: 'alex.mercer@gmail.com',
  phone: '+1 (555) 902-1234',
  memberSince: 'Oct 2024'
};

// Initial state bootstrapping
function initDatabase() {
  if (!localStorage.getItem(DB_KEYS.VEHICLES)) {
    localStorage.setItem(DB_KEYS.VEHICLES, JSON.stringify(MOCK_VEHICLES));
  }
  if (!localStorage.getItem(DB_KEYS.REQUESTS)) {
    localStorage.setItem(DB_KEYS.REQUESTS, JSON.stringify(MOCK_REQUESTS));
  }
  if (!localStorage.getItem(DB_KEYS.USER)) {
    localStorage.setItem(DB_KEYS.USER, JSON.stringify(MOCK_USER));
  }
  if (!localStorage.getItem(DB_KEYS.CHAT)) {
    localStorage.setItem(DB_KEYS.CHAT, JSON.stringify([]));
  }
  if (!localStorage.getItem(DB_KEYS.THEME)) {
    localStorage.setItem(DB_KEYS.THEME, 'dark');
  }
}

// Initialize database
initDatabase();

// --- STATE GETTERS & SETTERS ---

const RescuState = {
  // Theme management
  getTheme() {
    return localStorage.getItem(DB_KEYS.THEME) || 'dark';
  },
  
  setTheme(theme) {
    localStorage.setItem(DB_KEYS.THEME, theme);
    document.documentElement.setAttribute('data-theme', theme);
  },

  // User Profile
  getUser() {
    return JSON.parse(localStorage.getItem(DB_KEYS.USER));
  },

  updateUser(profileData) {
    localStorage.setItem(DB_KEYS.USER, JSON.stringify(profileData));
    this.broadcastStateChange(DB_KEYS.USER);
  },

  // Vehicle Management
  getVehicles() {
    return JSON.parse(localStorage.getItem(DB_KEYS.VEHICLES)) || [];
  },

  addVehicle(vehicle) {
    const vehicles = this.getVehicles();
    const newVehicle = {
      id: 'veh_' + Date.now(),
      ...vehicle
    };
    vehicles.push(newVehicle);
    localStorage.setItem(DB_KEYS.VEHICLES, JSON.stringify(vehicles));
    this.broadcastStateChange(DB_KEYS.VEHICLES);
    return newVehicle;
  },

  deleteVehicle(vehicleId) {
    const vehicles = this.getVehicles();
    const updated = vehicles.filter(v => v.id !== vehicleId);
    localStorage.setItem(DB_KEYS.VEHICLES, JSON.stringify(updated));
    this.broadcastStateChange(DB_KEYS.VEHICLES);
  },

  // Roadside Requests
  getRequests() {
    return JSON.parse(localStorage.getItem(DB_KEYS.REQUESTS)) || [];
  },

  getActiveRequest() {
    const requests = this.getRequests();
    // Return the first active request (pending, assigned, en_route, arrived)
    return requests.find(r => ['pending', 'assigned', 'en_route', 'arrived'].includes(r.status));
  },

  addRequest(requestData) {
    const requests = this.getRequests();
    const newRequest = {
      id: 'req_' + Date.now(),
      status: 'pending',
      createdAt: new Date().toISOString(),
      cost: this.calculateEstimatedCost(requestData.serviceType),
      ...requestData
    };
    requests.push(newRequest);
    localStorage.setItem(DB_KEYS.REQUESTS, JSON.stringify(requests));
    this.broadcastStateChange(DB_KEYS.REQUESTS, newRequest);
    return newRequest;
  },

  updateRequestStatus(requestId, status, additionalFields = {}) {
    const requests = this.getRequests();
    const requestIndex = requests.findIndex(r => r.id === requestId);
    if (requestIndex !== -1) {
      const updatedRequest = {
        ...requests[requestIndex],
        status: status,
        ...additionalFields
      };
      
      if (status === 'completed') {
        updatedRequest.completedAt = new Date().toISOString();
      }
      
      requests[requestIndex] = updatedRequest;
      localStorage.setItem(DB_KEYS.REQUESTS, JSON.stringify(requests));
      this.broadcastStateChange(DB_KEYS.REQUESTS, updatedRequest);
      return updatedRequest;
    }
    return null;
  },

  calculateEstimatedCost(serviceType) {
    const rates = {
      tow: 120.00,
      battery: 75.00,
      tire: 65.00,
      fuel: 45.00,
      lockout: 80.00,
      mechanical: 95.00
    };
    return rates[serviceType] || 50.00;
  },

  // Simulated Chat Messaging
  getChatMessages(requestId) {
    const allMessages = JSON.parse(localStorage.getItem(DB_KEYS.CHAT)) || [];
    return allMessages.filter(m => m.requestId === requestId);
  },

  addChatMessage(requestId, sender, text) {
    const allMessages = JSON.parse(localStorage.getItem(DB_KEYS.CHAT)) || [];
    const newMessage = {
      id: 'msg_' + Date.now(),
      requestId,
      sender, // 'customer' or 'provider'
      text,
      timestamp: new Date().toISOString()
    };
    allMessages.push(newMessage);
    localStorage.setItem(DB_KEYS.CHAT, JSON.stringify(allMessages));
    this.broadcastStateChange(DB_KEYS.CHAT, newMessage);
    return newMessage;
  },

  // Cross-Tab Event System
  broadcastStateChange(key, details = {}) {
    // Standard custom event for active tab operations
    const event = new CustomEvent('rescuStateChange', {
      detail: { key, data: details }
    });
    window.dispatchEvent(event);
  }
};

// Listen to local storage changes from OTHER windows/tabs
window.addEventListener('storage', (e) => {
  if (Object.values(DB_KEYS).includes(e.key)) {
    // Parse changes
    let data = null;
    try {
      data = JSON.parse(e.newValue);
    } catch (err) {
      data = e.newValue;
    }
    
    // Dispatch state change event to trigger local tab UI update
    const event = new CustomEvent('rescuStateChange', {
      detail: { key: e.key, data: data, crossTab: true }
    });
    window.dispatchEvent(event);
  }
});
