// === SERIAL COMMUNICATION ===
let serialConnected = false;
let lastDataTime = 0;

// === SMOOTHING FOR STABLE SENSOR VALUES ===
const SMOOTHING_WINDOW = 10;
let soilMoistureHistory = [];
let oxygenHistory = [];
let heartRateHistory = [];

// Sensor data
let sensorData = {
  soilMoisture: 600,
  oxygen: 350,
  heartRate: 0
};

// Plant system
let plant = [];
let growthCounter = 0;
let time = 0;
let leaves = [];
let flowers = [];
let plantAge = 0;
let autoGrowth = true;

// === REAL PLANT'S PLANTING DATE ===
const PLANTING_DATE = new Date('2025-11-11');
let lastUpdateTime = null;

// Plant images
let branchImage;
let leafImage;
let flowerImage;
let potImage;
let groundImage;

// =====================================================
// POSITION CONTROLS - CHANGE THESE TO ADJUST
// =====================================================

// Pot position control (ROTATED: now horizontal position is vertical)
let potEmbedAmount = 150; // How much pot is embedded in ground (0-300)
let potVerticalPosition = 0.5; // 0.0 = top, 0.5 = center, 1.0 = bottom

// Plant starting position (relative to pot)
let plantStartXOffset = 30; // Distance from right of pot where plant starts (was Y offset)
let plantStartHeight = 20; // Initial stem height

// =====================================================

// Pot properties
let pot = {
  x: 0,
  y: 0,
  width: 200,
  height: 160,
  scale: 0.1,
  imageLoaded: false,
  plantStartX: 15 // Where plant emerges from pot (relative to pot right side)
};

// Ground properties
let ground = {
  x: 0, // ROTATED: ground is on the left side
  width: 200
};

// Debug flag
let showDebugInfo = true;

// Age settings
const STARTING_AGE_DAYS = 82.5; // Start at 82.5 days old
const MATURE_AGE_DAYS = 120; // Plant is considered mature at 120 days
const MAX_AGE_DAYS = 365; // Maximum age

function preload() {
  branchImage = loadImage('fuchsia_branch.png');
  leafImage = loadImage('fuchsia_leaf.png');
  flowerImage = loadImage('fuchsia_flower.png');
  potImage = loadImage('fuchsia_pot.png');
  groundImage = loadImage('ground.png');
  
  potImage.loadPixels();
  console.log("All images loaded!");
}

// === SMOOTHING FUNCTION ===
function getSmoothedValue(history, newValue, windowSize) {
  history.push(newValue);
  while (history.length > windowSize) {
    history.shift();
  }
  if (history.length === 0) return newValue;
  let sum = 0;
  for (let i = 0; i < history.length; i++) {
    sum += history[i];
  }
  return Math.round(sum / history.length);
}

function calculateRealPlantAge() {
  const now = new Date();
  const ageInMillis = now - PLANTING_DATE;
  const ageInDays = ageInMillis / (1000 * 60 * 60 * 24);
  return ageInDays * 100;
}

function calculatePotPosition() {
  // Calculate ground position (ROTATED: ground is on the left side)
  ground.width = windowWidth * 0.25;
  ground.x = 0; // Ground starts at left edge
  
  // Update pot dimensions if image is loaded
  if (potImage.width > 0) {
    pot.scale = 0.1;
    pot.width = potImage.width * pot.scale;
    pot.height = potImage.height * pot.scale;
    pot.imageLoaded = true;
  }
  
  // ROTATED POSITIONING:
  // Horizontal: pot at ground.x + potEmbedAmount (moves right from ground)
  // Vertical: centered based on potVerticalPosition
  pot.x = ground.x + potEmbedAmount;
  pot.y = windowHeight * potVerticalPosition;
  
  if (showDebugInfo) {
    console.log("Pot position recalculated (ROTATED):");
    console.log("  Ground starts at x:", ground.x);
    console.log("  Pot center at x:", pot.x);
    console.log("  Pot left at x:", pot.x - pot.width/2);
    console.log("  Pot right at x:", pot.x + pot.width/2);
    console.log("  potEmbedAmount:", potEmbedAmount);
    console.log("  potVerticalPosition:", potVerticalPosition);
  }
}

function calculatePlantBasePosition() {
  let potRightX = pot.x + pot.width/2; // Right edge of pot
  let plantBaseX = potRightX - pot.plantStartX; // Where plant emerges from pot
  let actualPlantStartX = plantBaseX + plantStartXOffset; // Plant starts to the right of pot
  
  return {
    baseX: actualPlantStartX,
    baseY: pot.y,
    potRightX: potRightX,
    plantBaseX: plantBaseX
  };
}

