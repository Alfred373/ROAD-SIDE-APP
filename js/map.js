/* Custom Vector Canvas Map Simulator - map.js */

class RescuMap {
  constructor(canvasId, options = {}) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;
    this.ctx = this.canvas.getContext('2d');
    
    // Set standard resolutions
    this.width = options.width || 800;
    this.height = options.height || 350;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    
    // Configuration & styling
    this.theme = RescuState.getTheme();
    this.onLocationSelected = options.onLocationSelected || null;
    this.interactive = options.interactive || false;
    
    // City Grid Definitions
    this.streets = {
      vertical: [80, 180, 280, 380, 480, 580, 680, 780],
      horizontal: [50, 120, 190, 260, 310]
    };
    
    // Depot Location (Rescue Professional Start)
    this.depot = { x: 80, y: 50, name: 'RescuMe Headquarters' };
    
    // Customer Target Pin
    this.customerPin = options.customerPin || null;
    
    // Rescue Vehicle Simulation
    this.truck = {
      x: this.depot.x,
      y: this.depot.y,
      active: false,
      progress: 0,
      path: [],
      currentLeg: 0,
      speed: 1.2
    };
    
    this.animationFrameId = null;
    
    this.init();
  }
  
  init() {
    this.theme = RescuState.getTheme();
    
    // Set up click handlers if interactive
    if (this.interactive) {
      this.canvas.style.cursor = 'crosshair';
      this.canvas.addEventListener('click', this.handleMapClick.bind(this));
    }
    
    this.draw();
  }
  
  setTheme(newTheme) {
    this.theme = newTheme;
    this.draw();
  }
  
  handleMapClick(event) {
    const rect = this.canvas.getBoundingClientRect();
    const clickX = ((event.clientX - rect.left) / rect.width) * this.width;
    const clickY = ((event.clientY - rect.top) / rect.height) * this.height;
    
    // Snap to the nearest street intersection
    const snapped = this.snapToRoadGrid(clickX, clickY);
    
    const streetName = this.getStreetName(snapped.x, snapped.y);
    this.customerPin = {
      x: snapped.x,
      y: snapped.y,
      name: streetName
    };
    
    this.draw();
    
    if (this.onLocationSelected) {
      this.onLocationSelected({
        x: Math.round(snapped.x),
        y: Math.round(snapped.y),
        name: streetName
      });
    }
  }
  
  snapToRoadGrid(x, y) {
    // Find closest vertical and horizontal street
    const closestV = this.streets.vertical.reduce((prev, curr) => 
      Math.abs(curr - x) < Math.abs(prev - x) ? curr : prev
    );
    const closestH = this.streets.horizontal.reduce((prev, curr) => 
      Math.abs(curr - y) < Math.abs(prev - y) ? curr : prev
    );
    
    // Decide whether to snap to horizontal or vertical lane
    const distToV = Math.abs(closestV - x);
    const distToH = Math.abs(closestH - y);
    
    if (distToV < distToH) {
      return { x: closestV, y: Math.max(20, Math.min(this.height - 20, y)) };
    } else {
      return { x: Math.max(20, Math.min(this.width - 20, x)), y: closestH };
    }
  }
  
  getStreetName(x, y) {
    // Label streets with nice mock name combinations
    const vStreetsNames = ['1st Avenue', 'Grand Boulevard', 'Broadway', 'Lincoln Street', 'Pacific Highway', 'Ocean Ave', 'Main St', 'Maple Rd'];
    const hStreetsNames = ['Sunset Blvd', '4th Street', 'Santa Monica Blvd', 'Wilshire Blvd', 'Olympic Way'];
    
    // Find matching index
    let vIndex = this.streets.vertical.findIndex(v => Math.abs(v - x) < 5);
    let hIndex = this.streets.horizontal.findIndex(h => Math.abs(h - y) < 5);
    
    if (vIndex !== -1 && hIndex !== -1) {
      return `${hStreetsNames[hIndex % hStreetsNames.length]} & ${vStreetsNames[vIndex % vStreetsNames.length]}`;
    } else if (vIndex !== -1) {
      return `${vStreetsNames[vIndex]} near ${hStreetsNames[Math.floor(y / 70) % hStreetsNames.length]}`;
    } else if (hIndex !== -1) {
      return `${hStreetsNames[hIndex]} near ${vStreetsNames[Math.floor(x / 100) % vStreetsNames.length]}`;
    }
    
    return 'Roadside Highway M-1';
  }
  
  setCustomerPin(x, y, name) {
    this.customerPin = { x, y, name };
    this.draw();
  }
  
  // Calculate a nice Manhattan grid path from depot to customer
  calculateRoute(start, end) {
    const path = [];
    path.push({ x: start.x, y: start.y });
    
    // We travel along roads: first match X then Y or vice-versa
    // Snap both to grid points for clean routing
    const snappedStart = this.snapToRoadGrid(start.x, start.y);
    const snappedEnd = this.snapToRoadGrid(end.x, end.y);
    
    // Find closest intersection for transition
    // E.g., start -> intersection(end.x, start.y) -> end
    const intersection = { x: snappedEnd.x, y: snappedStart.y };
    
    path.push(intersection);
    path.push({ x: snappedEnd.x, y: snappedEnd.y });
    path.push({ x: end.x, y: end.y }); // Final point in case it's mid-street
    
    return path;
  }
  
  startTruckSimulation(endPoint, status = 'en_route') {
    this.cancelSimulation();
    
    this.customerPin = endPoint;
    const startPoint = this.depot;
    
    this.truck.path = this.calculateRoute(startPoint, this.customerPin);
    this.truck.x = startPoint.x;
    this.truck.y = startPoint.y;
    this.truck.currentLeg = 0;
    this.truck.progress = 0;
    this.truck.active = true;
    
    if (status === 'en_route') {
      this.animateTruck();
    } else if (status === 'arrived' || status === 'completed') {
      // Instantly move to destination
      this.truck.x = endPoint.x;
      this.truck.y = endPoint.y;
      this.truck.active = false;
      this.draw();
    }
  }
  
  cancelSimulation() {
    this.truck.active = false;
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }
  
  animateTruck() {
    if (!this.truck.active) return;
    
    const targetLeg = this.truck.path[this.truck.currentLeg + 1];
    
    if (!targetLeg) {
      // Arrived at destination!
      this.truck.active = false;
      // Dispatch event to app to notify arrival
      window.dispatchEvent(new CustomEvent('rescuTruckArrived'));
      this.draw();
      return;
    }
    
    // Move towards current target leg
    const dx = targetLeg.x - this.truck.x;
    const dy = targetLeg.y - this.truck.y;
    const distance = Math.sqrt(dx * dx + dy * dy);
    
    if (distance <= this.truck.speed) {
      // Snapped to node, go to next leg
      this.truck.x = targetLeg.x;
      this.truck.y = targetLeg.y;
      this.truck.currentLeg++;
    } else {
      // Increment position
      this.truck.x += (dx / distance) * this.truck.speed;
      this.truck.y += (dy / distance) * this.truck.speed;
    }
    
    // Calculate total ETA ratio for fun visual progression
    this.draw();
    
    this.animationFrameId = requestAnimationFrame(this.animateTruck.bind(this));
  }
  
  // High-fidelity Render
  draw() {
    const isDark = this.theme === 'dark';
    
    // Styles variables
    const colorBg = isDark ? '#0b0f19' : '#f1f5f9';
    const colorGrid = isDark ? '#1e293b' : '#e2e8f0';
    const colorRoad = isDark ? '#151e33' : '#cbd5e1';
    const colorRoadLine = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)';
    const colorParks = isDark ? 'rgba(16, 185, 129, 0.04)' : 'rgba(16, 185, 129, 0.08)';
    const colorParksBorder = isDark ? 'rgba(16, 185, 129, 0.12)' : 'rgba(16, 185, 129, 0.2)';
    
    // 1. Clear background
    this.ctx.fillStyle = colorBg;
    this.ctx.fillRect(0, 0, this.width, this.height);
    
    // 2. Draw building blocks (grid blocks) and parks
    this.drawBlocks(colorGrid, colorParks, colorParksBorder);
    
    // 3. Draw Roads
    this.drawRoads(colorRoad, colorRoadLine);
    
    // 4. Draw Route line if truck is navigating
    if (this.customerPin) {
      this.drawRoute();
    }
    
    // 5. Draw Depot Icon
    this.drawDepot(isDark);
    
    // 6. Draw Customer Target Pin
    if (this.customerPin) {
      this.drawCustomerPin();
    }
    
    // 7. Draw Rescue Vehicle
    if (this.customerPin) {
      this.drawTruck();
    }
  }
  
  drawBlocks(colorGrid, colorParks, colorParksBorder) {
    // Draw green parks as decorations
    this.ctx.fillStyle = colorParks;
    this.ctx.strokeStyle = colorParksBorder;
    this.ctx.lineWidth = 1.5;
    
    // Left-middle park
    this.ctx.beginPath();
    this.ctx.roundRect(110, 140, 140, 100, 8);
    this.ctx.fill();
    this.ctx.stroke();
    
    // Right-top park
    this.ctx.beginPath();
    this.ctx.roundRect(410, 20, 140, 80, 8);
    this.ctx.fill();
    this.ctx.stroke();
    
    // Draw generic building boxes
    const isDark = this.theme === 'dark';
    this.ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.015)' : 'rgba(0, 0, 0, 0.015)';
    this.ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.03)' : 'rgba(0, 0, 0, 0.03)';
    this.ctx.lineWidth = 1;
    
    // Renders random building boxes
    const buildings = [
      {x: 20, y: 15, w: 40, h: 25},
      {x: 140, y: 15, w: 100, h: 25},
      {x: 20, y: 75, w: 40, h: 30},
      {x: 310, y: 75, w: 50, h: 30},
      {x: 610, y: 15, w: 50, h: 80},
      {x: 610, y: 140, w: 140, h: 100},
      {x: 320, y: 140, w: 40, h: 100},
      {x: 410, y: 140, w: 140, h: 100}
    ];
    
    buildings.forEach(b => {
      this.ctx.beginPath();
      this.ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      this.ctx.fill();
      this.ctx.stroke();
    });
  }
  
  drawRoads(colorRoad, colorRoadLine) {
    this.ctx.lineWidth = 24; // Wide streets
    this.ctx.strokeStyle = colorRoad;
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    // Draw horizontal streets
    this.streets.horizontal.forEach(y => {
      this.ctx.beginPath();
      this.ctx.moveTo(10, y);
      this.ctx.lineTo(this.width - 10, y);
      this.ctx.stroke();
    });
    
    // Draw vertical streets
    this.streets.vertical.forEach(x => {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 10);
      this.ctx.lineTo(x, this.height - 10);
      this.ctx.stroke();
    });
    
    // Draw road center lines (dash lines)
    this.ctx.lineWidth = 1;
    this.ctx.strokeStyle = colorRoadLine;
    this.ctx.setLineDash([6, 8]);
    
    this.streets.horizontal.forEach(y => {
      this.ctx.beginPath();
      this.ctx.moveTo(10, y);
      this.ctx.lineTo(this.width - 10, y);
      this.ctx.stroke();
    });
    
    this.streets.vertical.forEach(x => {
      this.ctx.beginPath();
      this.ctx.moveTo(x, 10);
      this.ctx.lineTo(x, this.height - 10);
      this.ctx.stroke();
    });
    
    this.ctx.setLineDash([]); // Reset dash
  }
  
  drawRoute() {
    const route = this.calculateRoute(this.depot, this.customerPin);
    
    // Draw route glowing shadow
    this.ctx.lineWidth = 6;
    this.ctx.strokeStyle = 'rgba(255, 179, 0, 0.25)';
    this.ctx.lineCap = 'round';
    this.ctx.lineJoin = 'round';
    
    this.ctx.beginPath();
    this.ctx.moveTo(route[0].x, route[0].y);
    for (let i = 1; i < route.length; i++) {
      this.ctx.lineTo(route[i].x, route[i].y);
    }
    this.ctx.stroke();
    
    // Draw route actual line
    this.ctx.lineWidth = 3;
    this.ctx.strokeStyle = '#ffb300';
    this.ctx.setLineDash([2, 4]);
    this.ctx.stroke();
    this.ctx.setLineDash([]);
  }
  
  drawDepot(isDark) {
    const x = this.depot.x;
    const y = this.depot.y;
    
    // Background glow
    this.ctx.beginPath();
    this.ctx.arc(x, y, 16, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(16, 185, 129, 0.15)';
    this.ctx.fill();
    
    // Pin boundary
    this.ctx.beginPath();
    this.ctx.arc(x, y, 8, 0, Math.PI * 2);
    this.ctx.fillStyle = '#10b981';
    this.ctx.strokeStyle = isDark ? '#0f172a' : '#ffffff';
    this.ctx.lineWidth = 2;
    this.ctx.fill();
    this.ctx.stroke();
    
    // Tiny inner circle
    this.ctx.beginPath();
    this.ctx.arc(x, y, 3, 0, Math.PI * 2);
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fill();
  }
  
  drawCustomerPin() {
    const x = this.customerPin.x;
    const y = this.customerPin.y;
    
    // Animate glowing expanding circle
    const glowRadius = 12 + Math.abs(Math.sin(Date.now() / 250) * 8);
    this.ctx.beginPath();
    this.ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
    this.ctx.fillStyle = 'rgba(239, 68, 68, 0.15)';
    this.ctx.fill();
    
    // Pin body (Classic map drop pin)
    this.ctx.save();
    this.ctx.translate(x, y - 10);
    
    this.ctx.beginPath();
    this.ctx.moveTo(0, 0);
    this.ctx.bezierCurveTo(-8, -8, -8, -18, 0, -18);
    this.ctx.bezierCurveTo(8, -18, 8, -8, 0, 0);
    this.ctx.fillStyle = '#ef4444';
    this.ctx.fill();
    
    this.ctx.beginPath();
    this.ctx.arc(0, -9, 3, 0, Math.PI * 2);
    this.ctx.fillStyle = '#ffffff';
    this.ctx.fill();
    
    this.ctx.restore();
  }
  
  drawTruck() {
    const x = this.truck.x;
    const y = this.truck.y;
    
    // Background pulsing ring if active
    if (this.truck.active) {
      const radius = 10 + Math.abs(Math.sin(Date.now() / 150) * 5);
      this.ctx.beginPath();
      this.ctx.arc(x, y, radius, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255, 179, 0, 0.2)';
      this.ctx.fill();
    }
    
    // Vehicle body
    this.ctx.beginPath();
    this.ctx.arc(x, y, 7, 0, Math.PI * 2);
    this.ctx.fillStyle = '#ffb300';
    this.ctx.strokeStyle = '#0f172a';
    this.ctx.lineWidth = 1.5;
    this.ctx.fill();
    this.ctx.stroke();
    
    // Direction indicators (little white dot pointing forward based on trajectory)
    let angle = 0;
    if (this.truck.active && this.truck.path[this.truck.currentLeg + 1]) {
      const nextNode = this.truck.path[this.truck.currentLeg + 1];
      angle = Math.atan2(nextNode.y - y, nextNode.x - x);
    }
    
    const dotX = x + Math.cos(angle) * 4;
    const dotY = y + Math.sin(angle) * 4;
    
    this.ctx.beginPath();
    this.ctx.arc(dotX, dotY, 2, 0, Math.PI * 2);
    this.ctx.fillStyle = '#0f172a';
    this.ctx.fill();
  }
}
