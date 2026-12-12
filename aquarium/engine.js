/*
 * MMM-PixelAquarium – rendering engine
 *
 * Performance notes (Raspberry Pi 4):
 *  - The scene is rendered on a tiny canvas (screen size / pixelScale) and the
 *    browser scales it up with `image-rendering: pixelated` (GPU, practically free).
 *  - Everything static (water, sand, rocks, light rays, surface, vignette,
 *    every fish frame, corals, bubbles) is pre-rendered once into offscreen
 *    canvases. A frame is mostly a handful of drawImage() calls.
 *  - No allocations in the frame loop: particles, bubbles and food live in
 *    typed-array pools, fill colours are constant and only globalAlpha changes.
 *  - The frame rate is capped (default 30 fps) and the loop stops completely
 *    while the module or the page is hidden.
 */
(function (root) {
	"use strict";

	var SPR = root.PixelAquariumSprites;

	var DEFAULTS = {
		pixelScale: 4,
		fps: 30,
		speed: 1,
		seed: null,

		fish: [
			{ type: "neon", count: 9 },
			{ type: "goldfish", count: 2 },
			{ type: "clownfish", count: 2 },
			{ type: "angelfish", count: 2 },
			{ type: "betta", count: 1 },
			{ type: "tang", count: 1 },
			{ type: "puffer", count: 1 },
			{ type: "jellyfish", count: 1 },
			{ type: "crab", count: 1 }
		],

		plants: { seaweed: 7, kelp: 2, grass: 16, coral: 3, anemone: 2 },
		plantSway: 1,
		seaweedColors: ["#1f7a3a", "#2fae4e", "#6ad46a"],
		kelpColors: ["#4a5a1a", "#7a8a2a", "#b0b84a"],
		grassColors: ["#2a8a3a", "#48b048", "#80d860"],
		coralColors: ["#ff6a8a", "#ff9a4a", "#b06aff", "#ffd24a"],
		anemoneColors: ["#ff7ab0", "#c08aff", "#ffa060"],

		waterTop: "#0d5a8c",
		waterBottom: "#04182c",
		sandColor: "#d2b070",
		sandShadow: "#8a6a3a",
		sandHeight: 0.12,
		rocks: 4,
		rockColor: "#6a6a78",
		chest: true,
		backgroundSilhouettes: true,
		dithering: true,

		bubbles: true,
		bubblers: 2,
		bubbleRate: 1,
		fishBubbles: true,

		lightRays: true,
		lightRayCount: 5,
		lightRayColor: "#c8ecff",
		lightRayIntensity: 0.14,
		surface: true,
		caustics: true,
		particles: true,
		particleCount: 40,
		vignette: true,

		feeding: true,
		autoFeedInterval: 0,
		foodAmount: 12,

		dayNight: false,
		nightStart: 22,
		nightEnd: 7,
		nightDim: 0.55,

		pauseWhenHidden: true,
		showFps: false
	};

	var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
	var TAU = Math.PI * 2;

	/* ------------------------------------------------------------ helpers */

	function mulberry32(a) {
		return function () {
			a |= 0;
			a = (a + 0x6d2b79f5) | 0;
			var t = Math.imul(a ^ (a >>> 15), 1 | a);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	function hexToRgb(hex) {
		if (typeof hex !== "string" || hex[0] !== "#") return null;
		var h = hex.slice(1);
		if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
		if (h.length !== 6) return null;
		var n = parseInt(h, 16);
		if (isNaN(n)) return null;
		return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
	}

	function rgbToCss(c, a) {
		var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
		if (a === undefined || a >= 1) return "rgb(" + r + "," + g + "," + b + ")";
		return "rgba(" + r + "," + g + "," + b + "," + a + ")";
	}

	function mixRgb(a, b, t) {
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
	}

	/* f < 0 darkens, f > 0 lightens */
	function shadeHex(hex, f) {
		var c = hexToRgb(hex);
		if (!c) return hex;
		var target = f < 0 ? [0, 0, 0] : [255, 255, 255];
		return rgbToCss(mixRgb(c, target, Math.abs(f)));
	}

	function clamp(v, a, b) {
		return v < a ? a : v > b ? b : v;
	}

	function makeCanvas(w, h) {
		var c = document.createElement("canvas");
		c.width = Math.max(1, w);
		c.height = Math.max(1, h);
		return c;
	}

	function mergeOptions(user) {
		var o = {};
		var k;
		for (k in DEFAULTS) o[k] = DEFAULTS[k];
		if (user) for (k in user) if (user[k] !== undefined) o[k] = user[k];
		// plants are merged per key so you can override a single plant type
		var p = {};
		for (k in DEFAULTS.plants) p[k] = DEFAULTS.plants[k];
		if (user && user.plants && typeof user.plants === "object") for (k in user.plants) p[k] = user.plants[k];
		o.plants = p;
		if (!Array.isArray(o.fish)) o.fish = DEFAULTS.fish;
		return o;
	}

	/* Render a sprite (array of strings) into a canvas. */
	function renderRows(rows, colors, flip, autoShade) {
		var h = rows.length, w = rows[0].length;
		var c = makeCanvas(w, h);
		var g = c.getContext("2d");
		// automatic volume: lighter top edge, darker bottom edge of the body
		var hi = null, lo = null;
		if (autoShade && hexToRgb(colors.B)) {
			hi = shadeHex(colors.B, 0.28);
			lo = shadeHex(colors.B, -0.2);
		}
		for (var y = 0; y < h; y++) {
			var row = rows[y];
			for (var x = 0; x < w; x++) {
				var ch = row[x];
				if (ch === "." || ch === " " || ch === undefined) continue;
				var col = colors[ch];
				if (!col) continue;
				if (hi && ch === "B") {
					var up = y > 0 ? rows[y - 1][x] : ".";
					var dn = y < h - 1 ? rows[y + 1][x] : ".";
					if ("BSWEA".indexOf(up) < 0) col = hi;
					else if ("BSWEA".indexOf(dn) < 0) col = lo;
				}
				g.fillStyle = col;
				g.fillRect(flip ? w - 1 - x : x, y, 1, 1);
			}
		}
		return c;
	}

	/* Second swim frame: squeeze the tail columns towards the centre line. */
	function tailFrame(rows, tailW) {
		var h = rows.length;
		var cy = (h - 1) / 2;
		var out = [];
		for (var y = 0; y < h; y++) {
			var sy = y < cy ? y - 1 : y > cy ? y + 1 : y;
			var src = sy >= 0 && sy < h ? rows[sy] : null;
			var line = "";
			for (var x = 0; x < rows[y].length; x++) {
				if (x < tailW) line += src ? src[x] : ".";
				else line += rows[y][x];
			}
			out.push(line);
		}
		return out;
	}

	function buildPalette(spec, rand, userColors) {
		var base = spec.palettes[Math.floor(rand() * spec.palettes.length)];
		var pal = {};
		var k;
		for (k in base) pal[k] = base[k];
		if (!pal.E) pal.E = "#0a0a10";
		if (!pal.W) pal.W = "#ffffff";
		if (!pal.D && hexToRgb(pal.B)) pal.D = shadeHex(pal.B, -0.45);
		if (userColors) {
			var keys = SPR.COLOR_KEYS;
			for (k in userColors) {
				var letter = keys[k] || (k.length === 1 ? k : null);
				if (letter) pal[letter] = userColors[k];
			}
			// derive matching tones if only the body colour was given
			if (userColors.body) {
				if (!userColors.shade) pal.D = shadeHex(userColors.body, -0.35);
				if (!userColors.belly) pal.L = shadeHex(userColors.body, 0.4);
				if (!userColors.fin) pal.F = shadeHex(userColors.body, 0.15);
			}
		}
		return pal;
	}

	/* ------------------------------------------------------------ engine */

	function PixelAquarium(canvas, options) {
		this.canvas = canvas;
		this.ctx = canvas.getContext("2d", { alpha: false });
		this.opt = mergeOptions(options);
		this.running = false;
		this.t = 0;
		this._raf = 0;
		this._last = 0;
		this._fpsFrames = 0;
		this._fpsTime = 0;
		this.fps = 0;
		this.night = 0;
		this._clockTimer = 0;
		this._feedTimer = 0;
		this._loop = this._loop.bind(this);

		var self = this;
		this._resizeTimeout = 0;
		this._onResize = function () {
			clearTimeout(self._resizeTimeout);
			self._resizeTimeout = setTimeout(function () {
				self.build();
			}, 400);
		};
		this._onVisibility = function () {
			if (!self.opt.pauseWhenHidden) return;
			if (document.hidden) self._pauseLoop();
			else if (self.running) self._resumeLoop();
		};
		window.addEventListener("resize", this._onResize);
		document.addEventListener("visibilitychange", this._onVisibility);

		this.build();
	}

	PixelAquarium.DEFAULTS = DEFAULTS;
	PixelAquarium.SPECIES = SPR.SPECIES;

	var P = PixelAquarium.prototype;

	/* ---------- lifecycle */

	P.start = function () {
		if (this.running) return;
		this.running = true;
		this._resumeLoop();
	};

	P.stop = function () {
		this.running = false;
		this._pauseLoop();
	};

	P._resumeLoop = function () {
		if (this._raf) return;
		this._last = 0;
		this._raf = requestAnimationFrame(this._loop);
	};

	P._pauseLoop = function () {
		if (this._raf) cancelAnimationFrame(this._raf);
		this._raf = 0;
	};

	P.destroy = function () {
		this.stop();
		window.removeEventListener("resize", this._onResize);
		document.removeEventListener("visibilitychange", this._onVisibility);
	};

	P.setOptions = function (options) {
		this.opt = mergeOptions(options);
		this.build();
	};

	P._loop = function (now) {
		this._raf = requestAnimationFrame(this._loop);
		var interval = 1000 / clamp(this.opt.fps, 1, 120);
		if (!this._last) {
			this._last = now;
			return;
		}
		var elapsed = now - this._last;
		if (elapsed < interval - 2) return;
		this._last = now;
		var dt = Math.min(elapsed / 1000, 0.1);
		this.update(dt);
		this.render();

		this._fpsFrames++;
		this._fpsTime += elapsed;
		if (this._fpsTime >= 1000) {
			this.fps = (this._fpsFrames * 1000) / this._fpsTime;
			this._fpsFrames = 0;
			this._fpsTime = 0;
		}
	};

	/* ---------- scene construction */

	P.build = function () {
		var o = this.opt;
		var s = Math.max(1, Math.round(o.pixelScale));
		var W = Math.max(80, Math.ceil(window.innerWidth / s));
		var H = Math.max(60, Math.ceil(window.innerHeight / s));
		this.W = W;
		this.H = H;
		this.canvas.width = W;
		this.canvas.height = H;
		this.canvas.style.width = W * s + "px";
		this.canvas.style.height = H * s + "px";
		this.ctx.imageSmoothingEnabled = false;

		var seed = o.seed === null || o.seed === undefined ? Math.floor(Math.random() * 4294967296) : o.seed;
		this.rand = mulberry32(seed);

		this.surfaceY = 3;
		this.sandTop = Math.round(H * (1 - clamp(o.sandHeight, 0.04, 0.4)));
		this._buildSandLine();

		this.bg = this._renderBackground();
		this.rays = o.lightRays ? this._buildRays() : [];
		this.surfaceStrip = o.surface ? this._buildSurface() : null;
		this.causticStrip = o.caustics ? this._buildCaustics() : null;
		this.vignetteLayer = o.vignette ? this._buildVignette() : null;
		this.bubbleSprites = this._buildBubbleSprites();

		this._buildPlants();
		this._buildChest();
		this._buildFish();
		this._buildPools();

		this.render();
	};

	P._buildSandLine = function () {
		var W = this.W, r = this.rand;
		var a = r() * TAU, b = r() * TAU, c = r() * TAU;
		this.sandY = new Int16Array(W);
		for (var x = 0; x < W; x++) {
			var v = Math.sin(x * 0.018 + a) * 2.2 + Math.sin(x * 0.047 + b) * 1.2 + Math.sin(x * 0.11 + c) * 0.5;
			this.sandY[x] = this.sandTop + Math.round(v);
		}
	};

	P.sandAt = function (x) {
		var i = clamp(Math.round(x), 0, this.W - 1);
		return this.sandY[i];
	};

	P._renderBackground = function () {
		var o = this.opt, W = this.W, H = this.H, r = this.rand;
		var c = makeCanvas(W, H);
		var g = c.getContext("2d");
		var img = g.createImageData(W, H);
		var d = img.data;
		var top = hexToRgb(o.waterTop) || [13, 90, 140];
		var bot = hexToRgb(o.waterBottom) || [4, 24, 44];
		var bands = 14;
		var x, y, i;

		/* water: banded gradient with ordered dithering for the pixel look */
		for (y = 0; y < H; y++) {
			var t = y / (H - 1);
			for (x = 0; x < W; x++) {
				var tt = t;
				if (o.dithering) tt += (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5) / bands;
				var q = clamp(Math.round(tt * bands) / bands, 0, 1);
				i = (y * W + x) * 4;
				d[i] = top[0] + (bot[0] - top[0]) * q;
				d[i + 1] = top[1] + (bot[1] - top[1]) * q;
				d[i + 2] = top[2] + (bot[2] - top[2]) * q;
				d[i + 3] = 255;
			}
		}

		/* distant hills + plant silhouettes */
		if (o.backgroundSilhouettes) {
			var p1 = r() * TAU, p2 = r() * TAU;
			var hillH = (this.sandTop - this.surfaceY) * 0.28;
			for (x = 0; x < W; x++) {
				var hh = hillH * (0.55 + 0.3 * Math.sin(x * 0.012 + p1) + 0.15 * Math.sin(x * 0.037 + p2));
				var y0 = Math.round(this.sandTop - hh);
				for (y = Math.max(0, y0); y < Math.min(H, this.sandTop + 4); y++) {
					i = (y * W + x) * 4;
					var k = y === y0 ? 0.88 : 0.78;
					d[i] *= k;
					d[i + 1] *= k;
					d[i + 2] *= k * 1.02;
				}
			}
			var stalks = Math.round(W / 22);
			for (var s = 0; s < stalks; s++) {
				var sx = r() * W;
				var sh = (this.sandTop - this.surfaceY) * (0.2 + r() * 0.35);
				var ph = r() * TAU;
				for (var j = 0; j < sh; j++) {
					var px = Math.round(sx + Math.sin(j * 0.08 + ph) * 3 * (j / sh));
					var py = this.sandTop + 2 - j;
					for (var wx = 0; wx < 2; wx++) {
						var xx = px + wx;
						if (xx < 0 || xx >= W || py < 0) continue;
						i = (py * W + xx) * 4;
						d[i] *= 0.8;
						d[i + 1] *= 0.86;
						d[i + 2] *= 0.82;
					}
				}
			}
		}

		/* sand */
		var sand = hexToRgb(o.sandColor) || [210, 176, 112];
		var sandDark = hexToRgb(o.sandShadow) || [138, 106, 58];
		for (x = 0; x < W; x++) {
			var sy = this.sandY[x];
			for (y = Math.max(0, sy); y < H; y++) {
				var depth = (y - sy) / Math.max(1, H - sy);
				var tq = depth * 0.7;
				if (o.dithering) tq += (BAYER[((y & 3) << 2) | (x & 3)] / 16 - 0.5) * 0.18;
				tq = clamp(Math.round(tq * 4) / 4, 0, 1);
				var col = mixRgb(sand, sandDark, tq);
				var n = r();
				if (y === sy) col = mixRgb(col, [255, 255, 240], 0.35);
				else if (n < 0.08) col = mixRgb(col, sandDark, 0.5);
				else if (n < 0.13) col = mixRgb(col, [255, 250, 230], 0.3);
				i = (y * W + x) * 4;
				d[i] = col[0];
				d[i + 1] = col[1];
				d[i + 2] = col[2];
			}
		}
		g.putImageData(img, 0, 0);

		/* pebbles */
		var pebbleCols = ["#8a8078", "#a89a88", "#6a6460", "#c0b4a0", "#7a6a5a"];
		var pebbles = Math.round(W / 6);
		for (var pb = 0; pb < pebbles; pb++) {
			var bx = Math.floor(r() * W);
			var by = this.sandY[bx] + 2 + Math.floor(r() * (H - this.sandY[bx] - 3));
			g.fillStyle = pebbleCols[Math.floor(r() * pebbleCols.length)];
			g.fillRect(bx, by, r() < 0.5 ? 2 : 1, 1);
		}

		/* rocks */
		this._drawRocks(g);

		/* bubbler stones */
		this.bubblerX = [];
		for (var b = 0; b < (o.bubbles ? o.bubblers : 0); b++) {
			var bxx = Math.round(((b + 0.5) / o.bubblers) * W + (r() - 0.5) * W * 0.15);
			bxx = clamp(bxx, 4, W - 6);
			this.bubblerX.push(bxx);
			var byy = this.sandY[bxx];
			g.fillStyle = "#5a5a64";
			g.fillRect(bxx - 2, byy - 1, 5, 2);
			g.fillStyle = "#8a8a96";
			g.fillRect(bxx - 1, byy - 2, 3, 1);
		}
		return c;
	};

	P._drawRocks = function (g) {
		var o = this.opt, r = this.rand, W = this.W;
		var base = hexToRgb(o.rockColor) || [106, 106, 120];
		var tones = [
			rgbToCss(mixRgb(base, [0, 0, 0], 0.45)),
			rgbToCss(mixRgb(base, [0, 0, 0], 0.2)),
			rgbToCss(base),
			rgbToCss(mixRgb(base, [255, 255, 255], 0.25)),
			rgbToCss(mixRgb(base, [255, 255, 255], 0.45))
		];
		var moss = "#3a7a3a";
		for (var n = 0; n < o.rocks; n++) {
			var cx = Math.round(r() * W);
			var rx = 6 + r() * 16;
			var ry = 4 + r() * 10;
			var by = this.sandAt(cx) + 2;
			var cy = by;
			for (var y = Math.floor(cy - ry); y <= by; y++) {
				for (var x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
					if (x < 0 || x >= W) continue;
					var dx = (x - cx) / rx, dy = (y - cy) / ry;
					var wob = Math.sin(x * 0.9 + n) * 0.05 + Math.sin(y * 1.3 + n * 2) * 0.05;
					var dd = dx * dx + dy * dy;
					if (dd > 1 + wob) continue;
					var light = -dx * 0.45 - dy * 0.75 + (r() - 0.5) * 0.25;
					var edge = dd > 0.82 + wob;
					var idx = clamp(Math.round(1.5 + light * 2), 0, 4);
					if (edge) idx = Math.max(0, idx - 2);
					g.fillStyle = tones[idx];
					g.fillRect(x, y, 1, 1);
					if (dy < -0.75 && !edge && r() < 0.35) {
						g.fillStyle = moss;
						g.fillRect(x, y, 1, 1);
					}
				}
			}
		}
	};

	P._buildRays = function () {
		var o = this.opt, r = this.rand, W = this.W;
		var col = hexToRgb(o.lightRayColor) || [200, 236, 255];
		var h = this.sandTop;
		var rays = [];
		var slant = h * 0.32;
		for (var n = 0; n < o.lightRayCount; n++) {
			var w = 4 + Math.floor(r() * 12);
			var cw = Math.ceil(w + slant) + 2;
			var c = makeCanvas(cw, h);
			var g = c.getContext("2d");
			var img = g.createImageData(cw, h);
			var d = img.data;
			for (var y = 0; y < h; y++) {
				var fy = y / h;
				var rowA = Math.pow(1 - fy, 1.4);
				var xs = slant * fy;
				for (var x = 0; x < cw; x++) {
					var dist = Math.min(x - xs, xs + w - x);
					if (dist < 0) continue;
					var a = rowA * Math.min(1, (dist + 0.5) / 3);
					var lv = Math.floor(a * 4 + BAYER[((y & 3) << 2) | (x & 3)] / 16) / 4;
					if (lv <= 0) continue;
					var i = (y * cw + x) * 4;
					d[i] = col[0];
					d[i + 1] = col[1];
					d[i + 2] = col[2];
					d[i + 3] = Math.min(255, lv * 255);
				}
			}
			g.putImageData(img, 0, 0);
			rays.push({
				canvas: c,
				x: Math.round(((n + r()) / o.lightRayCount) * (W + slant) - slant),
				phase: r() * TAU,
				freq: 0.15 + r() * 0.35,
				drift: 2 + r() * 4
			});
		}
		return rays;
	};

	P._buildSurface = function () {
		var W = this.W;
		var Pd = 48;
		var c = makeCanvas(W + Pd, 7);
		var g = c.getContext("2d");
		for (var x = 0; x < W + Pd; x++) {
			var v = Math.sin((x / Pd) * TAU) * 1.1 + Math.sin((x / Pd) * TAU * 2 + 1) * 0.6;
			var yw = 2 + Math.round(v);
			g.fillStyle = "rgba(190,235,255,0.22)";
			g.fillRect(x, 0, 1, yw);
			g.fillStyle = "rgba(255,255,255,0.6)";
			g.fillRect(x, yw, 1, 1);
			g.fillStyle = "rgba(220,245,255,0.18)";
			g.fillRect(x, yw + 1, 1, 1);
		}
		this.surfacePeriod = Pd;
		return c;
	};

	P._buildCaustics = function () {
		var W = this.W, H = this.H;
		var Pd = 64;
		var top = this.sandTop + 3;
		var h = Math.max(1, H - top);
		var c = makeCanvas(W + Pd, h);
		var g = c.getContext("2d");
		g.fillStyle = "#fffbe0";
		for (var y = 0; y < h; y++) {
			for (var x = 0; x < W + Pd; x++) {
				var u = (x / Pd) * TAU;
				var v = Math.sin(u * 2 + Math.sin(y * 0.45) * 1.6) * Math.sin(y * 0.55 + Math.sin(u * 3) * 1.4);
				if (v > 0.72) g.fillRect(x, y, 1, 1);
			}
		}
		this.causticPeriod = Pd;
		this.causticTop = top;
		return c;
	};

	P._buildVignette = function () {
		var W = this.W, H = this.H;
		var c = makeCanvas(W, H);
		var g = c.getContext("2d");
		var img = g.createImageData(W, H);
		var d = img.data;
		var cx = W / 2, cy = H / 2;
		for (var y = 0; y < H; y++) {
			for (var x = 0; x < W; x++) {
				var dx = (x - cx) / cx, dy = (y - cy) / cy;
				var dd = Math.sqrt(dx * dx * 0.8 + dy * dy * 0.9);
				var a = clamp((dd - 0.6) / 0.6, 0, 1);
				a = a * a * 0.6;
				var lv = Math.floor(a * 8 + BAYER[((y & 3) << 2) | (x & 3)] / 16) / 8;
				d[(y * W + x) * 4 + 3] = lv * 255;
			}
		}
		g.putImageData(img, 0, 0);
		return c;
	};

	P._buildBubbleSprites = function () {
		var defs = [
			["W"],
			["WB", "BB"],
			[".BB.", "BW.B", "B..B", ".BB."],
			[".BBB.", "BW..B", "B...B", "B...B", ".BBB."]
		];
		var pal = { B: "rgba(200,240,255,0.75)", W: "rgba(255,255,255,0.95)" };
		var out = [];
		for (var i = 0; i < defs.length; i++) out.push(renderRows(defs[i], pal, false));
		return out;
	};

	/* ---------- plants */

	P._buildPlants = function () {
		var o = this.opt, r = this.rand, W = this.W;
		var water = this.sandTop - this.surfaceY;
		var plants = [];
		var self = this;

		function spread(count, fn) {
			for (var i = 0; i < count; i++) {
				var x = Math.round(((i + 0.15 + r() * 0.7) / count) * W);
				fn(clamp(x, 2, W - 3));
			}
		}

		spread(o.plants.seaweed | 0, function (x) {
			// a cluster of 2-4 ribbon leaves growing from one spot
			var n = 2 + Math.floor(r() * 3);
			var maxH = water * (0.3 + r() * 0.35);
			var ph = r() * TAU, spd = 0.5 + r() * 0.4;
			for (var i = 0; i < n; i++) {
				var h = Math.round(maxH * (0.55 + r() * 0.45));
				plants.push({
					type: "seaweed", x: x + Math.round((i - n / 2) * 2), h: h,
					ph: ph + i * 0.7 + r() * 0.5, spd: spd * (0.9 + r() * 0.2),
					amp: 2 + r() * 3, lean: (i - (n - 1) / 2) * (2 + r() * 3),
					layer: i === 0 && r() < 0.5 ? 1 : 0, offs: new Int16Array(h)
				});
			}
		});
		spread(o.plants.kelp | 0, function (x) {
			var h = Math.round(water * (0.5 + r() * 0.38));
			var blades = [];
			var j = 6 + Math.floor(r() * 4);
			var side = r() < 0.5 ? 1 : -1;
			while (j < h - 3) {
				blades.push({ row: j, side: side, len: 4 + Math.floor(r() * 4) });
				side = -side;
				j += 5 + Math.floor(r() * 5);
			}
			plants.push({ type: "kelp", x: x, h: h, ph: r() * TAU, spd: 0.3 + r() * 0.25, amp: 3 + r() * 4, lean: 0, blades: blades, layer: 0, offs: new Int16Array(h) });
		});
		spread(o.plants.grass | 0, function (x) {
			var n = 3 + Math.floor(r() * 4);
			var blades = [];
			for (var i = 0; i < n; i++) {
				blades.push({ dx: Math.round((r() - 0.5) * 7), h: 4 + Math.floor(r() * 10), lean: (r() - 0.5) * 4, ph: r() * TAU, c: i % 2 });
			}
			plants.push({ type: "grass", x: x, blades: blades, spd: 0.8 + r() * 0.6, layer: 1 });
		});
		spread(o.plants.coral | 0, function (x) {
			var colors = o.coralColors;
			var col = colors[Math.floor(r() * colors.length)];
			var sprite = self._renderCoral(col);
			plants.push({ type: "coral", x: x, sprite: sprite, layer: r() < 0.6 ? 0 : 1 });
		});
		spread(o.plants.anemone | 0, function (x) {
			var colors = o.anemoneColors;
			var col = colors[Math.floor(r() * colors.length)];
			var n = 7 + Math.floor(r() * 4);
			var t = [];
			for (var i = 0; i < n; i++) t.push({ dx: i - (n >> 1), len: 4 + Math.floor(r() * 4), ph: r() * TAU });
			plants.push({ type: "anemone", x: x, tentacles: t, col: col, tip: shadeHex(col, 0.45), base: shadeHex(col, -0.3), spd: 1 + r() * 0.6, layer: 1 });
		});

		this.plantsBack = plants.filter(function (p) {
			return p.layer === 0;
		});
		this.plantsFront = plants.filter(function (p) {
			return p.layer === 1;
		});
	};

	P._renderCoral = function (col) {
		var r = this.rand;
		var w = 21, h = 22;
		var grid = [];
		for (var y = 0; y < h; y++) grid.push(new Array(w).fill(0));
		function branch(x, y, len, dir) {
			for (var i = 0; i < len; i++) {
				if (x < 0 || x >= w || y < 0) return;
				grid[y][x] = 1;
				y--;
				if (r() < 0.45) x += dir;
				if (r() < 0.18 && len - i > 3) branch(x, y, Math.floor((len - i) * 0.8), -dir);
			}
			if (y >= 0 && x >= 0 && x < w) grid[y][x] = 2;
		}
		var cx = w >> 1;
		grid[h - 1][cx] = 1;
		grid[h - 1][cx - 1] = 1;
		branch(cx, h - 2, 14 + Math.floor(r() * 6), -1);
		branch(cx, h - 2, 13 + Math.floor(r() * 7), 1);
		branch(cx, h - 3, 10 + Math.floor(r() * 7), r() < 0.5 ? -1 : 1);
		branch(cx - 1, h - 2, 6 + Math.floor(r() * 5), -1);
		var c = makeCanvas(w, h);
		var g = c.getContext("2d");
		var dark = shadeHex(col, -0.3), light = shadeHex(col, 0.4);
		for (var yy = 0; yy < h; yy++) {
			for (var xx = 0; xx < w; xx++) {
				var v = grid[yy][xx];
				if (!v) continue;
				var leftEmpty = xx === 0 || !grid[yy][xx - 1];
				var rightEmpty = xx === w - 1 || !grid[yy][xx + 1];
				g.fillStyle = v === 2 ? light : leftEmpty ? light : rightEmpty ? dark : col;
				g.fillRect(xx, yy, 1, 1);
			}
		}
		return c;
	};

	P._drawPlants = function (list, t) {
		var ctx = this.ctx, o = this.opt;
		var sway = o.plantSway;
		var i, j, p;
		for (i = 0; i < list.length; i++) {
			p = list[i];
			var base = this.sandAt(p.x) + 1;
			if (p.type === "seaweed" || p.type === "kelp") {
				var cols = p.type === "seaweed" ? o.seaweedColors : o.kelpColors;
				var h = p.h, offs = p.offs;
				for (j = 0; j < h; j++) {
					var f = j / h;
					offs[j] = Math.round(p.lean * f + (Math.sin(t * p.spd - j * 0.07 + p.ph) * p.amp * f * f + Math.sin(t * p.spd * 1.9 - j * 0.19 + p.ph) * 0.8 * f) * sway);
				}
				if (p.type === "seaweed") {
					// ribbon: dark edge, body, light edge, tapering at the tip
					ctx.fillStyle = cols[0];
					for (j = 0; j < h; j++) ctx.fillRect(p.x + offs[j], base - j, 1, 1);
					ctx.fillStyle = cols[1];
					for (j = 0; j < h - 3; j++) ctx.fillRect(p.x + offs[j] + 1, base - j, 1, 1);
					ctx.fillStyle = cols[2];
					for (j = 2; j < h; j += 1) {
						if ((j + p.x) % 5 === 0) continue;
						ctx.fillRect(p.x + offs[j] + (j < h - 3 ? 2 : 1), base - j, 1, 1);
					}
				} else {
					// kelp: stalk + drooping blades with gas bladders
					ctx.fillStyle = cols[0];
					for (j = 0; j < h; j++) ctx.fillRect(p.x + offs[j], base - j, 2, 1);
					var bl = p.blades;
					for (var q = 0; q < bl.length; q++) {
						var bd = bl[q];
						var ox = p.x + offs[bd.row];
						var by = base - bd.row;
						var wv = Math.round(Math.sin(t * p.spd * 2 + q + p.ph) * 0.8 * sway);
						ctx.fillStyle = cols[1];
						if (bd.side > 0) {
							ctx.fillRect(ox + 2, by, bd.len, 1);
							ctx.fillRect(ox + 3, by + 1 + wv * 0, bd.len - 1, 1);
							ctx.fillRect(ox + 2 + bd.len, by + 1 + wv, 2, 1);
						} else {
							ctx.fillRect(ox - bd.len, by, bd.len, 1);
							ctx.fillRect(ox - bd.len, by + 1, bd.len - 1, 1);
							ctx.fillRect(ox - bd.len - 2, by + 1 + wv, 2, 1);
						}
						ctx.fillStyle = cols[2];
						ctx.fillRect(bd.side > 0 ? ox + 2 : ox - 1, by, 1, 1);
						ctx.fillRect(bd.side > 0 ? ox + 4 : ox - bd.len + 1, by, bd.len - 3, 1);
					}
				}
			} else if (p.type === "grass") {
				for (var b = 0; b < p.blades.length; b++) {
					var bl = p.blades[b];
					ctx.fillStyle = o.grassColors[bl.c];
					for (j = 0; j < bl.h; j++) {
						var fj = j / bl.h;
						var ox = Math.round((bl.lean * fj + Math.sin(t * p.spd + bl.ph) * 1.6 * fj * fj) * sway);
						ctx.fillRect(p.x + bl.dx + ox, base - j, 1, 1);
					}
					ctx.fillStyle = o.grassColors[2];
					var fx = Math.round((bl.lean + Math.sin(t * p.spd + bl.ph) * 1.6) * sway);
					ctx.fillRect(p.x + bl.dx + fx, base - bl.h, 1, 1);
				}
			} else if (p.type === "coral") {
				ctx.drawImage(p.sprite, p.x - (p.sprite.width >> 1), base - p.sprite.height + 1);
			} else if (p.type === "anemone") {
				var tn = p.tentacles;
				ctx.fillStyle = p.base;
				ctx.fillRect(p.x - (tn.length >> 1) - 1, base - 2, tn.length + 2, 3);
				ctx.fillStyle = p.col;
				for (j = 0; j < tn.length; j++) {
					var te = tn[j];
					for (var k = 0; k < te.len; k++) {
						var fk = k / te.len;
						var sx = Math.round((te.dx * 0.35 * fk + Math.sin(t * p.spd + te.ph + k * 0.5) * 1.4 * fk) * sway);
						ctx.fillRect(p.x + te.dx + sx, base - 3 - k, 1, 1);
					}
				}
				ctx.fillStyle = p.tip;
				for (j = 0; j < tn.length; j++) {
					var tt = tn[j];
					var sx2 = Math.round((tt.dx * 0.35 + Math.sin(t * p.spd + tt.ph + tt.len * 0.5) * 1.4) * sway);
					ctx.fillRect(p.x + tt.dx + sx2, base - 3 - tt.len, 1, 1);
				}
			}
		}
	};

	/* ---------- treasure chest */

	P._buildChest = function () {
		this.chest = null;
		if (!this.opt.chest) return;
		var r = this.rand;
		var C = SPR.CHEST;
		var x = Math.round(this.W * (0.15 + r() * 0.7));
		this.chest = {
			x: x,
			closed: renderRows(C.closed, C.palette, false),
			open: renderRows(C.open, C.palette, false),
			timer: 6 + r() * 10,
			openT: 0
		};
	};

	/* ---------- fish */

	P._buildFish = function () {
		var o = this.opt, r = this.rand;
		var fish = [];
		var minY = this.surfaceY + 4;
		var maxY = this.sandTop - 3;
		for (var e = 0; e < o.fish.length; e++) {
			var entry = o.fish[e];
			if (!entry) continue;
			var spec = SPR.SPECIES[entry.type];
			if (!spec) {
				if (root.console) console.warn("[MMM-PixelAquarium] unknown fish type: " + entry.type);
				continue;
			}
			var count = entry.count === undefined ? 1 : entry.count | 0;
			var leader = null;
			var spriteCache = {};
			for (var n = 0; n < count; n++) {
				// one palette per school, random palette per fish otherwise
				var palIdxRand = spec.school && n > 0 ? null : r();
				var key = spec.school ? "school" : String(Math.floor(palIdxRand * spec.palettes.length));
				var set = spriteCache[key];
				if (!set) {
					var pr = palIdxRand;
					var pal = buildPalette(spec, function () {
						return pr;
					}, entry.colors);
					set = this._renderFishSet(spec, pal);
					spriteCache[key] = set;
				}
				var zone = entry.zone || spec.zone || [0.1, 0.9];
				var yMin = minY + (maxY - minY) * zone[0];
				var yMax = Math.max(yMin + 1, minY + (maxY - minY) * zone[1] - set.h);
				var f = {
					spec: spec,
					kind: spec.kind || "fish",
					set: set,
					w: set.w,
					h: set.h,
					x: r() * (this.W - set.w),
					y: yMin + r() * (yMax - yMin),
					vx: 0,
					vy: 0,
					tx: 0,
					ty: 0,
					dir: r() < 0.5 ? 1 : -1,
					turn: 0,
					flipped: false,
					anim: r() * 2,
					timer: 0,
					speedFactor: 1,
					baseSpeed: (spec.speed || 10) * (entry.speed || 1) * (0.85 + r() * 0.3),
					agility: spec.agility || 1.5,
					yMin: yMin,
					yMax: yMax,
					bobPh: r() * TAU,
					bobF: 0.8 + r() * 0.8,
					depth: r() < 0.3 ? 0 : 1,
					leader: null,
					offX: 0,
					offY: 0,
					bubbleT: 3 + r() * 15,
					foodIdx: -1,
					foodCheck: r(),
					puff: 0,
					puffT: 15 + r() * 25,
					walkT: 0,
					pulse: r()
				};
				if (spec.school) {
					if (!leader) leader = f;
					else {
						f.leader = leader;
						f.depth = leader.depth;
						f.offX = 4 + r() * 34;
						f.offY = (r() - 0.5) * 30;
						f.x = leader.x - leader.dir * f.offX;
						f.y = clamp(leader.y + f.offY, yMin, yMax);
					}
				}
				if (f.kind === "crab") {
					f.depth = 1;
					f.y = 0;
				}
				f.vx = f.dir * f.baseSpeed * 0.5;
				this._newTarget(f);
				fish.push(f);
			}
		}
		// far fish first
		fish.sort(function (a, b) {
			return a.depth - b.depth;
		});
		this.fish = fish;
	};

	P._renderFishSet = function (spec, pal) {
		var frames, w, h;
		if (spec.frames) {
			frames = [
				[renderRows(spec.frames[0], pal, false, true), renderRows(spec.frames[1], pal, false, true)]
			];
			frames.push(frames[0]);
			w = spec.frames[0][0].length;
			h = spec.frames[0].length;
		} else {
			var f2 = tailFrame(spec.sprite, spec.tail || 2);
			frames = [
				[renderRows(spec.sprite, pal, false, true), renderRows(f2, pal, false, true)], // right
				[renderRows(spec.sprite, pal, true, true), renderRows(f2, pal, true, true)] // left
			];
			w = spec.sprite[0].length;
			h = spec.sprite.length;
		}
		return { frames: frames, w: w, h: h };
	};

	P._newTarget = function (f) {
		var r = this.rand, W = this.W;
		if (f.kind === "crab") {
			f.tx = 4 + r() * (W - f.w - 8);
			f.timer = r() < 0.4 ? 2 + r() * 5 : 0; // pause first?
			f.walkT = 0;
			return;
		}
		var margin = 4;
		// prefer long horizontal swims
		var tx = margin + r() * (W - 2 * margin - f.w);
		if (Math.abs(tx - f.x) < W * 0.2) tx = f.x < W / 2 ? margin + (0.6 + r() * 0.4) * (W - 2 * margin - f.w) : margin + r() * 0.4 * (W - 2 * margin - f.w);
		f.tx = tx;
		f.ty = f.yMin + r() * (f.yMax - f.yMin);
		var q = r();
		f.speedFactor = q < 0.12 ? 0.25 : q < 0.2 ? 1.7 : 0.7 + r() * 0.5;
		f.timer = 5 + r() * 10;
	};

	/* ---------- pools: bubbles, particles, food */

	P._buildPools = function () {
		var N = 160;
		this.bN = N;
		this.bx = new Float32Array(N);
		this.by = new Float32Array(N);
		this.bvy = new Float32Array(N);
		this.bph = new Float32Array(N);
		this.bs = new Uint8Array(N);
		this.bon = new Uint8Array(N);
		this.bNext = 0;
		this.bubblerT = new Float32Array(Math.max(1, this.bubblerX.length));
		this.bubblerBurst = new Float32Array(Math.max(1, this.bubblerX.length));

		var o = this.opt, r = this.rand;
		var PN = o.particles ? Math.max(0, o.particleCount | 0) : 0;
		this.pN = PN;
		this.px = new Float32Array(PN);
		this.py = new Float32Array(PN);
		this.pvx = new Float32Array(PN);
		this.pvy = new Float32Array(PN);
		this.pa = new Float32Array(PN);
		for (var i = 0; i < PN; i++) {
			this.px[i] = r() * this.W;
			this.py[i] = this.surfaceY + r() * (this.sandTop - this.surfaceY);
			this.pvx[i] = (r() - 0.5) * 1.5;
			this.pvy[i] = (r() - 0.5) * 1;
			this.pa[i] = 0.15 + r() * 0.35;
		}

		var FN = 48;
		this.fN = FN;
		this.fx = new Float32Array(FN);
		this.fy = new Float32Array(FN);
		this.fvx = new Float32Array(FN);
		this.fvy = new Float32Array(FN);
		this.fst = new Uint8Array(FN); // 0 off, 1 sinking, 2 lying on sand
		this.ftm = new Float32Array(FN);
		this.foodActive = 0;
	};

	P.spawnBubble = function (x, y, size) {
		if (!this.opt.bubbles) return;
		var N = this.bN;
		for (var k = 0; k < N; k++) {
			var i = (this.bNext + k) % N;
			if (!this.bon[i]) {
				this.bon[i] = 1;
				this.bx[i] = x;
				this.by[i] = y;
				this.bs[i] = size;
				this.bvy[i] = 12 + size * 5 + this.rand() * 6;
				this.bph[i] = this.rand() * TAU;
				this.bNext = (i + 1) % N;
				return;
			}
		}
	};

	/** Drop food flakes into the tank. Fish will chase and eat them. */
	P.feed = function (amount) {
		if (!this.opt.feeding) return;
		var n = amount || this.opt.foodAmount;
		var r = this.rand;
		var cx = this.W * (0.2 + r() * 0.6);
		for (var k = 0, i = 0; k < this.fN && i < n; k++) {
			if (this.fst[k]) continue;
			this.fst[k] = 1;
			this.fx[k] = cx + (r() - 0.5) * 50;
			this.fy[k] = this.surfaceY + 1 + r() * 3;
			this.fvx[k] = (r() - 0.5) * 3;
			this.fvy[k] = 3 + r() * 4;
			this.ftm[k] = 0;
			i++;
		}
	};

	/* ---------- simulation */

	P.update = function (dt) {
		var o = this.opt;
		this.t += dt;
		var t = this.t;

		// once a second: day/night + auto feeding
		this._clockTimer -= dt;
		if (this._clockTimer <= 0) {
			this._clockTimer = 1;
			this._nightTarget = o.dayNight ? this._isNight() : 0;
			if (o.feeding && o.autoFeedInterval > 0) {
				this._feedTimer += 1;
				if (this._feedTimer >= o.autoFeedInterval * 60) {
					this._feedTimer = 0;
					this.feed();
				}
			}
		}
		this.night += ((this._nightTarget || 0) - this.night) * Math.min(1, dt * 0.3);
		var speedMul = o.speed * (1 - 0.5 * this.night);
		var sdt = dt * o.speed;

		this._updateFood(dt);

		var fish = this.fish;
		for (var i = 0; i < fish.length; i++) {
			var f = fish[i];
			if (f.kind === "crab") this._updateCrab(f, dt, speedMul);
			else if (f.kind === "jelly") this._updateJelly(f, dt, speedMul, t);
			else this._updateFish(f, dt, speedMul);
		}

		/* bubblers & chest */
		if (o.bubbles) {
			for (var b = 0; b < this.bubblerX.length; b++) {
				this.bubblerT[b] -= dt * o.bubbleRate;
				if (this.bubblerT[b] <= 0) {
					var bx = this.bubblerX[b];
					this.spawnBubble(bx + (this.rand() - 0.5) * 2, this.sandY[bx] - 3, this.rand() < 0.3 ? 2 : this.rand() < 0.6 ? 1 : 0);
					if (this.bubblerBurst[b] > 0) {
						this.bubblerBurst[b]--;
						this.bubblerT[b] = 0.08 + this.rand() * 0.08;
					} else {
						this.bubblerT[b] = 0.25 + this.rand() * 0.9;
						if (this.rand() < 0.12) this.bubblerBurst[b] = 5 + Math.floor(this.rand() * 8);
					}
				}
			}
		}
		var ch = this.chest;
		if (ch) {
			if (ch.openT > 0) {
				ch.openT -= sdt;
				if (this.rand() < dt * 10) this.spawnBubble(ch.x + 3 + this.rand() * 6, this.sandAt(ch.x + 6) - 6, this.rand() < 0.5 ? 1 : 2);
			} else {
				ch.timer -= sdt;
				if (ch.timer <= 0) {
					ch.openT = 2.5 + this.rand() * 1.5;
					ch.timer = 15 + this.rand() * 25;
				}
			}
		}

		/* bubbles */
		var topY = this.surfaceY + 2;
		for (var k = 0; k < this.bN; k++) {
			if (!this.bon[k]) continue;
			this.by[k] -= this.bvy[k] * sdt;
			if (this.by[k] < topY) this.bon[k] = 0;
		}

		/* drifting particles */
		var W = this.W, top = this.surfaceY + 2, bottom = this.sandTop;
		for (var p = 0; p < this.pN; p++) {
			this.px[p] += (this.pvx[p] + Math.sin(t * 0.3 + p) * 0.6) * sdt;
			this.py[p] += (this.pvy[p] + Math.cos(t * 0.25 + p * 1.7) * 0.4) * sdt;
			if (this.px[p] < 0) this.px[p] += W;
			else if (this.px[p] >= W) this.px[p] -= W;
			if (this.py[p] < top) this.py[p] = bottom - 1;
			else if (this.py[p] >= bottom) this.py[p] = top;
		}
	};

	P._isNight = function () {
		var o = this.opt;
		var d = new Date();
		var h = d.getHours() + d.getMinutes() / 60;
		var s = o.nightStart, e = o.nightEnd;
		return (s > e ? h >= s || h < e : h >= s && h < e) ? 1 : 0;
	};

	P._updateFish = function (f, dt, speedMul) {
		var r = this.rand;
		f.timer -= dt;

		/* puffer: inflate now and then */
		if (f.spec.puffs) {
			f.puffT -= dt;
			if (f.puffT <= 0 && f.puff === 0) {
				f.puff = 0.0001;
				f.puffT = 20 + r() * 30;
			}
			if (f.puff > 0) {
				f.puff += dt / 5; // whole cycle 5s
				if (f.puff >= 1) f.puff = 0;
			}
		}

		/* look for food */
		if (this.foodActive > 0 && !f.leader) {
			f.foodCheck -= dt;
			if (f.foodCheck <= 0) {
				f.foodCheck = 0.4;
				f.foodIdx = this._nearestFood(f.x + f.w / 2, f.y + f.h / 2, 260);
			}
		} else f.foodIdx = -1;

		var sp = f.baseSpeed * speedMul;
		var desX, desY, tx, ty;
		if (f.foodIdx >= 0 && this.fst[f.foodIdx]) {
			tx = this.fx[f.foodIdx] - (f.dir > 0 ? f.w - 1 : 0);
			ty = this.fy[f.foodIdx] - f.h / 2;
			sp *= 1.6;
			var ex = this.fx[f.foodIdx] - (f.x + (f.dir > 0 ? f.w - 1 : 0));
			var ey = this.fy[f.foodIdx] - (f.y + f.h / 2);
			if (ex * ex + ey * ey < 9) {
				this.fst[f.foodIdx] = 0;
				this.foodActive--;
				f.foodIdx = -1;
				if (this.opt.fishBubbles) this.spawnBubble(f.x + (f.dir > 0 ? f.w : 0), f.y + 1, 0);
			}
		} else if (f.leader) {
			var L = f.leader;
			// the school "breathes": every follower slowly drifts around its slot
			tx = L.x - L.dir * f.offX + Math.cos(this.t * 0.5 + f.bobPh) * 5;
			ty = clamp(L.y + f.offY + Math.sin(this.t * 0.7 + f.bobPh) * 4, f.yMin, f.yMax);
			sp = Math.max(sp, Math.hypot(L.vx, L.vy) * 1.3);
		} else {
			if (f.timer <= 0 || Math.abs(f.tx - f.x) + Math.abs(f.ty - f.y) < 4) this._newTarget(f);
			tx = f.tx;
			ty = f.ty;
			sp *= f.speedFactor;
		}
		if (f.puff > 0) sp *= 0.3;

		var dx = tx - f.x, dy = ty - f.y;
		var dist = Math.sqrt(dx * dx + dy * dy) || 1;
		var arrive = Math.min(1, dist / 12);
		desX = (dx / dist) * sp * arrive;
		desY = (dy / dist) * sp * arrive * 0.6;
		var k = Math.min(1, dt * f.agility);
		f.vx += (desX - f.vx) * k;
		f.vy += (desY - f.vy) * k;
		f.x += f.vx * dt;
		f.y += f.vy * dt;
		f.x = clamp(f.x, -2, this.W - f.w + 2);
		f.y = clamp(f.y, f.yMin, f.yMax);

		/* turning */
		if (f.turn === 0) {
			var want = f.vx > 0.6 ? 1 : f.vx < -0.6 ? -1 : f.dir;
			if (want !== f.dir) {
				f.turn = 0.0001;
				f.flipped = false;
			}
		} else {
			f.turn += dt / 0.35;
			if (f.turn >= 0.5 && !f.flipped) {
				f.dir = -f.dir;
				f.flipped = true;
			}
			if (f.turn >= 1) f.turn = 0;
		}

		var spd = Math.abs(f.vx) + Math.abs(f.vy);
		f.anim += dt * (1.5 + spd * 0.35);

		if (this.opt.fishBubbles) {
			f.bubbleT -= dt;
			if (f.bubbleT <= 0) {
				f.bubbleT = 8 + r() * 25;
				this.spawnBubble(f.x + (f.dir > 0 ? f.w : -1), f.y + 1, 0);
			}
		}
	};

	P._updateCrab = function (f, dt, speedMul) {
		if (f.timer > 0) {
			f.timer -= dt;
			f.vx = 0;
		} else {
			var dx = f.tx - f.x;
			if (Math.abs(dx) < 1) {
				this._newTarget(f);
				f.timer = 1.5 + this.rand() * 6;
			} else {
				f.vx = Math.sign(dx) * f.baseSpeed * speedMul;
				f.x += f.vx * dt;
				f.anim += dt * 6;
			}
		}
		f.y = this.sandAt(f.x + f.w / 2) - f.h + 2;
	};

	P._updateJelly = function (f, dt, speedMul, t) {
		f.pulse += dt * 0.4 * Math.max(0.3, speedMul);
		if (f.pulse >= 1) f.pulse -= 1;
		var contracting = f.pulse < 0.25;
		if (contracting) f.vy -= 30 * dt * speedMul;
		f.vy += 2.2 * dt; // sink
		f.vy *= 1 - Math.min(1, dt * 1.2);
		if (f.y > f.yMax) f.vy -= 20 * dt;
		if (f.y < f.yMin) f.vy += 20 * dt;
		f.vx = Math.sin(t * 0.07 + f.bobPh) * f.baseSpeed * speedMul;
		f.x = clamp(f.x + f.vx * dt, 0, this.W - f.w);
		f.y += f.vy * dt;
		f.anim = contracting ? 1 : 0;
	};

	P._nearestFood = function (x, y, maxD) {
		var best = -1, bd = maxD * maxD;
		for (var i = 0; i < this.fN; i++) {
			if (!this.fst[i]) continue;
			var dx = this.fx[i] - x, dy = this.fy[i] - y;
			var d = dx * dx + dy * dy;
			if (d < bd) {
				bd = d;
				best = i;
			}
		}
		return best;
	};

	P._updateFood = function (dt) {
		var active = 0;
		for (var i = 0; i < this.fN; i++) {
			var s = this.fst[i];
			if (!s) continue;
			if (s === 1) {
				this.fx[i] += (this.fvx[i] + Math.sin(this.t * 2 + i) * 1.5) * dt;
				this.fy[i] += this.fvy[i] * dt;
				this.fvx[i] *= 1 - Math.min(1, dt * 0.5);
				var ground = this.sandAt(this.fx[i]);
				if (this.fy[i] >= ground) {
					this.fy[i] = ground;
					this.fst[i] = 2;
				}
			} else {
				this.ftm[i] += dt;
				if (this.ftm[i] > 25) this.fst[i] = 0;
			}
			if (this.fst[i]) active++;
		}
		this.foodActive = active;
	};

	/* ---------- rendering */

	P.render = function () {
		var ctx = this.ctx, o = this.opt, t = this.t, W = this.W, H = this.H;
		var i;

		ctx.globalAlpha = 1;
		ctx.drawImage(this.bg, 0, 0);

		/* caustics on the sand */
		if (this.causticStrip) {
			var cp = this.causticPeriod;
			ctx.globalAlpha = 0.16 + Math.sin(t * 0.7) * 0.04;
			ctx.drawImage(this.causticStrip, -Math.floor((t * 3) % cp), this.causticTop);
			ctx.globalAlpha = 0.1;
			ctx.drawImage(this.causticStrip, -Math.floor(cp - ((t * 2) % cp)), this.causticTop + 1);
		}

		/* light rays */
		for (i = 0; i < this.rays.length; i++) {
			var ray = this.rays[i];
			ctx.globalAlpha = o.lightRayIntensity * (0.55 + 0.45 * Math.sin(t * ray.freq + ray.phase));
			ctx.drawImage(ray.canvas, Math.round(ray.x + Math.sin(t * 0.05 + ray.phase) * ray.drift), 0);
		}
		ctx.globalAlpha = 1;

		/* far fish (slightly faded) */
		var fish = this.fish;
		var split = 0;
		while (split < fish.length && fish[split].depth === 0) split++;
		ctx.globalAlpha = 0.78;
		for (i = 0; i < split; i++) this._drawFish(fish[i], t);
		ctx.globalAlpha = 1;

		this._drawPlants(this.plantsBack, t);

		/* chest */
		var ch = this.chest;
		if (ch) {
			var img = ch.openT > 0 ? ch.open : ch.closed;
			ctx.drawImage(img, ch.x, this.sandAt(ch.x + 6) - img.height + 2);
		}

		for (i = split; i < fish.length; i++) this._drawFish(fish[i], t);

		/* food */
		if (this.foodActive > 0) {
			ctx.fillStyle = "#e8a050";
			for (i = 0; i < this.fN; i++) {
				if (!this.fst[i]) continue;
				ctx.globalAlpha = this.fst[i] === 2 ? Math.max(0, 1 - this.ftm[i] / 25) : 1;
				ctx.fillRect(Math.round(this.fx[i]), Math.round(this.fy[i]), 1, 1);
			}
			ctx.globalAlpha = 1;
		}

		/* bubbles */
		var bs = this.bubbleSprites;
		for (i = 0; i < this.bN; i++) {
			if (!this.bon[i]) continue;
			var bx = Math.round(this.bx[i] + Math.sin(t * 3 + this.bph[i]) * 0.9);
			ctx.drawImage(bs[this.bs[i]], bx, Math.round(this.by[i]));
		}

		this._drawPlants(this.plantsFront, t);

		/* floating particles */
		if (this.pN) {
			ctx.fillStyle = "#d8f0ff";
			for (i = 0; i < this.pN; i++) {
				ctx.globalAlpha = this.pa[i];
				ctx.fillRect(this.px[i] | 0, this.py[i] | 0, 1, 1);
			}
			ctx.globalAlpha = 1;
		}

		/* water surface */
		if (this.surfaceStrip) {
			var sp = this.surfacePeriod;
			ctx.drawImage(this.surfaceStrip, -Math.floor((t * 6) % sp), 0);
			ctx.globalAlpha = 0.45;
			ctx.drawImage(this.surfaceStrip, -Math.floor(sp - ((t * 4) % sp)), 1);
			ctx.globalAlpha = 1;
		}

		/* night */
		if (this.night > 0.01) {
			ctx.fillStyle = "#000614";
			ctx.globalAlpha = this.night * o.nightDim;
			ctx.fillRect(0, 0, W, H);
			ctx.globalAlpha = 1;
		}

		if (this.vignetteLayer) ctx.drawImage(this.vignetteLayer, 0, 0);

		if (o.showFps) {
			ctx.fillStyle = "#000";
			ctx.fillRect(1, 1, 30, 9);
			ctx.fillStyle = "#0f0";
			ctx.font = "8px monospace";
			ctx.textBaseline = "top";
			ctx.fillText(Math.round(this.fps) + "fps", 2, 1);
		}
	};

	P._drawFish = function (f, t) {
		var ctx = this.ctx;
		var set = f.set;
		var frame = (f.anim | 0) & 1;
		var img;
		if (f.kind === "fish") img = set.frames[f.dir > 0 ? 0 : 1][frame];
		else img = set.frames[0][f.kind === "crab" && f.vx === 0 ? 0 : frame];

		var w = f.w, h = f.h;
		var x = Math.round(f.x);
		var y = f.kind === "fish" ? Math.round(f.y + Math.sin(t * f.bobF + f.bobPh) * 0.6) : Math.round(f.y);

		var dw = w, dh = h;
		if (f.turn > 0) {
			var k = Math.abs(Math.cos(Math.PI * f.turn));
			dw = Math.max(1, Math.round(w * k));
		}
		if (f.puff > 0) {
			// ease in, hold, ease out
			var p = f.puff;
			var s = p < 0.15 ? p / 0.15 : p > 0.75 ? (1 - p) / 0.25 : 1;
			var scale = 1 + 0.6 * s;
			dw = Math.round(dw * scale);
			dh = Math.round(h * scale);
		}
		if (dw !== w || dh !== h) ctx.drawImage(img, x + ((w - dw) >> 1), y + ((h - dh) >> 1), dw, dh);
		else ctx.drawImage(img, x, y);
	};

	root.PixelAquarium = PixelAquarium;
})(typeof window !== "undefined" ? window : this);