function setup() {
  // For vertical screen, we want portrait orientation
  createCanvas(windowHeight, windowWidth); // Swap width and height for rotation
  
  // Calculate initial positions
  calculatePotPosition();
  
  // Initialize plant age to STARTING_AGE_DAYS (82.5 days)
  plantAge = STARTING_AGE_DAYS * 100;
  lastUpdateTime = new Date();
  
  // Expose function to receive serial data from HTML
  window.handleSerialData = function(data) {
    processSerialData(data);
  };
  
  console.log("Fuchsia Plant Simulation Started! (VERTICAL SCREEN)");
  console.log("Canvas size:", width, "x", height);
  console.log("Plant starting age:", STARTING_AGE_DAYS, "days");
  
  // Initialize plant
  resetPlant();
}

function resetPlant() {
  plant = [];
  leaves = [];
  flowers = [];
  growthCounter = 0;
  
  // Start at 82.5 days old
  plantAge = STARTING_AGE_DAYS * 100;
  lastUpdateTime = new Date();
  
  // Calculate plant starting position
  let pos = calculatePlantBasePosition();
  
  if (showDebugInfo) {
    console.log("Plant starting position (ROTATED):");
    console.log("  Base X:", pos.baseX);
    console.log("  Base Y:", pos.baseY);
    console.log("  Pot right X:", pos.potRightX);
    console.log("  Plant base X:", pos.plantBaseX);
    console.log("  plantStartXOffset:", plantStartXOffset);
  }
  
  // Create initial stem segment - ROTATED: grows to the right (0 angle)
  plant.push(new StemSegment(pos.baseX, pos.baseY, pos.baseX + plantStartHeight, pos.baseY, 0, 0, 7));
  
  // Since plant is 82.5 days old, add more RANDOM initial growth
  // Add initial segments with more randomness
  let currentSegment = plant[0];
  
  for (let i = 0; i < 15; i++) {
    // Randomly decide: extend stem or create branch
    if (random() < 0.7 || plant.length < 3) {
      // Extend stem with more randomness
      let angleVariation = random(-0.6, 0.6); // More variation
      let newAngle = currentSegment.angle + angleVariation;
      let length = random(20, 35) * (1 - currentSegment.generation * 0.05);
      
      let newX = currentSegment.endX + cos(newAngle) * length;
      let newY = currentSegment.endY + sin(newAngle) * length;
      let newThickness = currentSegment.thickness * 0.92;
      currentSegment = new StemSegment(currentSegment.endX, currentSegment.endY, newX, newY, 
                                       currentSegment.generation + 1, newAngle, newThickness);
      plant.push(currentSegment);
    } else {
      // Create a branch from a random existing segment
      let randomSegment = plant[floor(random(plant.length))];
      createBranch(randomSegment);
      // Set current segment to the new branch sometimes
      if (random() < 0.3) {
        currentSegment = plant[plant.length - 1];
      }
    }
  }
  
  // Add random branches
  for (let i = 0; i < 8; i++) {
    if (plant.length > 2) {
      let segmentIndex = floor(random(plant.length - 3));
      createBranch(plant[segmentIndex]);
    }
  }
  
  // Add leaves with more random distribution
  for (let i = 0; i < 25; i++) {
    if (plant.length > 1) {
      let segmentIndex;
      if (random() < 0.7) {
        segmentIndex = floor(random(2, max(3, plant.length - 5)));
      } else {
        segmentIndex = floor(random(max(0, plant.length - 8), plant.length));
      }
      createLeaf(plant[segmentIndex]);
    }
  }
  
  // Add flowers with random distribution
  for (let i = 0; i < 5; i++) {
    if (plant.length > 3) {
      let segmentIndex = floor(random(3, plant.length));
      createFlower(plant[segmentIndex]);
    }
  }
  
  console.log("Plant initialized at 82.5 days with:", plant.length, "segments,", leaves.length, "leaves,", flowers.length, "flowers");
}

function adjustPlantPosition(offsetX) {
  // Move all plant segments by offsetX (horizontal movement)
  for (let segment of plant) {
    segment.baseStartX += offsetX;
    segment.baseEndX += offsetX;
    segment.startX += offsetX;
    segment.endX += offsetX;
  }
  
  // Move all leaves
  for (let leaf of leaves) {
    leaf.x += offsetX;
  }
  
  // Move all flowers
  for (let flower of flowers) {
    flower.x += offsetX;
  }
}

