// Wolfborn tanıtım sayfası: canlı sahneler, açılıştaki küçük savaş, ordu, saha rehberi ve şenlik yılı.
// Kitaplık yok, dışarıya istek yok, tarayıcıya hiçbir şey kaydedilmez. Sayfa bu betik olmadan da okunur.
(() => {
	"use strict";
	const D = JSON.parse(document.getElementById("data").textContent);
	const W = D.words;
	const $ = (id) => document.getElementById(id);
	const root = document.documentElement;
	const calm = matchMedia("(prefers-reduced-motion: reduce)");
	const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
	const FRAME = 256;
	const SKY = { otuken: "#deedf2", bozkir: "#d05536", altay: "#a6c8dc", yeralti: "#100717", col: "#f3e0c1", lale_cayiri: "#97cfee", sazli_gol: "#f1c0c4", guz_korulugu: "#cad6d7", yikik_kale: "#6b658c" };
	let paused = false, scenes = [], raf = 0, last = 0, clock = 0, tick = 0, lag = 16, pace = 12, falls = 0, retry = 0;
	// Sistemde "animasyonları azalt" açıksa büyük hareket (sahnenin kayması, süzülenler, sarsıntı, sıçrayan altın) olmaz;
	// figürler ve sahneler yerlerinde canlı kalır (Windows'ta bu ayar sık kapatılır: donuk sayfa bozuk görünüyordu). Hepsini üst çubuktaki düğme durdurur.
	const still = () => paused || calm.matches;

	// Resimler istendikçe iner ve bir kez açılır.
	const images = new Map();
	function image(path) {
		let item = images.get(path);
		if (!item) {
			item = { el: new Image(), ready: false, failed: false };
			item.el.onload = () => { item.ready = true; wake(); };
			item.el.onerror = () => { item.failed = true; wake(); };
			item.el.src = D.up + "media/" + path;
			images.set(path, item);
		}
		return item;
	}
	const strip = (id) => image(`scenes/${id}.webp`);
	const figure = (id) => image(`figures/${id}.webp`);

	// Havada süzülenler: oyundaki düşen nesnelerin ve havaların sade hâli (renk, en, boy, adet, saniyede yatay ve dikey yol).
	const DRIFT = {
		otuken: [["#e0a63a", 3, 2, 14, -10, 14], ["#fff3c4", 1, 1, 8, 2, -5]],
		bozkir: [["#f0c057", 2, 1, 16, 26, 5]],
		altay: [["#ffffff", 1, 1, 34, -30, 16], ["#eef6fb", 2, 2, 16, -22, 20]],
		yeralti: [["#c8703c", 1, 1, 14, 3, -9], ["#7c4a8c", 1, 1, 14, -2, -5]],
		col: [["#d9a765", 2, 1, 22, 44, 3]],
		lale_cayiri: [["#d8403c", 3, 2, 7, -8, 10], ["#f0c840", 2, 2, 7, -6, 9]],
		sazli_gol: [["#fff3c4", 1, 1, 14, 5, -4]],
		guz_korulugu: [["#c4552a", 3, 2, 12, -12, 14], ["#e0a63a", 2, 2, 12, -9, 12]],
		yikik_kale: [["#e8c376", 1, 1, 12, 3, -4]],
		kar_tipisi: [["#ffffff", 1, 1, 60, -64, 26], ["#eef6fb", 2, 2, 44, -52, 32]],
		bahar_esintisi: [["#ffffff", 2, 1, 20, 18, 5], ["#8fc26a", 2, 2, 12, 20, 8]],
		senlik_yagmuru: [["#c8382c", 2, 3, 16, -3, 22], ["#f0c840", 2, 3, 16, -4, 24], ["#5aa0d8", 2, 3, 16, -2, 20]],
	};
	const noise = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

	class Scene {
		constructor(el) {
			this.el = el;
			this.id = el.dataset.scene;
			this.weather = "";
			this.seen = false;
			this.dirty = true;
			this.canvas = document.createElement("canvas");
			this.canvas.setAttribute("aria-hidden", "true");
			this.ctx = this.canvas.getContext("2d");
			el.prepend(this.canvas);
			new ResizeObserver(() => this.size()).observe(el);
			this.size();
		}
		size() {
			this.dpr = Math.min(window.devicePixelRatio || 1, 3);
			this.w = this.el.clientWidth;
			this.h = this.el.clientHeight;
			this.rest = parseFloat(getComputedStyle(this.el).getPropertyValue("--rest"));
			this.s = Math.max(1, Math.round((parseFloat(getComputedStyle(this.el).getPropertyValue("--s")) || 2) * this.dpr));
			this.canvas.width = Math.round(this.w * this.dpr);
			this.canvas.height = Math.round(this.h * this.dpr);
			this.dirty = true;
			wake();
		}
		// Bölgeyi yan yana, biri aynalı döşer: aynasız resim sayfanın ortasında durur (durağan zeminle aynı yer).
		// rest: yolun sahnenin altından yüksekliği (sanat pikseli); yazılmazsa resmin kendi yeri.
		region(id, shift, t, rest = this.rest) {
			const { ctx, canvas, s } = this;
			const item = strip(id);
			// Şerit inene dek kendi durağan zemini görünür; zemini başka bölgeninkiyse gök rengi.
			const cut = item.ready ? item.el.naturalHeight : 0, tile = FRAME * s, drop = Math.max(0, cut - D.grounds[id] - rest) || 0, top = canvas.height - (cut - drop) * s;
			if (item.ready || id !== this.el.dataset.scene) {
				ctx.fillStyle = SKY[id];
				ctx.fillRect(Math.round(shift), 0, canvas.width, Math.max(0, top)); // yalnız resmin üstü: yarı saydam çizilen sahnede iki kat boya olmaz
			}
			if (!item.ready) return item.failed;
			const frame = paused ? 0 : Math.floor(t / 160) % 8;
			const first = Math.round((canvas.width - tile) / 2 + shift);
			ctx.save();
			ctx.beginPath();
			ctx.rect(Math.round(shift), 0, canvas.width, canvas.height);
			ctx.clip();
			for (let k = -Math.ceil(canvas.width / 2 / tile); first + k * tile < canvas.width + shift; k++) {
				const x = first + k * tile;
				if (x + tile < Math.max(0, shift) || x > canvas.width) continue;
				if (k % 2 === 0) ctx.drawImage(item.el, frame * FRAME, 0, FRAME, cut, x, top, tile, cut * s);
				else {
					ctx.save();
					ctx.translate(x + tile, top);
					ctx.scale(-1, 1);
					ctx.drawImage(item.el, frame * FRAME, 0, FRAME, cut, 0, 0, tile, cut * s);
					ctx.restore();
				}
			}
			ctx.restore();
			return true;
		}
		drift(id, t) {
			const { ctx, canvas, s } = this;
			const wide = canvas.width / s, tall = canvas.height / s, amount = Math.min(1.6, Math.max(0.6, wide / 420));
			let seed = 1;
			for (const [colour, w, h, count, vx, vy] of DRIFT[id] || []) {
				ctx.fillStyle = colour;
				for (let i = 0; i < count * amount; i++, seed += 3) {
					const sway = Math.sin(t / 900 + seed) * 5;
					const x = ((((noise(seed) * wide + (vx * t) / 1000 + sway) % wide) + wide) % wide) | 0;
					const y = ((((noise(seed + 1) * tall + (vy * (0.7 + noise(seed + 2) * 0.6) * t) / 1000) % tall) + tall) % tall) | 0;
					ctx.fillRect(x * s, y * s, w * s, h * s);
				}
			}
		}
		draw(t) {
			this.ctx.imageSmoothingEnabled = false;
			this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
			this.dirty = false;
			if (this.paint) this.paint(t);
			else {
				if (!this.region(this.id, 0, t)) this.dirty = true;
				if (!calm.matches) this.drift(this.weather || this.id, paused ? 4000 : t);
			}
		}
		show(id, weather = "") {
			this.id = id;
			this.weather = weather;
			this.el.dataset.scene = id;
			this.el.style.setProperty("--still", `url(${D.up}media/scenes/${id}_still.webp)`);
			this.dirty = true;
			wake();
		}
	}

	// Sahnenin ve figürlerin ölçeği (figür sahnenin üçte ikisi: oyundaki oran) ekranın tam piksellerine oturtulur.
	function fit() {
		const dpr = window.devicePixelRatio || 1;
		root.style.removeProperty("--k");
		root.style.removeProperty("--s");
		const s = parseFloat(getComputedStyle(root).getPropertyValue("--s")) || 2;
		root.style.setProperty("--k", String(Math.ceil((Math.round(s * dpr) * 2) / 3 - 0.2) / dpr));
		root.style.setProperty("--s", String(Math.max(1, Math.round(s * dpr)) / dpr));
		scenes.forEach((x) => x.size());
	}
	fit();
	addEventListener("resize", fit);

	scenes = [...document.querySelectorAll(".scene")].map((el) => new Scene(el));
	const hero = scenes[0];

	// Yalnız görünen sahne çizilir; hareket durunca saat de durur.
	function wake() { if (!raf) raf = requestAnimationFrame(loop); }
	function loop(now) {
		raf = 0;
		// Çizim ekranın kendi hızına uyar: sahne kayarken her karede, başka zaman saniyede 50–80 kez; yetişemeyen bilgisayarda 30'a iner.
		// Sayfa yüklenirken takılan güçlü bilgisayar 30'da kalmasın diye akıcılık dönünce yeniden dener (her düşüşte iki kat bekleyerek).
		if (now - tick < 200) lag += (now - tick - lag) * 0.04;
		tick = now;
		if (pace < 30 && lag > 24) { pace = 30; retry = now + 2000 * 2 ** falls++; }
		else if (pace === 30 && lag < 22 && now > retry) pace = 12;
		if (now - last >= (pace < 30 && hero.seen && fight.state !== "fight" ? 0 : pace)) {
			const dt = Math.min(100, now - last);
			last = now;
			if (!paused) clock += dt;
			if (hero.seen) advance();
			for (const scene of scenes) if (scene.seen && (scene.dirty || !paused)) scene.draw(clock);
		}
		if (scenes.some((x) => x.seen && (x.dirty || !paused))) wake();
	}
	const near = new IntersectionObserver((entries) => {
		for (const e of entries) if (e.isIntersecting) { e.target.classList.add("near"); near.unobserve(e.target); }
	}, { rootMargin: "700px 0px" });
	document.querySelectorAll(".stage, .end").forEach((el) => near.observe(el));
	const view = new IntersectionObserver((entries) => {
		for (const e of entries) {
			const scene = scenes.find((x) => x.el === e.target);
			scene.seen = e.isIntersecting;
			scene.el.classList.toggle("seen", scene.seen); // görünmeyen sahnenin figürleri durur
			if (scene.seen) { strip(scene.id); wake(); }
		}
	}, { rootMargin: "80px 0px" });
	scenes.forEach((x) => view.observe(x.el));

	// ---- Küçük savaş -------------------------------------------------------------------------------------------
	const BOSSES = D.regions.map((r) => ({ region: r.id, ...r.foes[r.foes.length - 1] }));
	const JOIN = ["boru", "okcu", "kam", "tulpar", "kartal", "bahadir", "ozan", "demirci", "cavus"];
	const START = 5;
	const nameOf = new Map(D.companions.map((c) => [c.id, c]));
	const fight = { boss: 0, hp: 1, max: 1, power: 1, army: START, gold: 0, state: "fight", since: 0, timers: [], hits: [], coins: [], swing: -9999, shake: 0, joined: "" };
	const RATE = 14; // ordunun saniyedeki hasarı (yoldaş beşken)
	const rate = () => (RATE * fight.power * fight.army) / START;
	const goldRate = () => rate() * 0.6;
	const amount = (n) => {
		if (n < 10000) return Math.floor(n).toLocaleString(D.lang);
		const units = D.lang === "tr" ? [" bin", " Mn", " Mr"] : ["K", "M", "B"];
		let i = -1;
		while (n >= 1000 && i < 2) { n /= 1000; i++; }
		return n.toLocaleString(D.lang, { maximumSignificantDigits: 3 }) + units[i];
	};
	const notice = $("notice");
	let noticeEnd = 0, fightClock = 0;
	function say(text, seconds = 4) { notice.textContent = text; noticeEnd = performance.now() + seconds * 1000; }
	function hud() {
		$("gold").textContent = amount(fight.gold);
		$("rate").textContent = "+" + amount(goldRate()) + W.per_second;
	}
	function meet(index) {
		fight.boss = index;
		fight.max = 520 * (1 + index * 0.35) * fight.power;
		fight.hp = fight.max;
		fight.state = "fight";
		const boss = BOSSES[index];
		$("foe-name").textContent = boss.name;
		$("strike").setAttribute("aria-label", fill(W.strike, { name: boss.name }));
		figure(BOSSES[(index + 1) % BOSSES.length].id);
		strip(BOSSES[(index + 1) % BOSSES.length].region);
		bar();
		document.querySelector(".foe").hidden = $("strike").hidden = false;
		layout();
	}
	const bar = () => { $("foe-bar").style.width = Math.max(0, (fight.hp / fight.max) * 100) + "%"; };
	function damage(value, big) {
		if (fight.state !== "fight") return;
		fight.hp -= value;
		fight.gold += value * 0.6;
		if (hero.seen) fight.hits.push({ text: amount(value) + (big ? "!" : ""), big, at: fightClock, dx: (noise(fightClock + value) - 0.5) * 60 });
		if (fight.hits.length > 14) fight.hits.shift();
		bar();
		hud();
		hero.dirty = true;
		if (fight.hp <= 0) fall();
	}
	function strike() {
		if (paused) return;
		fight.swing = fightClock;
		fight.shake = fightClock;
		if (fight.state === "fight") {
			const big = noise(fightClock * 1.7) > 0.8;
			damage(24 * fight.power * (big ? 2 : 1), big);
			if (notice.dataset.hint) { delete notice.dataset.hint; notice.textContent = ""; }
		}
		wake();
	}
	function fall() {
		fight.state = "fall";
		fight.since = fightClock;
		fight.gold += fight.max * 0.4;
		if (!calm.matches) for (let i = 0; i < 12; i++) fight.coins.push({ at: fightClock, vx: (noise(i + fightClock) - 0.5) * 190, vy: -120 - noise(i * 3 + fightClock) * 130 });
		say(fill(W.beaten, { name: BOSSES[fight.boss].name }), 3);
		hud();
	}
	function march() {
		fight.state = "march";
		fight.since = fightClock;
		fight.joined = "";
		if (fight.boss === BOSSES.length - 1) {
			fight.power *= 2;
			say(fill(W.reborn, { n: fight.power }), 5);
		} else if (fight.army < JOIN.length) {
			const id = fight.joined = JOIN[fight.army++];
			figure(id);
			say(fill(W.joined, { name: nameOf.get(id).name }), 4);
		}
		hud();
	}
	// Savaş sayfanın her yerinde sürer: altın üst çubukta birikir (oyunun türü bu: idle).
	function step(dt) {
		fightClock += dt;
		if (fight.state === "fight") {
			for (let i = 0; i < fight.army; i++) {
				const every = 1500 + i * 230;
				if (fight.timers[i] === undefined) fight.timers[i] = { left: 500 + i * 310, at: -9999, landed: true };
				const timer = fight.timers[i];
				timer.left -= dt;
				if (timer.left <= 0) { timer.left += every; timer.at = fightClock; timer.landed = false; }
				if (!timer.landed && fightClock - timer.at > 340) { timer.landed = true; damage((RATE * fight.power / START) * (every / 1000), false); }
				if (fight.state !== "fight") break;
			}
		} else if (fight.state === "fall" && fightClock - fight.since > 900) march();
		else if (fight.state === "march" && fightClock - fight.since > (calm.matches ? 950 : 1700)) meet((fight.boss + 1) % BOSSES.length);
		if (noticeEnd && performance.now() > noticeEnd) { notice.textContent = notice.dataset.hint ? W.hint : ""; noticeEnd = 0; }
	}
	let before = performance.now(), hiddenAt = 0;
	// Savaşın saati görünürken çizimle birlikte ilerler (zamanlayıcı Windows'ta 47–62 ms'de bir koşar: hareket takılıyordu), görünmezken zamanlayıcıyla.
	function advance() {
		const now = performance.now(), dt = Math.min(250, now - before);
		before = now;
		if (!paused && !document.hidden) step(dt);
	}
	setInterval(() => { advance(); if (hero.seen && !paused) wake(); }, 50);
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) { hiddenAt = Date.now(); return; }
		const seconds = Math.min(8 * 3600, (Date.now() - hiddenAt) / 1000);
		if (hiddenAt && seconds > 15 && !paused) {
			const earned = goldRate() * seconds;
			fight.gold += earned;
			hud();
			say(fill(W.away, { n: amount(earned) }), 7);
		}
		before = performance.now();
		wake();
	});

	// Oyundaki diziliş: Alp önde, yoldaşlar arkasında; geniş ekranda aralıklar açılır.
	function places() {
		const css = hero.s / hero.dpr, wide = hero.w >= 900;
		const k = parseFloat(getComputedStyle(root).getPropertyValue("--k")) || 1.5;
		const spread = Math.min(wide ? 1.75 : 1.02, hero.w / 380) * (wide ? k / 2 + 0.35 : 1);
		return { css, k, spread, alp: wide ? hero.w / 2 - 70 * css * 0.75 : hero.w * 0.44, foe: wide ? hero.w / 2 + 88 * css : hero.w * 0.77, floor: hero.h - 28 * css };
	}
	function layout() {
		const p = places(), box = 84 * p.css;
		const foe = document.querySelector(".foe"), key = $("strike");
		foe.style.bottom = 28 * p.css + 92 * p.css + "px";
		foe.style.width = Math.min(260, Math.max(150, 84 * p.css)) + "px";
		foe.style.left = Math.min(p.foe, hero.w - 10 - Math.max(foe.offsetWidth, $("foe-name").offsetWidth) / 2) + "px"; // uzun ad ekrandan taşmaz
		key.style.left = p.foe + "px";
		key.style.bottom = 24 * p.css + "px";
		key.style.width = key.style.height = box + "px";
		hero.dirty = true;
		wake();
	}
	function sprite(ctx, id, frame, x, y, scale, alpha = 1) {
		const item = figure(id);
		if (!item.ready) return;
		const side = item.el.naturalHeight, size = side * scale;
		ctx.globalAlpha = alpha;
		ctx.drawImage(item.el, frame * side, 0, side, side, Math.round(x - size / 2), Math.round(y - size), size, size);
		ctx.globalAlpha = 1;
	}
	function outlined(ctx, text, x, y, px, colour) {
		ctx.font = `${px}px "Jersey 10", sans-serif`;
		ctx.textAlign = "center";
		ctx.lineJoin = "round";
		ctx.lineWidth = Math.max(2, px / 5);
		ctx.strokeStyle = "#120d09";
		ctx.strokeText(text, x, y);
		ctx.fillStyle = colour;
		ctx.fillText(text, x, y);
	}
	hero.paint = (t) => {
		const { ctx, canvas, dpr, s } = hero;
		const p = places(), boss = BOSSES[fight.boss], next = BOSSES[(fight.boss + 1) % BOSSES.length];
		const passed = fightClock - fight.since;
		const go = fight.state === "march" && !calm.matches ? Math.min(1, passed / 1600) : 0;
		const ease = go < 0.5 ? 2 * go * go : 1 - (-2 * go + 2) ** 2 / 2;
		const shift = -Math.round(ease * canvas.width);
		// Azaltılmış harekette sahne kaymaz: sıradaki bölge, boss ve katılan yoldaş yerinde belirir.
		const melt = fight.state === "march" && calm.matches ? Math.min(1, passed / 900) : 0;
		const scene = (id, x) => { if (!hero.region(id, x, t, 28)) hero.dirty = true; };
		scene(boss.region, shift);
		if (go > 0) scene(next.region, shift + canvas.width);
		if (melt > 0) {
			ctx.globalAlpha = melt;
			scene(next.region, 0);
			ctx.globalAlpha = 1;
		}
		const floor = Math.round(p.floor * dpr), k = p.k * dpr, idle = paused ? 0 : t;
		// Boss: yenilince kararıp söner.
		const foeX = p.foe * dpr + shift;
		const bossFrame = paused ? 0 : Math.floor(t / 190) % 8;
		const nudge = !calm.matches && fightClock - fight.shake < 90 ? s * 2 : 0;
		if (fight.state === "fight") sprite(ctx, boss.id, bossFrame, foeX + nudge, floor, s);
		else if (fight.state === "fall") sprite(ctx, boss.id, bossFrame, foeX, floor, s, Math.max(0, 1 - Math.floor(passed / 150) / 6));
		if (go > 0) sprite(ctx, next.id, bossFrame, p.foe * dpr + shift + canvas.width, floor, s);
		if (melt > 0) sprite(ctx, next.id, bossFrame, foeX, floor, s, melt);
		// Ordu: arkadakiler önce.
		const army = JOIN.slice(0, fight.army).map((id, i) => ({ ...nameOf.get(id), i })).sort((a, b) => a.slot[1] - b.slot[1]);
		const walk = go > 0 && go < 1 ? Math.abs(Math.sin(passed / 90)) * k * 2 : 0;
		for (const c of army) {
			const timer = fight.timers[c.i], since = timer ? fightClock - timer.at : 9999;
			const frame = !paused && since < 640 ? 8 + Math.min(7, Math.floor(since / 80)) : Math.floor(idle / 200 + c.i * 1.7) % 8;
			const joins = fight.state === "march" && c.id === fight.joined, enter = joins && !calm.matches ? (1 - Math.min(1, passed / 1400)) * -160 * k : 0;
			const x = Math.max(c.w * 0.42 * k + 4 * dpr, (p.alp + c.slot[0] * p.spread) * dpr) + enter; // dar ekranda sol kenardan taşmaz
			const y = floor + c.slot[1] * (c.fly ? 0.86 : 0.62) * (p.k / 1.334) * dpr;
			sprite(ctx, c.id, frame, x, y - (c.i % 2 ? walk : walk * 0.4), k, joins && calm.matches ? melt : 1);
		}
		const swing = fightClock - fight.swing;
		const alpFrame = swing < 350 ? 8 + Math.min(6, Math.floor(swing / 50)) : Math.floor(idle / 225) % 8;
		sprite(ctx, "alp", alpFrame, p.alp * dpr + (swing < 200 && !calm.matches ? 6 * k : 0), floor - walk * 0.7, k);
		// Altınlar ve hasar yazıları.
		const coin = image("gold.webp"), side = 24 * Math.max(1, Math.round(dpr));
		fight.coins = fight.coins.filter((c) => fightClock - c.at < 1100);
		for (const c of fight.coins) {
			const a = (fightClock - c.at) / 1000, y = Math.min(0, -40 + c.vy * a + 260 * a * a);
			if (coin.ready) ctx.drawImage(coin.el, Math.round(foeX + c.vx * a * p.css * 0.5 * dpr - side / 2), Math.round(floor + y * p.css * dpr * 0.6 - side), side, side);
		}
		fight.hits = fight.hits.filter((h) => fightClock - h.at < 800);
		for (const h of fight.hits) {
			const a = (fightClock - h.at) / 800;
			ctx.globalAlpha = a > 0.7 ? 0.5 : 1;
			outlined(ctx, h.text, foeX + h.dx * dpr, floor - (46 + (calm.matches ? 17 : a * 34)) * s, (h.big ? 38 : 28.5) * dpr, h.big ? "#e8c376" : "#f2ece3");
			ctx.globalAlpha = 1;
		}
		if (!calm.matches && go === 0) hero.drift(boss.region, paused ? 4000 : t);
		document.querySelector(".foe").hidden = fight.state !== "fight"; // vuruş düğmesi kalır: gizlenirse klavyenin odağı kaybolur
	};
	hero.el.classList.add("live");
	hero.el.addEventListener("click", (e) => { if (!e.target.closest("a")) strike(); });
	new ResizeObserver(layout).observe(hero.el);
	document.fonts?.ready.then(layout);
	figure("alp");
	JOIN.slice(0, START).forEach(figure);
	meet(0);
	hud();
	document.querySelector(".purse").hidden = false;
	notice.dataset.hint = "1";
	notice.textContent = W.hint;
	// Ekran okuyucu savaşın haberlerini yalnız vuruş düğmesindeyken okur: savaş sayfanın her yerinde sürer.
	$("strike").addEventListener("focus", () => notice.setAttribute("aria-live", "polite"));
	$("strike").addEventListener("blur", () => notice.setAttribute("aria-live", "off"));

	const motion = $("motion");
	motion.hidden = false;
	calm.addEventListener("change", () => { scenes.forEach((x) => (x.dirty = true)); wake(); });
	motion.addEventListener("click", () => {
		paused = !paused;
		root.classList.toggle("still", paused);
		motion.setAttribute("aria-label", paused ? W.play : W.pause);
		motion.title = paused ? W.play : W.pause;
		scenes.forEach((x) => (x.dirty = true));
		wake();
	});

	// Dil menüsü dışarı dokununca ve Esc ile kapanır.
	const lang = document.querySelector(".lang");
	document.addEventListener("click", (e) => { if (!lang.contains(e.target)) lang.open = false; });
	document.addEventListener("keydown", (e) => { if (e.key === "Escape" && lang.open) { lang.open = false; lang.firstElementChild.focus(); } });

	// ---- Oyundan ekranlar ----------------------------------------------------------------------------------------
	const row = document.querySelector(".screens"), arrows = document.querySelector(".arrows");
	const [back, forward] = arrows.children;
	// Sıranın ucundaki ok sönüktür; bütün ekranlar sığıyorsa oklar görünmez.
	function reach() {
		const room = row.scrollWidth - row.clientWidth;
		arrows.hidden = room < 2;
		row.tabIndex = room < 2 ? -1 : 0;
		back.setAttribute("aria-disabled", String(row.scrollLeft < 2));
		forward.setAttribute("aria-disabled", String(row.scrollLeft > room - 2));
	}
	arrows.addEventListener("click", (e) => {
		const key = e.target.closest("[data-move]");
		if (key) row.scrollBy({ left: Number(key.dataset.move) * (row.children[1].offsetLeft - row.children[0].offsetLeft) * 2, behavior: still() ? "auto" : "smooth" });
	});
	row.addEventListener("scroll", reach, { passive: true });
	new ResizeObserver(reach).observe(row);
	reach();

	// ---- Ordu ----------------------------------------------------------------------------------------------------
	const march1 = document.querySelector(".march");
	march1.scrollLeft = march1.scrollWidth;
	march1.addEventListener("click", (e) => {
		const key = e.target.closest("button");
		if (!key) return;
		const who = nameOf.get(key.dataset.id);
		march1.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b === key)));
		$("who").textContent = who.name;
		$("who-text").textContent = who.text;
		replay(key);
		document.querySelector("#army .plate").scrollIntoView({ block: "nearest", behavior: still() ? "auto" : "smooth" }); // yazı ekranın altında kalmasın
	});
	function replay(el) {
		el.classList.remove("hit");
		void el.offsetWidth;
		el.classList.add("hit");
		setTimeout(() => el.classList.remove("hit"), 640);
	}

	// ---- Saha rehberi --------------------------------------------------------------------------------------------
	const guide = scenes.find((x) => x.el.id === "guide-scene");
	const tabs = document.querySelectorAll("[data-region]");
	const faces = $("faces"), creature = $("creature"), music = $("music");
	let region = D.regions.find((r) => r.id === guide.id);
	function pick(foe) {
		$("foe-title").textContent = foe.name;
		$("foe-text").textContent = foe.text;
		creature.style.setProperty("--w", foe.boss ? 120 : 96);
		creature.style.setProperty("--img", `url(${D.up}media/figures/${foe.id}.webp)`);
		faces.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.foe === foe.id)));
	}
	function visit(id) {
		region = D.regions.find((r) => r.id === id);
		tabs.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.region === id)));
		faces.replaceChildren(...region.foes.map((foe) => {
			const key = document.createElement("button"), face = new Image();
			key.type = "button";
			key.dataset.foe = foe.id;
			key.title = foe.name;
			face.src = `${D.up}media/portraits/${foe.id}.webp`;
			face.alt = foe.name;
			key.append(face);
			return key;
		}));
		guide.show(id);
		pick(region.foes[region.foes.length - 1]);
		if (playing) play();
	}
	tabs.forEach((b) => b.addEventListener("click", () => visit(b.dataset.region)));
	faces.addEventListener("click", (e) => {
		const key = e.target.closest("button");
		if (key) pick(region.foes.find((f) => f.id === key.dataset.foe));
	});
	// Bölgenin müziği yalnız istenince iner ve çalar.
	let sound = null, playing = false;
	function play() {
		sound?.pause();
		const now = sound = new Audio(`${D.up}media/music/${region.id}.mp3`);
		now.loop = true;
		now.volume = 0.7;
		playing = true;
		// Eski parçanın yarım kalan yüklemesi yenisini susturmaz; telefon müziği durdurursa düğme de döner.
		now.addEventListener("pause", () => { if (now === sound && playing) hush(); });
		now.play().catch(() => { if (now === sound) hush(); });
		music.classList.add("on");
		music.textContent = W.music_stop;
	}
	function hush() {
		playing = false;
		sound?.pause();
		music.classList.remove("on");
		music.textContent = W.music_play;
	}
	music.hidden = false;
	music.addEventListener("click", () => (playing ? hush() : play()));

	// ---- Şenlik yılı: yıl kışlağa inişle (49. hafta) başlar, her mevsim on üç hafta --------------------------------
	const fest = scenes.find((x) => x.el.id === "festival-scene");
	const LAND = { kis: "altay", bahar: "lale_cayiri", yaz: "sazli_gol", guz: "guz_korulugu" };
	function isoWeek(date) {
		const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
		d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
		return Math.min(52, Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7));
	}
	const now = isoWeek(new Date()), slider = $("week");
	const toWeek = (i) => ((48 + i) % 52) + 1, toIndex = (week) => (week + 3) % 52;
	function turn() {
		const week = toWeek(Number(slider.value)), item = D.festivals[week - 1];
		const label = week === now ? W.festival_now : fill(W.festival_week, { n: week });
		$("when").textContent = label;
		$("festival").textContent = item.n;
		$("festival-text").textContent = item.t;
		slider.setAttribute("aria-valuetext", `${label}: ${item.n}`);
		$("today").hidden = week === now;
		if (fest.id !== LAND[item.s] || fest.weather !== item.w) fest.show(LAND[item.s], item.w);
	}
	slider.addEventListener("input", turn);
	$("today").addEventListener("click", () => { slider.value = toIndex(now); turn(); slider.focus(); });
	slider.value = toIndex(now);
	$("year").hidden = false;
	turn();
	wake();
})();
