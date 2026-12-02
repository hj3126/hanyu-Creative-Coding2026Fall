// ---------- 声音变量 ----------

let synth;
let delay;
let filter;
let waveform;

let started = false;
let starting = false;
let keysDown = [];

let letters = [
  "a", "w", "s", "e", "d", "f", "t",
  "g", "y", "h", "u", "j", "k"
];

let notes = [
  "C2", "C#2", "D2", "D#2", "E2", "F2", "F#2",
  "G2", "G#2", "A2", "A#2", "B2", "C3"
];

// ---------- 图片变量 ----------

let monsterImage;
let imageReady = false;
let imageFailed = false;
let monsterOpacity = 0;


// ---------- 设置 ----------

function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);

  textFont("monospace");
  textAlign(CENTER, CENTER);

  setStatus("Click anywhere to start audio");

  // 加载怪物图片
  // 图片加载失败也不会阻止声音和波形运行
  loadImage(
    "monster.png",

    function (img) {
      monsterImage = img;
      imageReady = true;
    },

    function () {
      imageFailed = true;
      console.error(
        "找不到 monster.png，请检查图片名称和文件夹位置。"
      );
    }
  );

  // 切换窗口时停止音符
  window.addEventListener("blur", stopNotes);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      stopNotes();
    }
  });
}


// ---------- 点击开启声音 ----------

async function mousePressed() {
  if (started || starting) return;

  if (typeof Tone === "undefined") {
    setStatus("Tone.js 未加载，请检查网络后刷新页面");
    return;
  }

  starting = true;
  setStatus("Starting audio...");

  try {
    await Tone.start();

    // 回声
    delay = new Tone.FeedbackDelay({
      delayTime: 0.45,
      feedback: 0.55,
      wet: 0.4
    }).toDestination();

    // 低通滤波：削弱高频，让声音更低沉
    filter = new Tone.Filter({
      frequency: 700,
      type: "lowpass",
      Q: 3
    }).connect(delay);

    // 锯齿波合成器：粗糙的机械感
    synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: {
        type: "sawtooth"
      },

      envelope: {
        attack: 0.15,
        decay: 0.3,
        sustain: 0.6,
        release: 1.5
      }
    }).connect(filter);

    synth.volume.value = -18;

    // 读取声音波形
    waveform = new Tone.Waveform(512);
    delay.connect(waveform);

    started = true;

    setStatus(
      "Audio ready — hold A W S E D F T G Y H U J K"
    );
  } catch (error) {
    // 清理启动失败时可能创建的节点
    if (synth) synth.dispose();
    if (filter) filter.dispose();
    if (delay) delay.dispose();
    if (waveform) waveform.dispose();

    synth = undefined;
    filter = undefined;
    delay = undefined;
    waveform = undefined;

    setStatus("声音启动失败，点击重试");
    console.error(error);
  } finally {
    starting = false;
  }
}


// ---------- 画面 ----------