function processSerialData(data) {
  if (!data) return;
  
  data = data.trim();
  if (data.length === 0) return;
  
  console.log("Raw data received:", data);
  
  let parts;
  if (data.includes(',')) {
    parts = data.split(',');
  } else if (data.includes(';')) {
    parts = data.split(';');
  } else {
    parts = data.split(/\s+/);
  }
  
  console.log("Parsed parts:", parts);
  
  if (parts.length >= 1) {
    let soilVal = parseFloat(parts[0]);
    if (!isNaN(soilVal)) {
      sensorData.soilMoisture = getSmoothedValue(soilMoistureHistory, soilVal, SMOOTHING_WINDOW);
    }
    
    if (parts.length >= 2) {
      let oxygenVal = parseFloat(parts[1]);
      if (!isNaN(oxygenVal)) {
        sensorData.oxygen = getSmoothedValue(oxygenHistory, oxygenVal, SMOOTHING_WINDOW);
      }
    }
    
    if (parts.length >= 3) {
      let heartVal = parseFloat(parts[2]);
      if (!isNaN(heartVal)) {
        sensorData.heartRate = getSmoothedValue(heartRateHistory, heartVal, SMOOTHING_WINDOW);
      }
    }
    
    serialConnected = true;
    lastDataTime = millis();
    
    console.log("Updated sensors - Soil:", sensorData.soilMoisture, 
                "O2:", sensorData.oxygen, 
                "Heart:", sensorData.heartRate);
  }
}

function windowResized() {
  // For vertical screen, swap width and height
  resizeCanvas(windowHeight, windowWidth);
  
  // Store old positions before recalculation
  let oldPotY = pot.y;
  let oldPotRightX = pot.x + pot.width/2;
  let oldPlantBaseX = oldPotRightX - pot.plantStartX;
  
  // Recalculate positions
  calculatePotPosition();
  
  // Calculate offsets
  let newPotRightX = pot.x + pot.width/2;
  let newPlantBaseX = newPotRightX - pot.plantStartX;
  
  let offsetX = newPlantBaseX - oldPlantBaseX;
  let offsetY = pot.y - oldPotY;
  
  console.log("Window resized - Offsets:", offsetX, offsetY);
  
  // Move all plant segments
  for (let segment of plant) {
    segment.baseStartX += offsetX;
    segment.baseStartY += offsetY;
    segment.baseEndX += offsetX;
    segment.baseEndY += offsetY;
    segment.startX += offsetX;
    segment.startY += offsetY;
    segment.endX += offsetX;
    segment.endY += offsetY;
  }
  
  // Move all leaves
  for (let leaf of leaves) {
    leaf.x += offsetX;
    leaf.y += offsetY;
  }
  
  // Move all flowers
  for (let flower of flowers) {
    flower.x += offsetX;
    flower.y += offsetY;
  }
}

function drawBackground() {
  // Rotated background: sky gradient from left to right
  let leftColor = color(135, 206, 235);
  let rightColor = color(240, 248, 255);
  
  for (let x = 0; x < width; x++) {
    let inter = map(x, 0, width, 0, 1);
    let c = lerpColor(leftColor, rightColor, inter);
    stroke(c);
    line(x, 0, x, height);
  }
  
  drawGround();
  drawPot();
}

function drawGround() {
  // ROTATED: Ground is vertical strip on the left
  if (groundImage && groundImage.width > 0) {
    let groundX = ground.x;
    let groundWidth = ground.width;
    // Rotate ground image 90 degrees
    push();
    translate(groundX, 0);
    rotate(HALF_PI);
    image(groundImage, 0, 0, height, groundWidth);
    pop();
  } else {
    fill(120, 90, 60);
    noStroke();
    rect(ground.x, 0, ground.width, height);
    
    stroke(100, 70, 50, 80);
    strokeWeight(1);
    for (let y = 0; y < height; y += 20) {
      line(ground.x, y, ground.x + 20, y + 10);
    }
  }
}

function drawPot() {
  // Draw pot rotated 90 degrees
  push();
  translate(pot.x, pot.y);
  rotate(HALF_PI); // Rotate 90 degrees
  
  if (pot.imageLoaded && potImage.width > 0) {
    imageMode(CENTER);
    image(potImage, 0, 0, pot.height, pot.width); // Swap width and height for rotation
  } else {
    let potRightY = pot.height/2; // Since we're rotated, this is actually the "top"
    fill(205, 133, 63);
    stroke(165, 103, 43);
    strokeWeight(2);
    rect(-pot.height/3, -potRightY, pot.height * 0.67, pot.width);
    fill(185, 113, 53);
    noStroke();
    rect(-pot.height/3, -potRightY - 5, pot.height * 0.67, 10, 3);
  }
  pop();
  
  // Draw debug markers
  if (showDebugInfo) {
    // Draw ground line
    stroke(255, 0, 0, 100);
    strokeWeight(2);
    line(ground.x + ground.width, 0, ground.x + ground.width, height);
    
    // Draw pot center
    stroke(0, 255, 0, 150);
    strokeWeight(5);
    point(pot.x, pot.y);
    
    // Draw pot right side
    stroke(0, 0, 255, 150);
    strokeWeight(5);
    let potRightX = pot.x + pot.width/2;
    point(potRightX, pot.y);
    
    // Draw plant base (where plant emerges from pot)
    stroke(255, 255, 0, 150);
    strokeWeight(5);
    let plantBaseX = potRightX - pot.plantStartX;
    point(plantBaseX, pot.y);
    
    // Draw actual plant start (adjusted by plantStartXOffset)
    stroke(255, 0, 255, 150);
    strokeWeight(5);
    let actualPlantStartX = plantBaseX + plantStartXOffset;
    point(actualPlantStartX, pot.y);
  }
}

