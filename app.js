// ============================
// AIRDRAW - FINAL CLEAN BUILD
// ============================

const videoElement = document.getElementById("webcam");
const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let prevX = null;
let prevY = null;

let strokes = [];
let currentStroke = [];

let lastUndoTime = 0;
const undoCooldown = 1000;

let currentColor = "red";
let lastColorChange = 0;
const colorCooldown = 1200;

// ============================
// MEDIAPIPE HANDS SETUP
// ============================

const hands = new Hands({
  locateFile: (file) =>
    `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
});

hands.setOptions({
  maxNumHands: 1,
  modelComplexity: 1,
  minDetectionConfidence: 0.7,
  minTrackingConfidence: 0.7,
  selfieMode: true
});

// ============================
// HAND TRACKING LOGIC
// ============================

hands.onResults(results => {

  if (!results.multiHandLandmarks ||
      results.multiHandLandmarks.length === 0) {

    if (currentStroke.length > 0) {
      strokes.push(currentStroke);
      currentStroke = [];
    }

    prevX = null;
    prevY = null;
    return;
  }

  const lm = results.multiHandLandmarks[0];

  const rawX = lm[8].x * canvas.width;
  const rawY = lm[8].y * canvas.height;

  // ============================
  // ADVANCED SMOOTHING
  // ============================

  const baseSmooth = 0.25;
  let x = rawX;
  let y = rawY;

  if (prevX !== null && prevY !== null) {
    const dx = rawX - prevX;
    const dy = rawY - prevY;
    const distance = Math.hypot(dx, dy);
    const dynamicSmooth = Math.min(0.6, baseSmooth + distance / 50);

    x = prevX + dx * dynamicSmooth;
    y = prevY + dy * dynamicSmooth;
  }

  // ============================
  // FINGER STATES
  // ============================

  const thumbUp  = lm[4].y  < lm[3].y;
  const indexUp  = lm[8].y  < lm[6].y;
  const middleUp = lm[12].y < lm[10].y;
  const ringUp   = lm[16].y < lm[14].y;
  const pinkyUp  = lm[20].y < lm[18].y;

  const onlyIndex =
    indexUp && !middleUp && !ringUp && !pinkyUp;

  const allUp =
    indexUp && middleUp && ringUp && pinkyUp;

  // ============================
  // COLOR GESTURES (NO THUMB CONFLICT)
  // ============================

  const now = Date.now();

  if (!onlyIndex && !allUp && now - lastColorChange > colorCooldown) {

    // ✌️ Blue
    const blueGesture =
      indexUp &&
      middleUp &&
      !ringUp &&
      !pinkyUp;

    // 🤟 Green
    const greenGesture =
      indexUp &&
      middleUp &&
      ringUp &&
      !pinkyUp;

    // 🖐 Red (4 fingers up, no thumb)
    const redGesture =
      indexUp &&
      middleUp &&
      ringUp &&
      pinkyUp &&
      !thumbUp;

    if (blueGesture) {
      currentColor = "blue";
      lastColorChange = now;
      console.log("BLUE selected");
    }

    else if (greenGesture) {
      currentColor = "green";
      lastColorChange = now;
      console.log("GREEN selected");
    }

    else if (redGesture) {
      currentColor = "red";
      lastColorChange = now;
      console.log("RED selected");
    }
  }

  // ============================
  // STRICT FIST (UNDO)
  // ============================

  const indexFolded  = lm[8].y  > lm[6].y  + 0.04;
  const middleFolded = lm[12].y > lm[10].y + 0.04;
  const ringFolded   = lm[16].y > lm[14].y + 0.04;
  const pinkyFolded  = lm[20].y > lm[18].y + 0.04;
  const thumbFolded  = lm[4].x < lm[3].x;

  const strictFist =
    indexFolded &&
    middleFolded &&
    ringFolded &&
    pinkyFolded &&
    thumbFolded;

  // ============================
  // DRAW MODE
  // ============================

  if (onlyIndex) {

    ctx.strokeStyle = currentColor;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (prevX === null || prevY === null) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      currentStroke = [];
    } else {
      const moveDistance = Math.hypot(x - prevX, y - prevY);

      if (moveDistance > 3) {
        ctx.lineTo(x, y);
        ctx.stroke();
      }
    }

    currentStroke.push({ x, y });

    prevX = x;
    prevY = y;
  }

  // ============================
  // ERASE MODE (OPEN PALM)
  // ============================

  else if (allUp) {

    const eraseRadius = 70;

    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, eraseRadius, 0, Math.PI * 2);
    ctx.clip();
    ctx.clearRect(
      x - eraseRadius,
      y - eraseRadius,
      eraseRadius * 2,
      eraseRadius * 2
    );
    ctx.restore();

    prevX = x;
    prevY = y;
  }

  // ============================
  // UNDO MODE
  // ============================

  else if (strictFist && now - lastUndoTime > undoCooldown) {

    if (currentStroke.length > 0) {
      currentStroke = [];
    }

    if (strokes.length > 0) {
      strokes.pop();

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      strokes.forEach(stroke => {
        ctx.beginPath();
        ctx.moveTo(stroke[0].x, stroke[0].y);

        for (let i = 1; i < stroke.length; i++) {
          ctx.lineTo(stroke[i].x, stroke[i].y);
        }

        ctx.strokeStyle = currentColor;
        ctx.lineWidth = 7;
        ctx.stroke();
      });
    }

    lastUndoTime = now;
    prevX = null;
    prevY = null;
  }

  // ============================
  // SAVE STROKE WHEN STOP DRAWING
  // ============================

  else {
    if (currentStroke.length > 0) {
      strokes.push(currentStroke);
      currentStroke = [];
    }

    prevX = null;
    prevY = null;
  }

});

// ============================
// CAMERA START
// ============================

const cameraFeed = new Camera(videoElement, {
  onFrame: async () => {
    await hands.send({ image: videoElement });
  },
  width: 640,
  height: 480
});

cameraFeed.start();