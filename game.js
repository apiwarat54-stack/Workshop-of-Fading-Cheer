window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const ctx = canvas.getContext('2d');

    const hud = document.getElementById('hud');
    const controlsHint = document.getElementById('controls-hint');
    const dayDisplay = document.getElementById('day-display');
    const roomDisplay = document.getElementById('room-display');
    const giftDisplay = document.getElementById('gift-display');
    const photoDisplay = document.getElementById('photo-display');
    const dialogueBox = document.getElementById('dialogue-box');
    const dialogueSpeaker = document.getElementById('dialogue-speaker');
    const dialogueText = document.getElementById('dialogue-text');
    const titleScreen = document.getElementById('title-screen');
    const transitionScreen = document.getElementById('transition-screen');
    const transitionTitle = document.getElementById('transition-title');
    const transitionText = document.getElementById('transition-text');
    const endingScreen = document.getElementById('ending-screen');
    const endingTitle = document.getElementById('ending-title');
    const endingText = document.getElementById('ending-text');
    const albumModal = document.getElementById('album-modal');
    const photoGrid = document.getElementById('photo-grid');

    const state = {
        running: false,
        day: 1,
        room: 'workshop',
        giftsPacked: 0,
        giftsTarget: 8,
        carryingGift: false,
        photosFound: [],
        dialogueQueue: [],
        activeDialogue: null,
        transitionTimer: null,
        player: { x: 450, y: 310, r: 16, speed: 3.4, walkTick: 0 }
    };

    // ===== ระบบเสียง Web Audio API =====
    let audioCtx = null;
    let bgmTimer = null;
    let isMuted = false;
    let noteIndex = 0;

    const melodyNotes = [
        523.25, 659.25, 783.99, 659.25, 698.46, 587.33, 523.25, 392.00,
        523.25, 659.25, 783.99, 880.00, 783.99, 659.25, 587.33, 523.25
    ];

    function playTone(freq, duration, type = 'sine', volume = 0.06, detune = 0) {
        if (isMuted || !audioCtx) return;
        try {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
            osc.detune.setValueAtTime(detune, audioCtx.currentTime);

            gain.gain.setValueAtTime(volume, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

            osc.connect(gain);
            gain.connect(audioCtx.destination);
            osc.start();
            osc.stop(audioCtx.currentTime + duration);
        } catch (_) {}
    }

    function startBGM() {
        if (bgmTimer) clearInterval(bgmTimer);
        const intervals = { 1: 420, 2: 520, 3: 680, 4: 850 };
        const interval = intervals[state.day] || 420;

        bgmTimer = setInterval(() => {
            if (!state.running || isMuted || !audioCtx) return;
            let baseFreq = melodyNotes[noteIndex % melodyNotes.length];
            let detune = 0;
            let type = 'triangle';
            if (state.day === 2) detune = (Math.random() - 0.5) * 18;
            if (state.day === 3) { detune = -35 + (Math.random() - 0.5) * 40; baseFreq *= 0.92; type = 'sine'; }
            if (state.day === 4) { detune = -80 + (Math.random() - 0.5) * 90; baseFreq *= 0.78; type = 'sawtooth'; }

            playTone(baseFreq, (interval / 1000) * 1.4, type, state.day === 4 ? 0.035 : 0.05, detune);
            noteIndex++;
        }, interval);
    }

    function initAudio() {
        try {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            if (!AudioContextClass) return;
            if (!audioCtx) audioCtx = new AudioContextClass();
            if (audioCtx.state === 'suspended') audioCtx.resume();
            startBGM();
        } catch (_) {}
    }

    function sfxPickup() {
        playTone(880, 0.15, 'triangle', 0.1);
        setTimeout(() => playTone(1174, 0.25, 'triangle', 0.1), 80);
    }
    function sfxPack() {
        playTone(523, 0.12, 'sine', 0.1);
        setTimeout(() => playTone(659, 0.15, 'sine', 0.1), 90);
        setTimeout(() => playTone(784, 0.3, 'triangle', 0.12), 180);
    }
    function sfxTalk() { playTone(320 + Math.random() * 100, 0.08, 'square', 0.03); }
    function sfxScary() {
        playTone(95, 1.2, 'sawtooth', 0.12, -20);
        playTone(101, 1.4, 'sawtooth', 0.1, 15);
    }

    // ===== ข้อมูลห้อง =====
    const rooms = {
        workshop: {
            name: 'Main Workshop (ห้องแพ็คของ)',
            floor: '#5e4332', wall: '#3e2723', accent: '#c0392b',
            doors: [
                { x: 0, y: 210, w: 28, h: 120, to: 'storage', tx: 830, ty: 270, label: 'คลังของเล่น' },
                { x: 872, y: 210, w: 28, h: 120, to: 'quarters', tx: 70, ty: 270, label: 'ห้องพักเอลฟ์' },
                { x: 390, y: 0, w: 120, h: 32, to: 'study', tx: 450, ty: 470, label: 'ห้องซานต้า (🔒 วันที่ 4)' }
            ],
            packTable: { x: 390, y: 230, w: 120, h: 65 }
        },
        storage: {
            name: 'Toy Storage (คลังของเล่น)',
            floor: '#4a3d31', wall: '#2e241d', accent: '#27ae60',
            doors: [
                { x: 872, y: 210, w: 28, h: 120, to: 'workshop', tx: 70, ty: 270, label: 'Main Workshop' }
            ]
        },
        quarters: {
            name: 'Elf Quarters (ห้องพักเอลฟ์)',
            floor: '#533b44', wall: '#312029', accent: '#f1c40f',
            doors: [
                { x: 0, y: 210, w: 28, h: 120, to: 'workshop', tx: 830, ty: 270, label: 'Main Workshop' }
            ]
        },
        study: {
            name: "Santa's Study (ห้องทำงานซานต้า)",
            floor: '#241515', wall: '#140a0a', accent: '#7f1d1d',
            doors: [
                { x: 390, y: 518, w: 120, h: 32, to: 'workshop', tx: 450, ty: 85, label: 'Main Workshop' }
            ]
        }
    };

    const photoData = [
        {
            id: 1, room: 'storage', x: 160, y: 120,
            title: 'ภาพที่ 1: คริสต์มาสปีแรก',
            desc: 'เอลฟ์ทั้ง 4 คนยิ้มแย้มอยู่หน้าต้นคริสต์มาสขนาดใหญ่ แสงไฟอบอุ่นและสีสันสดใส... ขอบหลังภาพเขียนว่า "อย่าเปิดประตูห้องซานต้าตอนดึก"'
        },
        {
            id: 2, room: 'quarters', x: 740, y: 140,
            title: 'ภาพที่ 2: เงาในปล่องไฟ',
            desc: 'ภาพถ่ายเบลอๆ ข้างเตาผิง ปรากฏร่างสูงใหญ่ในชุดแดงที่กำลังก้มตัว... เขามีกรงเล็บยาวผิดมนุษย์'
        },
        {
            id: 3, room: 'workshop', x: 130, y: 460,
            title: 'ภาพที่ 3: รายชื่อเด็กดื้อ',
            desc: 'เศษกระดาษที่ติดมากับรูปถ่ายเก่าๆ รายชื่อบนนั้นถูกขีดฆ่าด้วยหมึกสีแดงเข้ม และมันไม่ใช่ชื่อเด็ก... แต่มันคือชื่อของเอลฟ์!'
        },
        {
            id: 4, room: 'study', x: 450, y: 150,
            title: 'ภาพที่ 4: ตำนานเมืองที่เป็นจริง',
            desc: 'สมุดบันทึกเก่าและภาพถ่ายกระดูกสีขาว... "ตำนานปีศาจกินคนในชุดแดงไม่ใช่เรื่องตลก เขาแค่เปลี่ยนจากกินเด็ก... มาเป็นเอลฟ์ที่ไร้ทางหนี"'
        }
    ];

    let gifts = [];
    let npcs = [];
    let particles = [];
    const keys = {};

    function initParticles() {
        particles = [];
        for (let i = 0; i < 45; i++) {
            particles.push({
                x: Math.random() * 900,
                y: Math.random() * 550,
                r: Math.random() * 2.5 + 1,
                speed: Math.random() * 1.2 + 0.4,
                drift: Math.random() * 0.8 - 0.4
            });
        }
    }

    function updateHUD() {
        dayDisplay.textContent = `${state.day} / 4`;
        roomDisplay.textContent = rooms[state.room].name;
        giftDisplay.textContent = `${state.giftsPacked} / ${state.giftsTarget}`;
        photoDisplay.textContent = `${state.photosFound.length} / 4`;
    }

    function showDialogue(lines, onFinish = null) {
        state.dialogueQueue = lines.map(l => ({ ...l }));
        state.activeDialogue = { onFinish };
        advanceDialogue();
    }

    function advanceDialogue() {
        if (!state.activeDialogue) return;
        if (state.dialogueQueue.length === 0) {
            dialogueBox.classList.add('hidden');
            const cb = state.activeDialogue.onFinish;
            state.activeDialogue = null;
            if (cb) cb();
            return;
        }
        const line = state.dialogueQueue.shift();
        dialogueSpeaker.textContent = line.speaker;
        dialogueText.textContent = line.text;
        dialogueBox.classList.remove('hidden');
        sfxTalk();
    }

    function setupDay(day) {
        state.day = day;
        state.giftsPacked = 0;
        state.carryingGift = false;
        state.room = 'workshop';
        state.player.x = 450;
        state.player.y = 360;

        canvas.className = `day-${day}`;
        updateHUD();
        startBGM();

        const giftColors = ['#e74c3c', '#2ecc71', '#f1c40f', '#3498db', '#9b59b6'];
        gifts = [
            { id: 1, room: 'storage', x: 180, y: 200, color: giftColors[0], collected: false },
            { id: 2, room: 'storage', x: 320, y: 380, color: giftColors[1], collected: false },
            { id: 3, room: 'storage', x: 540, y: 160, color: giftColors[2], collected: false },
            { id: 4, room: 'storage', x: 640, y: 410, color: giftColors[3], collected: false },
            { id: 5, room: 'quarters', x: 200, y: 180, color: giftColors[4], collected: false },
            { id: 6, room: 'quarters', x: 360, y: 410, color: giftColors[0], collected: false },
            { id: 7, room: 'quarters', x: 620, y: 340, color: giftColors[1], collected: false },
            { id: 8, room: 'workshop', x: 720, y: 420, color: giftColors[2], collected: false }
        ];

        npcs = [];
        if (day <= 1) {
            npcs.push({
                name: 'Pip (เอลฟ์)', room: 'workshop', x: 260, y: 260, color: '#2ecc71', hat: '#e74c3c',
                lines: ['สวัสดี! วันนี้ซานต้าใจดีจังเลยนะ รีบแพ็คของขวัญ 8 กล่องให้เสร็จกันเถอะ!', 'เอาของขวัญไปส่งที่โต๊ะแพ็คกลางห้องนะ']
            });
        }
        if (day <= 2) {
            npcs.push({
                name: 'Berry (เอลฟ์)', room: 'storage', x: 430, y: 280, color: '#3498db', hat: '#f1c40f',
                lines: day === 1
                    ? ['ในคลังมีของขวัญเยอะเลยนะ ถ้าเจอรูปถ่ายเก่าๆ ก็ลองเก็บดูสิ!']
                    : ['เอ๊ะ... นายเห็น Pip บ้างไหม? ตั้งแต่เช้าฉันยังไม่เห็นเขาเลย...', 'แต่ช่างเถอะ ซานต้าบอกว่าเขาย้ายไปช่วยอีกฝั่งแล้ว... มั้งนะ']
            });
        }
        if (day <= 3) {
            npcs.push({
                name: 'Jingle (เอลฟ์)', room: 'quarters', x: 480, y: 260, color: '#9b59b6', hat: '#2ecc71',
                lines: day === 1
                    ? ['ห้องพักอบอุ่นจังเลย คริสต์มาสปีนี้ต้องสุดยอดแน่ๆ!']
                    : day === 2
                        ? ['สีในโรงงานมันดูซีดลงหรือเปล่านะ... หรือฉันแค่ตาฝาดไปเอง']
                        : ['Pip ก็หาย... Berry ก็หาย... ฉันกลัวแล้ว...', 'เมื่อคืนฉันได้ยินเสียงขูดประตูมาจากห้องทำงานของซานต้า... อย่าเข้าไปใกล้เด็ดขาด!']
            });
        }
        if (day === 4) {
            npcs.push({
                name: 'ซานต้า (?)', room: 'study', x: 450, y: 230, color: '#7f1d1d', hat: '#450a0a', isSanta: true,
                lines: [
                    'โฮ่... โฮ่... โฮ่... มาถึงจนได้สินะ เอลฟ์ตัวสุดท้ายของฉัน',
                    'Pip, Berry, Jingle... พวกเขาไม่ได้หายไปไหนหรอก แค่ถูกบรรจุลงในกระเพาะของฉันเรียบร้อยแล้ว',
                    'ตำนานเมืองเรื่องปีศาจกินคนในชุดสีแดงน่ะ... พวกเจ้าหัวเราะเยาะมันมานานเกินไปแล้ว!'
                ]
            });
        }

        const openers = {
            1: [{ speaker: 'ระบบ', text: 'วันที่ 1: บรรยากาศในโรงงานคริสต์มาสสดใสและอบอุ่น ช่วยซานต้าเก็บของขวัญ 8 กล่องมาแพ็คที่โต๊ะกลางห้องกันเถอะ!' }],
            2: [{ speaker: 'ความคิดของฉัน', text: 'เช้าวันที่ 2... ทำไม Pip ถึงไม่อยู่ที่โต๊ะทำงานนะ? แถมสีสันในโรงงานก็ดู... ซีดลงนิดหน่อย' }],
            3: [{ speaker: 'ความคิดของฉัน', text: 'เช้าวันที่ 3... Berry ก็หายไปแล้ว เหลือแค่ฉันกับ Jingle... และเพลงกล่องดนตรีมันเริ่มเพี้ยนแปลกๆ' }],
            4: [{ speaker: 'ความคิดของฉัน', text: 'วันสุดท้าย... Jingle หายไปแล้ว ทั้งโรงงานว่างเปล่า สีสันแทบไม่เหลือ... ประตูห้องทำงานซานต้า (ด้านบน) เปิดแง้มอยู่!' }]
        };
        showDialogue(openers[day]);
    }

    function triggerEnding() {
        state.running = false;
        sfxScary();
        endingTitle.textContent = 'ความจริงใต้ชุดสีแดง';
        endingText.textContent =
            `คุณได้พบกับความจริงอันน่าสยดสยอง...\n` +
            `ซานต้าที่คุณเคารพคือปีศาจกินคนในตำนานเมืองที่ใครๆ ก็คิดว่าเป็นเพียงเรื่องตลก\n\n` +
            `ภาพถ่ายที่เก็บได้: ${state.photosFound.length} / 4 ใบ\n` +
            `เสียงกล่องดนตรีหยุดลง... พร้อมกับรอยยิ้มกว้างของเขาที่ค่อยๆ คืบคลานเข้ามา`;
        endingScreen.classList.remove('hidden');
    }

    function endDay() {
        if (state.day >= 4) {
            showDialogue([
                { speaker: 'ความคิดของฉัน', text: 'แพ็คของขวัญครบ 8 กล่องแล้ว... แต่ทำไมฉันถึงรู้สึกว่าประตูห้องทำงานซานต้ากำลังเรียกฉันอยู่กันนะ? ลองเข้าไปดูเถอะ' }
            ]);
            return;
        }

        state.running = false;
        const messages = {
            1: 'ค่ำคืนแรกผ่านไปพร้อมความเหนื่อยล้า... แต่กลางดึกคุณได้ยินเสียงฝีเท้าหนักๆ ดังไปทางเตียงของ Pip',
            2: 'คืนที่ 2 ผ่านไป ความเงียบเข้าปกคลุมโรงงาน รุ่งเช้าไม่เห็นแม้แต่เงาของ Berry อีกต่อไป',
            3: 'คืนที่ 3 ผ่านไป สีสันของวันคริสต์มาสแทบไม่เหลืออยู่แล้ว... เหลือเพียงคุณคนเดียวในโรงงานแห่งนี้'
        };

        transitionTitle.textContent = `คืนที่ ${state.day} สิ้นสุดลง`;
        transitionText.textContent = messages[state.day];
        transitionScreen.classList.remove('hidden');

        if (state.transitionTimer) clearTimeout(state.transitionTimer);
        state.transitionTimer = setTimeout(() => {
            transitionScreen.classList.add('hidden');
            state.running = true;
            setupDay(state.day + 1);
        }, 3400);
    }

    function tryInteract() {
        const p = state.player;

        for (const ph of photoData) {
            if (ph.room === state.room && !state.photosFound.includes(ph.id)) {
                if (Math.hypot(p.x - ph.x, p.y - ph.y) < 42) {
                    state.photosFound.push(ph.id);
                    sfxPickup();
                    updateHUD();
                    showDialogue([{ speaker: 'พบภาพถ่าย!', text: `${ph.title}\n${ph.desc}` }]);
                    return;
                }
            }
        }

        if (!state.carryingGift) {
            for (const g of gifts) {
                if (g.room === state.room && !g.collected) {
                    if (Math.hypot(p.x - g.x, p.y - g.y) < 42) {
                        g.collected = true;
                        state.carryingGift = true;
                        sfxPickup();
                        updateHUD();
                        return;
                    }
                }
            }
        }

        if (state.room === 'workshop' && state.carryingGift) {
            const t = rooms.workshop.packTable;
            if (p.x > t.x - 30 && p.x < t.x + t.w + 30 && p.y > t.y - 30 && p.y < t.y + t.h + 30) {
                state.carryingGift = false;
                state.giftsPacked++;
                sfxPack();
                updateHUD();
                if (state.giftsPacked >= state.giftsTarget) endDay();
                return;
            }
        }

        for (const npc of npcs) {
            if (npc.room === state.room && Math.hypot(p.x - npc.x, p.y - npc.y) < 52) {
                if (npc.isSanta) {
                    sfxScary();
                    showDialogue(npc.lines.map(t => ({ speaker: npc.name, text: t })), triggerEnding);
                } else {
                    showDialogue(npc.lines.map(t => ({ speaker: npc.name, text: t })));
                }
                return;
            }
        }
    }

    function update() {
        if (!state.running || state.activeDialogue) return;

        const p = state.player;
        let dx = 0, dy = 0;
        if (keys['KeyW'] || keys['ArrowUp']) dy -= 1;
        if (keys['KeyS'] || keys['ArrowDown']) dy += 1;
        if (keys['KeyA'] || keys['ArrowLeft']) dx -= 1;
        if (keys['KeyD'] || keys['ArrowRight']) dx += 1;

        if (dx !== 0 || dy !== 0) {
            const len = Math.hypot(dx, dy);
            p.x += (dx / len) * p.speed;
            p.y += (dy / len) * p.speed;
            p.walkTick += 0.2;
        }

        p.x = Math.max(36, Math.min(864, p.x));
        p.y = Math.max(46, Math.min(504, p.y));

        const r = rooms[state.room];
        for (const d of r.doors) {
            if (p.x > d.x - 10 && p.x < d.x + d.w + 10 && p.y > d.y - 10 && p.y < d.y + d.h + 10) {
                if (d.to === 'study' && state.day < 4) {
                    showDialogue([{ speaker: 'ประตูห้องซานต้า', text: 'ประตูล็อกแน่นสนิท... มีเสียงกระซิบแปลกๆ ดังลอดออกมาจากข้างใน' }]);
                    p.y = d.y + d.h + 25;
                    return;
                }
                state.room = d.to;
                p.x = d.tx;
                p.y = d.ty;
                updateHUD();
                if (state.room === 'study') sfxScary();
                break;
            }
        }

        for (const pt of particles) {
            pt.y += pt.speed;
            pt.x += pt.drift;
            if (pt.y > 550) { pt.y = -5; pt.x = Math.random() * 900; }
        }
    }

    function drawCharacter(x, y, bodyColor, hatColor, r) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(x, y + r * 0.9, r * 0.8, r * 0.35, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = hatColor;
        ctx.beginPath();
        ctx.moveTo(x - r, y - r * 0.3);
        ctx.lineTo(x + r, y - r * 0.3);
        ctx.lineTo(x, y - r * 1.9);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y - r * 1.9, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    function draw() {
        const r = rooms[state.room];
        ctx.fillStyle = r.floor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.strokeStyle = 'rgba(0,0,0,0.18)';
        ctx.lineWidth = 2;
        for (let y = 40; y < 550; y += 36) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(900, y);
            ctx.stroke();
        }

        ctx.strokeStyle = r.wall;
        ctx.lineWidth = 28;
        ctx.strokeRect(14, 14, 872, 522);

        for (const d of r.doors) {
            ctx.fillStyle = (d.to === 'study' && state.day < 4) ? '#3a2d2d' : '#1b1414';
            ctx.fillRect(d.x, d.y, d.w, d.h);
            ctx.strokeStyle = r.accent;
            ctx.lineWidth = 2;
            ctx.strokeRect(d.x, d.y, d.w, d.h);

            ctx.fillStyle = '#fff';
            ctx.font = '12px Chakra Petch';
            ctx.textAlign = 'center';
            const lx = d.x === 0 ? 75 : d.x > 800 ? 810 : d.x + d.w / 2;
            const ly = d.y === 0 ? 52 : d.y > 480 ? 505 : d.y + d.h / 2;
            ctx.fillText(d.label, lx, ly);
        }

        if (state.room === 'workshop') {
            const t = r.packTable;
            ctx.fillStyle = '#6d4c41';
            ctx.fillRect(t.x, t.y, t.w, t.h);
            ctx.strokeStyle = '#f1c40f';
            ctx.lineWidth = 3;
            ctx.strokeRect(t.x, t.y, t.w, t.h);
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 13px Chakra Petch';
            ctx.textAlign = 'center';
            ctx.fillText(state.carryingGift ? 'กด E แพ็คของ!' : 'โต๊ะแพ็คของขวัญ', t.x + t.w / 2, t.y + t.h / 2 + 4);
        }

        for (const ph of photoData) {
            if (ph.room === state.room && !state.photosFound.includes(ph.id)) {
                ctx.save();
                ctx.translate(ph.x, ph.y);
                ctx.rotate(Math.sin(Date.now() * 0.002 + ph.id) * 0.15);
                ctx.fillStyle = '#f5f0e1';
                ctx.fillRect(-10, -12, 20, 24);
                ctx.fillStyle = '#8b0000';
                ctx.fillRect(-7, -9, 14, 14);
                ctx.restore();
                ctx.fillStyle = '#f1c40f';
                ctx.font = '11px Chakra Petch';
                ctx.textAlign = 'center';
                ctx.fillText('📷 [E]', ph.x, ph.y - 18);
            }
        }

        for (const g of gifts) {
            if (g.room === state.room && !g.collected) {
                ctx.fillStyle = g.color;
                ctx.fillRect(g.x - 13, g.y - 13, 26, 26);
                ctx.fillStyle = '#f1c40f';
                ctx.fillRect(g.x - 3, g.y - 13, 6, 26);
                ctx.fillRect(g.x - 13, g.y - 3, 26, 6);
            }
        }

        for (const npc of npcs) {
            if (npc.room === state.room) {
                drawCharacter(npc.x, npc.y, npc.color, npc.hat, npc.isSanta ? 26 : 16);
                ctx.fillStyle = '#fff';
                ctx.font = '12px Chakra Petch';
                ctx.textAlign = 'center';
                ctx.fillText(npc.name, npc.x, npc.y - (npc.isSanta ? 44 : 30));
            }
        }

        const bob = Math.sin(state.player.walkTick) * 3;
        drawCharacter(state.player.x, state.player.y + bob, '#2ecc71', '#e74c3c', 16);
        if (state.carryingGift) {
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(state.player.x - 10, state.player.y - 36 + bob, 20, 20);
            ctx.fillStyle = '#f1c40f';
            ctx.fillRect(state.player.x - 2, state.player.y - 36 + bob, 4, 20);
        }

        ctx.fillStyle = state.day >= 3 ? 'rgba(200,200,200,0.35)' : 'rgba(255,255,255,0.45)';
        for (const pt of particles) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
            ctx.fill();
        }

        const darkAlpha = [0, 0.25, 0.45, 0.65, 0.82][state.day] ?? 0.25;
        const grad = ctx.createRadialGradient(450, 275, 160, 450, 275, 520);
        grad.addColorStop(0, 'rgba(0,0,0,0)');
        grad.addColorStop(1, `rgba(10, 5, 8, ${darkAlpha})`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 900, 550);
    }

    function gameLoop() {
        update();
        draw();
        requestAnimationFrame(gameLoop);
    }

    window.addEventListener('keydown', e => {
        keys[e.code] = true;
        if ((e.code === 'KeyE' || e.code === 'Space') && state.running) {
            e.preventDefault();
            if (state.activeDialogue) advanceDialogue();
            else tryInteract();
        }
    });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    dialogueBox.addEventListener('click', () => {
        if (state.activeDialogue) advanceDialogue();
    });

    document.getElementById('start-btn').addEventListener('click', () => {
        titleScreen.classList.add('hidden');
        endingScreen.classList.add('hidden');
        albumModal.classList.add('hidden');
        hud.classList.remove('hidden');
        controlsHint.classList.remove('hidden');
        state.photosFound = [];
        state.running = true;
        initParticles();
        initAudio();
        setupDay(1);
    });

    document.getElementById('restart-btn').addEventListener('click', () => {
        endingScreen.classList.add('hidden');
        state.photosFound = [];
        state.running = true;
        initParticles();
        initAudio();
        setupDay(1);
    });

    document.getElementById('mute-btn').addEventListener('click', (e) => {
        isMuted = !isMuted;
        e.target.textContent = isMuted ? '🔇 ปิดเสียง' : '🔊 เสียง';
        if (!isMuted) initAudio();
    });

    document.getElementById('album-btn').addEventListener('click', () => {
        photoGrid.innerHTML = '';
        photoData.forEach(ph => {
            const found = state.photosFound.includes(ph.id);
            const card = document.createElement('div');
            card.className = `photo-card ${found ? '' : 'locked'}`;
            card.innerHTML = found
                ? `<h4>${ph.title}</h4><p>${ph.desc}</p>`
                : `<span>🔒 ยังไม่พบภาพนี้</span>`;
            photoGrid.appendChild(card);
        });
        albumModal.classList.remove('hidden');
    });

    document.getElementById('close-album').addEventListener('click', () => {
        albumModal.classList.add('hidden');
    });

    initParticles();
    gameLoop();
});