function draw() {
  // Rotate entire canvas 90 degrees for vertical display
  push();
  translate(width, 0);
  rotate(HALF_PI);
  
  drawBackground();
  
  time += 0.02;
  
  // Update plant age in real-time (but start from 82.5 days)
  const now = new Date();
  if (lastUpdateTime) {
    const timePassed = now - lastUpdateTime;
    const daysPassed = timePassed / (1000 * 60 * 60 * 24);
    plantAge += daysPassed * 100;
    
    // Cap maximum age
    if (plantAge > MAX_AGE_DAYS * 100) {
      plantAge = MAX_AGE_DAYS * 100;
    }
  }
  lastUpdateTime = now;
  
  if (autoGrowth) {
    growthCounter++;
    
    // Get growth speed based on age - OLDER PLANTS GROW SLOWER
    let growthSpeed = getGrowthSpeed();
    
    if (growthCounter > growthSpeed && plant.length < getMaxSegmentsForAge()) {
      if (shouldGrow()) {
        growPlant();
      }
      growthCounter = 0;
    }
  }
  
  updatePlant();
  drawPlant();
  
  pop(); // End rotation
  
  // Draw UI without rotation (so text is readable)
  drawUI();
  
  // Draw debug text without rotation
  if (showDebugInfo) {
    drawDebugInfo();
  }
}

function drawDebugInfo() {
  push();
  fill(255, 255, 0);
  noStroke();
  textSize(12);
  
  // Position debug info at top of vertical screen
  let xPos = 15;
  let yStart = 20;
  text("DEBUG INFO (VERTICAL):", xPos, yStart);
  text("potEmbedAmount: " + potEmbedAmount, xPos, yStart + 20);
  text("potVerticalPosition: " + potVerticalPosition.toFixed(2), xPos, yStart + 35);
  text("plantStartXOffset: " + plantStartXOffset, xPos, yStart + 50);
  text("plantStartHeight: " + plantStartHeight, xPos, yStart + 65);
  text("Pot X: " + Math.round(pot.x), xPos, yStart + 80);
  text("Pot Y: " + Math.round(pot.y), xPos, yStart + 95);
  text("Plant Age: " + (plantAge/100).toFixed(1) + " days", xPos, yStart + 110);
  text("Growth Speed: " + getGrowthSpeed() + " frames", xPos, yStart + 125);
  
  // Key controls help (rotated to be readable)
  text("CONTROLS:", width - 150, 20);
  text("1/2: Pot depth", width - 150, 40);
  text("3/4: Pot vertical", width - 150, 55);
  text("5/6: Plant offset", width - 150, 70);
  text("8/9: Plant height", width - 150, 85);
  text("7: Toggle debug", width - 150, 100);
  text("R: Reset plant", width - 150, 115);
  text("SPACE: Grow", width - 150, 130);
  
  pop();
}

function getAgeFactor() {
  return constrain(plantAge / (MATURE_AGE_DAYS * 100), 0, 1);
}

function getMaxSegmentsForAge() {
  let ageFactor = getAgeFactor();
  let maxSegments = 50 + ageFactor * 50;
  return floor(maxSegments);
}

function shouldGrow() {
  let moistureFactor = map(sensorData.soilMoisture, 200, 800, 0, 1);
  moistureFactor = constrain(moistureFactor, 0, 1);
  
  if (sensorData.soilMoisture < 300 || sensorData.soilMoisture > 750) {
    return false;
  }
  
  let ageFactor = getAgeFactor();
  let growthChance = moistureFactor * 0.25;
  
  if (ageFactor < 0.5) {
    growthChance *= 0.8;
  } else if (ageFactor < 0.8) {
    growthChance *= 0.5;
  } else {
    growthChance *= 0.2;
  }
  
  growthChance += leaves.length * 0.0005;
  growthChance = constrain(growthChance, 0, 0.3);
  
  return random() < growthChance;
}

