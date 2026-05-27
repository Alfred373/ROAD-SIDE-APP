/* Provider Interface Controller - provider.js */

const RescuProvider = {
  providerMap: null,
  activeRequestId: null,
  
  init() {
    this.renderJobBoard();
    this.renderAnalytics();
    this.setupEventListeners();
  },
  
  setupEventListeners() {
    // --- CHAT SUBMIT ---
    const providerChatForm = document.getElementById('provider-chat-form-submit');
    if (providerChatForm) {
      providerChatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.sendProviderChatMessage();
      });
    }
    
    // --- LISTEN TO STATE CHANGES (Cross-Tab Sync) ---
    window.addEventListener('rescuStateChange', (e) => {
      const { key } = e.detail;
      if (key === 'rescu_requests') {
        this.renderJobBoard();
        this.renderAnalytics();
      } else if (key === 'rescu_chat_messages') {
        const activeReq = this.getProviderActiveRequest();
        if (activeReq) {
          this.renderChatMessages(activeReq.id);
        }
      }
    });

    // Handle incoming truck arrival
    window.addEventListener('rescuTruckArrived', () => {
      const activeReq = this.getProviderActiveRequest();
      if (activeReq && activeReq.status === 'en_route') {
        // Instant sync status
        this.updateJobStatus(activeReq.id, 'arrived');
        showToast('Destination Arrived', 'You have successfully arrived at the vehicle.', 'success');
      }
    });
  },
  
  getProviderActiveRequest() {
    const requests = RescuState.getRequests();
    // Return request currently handled by Marcus Vance that is not yet completed
    return requests.find(r => 
      r.providerName === 'Marcus Vance' && 
      ['assigned', 'en_route', 'arrived'].includes(r.status)
    );
  },
  
  renderJobBoard() {
    const requests = RescuState.getRequests();
    const activeJob = this.getProviderActiveRequest();
    
    const boardContainer = document.getElementById('provider-job-board-container');
    if (!boardContainer) return;
    
    // CASE 1: Marcus is currently on an active job!
    if (activeJob) {
      this.activeRequestId = activeJob.id;
      this.renderActiveJobControl(activeJob, boardContainer);
      return;
    }
    
    // CASE 2: No active job, show pending requests queue
    this.activeRequestId = null;
    const pendingJobs = requests.filter(r => r.status === 'pending');
    
    if (pendingJobs.length === 0) {
      boardContainer.innerHTML = `
        <div class="glass-panel" style="text-align: center; padding: 3rem 1.5rem; color: var(--text-secondary);">
          <div class="pulse-dot" style="margin: 0 auto 1.5rem auto; width: 14px; height: 14px; background: var(--color-primary);"></div>
          <h3 style="margin-bottom: 0.5rem;">RescuMe Radio Channels Online</h3>
          <p style="font-size: var(--text-sm); color: var(--text-muted)">Waiting for incoming roadside assistance requests in the Los Angeles grid area...</p>
        </div>
      `;
      
      if (this.providerMap) {
        this.providerMap.cancelSimulation();
        this.providerMap = null;
      }
      return;
    }
    
    // Renders the list of open requests
    boardContainer.innerHTML = '<h3 style="margin-bottom: 1rem;">Available Emergency Calls</h3>';
    
    pendingJobs.forEach(job => {
      const services = {
        tow: 'Flatbed Tow Request',
        battery: 'Battery Jump Start',
        tire: 'Flat Tire Swap',
        fuel: 'Fuel Delivery',
        lockout: 'Lockout Assist',
        mechanical: 'Mechanical Breakdown'
      };
      
      boardContainer.innerHTML += `
        <div class="job-card">
          <div class="job-card-header">
            <div style="display: flex; gap: 0.75rem; align-items: center;">
              <span class="history-badge badge-pending">Emergency</span>
              <h4 style="margin: 0;">${services[job.serviceType]}</h4>
            </div>
            <div style="font-weight: 700; color: var(--color-primary); font-size: var(--text-lg)">
              $${job.cost.toFixed(2)}
            </div>
          </div>
          <div class="job-card-body">
            <div class="job-detail-item">
              <div class="job-detail-item-icon">
                <svg viewBox="0 0 24 24"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7Z"/></svg>
              </div>
              <div class="job-detail-text">
                <h5>VEHICLE DETAILS</h5>
                <p>${job.vehicleDetails}</p>
              </div>
            </div>
            <div class="job-detail-item">
              <div class="job-detail-item-icon">
                <svg viewBox="0 0 24 24"><path d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z"/></svg>
              </div>
              <div class="job-detail-text">
                <h5>GPS LOCATION</h5>
                <p>${job.location.name}</p>
              </div>
            </div>
            <div class="job-detail-item" style="grid-column: 1 / -1;">
              <div class="job-detail-item-icon">
                <svg viewBox="0 0 24 24"><path d="M20,2H4C2.9,2 2,2.9 2,4V22L6,18H20C21.1,18 22,17.1 22,16V4C22,2.9 21.1,2 20,2M20,16H5.17L4,17.17V4H20V16Z"/></svg>
              </div>
              <div class="job-detail-text">
                <h5>CUSTOMER DESCRIPTION</h5>
                <p style="font-style: italic;">"${job.notes}"</p>
              </div>
            </div>
          </div>
          <div class="job-card-actions">
            <button class="btn btn-primary" onclick="RescuProvider.acceptJob('${job.id}')" style="width: 100%; font-size: var(--text-base);">
              Accept Emergency Call
            </button>
          </div>
        </div>
      `;
    });
  },
  
  acceptJob(requestId) {
    RescuState.updateRequestStatus(requestId, 'assigned', {
      providerName: 'Marcus Vance',
      providerPhone: '+1 (555) 302-8844'
    });
    
    showToast('Job Accepted!', 'Emergency coordinates mapped. Coordinate with the client.', 'success');
    this.renderJobBoard();
  },
  
  renderActiveJobControl(job, container) {
    const services = {
      tow: 'Flatbed Tow Assist',
      battery: 'Battery Jump Start',
      tire: 'Flat Tire Replacement',
      fuel: 'Emergency Fuel Dispatch',
      lockout: 'Vehicle Lockout Unlocked',
      mechanical: 'Roadside Diagnostic Analysis'
    };
    
    // Status Badge mappings
    const statusBadges = {
      assigned: '<span class="history-badge badge-assigned">Assigned</span>',
      en_route: '<span class="history-badge badge-en_route">En Route</span>',
      arrived: '<span class="history-badge badge-arrived">Arrived</span>'
    };
    
    container.innerHTML = `
      <div class="job-card active-job">
        <div class="job-card-header">
          <div style="display: flex; gap: 0.75rem; align-items: center;">
            ${statusBadges[job.status]}
            <h4 style="margin: 0;">${services[job.serviceType]}</h4>
          </div>
          <div style="font-weight: 700; color: var(--color-primary); font-size: var(--text-lg)">
            $${job.cost.toFixed(2)}
          </div>
        </div>
        
        <div class="job-card-body">
          <div class="job-detail-item">
            <div class="job-detail-item-icon"><svg viewBox="0 0 24 24"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7Z"/></svg></div>
            <div class="job-detail-text">
              <h5>CLIENT VEHICLE</h5>
              <p>${job.vehicleDetails}</p>
            </div>
          </div>
          <div class="job-detail-item">
            <div class="job-detail-item-icon"><svg viewBox="0 0 24 24"><path d="M12,11.5A2.5,2.5 0 0,1 9.5,9A2.5,2.5 0 0,1 12,6.5A2.5,2.5 0 0,1 14.5,9A2.5,2.5 0 0,1 12,11.5M12,2A7,7 0 0,0 5,9C5,14.25 12,22 12,22C12,22 19,14.25 19,9A7,7 0 0,0 12,2Z"/></svg></div>
            <div class="job-detail-text">
              <h5>GPS ADDRESS</h5>
              <p>${job.location.name}</p>
            </div>
          </div>
          <div class="job-detail-item" style="grid-column: 1 / -1; margin-bottom: 0.5rem;">
            <div class="job-detail-item-icon"><svg viewBox="0 0 24 24"><path d="M20,2H4C2.9,2 2,2.9 2,4V22L6,18H20C21.1,18 22,17.1 22,16V4C22,2.9 21.1,2 20,2M20,16H5.17L4,17.17V4H20V16Z"/></svg></div>
            <div class="job-detail-text">
              <h5>CLIENT REASON FOR CALL</h5>
              <p style="font-style: italic;">"${job.notes}"</p>
            </div>
          </div>
        </div>
        
        <!-- Live GPS simulation map -->
        <div class="map-outer-container">
          <canvas id="provider-map-canvas"></canvas>
          <div class="map-overlay-badge">
            <div class="pulse-dot"></div>
            Live GPS Tracking Simulation
          </div>
        </div>
        
        <!-- Action Status flow controllers -->
        <div class="job-card-actions" style="flex-wrap: wrap; gap: 0.5rem; justify-content: space-between;">
          <button class="btn btn-secondary" onclick="RescuProvider.sendPresetChat('On my way! Please turn on hazard lights.')">
            💬 Quick "On My Way"
          </button>
          
          <div style="display: flex; gap: 0.5rem;">
            ${job.status === 'assigned' ? `
              <button class="btn btn-primary" onclick="RescuProvider.updateJobStatus('${job.id}', 'en_route')">
                🚗 Start Driving (En Route)
              </button>
            ` : ''}
            
            ${job.status === 'en_route' ? `
              <button class="btn btn-secondary" onclick="RescuProvider.updateJobStatus('${job.id}', 'arrived')">
                📍 Arrived at Customer
              </button>
            ` : ''}
            
            ${job.status === 'arrived' ? `
              <button class="btn btn-primary" onclick="RescuProvider.completeJob('${job.id}')" style="background: var(--color-success); border-color: var(--color-success); color: white;">
                ✓ Resolve & Complete Job
              </button>
            ` : ''}
          </div>
        </div>
      </div>
      
      <!-- Split Chat Pane -->
      <div class="glass-panel" style="margin-top: 1.5rem; padding: 1.25rem;">
        <h4 style="margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem;">
          <svg style="width: 20px; height: 20px; fill: var(--color-primary);" viewBox="0 0 24 24"><path d="M20,2H4C2.9,2 2,2.9 2,4V22L6,18H20C21.1,18 22,17.1 22,16V4C22,2.9 21.1,2 20,2M20,16H5.17L4,17.17V4H20V16Z"/></svg>
          Client Live Chat
        </h4>
        <div class="chat-widget" style="height: 280px;">
          <div class="chat-body" id="provider-chat-messages-container">
            <!-- Populated dynamically -->
          </div>
          <form class="chat-footer" id="provider-chat-form-submit">
            <input type="text" class="chat-input" id="provider-chat-input-text" placeholder="Type response message..." autocomplete="off">
            <button type="submit" class="chat-send-btn">
              <svg viewBox="0 0 24 24"><path d="M2,21L23,12L2,3V10L17,12L2,14V21Z"/></svg>
            </button>
          </form>
        </div>
      </div>
    `;
    
    // Initialize & drive map
    setTimeout(() => {
      this.initializeProviderMap(job);
    }, 50);
    
    // Load chats
    this.renderChatMessages(job.id);
  },
  
  initializeProviderMap(job) {
    this.providerMap = new RescuMap('provider-map-canvas', {
      interactive: false,
      customerPin: job.location
    });
    
    if (['en_route', 'arrived'].includes(job.status)) {
      this.providerMap.startTruckSimulation(job.location, job.status);
    } else {
      this.providerMap.cancelSimulation();
      this.providerMap.draw();
    }
  },
  
  updateJobStatus(requestId, status) {
    RescuState.updateRequestStatus(requestId, status);
    showToast('Status Updated', `Rescue state changed to: ${status.replace('_', ' ')}`, 'info');
    this.renderJobBoard();
  },
  
  completeJob(requestId) {
    if (confirm('Verify vehicle services rendered. Invoice customer?')) {
      RescuState.updateRequestStatus(requestId, 'completed');
      showToast('Emergency Resolved', 'Rescue invoice generated. Transitioned client to feedback portal.', 'success');
      this.renderJobBoard();
      this.renderAnalytics();
    }
  },
  
  sendPresetChat(text) {
    if (!this.activeRequestId) return;
    RescuState.addChatMessage(this.activeRequestId, 'provider', text);
    this.renderChatMessages(this.activeRequestId);
    showToast('Reply Sent', 'Message sent to client.', 'success');
  },
  
  renderChatMessages(requestId) {
    const container = document.getElementById('provider-chat-messages-container');
    if (!container) return;
    
    const messages = RescuState.getChatMessages(requestId);
    
    if (messages.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); font-size: var(--text-xs);">
          No communications yet. Message the customer to establish arrival times.
        </div>
      `;
      return;
    }
    
    container.innerHTML = '';
    messages.forEach(msg => {
      const isSent = msg.sender === 'provider';
      const timeStr = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      container.innerHTML += `
        <div class="chat-bubble ${isSent ? 'chat-bubble-sent' : 'chat-bubble-received'}">
          ${escapeHTML(msg.text)}
          <span class="chat-time">${timeStr}</span>
        </div>
      `;
    });
    
    container.scrollTop = container.scrollHeight;
  },
  
  sendProviderChatMessage() {
    const input = document.getElementById('provider-chat-input-text');
    if (!input || !this.activeRequestId) return;
    
    const text = input.value.trim();
    if (!text) return;
    
    RescuState.addChatMessage(this.activeRequestId, 'provider', text);
    input.value = '';
    this.renderChatMessages(this.activeRequestId);
  },
  
  // --- ANALYTICS MODULE ---
  renderAnalytics() {
    const requests = RescuState.getRequests();
    const completed = requests.filter(r => r.status === 'completed');
    
    // Stats elements
    const statJobs = document.getElementById('prov-stat-jobs');
    const statEarnings = document.getElementById('prov-stat-earnings');
    const statRating = document.getElementById('prov-stat-rating');
    
    if (!statJobs || !statEarnings || !statRating) return;
    
    // Calculations
    const count = completed.length;
    const revenue = completed.reduce((sum, r) => sum + r.cost, 0);
    
    const ratedJobs = completed.filter(r => r.rating);
    const avgRating = ratedJobs.length > 0 
      ? (ratedJobs.reduce((sum, r) => sum + r.rating, 0) / ratedJobs.length).toFixed(1) 
      : '5.0';
      
    statJobs.innerText = count;
    statEarnings.innerText = `$${revenue.toFixed(0)}`;
    statRating.innerText = `${avgRating} ★`;
    
    // Dynamic chart loading
    this.drawAnalyticsCharts(completed);
  },
  
  drawAnalyticsCharts(completedJobs) {
    const counts = { tow: 0, battery: 0, tire: 0, fuel: 0, lockout: 0, mechanical: 0 };
    completedJobs.forEach(job => {
      if (counts[job.serviceType] !== undefined) {
        counts[job.serviceType]++;
      }
    });
    
    // Find the maximum value to scale heights properly
    const maxVal = Math.max(...Object.values(counts), 1);
    
    // Update bar heights inside elements
    Object.keys(counts).forEach(type => {
      const bar = document.getElementById(`chart-bar-${type}`);
      if (bar) {
        const percentage = (counts[type] / maxVal) * 90; // scale to max 90%
        bar.style.height = `${percentage}%`;
        bar.setAttribute('data-value', counts[type]);
      }
    });
  }
};