function draw() {
  background(0);

  let sounding = keysDown.length > 0;

  // 最底层：怪物图片
  drawMonster(sounding);

  // 扫描线
  stroke(255, 15);
  strokeWeight(1);

  for (let y = 0; y < height; y += 6) {
    line(0, y, width, y);
  }

  // 噪点
  let grainCount = sounding ? 350 : 80;

  for (let i = 0; i < grainCount; i++) {
    stroke(255, random(15, 65));
    point(random(width), random(height));
  }

  // 鼠标左右控制音色
  if (started) {
    let frequency = map(
      constrain(mouseX, 0, width),
      0,
      width,
      150,
      1800
    );

    filter.frequency.rampTo(frequency, 0.1);
  }

  // 声音启动前显示一条直线
  let values = waveform ? waveform.getValue() : [0, 0];

  push();

  // 发声时波形轻微抖动
  if (sounding) {
    translate(random(-2, 2), random(-2, 2));
  }

  noFill();

  // 波形的两层重影
  if (sounding) {
    stroke(255, 40);
    strokeWeight(1);

    for (let offset of [-12, 12]) {
      beginShape();

      for (let i = 0; i < values.length; i++) {
        let x = map(
          i, 0, values.length - 1,
          0, width
        );

        let y =
          height / 2 +
          values[i] * height * 0.7 +
          offset;

        vertex(x, y);
      }

      endShape();
    }
  }

  // 白色主波形
  stroke(255, 220);
  strokeWeight(1.5);

  beginShape();

  for (let i = 0; i < values.length; i++) {
    let x = map(
      i, 0, values.length - 1,
      0, width
    );

    let y =
      height / 2 +
      values[i] * height * 0.7;

    vertex(x, y);
  }

  endShape();

  // 偶尔出现短小的故障条纹
  if (sounding && random() < 0.08) {
    noStroke();
    fill(255, 45);

    rect(
      random(width * 0.6),
      random(height * 0.25, height * 0.75),
      random(40, width * 0.4),
      random(1, 4)
    );
  }

  pop();

  // 标题
  noStroke();
  fill(190);
  textSize(18);

  text(
    "S I G N A L   L O S T",
    width / 2,
    50
  );

  // 状态文字
  textSize(12);
  fill(sounding ? 220 : 90);

  text(
    sounding
      ? "SOMETHING IS LISTENING"
      : "WAITING FOR SIGNAL",
    width / 2,
    height - 105
  );

  // 键盘提示
  fill(150);

  text(
    "A W S E D F T G Y H U J K",
    width / 2,
    height - 60
  );

  fill(100);

  text(
    "Hold keys to play · Move mouse to change tone",
    width / 2,
    height - 35
  );

  // 图片加载失败提示
  if (imageFailed) {
    fill(180);

    text(
      "Image missing: put monster.png next to week11.html",
      width / 2,
      115
    );
  }
}


// ---------- 怪物图片 ----------

function drawMonster(sounding) {
  // 按键时出现，松开后消失
  let targetOpacity = sounding ? 255 : 0;

  monsterOpacity = lerp(
    monsterOpacity,
    targetOpacity,
    0.025
  );

  if (!imageReady) return;

  push();

  imageMode(CENTER);
  tint(255, monsterOpacity);

  // 保持比例，完整显示图片
  let imageScale = min(
    width / monsterImage.width,
    height / monsterImage.height
  );

  // 轻微左右漂移
  let sway = sin(millis() * 0.0008) * 5;

  image(
    monsterImage,
    width / 2 + sway,
    height / 2,
    monsterImage.width * imageScale,
    monsterImage.height * imageScale
  );

  pop();
}


// ---------- 键盘控制 ----------

function keyPressed(event) {
  if (!started) return;

  let pressedKey = getLetter(event);
  let index = letters.indexOf(pressedKey);

  // 避免长按时重复触发同一个音
  if (index !== -1 && !keysDown.includes(pressedKey)) {
    synth.triggerAttack(notes[index]);
    keysDown.push(pressedKey);
  }

  if (index !== -1) return false;
}

function keyReleased(event) {
  if (!started) return;

  let releasedKey = getLetter(event);
  let index = letters.indexOf(releasedKey);

  if (
    index !== -1 &&
    keysDown.includes(releasedKey)
  ) {
    synth.triggerRelease(notes[index]);

    keysDown = keysDown.filter(function (item) {
      return item !== releasedKey;
    });
  }

  if (index !== -1) return false;
}

// 根据实际键位识别字母
function getLetter(event) {
  if (
    event &&
    event.code &&
    event.code.startsWith("Key")
  ) {
    return event.code.slice(3).toLowerCase();
  }

  return String(key).toLowerCase();
}


// ---------- 其他功能 ----------

function stopNotes() {
  if (started && synth) {
    synth.releaseAll();
  }

  keysDown = [];
}

function setStatus(message) {
  document.getElementById("status").textContent = message;
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}