function getGrowthSpeed() {
  let ageFactor = getAgeFactor();
  
  if (ageFactor < 0.3) return 60;
  if (ageFactor < 0.5) return 120;
  if (ageFactor < 0.7) return 180;
  if (ageFactor < 0.9) return 240;
  return 300;
}

function growPlant() {
  if (plant.length >= getMaxSegmentsForAge()) {
    return;
  }
  
  let possibleSegments = plant.filter(segment => 
    segment.canGrow && random() < segment.growthProbability * 1.5
  );
  
  if (possibleSegments.length === 0) return;
  
  let segment;
  if (random() < 0.6) {
    segment = possibleSegments[floor(random(max(0, possibleSegments.length - 5), possibleSegments.length))];
  } else {
    segment = random(possibleSegments);
  }
  
  let growthType = random();
  let ageFactor = getAgeFactor();
  
  if (ageFactor < 0.3) {
    if (growthType < 0.7) extendStem(segment);
    else if (growthType < 0.9) createBranch(segment);
    else createLeaf(segment);
  } else if (ageFactor < 0.6) {
    if (growthType < 0.4) extendStem(segment);
    else if (growthType < 0.7) createBranch(segment);
    else if (growthType < 0.95) createLeaf(segment);
    else createFlower(segment);
  } else {
    if (growthType < 0.15) extendStem(segment);
    else if (growthType < 0.3) createBranch(segment);
    else if (growthType < 0.9) {
      if (random() < 0.8) createLeaf(segment);
      else createBranch(segment);
    }
    else createFlower(segment);
  }
}

function extendStem(segment) {
  let angleVariation;
  if (random() < 0.3) {
    angleVariation = random(-0.8, 0.8);
  } else {
    angleVariation = random(-0.5, 0.5);
  }
  
  let newAngle = segment.angle + angleVariation;
  let baseLength = random(15, 35);
  let length = baseLength * (1 - segment.generation * 0.06);
  
  let ageFactor = getAgeFactor();
  length = length * (1 - ageFactor * 0.2);
  
  let newX = segment.endX + cos(newAngle) * length;
  let newY = segment.endY + sin(newAngle) * length;
  
  let thicknessVariation = random(0.9, 0.98);
  let newThickness = segment.thickness * thicknessVariation;
  
  let newSegment = new StemSegment(segment.endX, segment.endY, newX, newY, 
                                   segment.generation + 1, newAngle, newThickness);
  
  newSegment.growthProbability *= random(0.8, 1.0);
  plant.push(newSegment);
}

function createBranch(segment) {
  let branchDirection = random() < 0.5 ? -1 : 1;
  let branchAngle;
  
  if (random() < 0.4) {
    branchAngle = segment.angle + branchDirection * random(PI/3, PI/2);
  } else {
    branchAngle = segment.angle + branchDirection * random(PI/6, PI/3);
  }
  
  let baseLength = random(12, 28);
  let branchLength = baseLength * (1 - segment.generation * 0.08);
  
  let ageFactor = getAgeFactor();
  branchLength = branchLength * (1 - ageFactor * 0.3);
  
  let newX = segment.endX + cos(branchAngle) * branchLength;
  let newY = segment.endY + sin(branchAngle) * branchLength;
  
  let thicknessVariation = random(0.65, 0.8);
  let branchThickness = segment.thickness * thicknessVariation;
  
  let branch = new StemSegment(segment.endX, segment.endY, newX, newY, 
                               segment.generation + 1, branchAngle, branchThickness);
  
  branch.growthProbability = segment.growthProbability * random(0.7, 0.9);
  plant.push(branch);
}

function createLeaf(segment) {
  let leaf = {
    x: segment.endX,
    y: segment.endY,
    size: random(0.7, 1.3),
    angle: segment.angle + random(-PI/2.5, PI/2.5),
    age: 0,
    maxAge: random(900, 1400),
    swayPhase: random(TWO_PI),
    swayAmount: random(0.4, 1.2),
    colorVariation: random(0.7, 1.3),
    isAttached: true,
    rotationSpeed: random(-0.01, 0.01)
  };
  leaves.push(leaf);
}

function createFlower(segment) {
  let flower = {
    x: segment.endX,
    y: segment.endY,
    size: random(0.6, 1.4),
    angle: segment.angle + random(-PI/3, PI/3),
    age: 0,
    maxAge: random(700, 1100),
    swayPhase: random(TWO_PI),
    swayAmount: random(0.2, 0.7),
    colorVariation: random(0.8, 1.2),
    bloomProgress: 0,
    isBlooming: false,
    bloomSpeed: random(0.8, 1.2)
  };
  flowers.push(flower);
}

