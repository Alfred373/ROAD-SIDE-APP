/* Application Orchestration & Bootstrapping - app.js */

document.addEventListener('DOMContentLoaded', () => {
  RescuApp.init();
});

const RescuApp = {
  activeRole: 'customer', // 'customer' or 'provider'
  activeView: 'home', // customer active tab
  
  init() {
    // 1. Initialize Sub-Controllers
    RescuCustomer.init();
    RescuProvider.init();
    
    // 2. Load and Apply Stored Theme
    this.applyTheme();
    
    // 3. Set Up Global Layout Listeners
    this.setupGlobalEvents();
    
    // 4. Default view display
    this.switchRole(this.activeRole);
    this.switchCustomerView('dashboard');
    
    showToast('RescuMe Active', 'GPS communication channels initialized in Los Angeles grid area.', 'info');
  },
  
  applyTheme() {
    const theme = RescuState.getTheme();
    document.documentElement.setAttribute('data-theme', theme);
    this.updateThemeButtonUI(theme);
  },
  
  toggleTheme() {
    const current = RescuState.getTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    RescuState.setTheme(next);
    this.updateThemeButtonUI(next);
    
    // Notify maps if initialized
    if (RescuCustomer.wizardMap) RescuCustomer.wizardMap.setTheme(next);
    if (RescuCustomer.trackingMap) RescuCustomer.trackingMap.setTheme(next);
    if (RescuProvider.providerMap) RescuProvider.providerMap.setTheme(next);
    
    showToast('Theme Changed', `Switched layout to ${next} theme.`, 'info');
  },
  
  updateThemeButtonUI(theme) {
    const btn = document.getElementById('theme-toggle-btn');
    if (!btn) return;
    
    if (theme === 'dark') {
      btn.innerHTML = `
        <svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24">
          <path d="M12,18C11.11,18 10.26,17.8 9.5,17.45C11.56,16.5 13,14.42 13,12C13,9.58 11.56,7.5 9.5,6.55C10.26,6.2 11.11,6 12,6A6,6 0 0,1 18,12A6,6 0 0,1 12,18M20,8.69V4H15.31L12,0.69L8.69,4H4V8.69L0.69,12L4,15.31V20H8.69L12,23.31L15.31,20H20V15.31L23.31,12L20,8.69Z"/>
        </svg>
      `;
    } else {
      btn.innerHTML = `
        <svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24">
          <path d="M12, 18C8.69,18 6,15.31 6,12C6,8.69 8.69,6 12,6C15.31,6 18,8.69 18,12C18,15.31 15.31,18 12,18M20,8.69V4H15.31L12,0.69L8.69,4H4V8.69L0.69,12L4,15.31V20H8.69L12,23.31L15.31,20H20V15.31L23.31,12L20,8.69Z"/>
        </svg>
      `;
    }
  },
  
  setupGlobalEvents() {
    // --- ROLE SWAP TOGGLERS ---
    document.getElementById('btn-role-customer').addEventListener('click', () => {
      this.switchRole('customer');
    });
    
    document.getElementById('btn-role-provider').addEventListener('click', () => {
      this.switchRole('provider');
    });
    
    // --- THEME SWAPPER ---
    document.getElementById('theme-toggle-btn').addEventListener('click', () => {
      this.toggleTheme();
    });
    
    // --- NAV LINK TABS (Driver View Routing) ---
    document.querySelectorAll('#view-customer-nav .nav-link').forEach(link => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const view = e.target.dataset.view;
        this.switchCustomerView(view);
      });
    });
    
    // --- APP-WIDE STORAGE LISTENER (Trigger general updates) ---
    window.addEventListener('rescuStateChange', (e) => {
      const { key, crossTab } = e.detail;
      
      // If active requests change across tabs, we want to broadcast toasts!
      if (key === 'rescu_requests' && crossTab) {
        const activeReq = RescuState.getActiveRequest();
        
        if (this.activeRole === 'customer') {
          if (activeReq) {
            showToast('Active Job Update', `Status: ${activeReq.status.replace('_', ' ')}`, 'info');
          }
        } else if (this.activeRole === 'provider') {
          showToast('Job Board Update', 'Roadside request logs modified.', 'info');
        }
      }
    });
  },
  
  switchRole(role) {
    this.activeRole = role;
    
    const slider = document.getElementById('role-btn-slider');
    const custBtn = document.getElementById('btn-role-customer');
    const provBtn = document.getElementById('btn-role-provider');
    
    const customerFrame = document.getElementById('frame-customer-role');
    const providerFrame = document.getElementById('frame-provider-role');
    
    // UI Slider Positioning
    if (role === 'customer') {
      slider.style.left = '3px';
      custBtn.classList.add('active');
      provBtn.classList.remove('active');
      
      customerFrame.classList.add('active-view');
      providerFrame.classList.remove('active-view');
      
      // Sync Customer Active State
      RescuCustomer.checkActiveRequestState();
    } else {
      slider.style.left = 'calc(50% - 3px)';
      custBtn.classList.remove('active');
      provBtn.classList.add('active');
      
      customerFrame.classList.remove('active-view');
      providerFrame.classList.add('active-view');
      
      // Sync Provider Job board and graphs
      RescuProvider.renderJobBoard();
      RescuProvider.renderAnalytics();
    }
    
    showToast('Role Switched', `Active Profile: ${role === 'customer' ? 'Driver Account' : 'Rescue Contractor'}`, 'info');
  },
  
  switchCustomerView(viewName) {
    this.activeView = viewName;
    
    // Navbar visual update
    document.querySelectorAll('#view-customer-nav .nav-link').forEach(link => {
      if (link.dataset.view === viewName) {
        link.classList.add('active');
      } else {
        link.classList.remove('active');
      }
    });
    
    // Toggle displays
    const dashboard = document.getElementById('customer-panel-dashboard');
    const garage = document.getElementById('customer-panel-garage');
    const history = document.getElementById('customer-panel-history');
    
    if (!dashboard || !garage || !history) return;
    
    dashboard.style.display = viewName === 'dashboard' ? 'block' : 'none';
    garage.style.display = viewName === 'garage' ? 'block' : 'none';
    history.style.display = viewName === 'history' ? 'block' : 'none';
    
    // Specific updates
    if (viewName === 'garage') {
      RescuCustomer.renderGarage();
    } else if (viewName === 'history') {
      RescuCustomer.renderHistory();
    } else if (viewName === 'dashboard') {
      RescuCustomer.checkActiveRequestState();
    }
  }
};

