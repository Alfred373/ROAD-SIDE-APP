/* Customer Interface Controller - customer.js */

const RescuCustomer = {
  activeWizardStep: 1,
  selectedService: null,
  selectedVehicleId: null,
  selectedLocation: null,
  wizardMap: null,
  trackingMap: null,
  activeRequestId: null,
  chatPollingInterval: null,
  statusPollingInterval: null,

  init() {
    this.renderGarage();
    this.renderHistory();
    this.checkActiveRequestState();
    this.setupEventListeners();
  },

  setupEventListeners() {
    // --- WIZARD STEPS ---
    // Service select cards
    document.querySelectorAll('#view-customer .service-card').forEach(card => {
      card.addEventListener('click', (e) => {
        document.querySelectorAll('#view-customer .service-card').forEach(c => c.classList.remove('selected'));
        const targetCard = e.currentTarget;
        targetCard.classList.add('selected');
        this.selectedService = targetCard.dataset.service;
        document.getElementById('cust-next-btn').disabled = false;
      });
    });

    // Next/Prev buttons
    document.getElementById('cust-next-btn').addEventListener('click', () => this.handleWizardNext());
    document.getElementById('cust-prev-btn').addEventListener('click', () => this.handleWizardPrev());
    document.getElementById('cust-submit-request-btn').addEventListener('click', () => this.submitRoadsideRequest());

    // --- GARAGE EVENTS ---
    const addVehicleForm = document.getElementById('add-vehicle-form');
    if (addVehicleForm) {
      addVehicleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.addNewVehicle();
      });
    }

    // Modal Garage Close/Open
    const addVehBtn = document.getElementById('btn-add-vehicle-toggle');
    if (addVehBtn) {
      addVehBtn.addEventListener('click', () => {
        const pane = document.getElementById('garage-form-pane');
        pane.style.display = pane.style.display === 'none' ? 'block' : 'none';
        addVehBtn.innerText = pane.style.display === 'none' ? '+ Add New Vehicle' : 'Cancel';
      });
    }

    // --- CHAT FORM ---
    const chatForm = document.getElementById('chat-form-submit');
    if (chatForm) {
      chatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.sendChatMessage();
      });
    }

    // --- STAR RATING ---
    document.querySelectorAll('.star-rating-select span').forEach(star => {
      star.addEventListener('click', (e) => {
        const rating = parseInt(e.target.dataset.rating);
        this.setStarRatingUI(rating);
      });
    });

    const submitFeedbackBtn = document.getElementById('submit-feedback-btn');
    if (submitFeedbackBtn) {
      submitFeedbackBtn.addEventListener('click', () => this.submitFeedback());
    }

    // --- LISTEN TO STATE CHANGES (Cross-Tab Sync) ---
    window.addEventListener('rescuStateChange', (e) => {
      const { key, data } = e.detail;
      if (key === 'rescu_requests') {
        this.checkActiveRequestState();
        this.renderHistory();
      } else if (key === 'rescu_chat_messages') {
        const activeReq = RescuState.getActiveRequest();
        if (activeReq && data.requestId === activeReq.id && data.sender === 'provider') {
          this.renderChatMessages(activeReq.id);
          showToast('New Message', 'Rescue operator sent you a message.', 'info');
        }
      }
    });

    // Listen to simulated truck arrival
    window.addEventListener('rescuTruckArrived', () => {
      const activeReq = RescuState.getActiveRequest();
      if (activeReq && activeReq.status === 'en_route') {
        // Auto-update to Arrived to show dynamic feedback!
        RescuState.updateRequestStatus(activeReq.id, 'arrived');
        showToast('Rescuer Arrived!', 'Your operator has arrived at your location.', 'success');
      }
    });
  },

  // --- GARAGE MODULE ---
  renderGarage() {
    const vehicles = RescuState.getVehicles();
    const container = document.getElementById('garage-list-container');
    const wizardSelect = document.getElementById('wizard-vehicle-select');
    
    if (!container) return;

    // Populating selection dropdown inside the Wizard
    if (wizardSelect) {
      wizardSelect.innerHTML = '<option value="" disabled selected>-- Select a Vehicle --</option>';
      vehicles.forEach(v => {
        wizardSelect.innerHTML += `<option value="${v.id}">${v.year} ${v.make} ${v.model} (${v.plate})</option>`;
      });
    }

    if (vehicles.length === 0) {
      container.innerHTML = `
        <div class="glass-panel" style="text-align: center; padding: 2rem; color: var(--text-secondary);">
          <svg style="width: 48px; height: 48px; fill: var(--text-muted); margin-bottom: 1rem;" viewBox="0 0 24 24">
            <path d="M18.92 11.01C18.72 10.42 18.16 10 17.5 10H6.5C5.84 10 5.28 10.42 5.08 11.01L3 17V24C3 24.55 3.45 25 4 25H5C5.55 25 6 24.55 6 24V22H18V24C18 24.55 18.45 25 19 25H20C20.55 25 21 24.55 21 24V17L18.92 11.01M6.5 12H17.5L18.87 16H5.13L6.5 12M6.5 19C5.67 19 5 18.33 5 17.5C5 16.67 5.67 16 6.5 16C7.33 16 8 16.67 8 17.5C8 18.33 7.33 19 6.5 19M17.5 19C16.67 19 16 18.33 16 17.5C16 16.67 16.67 16 17.5 16C18.33 16 19 16.67 19 17.5C19 18.33 18.33 19 17.5 19Z"/>
          </svg>
          <p>No vehicles in your garage. Add a vehicle below to get started.</p>
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    vehicles.forEach(v => {
      container.innerHTML += `
        <div class="vehicle-card" id="veh-card-${v.id}">
          <div class="vehicle-info">
            <div class="vehicle-avatar">
              <svg viewBox="0 0 24 24"><path d="M18.92 11.01C18.72 10.42 18.16 10 17.5 10H6.5C5.84 10 5.28 10.42 5.08 11.01L3 17V24C3 24.55 3.45 25 4 25H5C5.55 25 6 24.55 6 24V22H18V24C18 24.55 18.45 25 19 25H20C20.55 25 21 24.55 21 24V17L18.92 11.01M6.5 19C5.67 19 5 18.33 5 17.5C5 16.67 5.67 16 6.5 16C7.33 16 8 16.67 8 17.5C8 18.33 7.33 19 6.5 19M17.5 19C16.67 19 16 18.33 16 17.5C16 16.67 16.67 16 17.5 16C18.33 16 19 16.67 19 17.5C19 18.33 18.33 19 17.5 19Z"/></svg>
            </div>
            <div class="vehicle-details">
              <h4>${v.make} ${v.model}</h4>
              <p>Color: ${v.color} | Year: ${v.year}</p>
              <div class="vehicle-plate">${v.plate}</div>
            </div>
          </div>
          <button class="vehicle-delete-btn" onclick="RescuCustomer.deleteVehicle('${v.id}')" title="Remove Vehicle">
            <svg style="width: 20px; height: 20px; fill: currentColor;" viewBox="0 0 24 24"><path d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
          </button>
        </div>
      `;
    });
  },

  addNewVehicle() {
    const make = document.getElementById('veh-make').value.trim();
    const model = document.getElementById('veh-model').value.trim();
    const year = parseInt(document.getElementById('veh-year').value);
    const color = document.getElementById('veh-color').value.trim();
    const plate = document.getElementById('veh-plate').value.trim().toUpperCase();

    if (!make || !model || !year || !color || !plate) {
      showToast('Validation Error', 'All fields are required to register your car.', 'danger');
      return;
    }

    const newVeh = RescuState.addVehicle({ make, model, year, color, plate });
    
    // Reset fields
    document.getElementById('add-vehicle-form').reset();
    document.getElementById('garage-form-pane').style.display = 'none';
    document.getElementById('btn-add-vehicle-toggle').innerText = '+ Add New Vehicle';

    this.renderGarage();
    showToast('Success!', `${newVeh.make} ${newVeh.model} registered successfully.`, 'success');
  },

  deleteVehicle(id) {
    if (confirm('Are you sure you want to remove this vehicle from your profile?')) {
      RescuState.deleteVehicle(id);
      this.renderGarage();
      showToast('Removed', 'Vehicle removed from your garage.', 'warning');
    }
  },

  // --- WIZARD CONTROLLER ---
  handleWizardNext() {
    if (this.activeWizardStep === 1) {
      if (!this.selectedService) {
        showToast('Selection Required', 'Please select a breakdown type.', 'danger');
        return;
      }
      this.activeWizardStep = 2;
    } else if (this.activeWizardStep === 2) {
      const select = document.getElementById('wizard-vehicle-select');
      this.selectedVehicleId = select.value;
      if (!this.selectedVehicleId) {
        showToast('Vehicle Required', 'Please select a vehicle to get help.', 'danger');
        return;
      }
      this.activeWizardStep = 3;
      
      // Bootstrap Wizard Map on step 3 transition
      setTimeout(() => {
        this.initializeWizardMap();
      }, 50);
    } else if (this.activeWizardStep === 3) {
      if (!this.selectedLocation) {
        showToast('Location Required', 'Click on the map grid to place your breakdown pin.', 'danger');
        return;
      }
      this.activeWizardStep = 4;
      this.renderWizardConfirmation();
    }
    
    this.updateWizardUI();
  },

  handleWizardPrev() {
    if (this.activeWizardStep > 1) {
      this.activeWizardStep--;
    }
    this.updateWizardUI();
  },

  updateWizardUI() {
    // Hide all panels
    document.querySelectorAll('#view-customer .wizard-panel').forEach(p => p.classList.remove('active-panel'));
    // Activate current
    document.getElementById(`cust-step-${this.activeWizardStep}`).classList.add('active-panel');

    // Progress Bar Nodes
    const progressWidth = ((this.activeWizardStep - 1) / 3) * 100;
    document.querySelector('#view-customer .wizard-progress-bar').style.width = `${progressWidth}%`;

    document.querySelectorAll('#view-customer .wizard-step-node').forEach((node, idx) => {
      node.classList.remove('active', 'completed');
      if (idx + 1 < this.activeWizardStep) {
        node.classList.add('completed');
      } else if (idx + 1 === this.activeWizardStep) {
        node.classList.add('active');
      }
    });

    // Prev btn visibility
    document.getElementById('cust-prev-btn').style.visibility = this.activeWizardStep === 1 ? 'hidden' : 'visible';
    
    // Next vs Confirm submit
    if (this.activeWizardStep === 4) {
      document.getElementById('cust-next-btn').style.display = 'none';
      document.getElementById('cust-submit-request-btn').style.display = 'inline-flex';
    } else {
      document.getElementById('cust-next-btn').style.display = 'inline-flex';
      document.getElementById('cust-submit-request-btn').style.display = 'none';
    }
  },

  initializeWizardMap() {
    if (this.wizardMap) return;
    
    this.wizardMap = new RescuMap('wizard-map-canvas', {
      interactive: true,
      onLocationSelected: (loc) => {
        this.selectedLocation = loc;
        document.getElementById('selected-location-details').innerHTML = `
          <strong>Snapped Location:</strong> ${loc.name}<br>
          <span style="font-size: var(--text-xs); color: var(--text-secondary)">GPS Grid Nodes: [X: ${loc.x}, Y: ${loc.y}]</span>
        `;
        document.getElementById('cust-next-btn').disabled = false;
      }
    });
  },

  renderWizardConfirmation() {
    const services = {
      tow: 'Emergency Flatbed Tow',
      battery: 'Battery Jump Start',
      tire: 'Flat Tire Replacement',
      fuel: 'Emergency Fuel Delivery',
      lockout: 'Vehicle Lockout Assist',
      mechanical: 'Roadside Diagnostic'
    };

    const vehicles = RescuState.getVehicles();
    const car = vehicles.find(v => v.id === this.selectedVehicleId);
    const estCost = RescuState.calculateEstimatedCost(this.selectedService);

    document.getElementById('confirm-service-type').innerText = services[this.selectedService];
    document.getElementById('confirm-vehicle-details').innerText = `${car.year} ${car.make} ${car.model} (${car.plate})`;
    document.getElementById('confirm-location-details').innerText = this.selectedLocation.name;
    document.getElementById('confirm-cost-value').innerText = `$${estCost.toFixed(2)}`;
  },

  // --- SUBMIT SERVICE REQUEST ---
  submitRoadsideRequest() {
    const notes = document.getElementById('wizard-notes-input').value.trim();
    const vehicles = RescuState.getVehicles();
    const car = vehicles.find(v => v.id === this.selectedVehicleId);

    const requestObj = {
      serviceType: this.selectedService,
      vehicleId: this.selectedVehicleId,
      vehicleDetails: `${car.year} ${car.make} ${car.model} - ${car.color} (${car.plate})`,
      location: this.selectedLocation,
      notes: notes || 'No extra notes provided.'
    };

    const newReq = RescuState.addRequest(requestObj);
    showToast('Request Lodged', 'Searching for nearest rescue professional...', 'success');
    
    // Reset state & view
    this.resetWizard();
    this.checkActiveRequestState();
  },

  resetWizard() {
    this.activeWizardStep = 1;
    this.selectedService = null;
    this.selectedVehicleId = null;
    this.selectedLocation = null;
    if (this.wizardMap) {
      this.wizardMap.cancelSimulation();
      this.wizardMap = null;
    }
    document.getElementById('wizard-notes-input').value = '';
    document.getElementById('selected-location-details').innerHTML = '<p style="color: var(--text-muted);">Please click on the map to pinpoint your location.</p>';
    document.querySelectorAll('#view-customer .service-card').forEach(c => c.classList.remove('selected'));
    document.getElementById('cust-next-btn').disabled = true;
    this.updateWizardUI();
  },

  // --- ACTIVE TRACKING ENGINE ---
  checkActiveRequestState() {
    const activeReq = RescuState.getActiveRequest();
    const dashboardPane = document.getElementById('cust-dashboard-pane');
    const trackingPane = document.getElementById('cust-tracking-pane');
    const ratingPane = document.getElementById('cust-rating-pane');

    if (!dashboardPane || !trackingPane || !ratingPane) return;

    if (activeReq) {
      this.activeRequestId = activeReq.id;
      dashboardPane.style.display = 'none';
      trackingPane.style.display = 'grid';
      ratingPane.style.display = 'none';
      
      this.renderTrackingPanel(activeReq);
    } else {
      // Check if there is an unrated request (completed but without rating)
      const requests = RescuState.getRequests();
      const unrated = requests.find(r => r.status === 'completed' && !r.rating);
      
      if (unrated) {
        this.activeRequestId = unrated.id;
        dashboardPane.style.display = 'none';
        trackingPane.style.display = 'none';
        ratingPane.style.display = 'block';
        this.renderRatingPanel(unrated);
      } else {
        this.activeRequestId = null;
        dashboardPane.style.display = 'grid';
        trackingPane.style.display = 'none';
        ratingPane.style.display = 'none';
        
        if (this.trackingMap) {
          this.trackingMap.cancelSimulation();
          this.trackingMap = null;
        }
      }
    }
  },

  renderTrackingPanel(request) {
    // 1. Update Timeline Step indicators
    const steps = ['pending', 'assigned', 'en_route', 'arrived', 'completed'];
    const activeIndex = steps.indexOf(request.status);
    
    document.querySelectorAll('#cust-tracking-pane .tracking-timeline-step').forEach((el, index) => {
      el.classList.remove('active', 'completed');
      if (index < activeIndex) {
        el.classList.add('completed');
      } else if (index === activeIndex) {
        el.classList.add('active');
      }
    });

    // 2. Setup rescuer professional info panel
    const operatorCard = document.getElementById('tracking-operator-card');
    if (request.status === 'pending') {
      operatorCard.innerHTML = `
        <div style="text-align: center; padding: 1rem; color: var(--text-secondary);">
          <div class="pulse-dot" style="margin: 0 auto 1rem auto; width: 12px; height: 12px;"></div>
          <p style="font-weight: 600;">Searching for nearest partner...</p>
          <span style="font-size: var(--text-xs); color: var(--text-muted)">Average dispatch response: &lt; 2 minutes</span>
        </div>
      `;
    } else {
      operatorCard.innerHTML = `
        <div style="display: flex; gap: 1rem; align-items: center; margin-bottom: 1rem;">
          <div class="chat-avatar" style="width: 50px; height: 50px; font-size: var(--text-lg)">
            ${request.providerName.split(' ').map(n => n[0]).join('')}
          </div>
          <div>
            <h4 style="margin: 0; font-size: var(--text-base);">${request.providerName}</h4>
            <div class="chat-status-indicator">
              <span class="pulse-dot-success" style="width: 6px; height: 6px;"></span>
              Licensed Service Partner
            </div>
          </div>
        </div>
        <div style="background: rgba(0,0,0,0.15); border-radius: var(--radius-sm); padding: 0.75rem; font-size: var(--text-sm); margin-bottom: 1rem;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 0.25rem;">
            <span style="color: var(--text-secondary)">Contact Phone:</span>
            <strong>${request.providerPhone}</strong>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: var(--text-secondary)">Assigned Vehicle:</span>
            <strong>Flatbed Truck #408</strong>
          </div>
        </div>
        <button class="btn btn-secondary" style="width: 100%; font-size: var(--text-sm); padding: 0.5rem;" onclick="location.href='tel:${request.providerPhone}'">
          <svg style="width: 16px; height: 16px; fill: currentColor;" viewBox="0 0 24 24"><path d="M6.62,10.79C8.06,13.62 10.38,15.94 13.21,17.38L15.41,15.18C15.69,14.9 16.08,14.82 16.43,14.93C17.55,15.3 18.75,15.5 20,15.5A1,1 0 0,1 21,16.5V20A1,1 0 0,1 20,21A17,17 0 0,1 3,4A1,1 0 0,1 4,3H7.5A1,1 0 0,1 8.5,4C8.5,5.25 8.7,6.45 9.07,7.57C9.18,7.92 9.1,8.31 8.82,8.59L6.62,10.79Z"/></svg>
          Call Rescuer
        </button>
      `;
    }

    // 3. Render Canvas Map
    this.initializeTrackingMap(request);

    // 4. Load & Render Chat messages
    this.renderChatMessages(request.id);
  },

  initializeTrackingMap(request) {
    if (!this.trackingMap) {
      this.trackingMap = new RescuMap('tracking-map-canvas', {
        interactive: false,
        customerPin: request.location
      });
    } else {
      // Keep pin in place
      this.trackingMap.setCustomerPin(request.location.x, request.location.y, request.location.name);
    }
    
    // Simulate/Animate rescue truck depending on status
    if (['en_route', 'arrived', 'completed'].includes(request.status)) {
      this.trackingMap.startTruckSimulation(request.location, request.status);
    } else {
      // Assigned but hasn't started driving yet: keep vehicle at Depot
      this.trackingMap.cancelSimulation();
      this.trackingMap.draw();
    }
  },

  // --- CHAT MODULE ---
  renderChatMessages(requestId) {
    const container = document.getElementById('chat-messages-container');
    if (!container) return;

    const messages = RescuState.getChatMessages(requestId);
    
    if (messages.length === 0) {
      container.innerHTML = `
        <div style="text-align: center; padding: 2rem 1rem; color: var(--text-muted); font-size: var(--text-xs);">
          Send a message to coordinate coordinates or share pictures with your operator.
        </div>
      `;
      return;
    }

    container.innerHTML = '';
    messages.forEach(msg => {
      const isSent = msg.sender === 'customer';
      const timeStr = new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      container.innerHTML += `
        <div class="chat-bubble ${isSent ? 'chat-bubble-sent' : 'chat-bubble-received'}">
          ${escapeHTML(msg.text)}
          <span class="chat-time">${timeStr}</span>
        </div>
      `;
    });

    // Auto scroll bottom
    container.scrollTop = container.scrollHeight;
  },

  sendChatMessage() {
    const input = document.getElementById('chat-input-text');
    const activeReq = RescuState.getActiveRequest();
    if (!input || !activeReq) return;

    const text = input.value.trim();
    if (!text) return;

    RescuState.addChatMessage(activeReq.id, 'customer', text);
    input.value = '';
    this.renderChatMessages(activeReq.id);

    // Simulated Provider Reply triggers after 3.5s for rich responsiveness!
    setTimeout(() => {
      const activeNow = RescuState.getActiveRequest();
      if (activeNow && activeNow.id === activeReq.id && activeNow.status !== 'completed') {
        const autoReplies = [
          "Got it! Heading your way right now. Please keep your hazard lights on.",
          "Perfect. Traffic is light so I'll be there in about 5 minutes.",
          "Received! Safe travels, I will contact you as soon as I pull up.",
          "Understood. Just completing my turn onto your street now.",
          "Safety first! Please stand clear of the roadway while I arrive."
        ];
        const randomReply = autoReplies[Math.floor(Math.random() * autoReplies.length)];
        RescuState.addChatMessage(activeReq.id, 'provider', randomReply);
      }
    }, 3500);
  },

  // --- RATINGS MODULE ---
  renderRatingPanel(request) {
    const services = {
      tow: 'Tow Truck Flatbed Assist',
      battery: 'Battery Jump Start Service',
      tire: 'Flat Tire Replacement',
      fuel: 'Emergency Fuel Dispatch',
      lockout: 'Vehicle Lockout Unlocked',
      mechanical: 'Roadside Diagnostic Analysis'
    };

    document.getElementById('rating-service-title').innerText = services[request.serviceType] || 'RescuMe Complete';
    document.getElementById('rating-operator-details').innerText = `Your Rescue Professional: ${request.providerName}`;
    document.getElementById('rating-price-details').innerText = `Final Cost: $${request.cost.toFixed(2)}`;
    
    // Clear selections
    this.setStarRatingUI(0);
    document.getElementById('rating-feedback-text').value = '';
  },

  setStarRatingUI(rating) {
    this.selectedRating = rating;
    document.querySelectorAll('.star-rating-select span').forEach((star, idx) => {
      if (idx < rating) {
        star.classList.add('selected');
        star.innerText = '★';
      } else {
        star.classList.remove('selected');
        star.innerText = '☆';
      }
    });

    const submitBtn = document.getElementById('submit-feedback-btn');
    if (submitBtn) {
      submitBtn.disabled = rating === 0;
    }
  },

  submitFeedback() {
    if (!this.selectedRating || !this.activeRequestId) return;

    const feedbackText = document.getElementById('rating-feedback-text').value.trim();
    
    RescuState.updateRequestStatus(this.activeRequestId, 'completed', {
      rating: this.selectedRating,
      feedback: feedbackText || 'No comments left.'
    });

    showToast('Feedback Submitted', 'Thank you! Rating saved to service logs.', 'success');
    this.checkActiveRequestState();
  },

  // --- HISTORY LOG MODULE ---
  renderHistory() {
    const requests = RescuState.getRequests();
    const container = document.getElementById('history-list-container');
    
    if (!container) return;

    // Filter out active ones to show only completed history
    const completed = requests.filter(r => r.status === 'completed');

    if (completed.length === 0) {
      container.innerHTML = `
        <div class="glass-panel" style="text-align: center; padding: 2rem; color: var(--text-secondary);">
          <svg style="width: 48px; height: 48px; fill: var(--text-muted); margin-bottom: 1rem;" viewBox="0 0 24 24">
            <path d="M13,3A9,9 0 0,0 4,12H1L4.89,15.89L4.9,16L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3M12,8V13L16.28,15.54L17,14.22L13.5,12.15V8H12Z"/>
          </svg>
          <p>No past roadside requests recorded.</p>
        </div>
      `;
      return;
    }

    // Sort by date descending
    completed.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));

    container.innerHTML = '';
    completed.forEach(req => {
      const dateStr = new Date(req.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
      const serviceLabel = req.serviceType.charAt(0).toUpperCase() + req.serviceType.slice(1);
      
      let ratingStars = '';
      if (req.rating) {
        ratingStars = '<span style="color: var(--color-primary); margin-left: 0.5rem;">' + '★'.repeat(req.rating) + '☆'.repeat(5 - req.rating) + '</span>';
      }

      container.innerHTML += `
        <div class="history-card">
          <div class="vehicle-avatar" style="background: rgba(255,179,0,0.15); color: var(--color-primary)">
            ${this.getServiceIconSVG(req.serviceType)}
          </div>
          <div>
            <h4 style="margin:0; font-size: var(--text-base);">${serviceLabel} Assist</h4>
            <p style="font-size: var(--text-xs); color: var(--text-secondary); margin: 0;">
              ${req.vehicleDetails}
            </p>
            <span style="font-size: var(--text-xs); color: var(--text-muted);">${dateStr}</span>
          </div>
          <div>
            <div style="font-weight: 700; color: var(--text-main);">$${req.cost.toFixed(2)}</div>
            ${ratingStars}
          </div>
          <div>
            <span class="history-badge badge-completed">Completed</span>
          </div>
        </div>
      `;
    });
  },

  getServiceIconSVG(type) {
    const icons = {
      tow: '<svg viewBox="0 0 24 24"><path d="M19,8.5V11H22V13H19V15.5L15.5,12L19,8.5M2,14H4A2,2 0 0,0 6,16A2,2 0 0,0 8,14H16A2,2 0 0,0 18,16A2,2 0 0,0 20,14H21V11H13V9H10V11H5V13H2V14M6,17A1,1 0 0,1 5,16A1,1 0 0,1 6,15A1,1 0 0,1 7,16A1,1 0 0,1 6,17M18,17A1,1 0 0,1 17,16A1,1 0 0,1 18,15A1,1 0 0,1 19,16A1,1 0 0,1 18,17Z"/></svg>',
      battery: '<svg viewBox="0 0 24 24"><path d="M16,20H8V6H16M15.5,2H14V4H10V2H8.5A1.5,1.5 0 0,0 7,3.5V20.5A1.5,1.5 0 0,0 8.5,22H15.5A1.5,1.5 0 0,0 17,20.5V3.5A1.5,1.5 0 0,0 15.5,2M11,14V11H13V14H16V16H13V19H11V16H8V14H11Z"/></svg>',
      tire: '<svg viewBox="0 0 24 24"><path d="M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,4A8,8 0 0,1 20,12A8,8 0 0,1 12,20A8,8 0 0,1 4,12A8,8 0 0,1 12,4M12,7A5,5 0 0,0 7,12A5,5 0 0,0 12,17A5,5 0 0,0 17,12A5,5 0 0,0 12,7M12,9A3,3 0 0,1 15,12A3,3 0 0,1 12,15A3,3 0 0,1 9,12A3,3 0 0,1 12,9Z"/></svg>',
      fuel: '<svg viewBox="0 0 24 24"><path d="M18,18.5A1.5,1.5 0 0,1 16.5,17A1.5,1.5 0 0,1 18,15.5A1.5,1.5 0 0,1 19.5,17A1.5,1.5 0 0,1 18,18.5M19.5,9.5L17,7V4.5H12V3H10V4.5H5V19.5A1.5,1.5 0 0,0 6.5,21H17.5A1.5,1.5 0 0,0 19,19.5V12C20.5,12 21,11 21,9.5C21,8.3 20.3,8.7 19.5,9.5M17,19.5H7V6.5H17V19.5Z"/></svg>',
      lockout: '<svg viewBox="0 0 24 24"><path d="M12,17A2,2 0 0,0 14,15C14,13.89 13.1,13 12,13A2,2 0 0,0 10,15C10,16.1 10.9,17 12,17M18,8H17V6A5,5 0 0,0 12,1A5,5 0 0,0 7,6V8H6A2,2 0 0,0 4,10V20A2,2 0 0,0 6,22H18A2,2 0 0,0 20,20V10A2,2 0 0,0 18,8M9,6A3,3 0 0,1 12,3A3,3 0 0,1 15,6V8H9V6Z"/></svg>',
      mechanical: '<svg viewBox="0 0 24 24"><path d="M22.7,19L20.4,21.3C20,21.7 19.3,21.7 18.9,21.3L15.3,17.7L12.7,20.3L11.3,18.9L13.9,16.3L10.3,12.7C9.9,12.3 9.9,11.7 10.3,11.3L12.6,9C13,8.6 13.7,8.6 14.1,9L17.7,12.6L20.3,10L21.7,11.4L19.1,14L22.7,17.6C23.1,18 23.1,18.6 22.7,19M19.1,17.6L17.7,16.2L15.3,18.6L16.7,20L19.1,17.6M12,5C10.9,5 10,5.9 10,7C10,7.3 10.1,7.6 10.2,7.9L8.4,9.7C7.3,9.2 5.9,9.4 5.1,10.3L2.3,13.1C1.9,13.5 1.9,14.1 2.3,14.5L6.8,19L11.3,14.5C11.7,14.1 11.7,13.5 11.3,13.1L9.7,11.5L11.5,9.7C11.7,9.7 11.8,9.8 12,9.8C13.1,9.8 14,8.9 14,7.8C14,7.5 13.9,7.2 13.8,6.9L17.3,3.4C17.7,3 17.7,2.3 17.3,1.9L15.9,0.5C15.5,0.1 14.8,0.1 14.4,0.5L12,2.9L12,5M6.8,17.6L3.7,14.5L5.1,13.1L8.2,16.2L6.8,17.6Z"/></svg>'
    };
    return icons[type] || '';
  }
};

// Helper function to escape HTML to prevent XSS in simulated chats
function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}