function updatePlant() {
  for (let segment of plant) {
    segment.updateSway(time);
  }
  
  for (let i = leaves.length - 1; i >= 0; i--) {
    let leaf = leaves[i];
    leaf.age++;
    
    leaf.swayOffset = sin(time * 1.5 + leaf.swayPhase) * leaf.swayAmount * 0.7 +
                     cos(time * 2.3 + leaf.swayPhase * 1.3) * leaf.swayAmount * 0.3;
    
    leaf.angle += leaf.rotationSpeed || 0;
    
    let ageFactor = getAgeFactor();
    let ageRate = 1 + ageFactor * 0.3;
    
    if (leaf.age > leaf.maxAge * ageRate) {
      leaf.isAttached = false;
      leaf.x += 0.3; // ROTATED: leaves fall to the right
      leaf.angle += 0.005;
      
      if (leaf.x > width + 50) {
        leaves.splice(i, 1);
      }
    }
  }
  
  for (let i = flowers.length - 1; i >= 0; i--) {
    let flower = flowers[i];
    flower.age++;
    
    flower.swayOffset = sin(time * 1.0 + flower.swayPhase) * flower.swayAmount * 0.8 +
                       sin(time * 1.8 + flower.swayPhase * 0.7) * flower.swayAmount * 0.2;
    
    let bloomSpeed = flower.bloomSpeed || 1;
    if (flower.age < 40 * bloomSpeed) {
      flower.bloomProgress = flower.age / (40 * bloomSpeed);
    } else {
      flower.bloomProgress = 1;
      flower.isBlooming = true;
    }
    
    if (flower.age > flower.maxAge) {
      flowers.splice(i, 1);
    }
  }
}

function drawPlant() {
  for (let segment of plant) {
    segment.draw();
  }
  
  for (let leaf of leaves) {
    drawRealLeaf(leaf);
  }
  
  for (let flower of flowers) {
    drawRealFlower(flower);
  }
}

function drawRealLeaf(leaf) {
  if (!leafImage) {
    drawFallbackLeaf(leaf);
    return;
  }
  
  push();
  translate(leaf.x, leaf.y + leaf.swayOffset);
  rotate(leaf.angle);
  
  let alpha = 255;
  if (!leaf.isAttached) {
    alpha = map(leaf.age, leaf.maxAge, leaf.maxAge + 100, 255, 0);
  }
  
  let tintValue = 255 * leaf.colorVariation;
  tint(tintValue, 255, 255, alpha);
  
  imageMode(CENTER);
  
  let leafSize = 35 * leaf.size;
  image(leafImage, 0, 0, leafSize, leafSize);
  
  pop();
}

function drawRealFlower(flower) {
  if (!flowerImage) {
    drawFallbackFlower(flower);
    return;
  }
  
  push();
  translate(flower.x, flower.y + flower.swayOffset);
  
  let scaleFactor = flower.bloomProgress;
  let alpha = 255;
  
  if (flower.age > flower.maxAge - 100) {
    alpha = map(flower.age, flower.maxAge - 100, flower.maxAge, 255, 0);
  }
  
  let tintValue = 255 * flower.colorVariation;
  tint(tintValue, 255, 255, alpha);
  
  rotate(flower.angle);
  imageMode(CENTER);
  
  let flowerSize = 30 * flower.size * scaleFactor;
  image(flowerImage, 0, 0, flowerSize, flowerSize);
  
  pop();
}

function drawFallbackLeaf(leaf) {
  push();
  translate(leaf.x, leaf.y + leaf.swayOffset);
  rotate(leaf.angle);
  
  let alpha = leaf.isAttached ? 200 : 100;
  let greenValue = 150 * leaf.colorVariation;
  fill(50, constrain(greenValue, 100, 200), 70, alpha);
  
  noStroke();
  
  beginShape();
  vertex(0, 0);
  for (let i = 0; i <= TWO_PI; i += 0.2) {
    let r = 12 * leaf.size * (0.4 + 0.6 * sin(i * 1.8));
    let x = cos(i) * r;
    let y = sin(i) * r * 0.7;
    curveVertex(x, y);
  }
  endShape(CLOSE);
  
  pop();
}

function drawFallbackFlower(flower) {
  push();
  translate(flower.x, flower.y + flower.swayOffset);
  
  let alpha = 180;
  if (flower.age > flower.maxAge - 100) {
    alpha = map(flower.age, flower.maxAge - 100, flower.maxAge, 180, 0);
  }
  
  let petalCount = floor(random(4, 7));
  
  for (let i = 0; i < petalCount; i++) {
    push();
    rotate((TWO_PI / petalCount) * i + flower.angle);
    
    let redValue = 255 * flower.colorVariation;
    fill(constrain(redValue, 200, 255), 100, 150, alpha);
    
    noStroke();
    let petalWidth = 12 * flower.size * random(0.8, 1.2);
    let petalHeight = 6 * flower.size * random(0.8, 1.2);
    ellipse(0, -10 * flower.size, petalWidth, petalHeight);
    pop();
  }
  
  fill(255, 220, 0, alpha);
  ellipse(0, 0, 8 * flower.size, 8 * flower.size);
  
  pop();
}