// --- GLOBAL TOAST SYSTEM ---
function showToast(title, message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  
  const toastId = 'toast_' + Date.now();
  
  // Icon configurations
  const svgIcons = {
    info: '<svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24"><path d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>',
    success: '<svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24"><path d="M12,2C6.48,2 2,6.48 2,12C2,17.52 6.48,22 12,22C17.52,22 22,17.52 22,12C22,6.48 17.52,2 12,2M10,17L5,12L6.41,10.59L10,14.17L17.59,6.58L19,8L10,17Z"/></svg>',
    danger: '<svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24"><path d="M11,15H13V17H11V15M11,7H13V13H11V7M12,2C6.47,2 2,6.5 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20Z"/></svg>'
  };
  
  const toastHTML = `
    <div class="toast toast-${type}" id="${toastId}">
      <div class="toast-icon toast-icon-${type}">
        ${svgIcons[type]}
      </div>
      <div class="toast-content">
        <div class="toast-title">${title}</div>
        <div class="toast-message">${message}</div>
      </div>
      <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
    </div>
  `;
  
  container.insertAdjacentHTML('beforeend', toastHTML);
  const element = document.getElementById(toastId);
  
  // Animate Entrance
  setTimeout(() => {
    element.classList.add('toast-show');
  }, 10);
  
  // Auto Destruction
  setTimeout(() => {
    element.classList.remove('toast-show');
    setTimeout(() => {
      if (element) element.remove();
    }, 450);
  }, 4000);
}