function drawUI() {
  // Draw UI without rotation for readability
  fill(0, 0, 0, 150);
  noStroke();
  rect(5, 5, 220, 120, 5);
  
  fill(255);
  stroke(0);
  strokeWeight(1);
  textSize(12);
  
  text("Planted: 11 Nov 2025", 15, 25);
  
  let serialStatus;
  let serialColor;
  
  if (serialConnected) {
    if (millis() - lastDataTime < 5000) {
      serialStatus = "Arduino Connected";
      serialColor = color(100, 255, 100);
    } else {
      serialStatus = "No recent data";
      serialColor = color(255, 200, 50);
    }
  } else {
    serialStatus = "Click Connect Button";
    serialColor = color(255, 200, 50);
  }
  
  fill(serialColor);
  text(serialStatus, 15, 45);
  
  let status = "Mature";
  let ageInDays = plantAge / 100;
  
  if (ageInDays < 30) status = "Seedling";
  else if (ageInDays < 60) status = "Sprout";
  else if (ageInDays < 90) status = "Flowering";
  else status = "Mature";
  
  if (flowers.length > 0) status = "Flowering " + status;
  
  fill(255);
  text("Status: " + status, 15, 65);
  text("Age: " + nf(ageInDays, 1, 1) + " days", 15, 85);
  text("Leaves: " + leaves.length, 15, 105);
  text("Flowers: " + flowers.length, 15, 125);
  
  let rightColumnX = 135;
  text("Soil: " + sensorData.soilMoisture, rightColumnX, 65);
  text("O2: " + sensorData.oxygen, rightColumnX, 85);
  
  let needsMessage = "Happy";
  let needsColor = color(100, 255, 100);
  
  if (sensorData.soilMoisture < 300) {
    needsMessage = "Thirsty";
    needsColor = color(255, 100, 100);
  } else if (sensorData.soilMoisture > 700) {
    needsMessage = "Too wet";
    needsColor = color(255, 200, 50);
  }
  
  fill(needsColor);
  text(needsMessage, rightColumnX, 45);
  
  noStroke();
  fill(100);
  rect(rightColumnX, 95, 80, 8);
  fill(50, 200, 50);
  let moistureWidth = map(sensorData.soilMoisture, 200, 800, 0, 80);
  moistureWidth = constrain(moistureWidth, 0, 80);
  rect(rightColumnX, 95, moistureWidth, 8);
  
  fill(255);
  textSize(10);
  text("Moisture", rightColumnX, 115);
}

class StemSegment {
  constructor(startX, startY, endX, endY, generation, angle, thickness) {
    this.startX = startX;
    this.startY = startY;
    this.endX = endX;
    this.endY = endY;
    this.angle = angle;
    this.thickness = thickness;
    this.generation = generation;
    this.canGrow = true;
    
    this.growthProbability = map(generation, 0, 12, 0.9, 0.1) * random(0.8, 1.2);
    this.growthProbability = constrain(this.growthProbability, 0.02, 0.95);
    
    this.isRoot = false;
    
    this.baseStartX = startX;
    this.baseStartY = startY;
    this.baseEndX = endX;
    this.baseEndY = endY;
    
    this.color = this.calculateColor();
    this.textureOffset = random(1000);
    
    this.swayIntensity = random(0.8, 1.2);
  }
  
  calculateColor() {
    if (this.isRoot) return color(101, 67, 33);
    
    let brown = color(120, 80, 60);
    let green = color(100, 130, 60);
    
    let blendAmount = constrain(this.generation / 10 + random(-0.1, 0.1), 0, 1);
    
    return lerpColor(brown, green, blendAmount);
  }
  
  updateSway(time) {
    let swayIntensity = (1 - (this.generation * 0.06)) * this.swayIntensity;
    swayIntensity = max(swayIntensity, 0.2);
    
    let swayAmount = sin(time * 0.7 + this.generation * 0.3 + this.textureOffset) * swayIntensity * 1.2 +
                    cos(time * 1.1 + this.generation * 0.5 + this.textureOffset * 1.3) * swayIntensity * 0.4;
    
    // ROTATED: sway affects X and Y differently
    this.startX = this.baseStartX + swayAmount;
    this.endX = this.baseEndX + swayAmount * 1.3;
    
    let verticalSway = cos(time * 0.5 + this.generation * 0.4 + this.textureOffset * 0.7) * swayIntensity * 0.6;
    this.startY = this.baseStartY + verticalSway;
    this.endY = this.baseEndY + verticalSway;
  }
  
  draw() {
    let dx = this.endX - this.startX;
    let dy = this.endY - this.startY;
    let segmentLength = sqrt(dx * dx + dy * dy);
    
    if (segmentLength < 0.1) return;
    
    let segmentAngle = atan2(dy, dx);
    
    if (branchImage && branchImage.width > 0) {
      push();
      translate(this.startX, this.startY);
      rotate(segmentAngle);
      
      let tintColor = this.color;
      let tintVariation = random(0.9, 1.1);
      tint(red(tintColor) * tintVariation, green(tintColor) * tintVariation, blue(tintColor) * tintVariation, 220);
      
      imageMode(CORNER);
      
      let drawWidth = segmentLength;
      let drawHeight = this.thickness * 5.5;
      
      let heightVariation = 1 + noise(this.textureOffset + time * 0.5) * 0.3;
      drawHeight *= heightVariation;
      
      image(branchImage, 0, -drawHeight/2, drawWidth, drawHeight);
      
      pop();
    } else {
      stroke(this.color);
      strokeWeight(this.thickness);
      line(this.startX, this.startY, this.endX, this.endY);
      
      strokeWeight(max(1, this.thickness * 0.3));
      stroke(red(this.color) - 20, green(this.color) - 10, blue(this.color) - 10, 150);
      let steps = 4;
      for (let i = 0; i <= steps; i++) {
        let t = i / steps;
        let x = lerp(this.startX, this.endX, t);
        let y = lerp(this.startY, this.endY, t);
        let offset = sin(t * PI + time) * this.thickness * 0.3;
        line(x + offset, y, x - offset, y);
      }
    }
  }
}

function mousePressed() {
  // ROTATED: Calculate distance to pot (pot is rotated 90 degrees)
  let distance = dist(mouseX, mouseY, pot.x, pot.y);
  
  if (distance < max(pot.width, pot.height)/2) {
    sensorData.soilMoisture = min(800, sensorData.soilMoisture + 100);
    console.log("Watered! Soil:", sensorData.soilMoisture);
  }
}

function keyPressed() {
  if (key === ' ') {
    growPlant();
    console.log("Manual growth.");
  }
  
  if (key === 'r' || key === 'R') {
    resetPlant();
    sensorData.soilMoisture = 650;
    console.log("Plant reset to 82.5 days!");
  }
  
  if (key === 'a' || key === 'A') {
    autoGrowth = !autoGrowth;
    console.log("Auto growth:", autoGrowth ? "ON" : "OFF");
  }
  
  if (key === '7') {
    showDebugInfo = !showDebugInfo;
    console.log("Debug info:", showDebugInfo ? "ON" : "OFF");
  }
  
  // Position adjustment controls (ROTATED VERSION)
  let needsUpdate = false;
  
  if (key === '1') {
    potEmbedAmount = max(0, potEmbedAmount - 10);
    needsUpdate = true;
  }
  
  if (key === '2') {
    potEmbedAmount += 10;
    needsUpdate = true;
  }
  
  if (key === '3') {
    potVerticalPosition = max(0, potVerticalPosition - 0.05);
    needsUpdate = true;
  }
  
  if (key === '4') {
    potVerticalPosition = min(1, potVerticalPosition + 0.05);
    needsUpdate = true;
  }
  
  if (key === '5') {
    // Calculate the new position and adjust existing plant
    let oldPos = calculatePlantBasePosition();
    plantStartXOffset = max(0, plantStartXOffset - 5);
    let newPos = calculatePlantBasePosition();
    let offsetX = newPos.baseX - oldPos.baseX;
    adjustPlantPosition(offsetX);
    console.log("plantStartXOffset decreased to:", plantStartXOffset);
  }
  
  if (key === '6') {
    // Calculate the new position and adjust existing plant
    let oldPos = calculatePlantBasePosition();
    plantStartXOffset += 5;
    let newPos = calculatePlantBasePosition();
    let offsetX = newPos.baseX - oldPos.baseX;
    adjustPlantPosition(offsetX);
    console.log("plantStartXOffset increased to:", plantStartXOffset);
  }
  
  if (key === '8') {
    plantStartHeight = max(5, plantStartHeight - 5);
    console.log("plantStartHeight decreased to:", plantStartHeight);
  }
  
  if (key === '9') {
    plantStartHeight += 5;
    console.log("plantStartHeight increased to:", plantStartHeight);
  }
  
  if (needsUpdate) {
    console.log("Position updated (ROTATED):");
    console.log("  potEmbedAmount:", potEmbedAmount);
    console.log("  potVerticalPosition:", potVerticalPosition);
    calculatePotPosition();
    windowResized(); // This will update all positions
  }
}