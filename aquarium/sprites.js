/*
 * MMM-PixelAquarium – sprite & species definitions
 *
 * Every sprite is drawn facing RIGHT. One character = one art pixel.
 *   .  transparent
 *   B  body        D  shade (dark body / outline)
 *   L  belly       F  fin
 *   S  stripe      A  accent
 *   E  eye         W  highlight / eye shine
 *   G  extra (e.g. gold coins)
 *
 * Colours can be overridden per fish entry in the config using the
 * friendly names (body, shade, belly, fin, stripe, accent, eye, highlight).
 */
(function (root) {
	"use strict";

	var COLOR_KEYS = {
		body: "B",
		shade: "D",
		belly: "L",
		fin: "F",
		stripe: "S",
		accent: "A",
		eye: "E",
		highlight: "W",
		extra: "G"
	};

	var SPECIES = {
		neon: {
			name: "Neon tetra",
			sprite: [
				"....DDDDDDDD..",
				"FFDSSSSSSSSWED",
				"FFDAAAAAALLLLD",
				"FFDAAAAAALLLD.",
				"....DDDDDDD..."
			],
			tail: 2,
			speed: 20,
			agility: 2.6,
			zone: [0.2, 0.75],
			school: true,
			palettes: [
				{ D: "#28465c", S: "#2fe8ff", A: "#ff2f55", L: "#d8eaf4", F: "rgba(200,230,255,0.55)", E: "#0b0b14", W: "#ffffff", B: "#9fd8ff" }
			]
		},

		goldfish: {
			name: "Goldfish",
			sprite: [
				"..........FFF.......",
				"........FFFFF.......",
				".......DDDDDDDD.....",
				"FFF...DBBBBBBBBDD...",
				"FFFF.DBBBBBBBBBBBD..",
				".FFFFDBBBBBBBBBWEBD.",
				"..FFFBBBBBBBBBBEEBBD",
				".FFFFDBBBBBBBBBBBBD.",
				"FFFF.DLLLLLLLLLLLD..",
				"FFF...DLLLLLLLLDD...",
				"........FF..FF......",
				".........F...F......"
			],
			tail: 5,
			speed: 13,
			agility: 1.6,
			zone: [0.15, 0.8],
			palettes: [
				{ B: "#ff8a1c", D: "#b8480a", L: "#ffc070", F: "rgba(255,170,80,0.8)", E: "#100808", W: "#ffffff" },
				{ B: "#fff2e0", D: "#e86a18", L: "#ffffff", F: "rgba(255,230,210,0.75)", E: "#100808", W: "#ffffff" },
				{ B: "#ff4a2a", D: "#9a2010", L: "#ff9a70", F: "rgba(255,110,80,0.8)", E: "#100808", W: "#ffffff" }
			]
		},

		clownfish: {
			name: "Clownfish",
			sprite: [
				"......DDDDDD.....",
				"FD..DBSSBBSSBDD..",
				"FFDDBBSSBBSSBBBD.",
				"FFFDBBSSBBSSBBWED",
				"FFFDBBSSBBSSBBBBD",
				"FFDDBBSSBBSSBBBD.",
				"FD..DBSSBBSSBDD..",
				"......DDDDDD.....",
				".......FF.FF....."
			],
			tail: 3,
			speed: 15,
			agility: 2.2,
			zone: [0.45, 0.95],
			palettes: [
				{ B: "#ff7a10", S: "#ffffff", D: "#1a1010", F: "#ff9a3a", E: "#0a0a0a", W: "#ffffff" },
				{ B: "#d0401a", S: "#fff4e8", D: "#1a0a08", F: "#e86a3a", E: "#0a0a0a", W: "#ffffff" }
			]
		},

		angelfish: {
			name: "Angelfish",
			sprite: [
				"....F..........",
				"....FF.........",
				"....FFF........",
				"....FFFF.......",
				"....FDDDD......",
				"...DBBSBBDD....",
				"F.DBBBSBBBBD...",
				"FFDBBBSBBBBBD..",
				"FFDBBBSBBBBWED.",
				"FFDBBBSBBBBBBBD",
				"FFDBBBSBBBBBBD.",
				"F.DLLLSLLLLLD..",
				"...DLLSLLLDD...",
				"....FDSDD......",
				"....FFF........",
				"....FFF........",
				"....FF.........",
				"....F..........",
				"....F.........."
			],
			tail: 2,
			speed: 9,
			agility: 1.2,
			zone: [0.1, 0.65],
			palettes: [
				{ B: "#e8e4d0", D: "#8a8678", S: "#2a2a30", F: "rgba(235,235,215,0.65)", L: "#fff8e0", E: "#101010", W: "#ffffff" },
				{ B: "#f0c040", D: "#9a7010", S: "#a06010", F: "rgba(255,220,120,0.65)", L: "#fff0b0", E: "#101010", W: "#ffffff" },
				{ B: "#b8b8c8", D: "#505060", S: "#111118", F: "rgba(60,60,80,0.6)", L: "#e0e0f0", E: "#101010", W: "#ffffff" }
			]
		},

		puffer: {
			name: "Pufferfish",
			sprite: [
				".....DDDDD.....",
				"...DDBBSBBDD...",
				"..DBSBBBBSBBD..",
				"FFDBBBSBBBBWED.",
				"FFBBSBBBBSBEEBD",
				"FFDBBBBSBBBBBBD",
				"FFDLLLLLLLLLLD.",
				"..DLLLLLLLLLD..",
				"...DDLLLLLDD...",
				".....DDDDD.....",
				"......F.F......"
			],
			tail: 2,
			speed: 7,
			agility: 1.0,
			zone: [0.3, 0.95],
			puffs: true,
			palettes: [
				{ B: "#d8c060", D: "#7a6420", S: "#5a4a20", L: "#fff8e0", F: "#c0a040", E: "#101010", W: "#ffffff" },
				{ B: "#90b0a0", D: "#40584a", S: "#2a3a30", L: "#f0fff8", F: "#80a090", E: "#101010", W: "#ffffff" }
			]
		},

		betta: {
			name: "Betta",
			sprite: [
				".......FFFFFF.........",
				"..F...FFFFFFFF........",
				".FFF.FFFFFFFFFF.......",
				"FFFFFFFFDDDDDDDD......",
				"FFFFFFFDBBBBBBBBDD....",
				"FFFFFFDBBBBBBBBBBWED..",
				"FFFFFFDBBBBBBBBBBEEBD.",
				"FFFFFFDBBBBBBBBBBBBBBD",
				"FFFFFFFDBBBBBBBBBBBDD.",
				"FFFFFFFFDDBBBBBBDDD...",
				".FFFFFFFFFDDFFDD......",
				"..FFF.FFFFFFFFF.......",
				"......FFFFFFFF........",
				".......FFFF.FF........",
				"........FF............"
			],
			tail: 6,
			speed: 8,
			agility: 1.1,
			zone: [0.08, 0.55],
			palettes: [
				{ B: "#e0203a", D: "#7a0a18", F: "rgba(255,40,80,0.75)", E: "#100608", W: "#ffffff" },
				{ B: "#2050ff", D: "#0a2080", F: "rgba(70,130,255,0.75)", E: "#060810", W: "#ffffff" },
				{ B: "#9030d0", D: "#4a1070", F: "rgba(210,90,255,0.75)", E: "#0a0610", W: "#ffffff" }
			]
		},

		tang: {
			name: "Blue tang",
			sprite: [
				"......DDDDDD......",
				"....DDBBBBBBDD....",
				"...DBBDDDDDBBBD...",
				"AA.DBDDBBBBDDBBD..",
				"AAADBDBBBBBBBDWED.",
				"AAAABBBBBBBBBBEEBD",
				"AAAABBBBBBBBBBBBBD",
				"AAADBBDDDDBBBBBBD.",
				"AA.DBBBBBDDDDBBD..",
				"...DBBBBBBBBBBD...",
				"....DDBBBBBBDD....",
				"......DDDDDD......"
			],
			tail: 4,
			speed: 16,
			agility: 1.8,
			zone: [0.15, 0.75],
			palettes: [
				{ B: "#2a60ff", D: "#0c1438", A: "#ffd020", F: "#3a70ff", E: "#05050a", W: "#ffffff" },
				{ B: "#ffd020", D: "#8a6400", A: "#ffffff", F: "#ffe060", E: "#05050a", W: "#ffffff" }
			]
		},

		jellyfish: {
			name: "Jellyfish",
			kind: "jelly",
			frames: [
				[
					"....BBBBB....",
					"..BBLLLLLBB..",
					".BLWWLLLLLLB.",
					"BLWLLLLLLLLLB",
					"BLLLLLLLLLLLB",
					"BBBBBBBBBBBBB",
					".S.S.SSS.S.S.",
					".F..FS.SF..F.",
					"..F.F.S.F.F..",
					"..F..FS.F..F.",
					".F..F.S..F.F.",
					".F..F....F...",
					"..F..F..F..F.",
					"..F..F...F...",
					"...F....F....",
					"............."
				],
				[
					"....BBBBB....",
					"...BLLLLLB...",
					"..BLWWLLLLB..",
					"..BWLLLLLLB..",
					"..BLLLLLLLB..",
					"..BBBBBBBBB..",
					"...S.SSS.S...",
					"...F.FSF.F...",
					"...F.FSF.F...",
					"...F.FSF.F...",
					"..F..F.F..F..",
					"..F..F.F..F..",
					"...F.F..F.F..",
					"...F..F.F....",
					"....F....F...",
					"....F........"
				]
			],
			speed: 4,
			zone: [0.05, 0.65],
			palettes: [
				{ B: "rgba(255,140,215,0.85)", L: "rgba(255,205,240,0.55)", W: "rgba(255,255,255,0.9)", S: "rgba(255,120,200,0.8)", F: "rgba(255,170,230,0.45)" },
				{ B: "rgba(130,195,255,0.85)", L: "rgba(200,235,255,0.55)", W: "rgba(255,255,255,0.9)", S: "rgba(110,170,255,0.8)", F: "rgba(160,210,255,0.45)" }
			]
		},

		crab: {
			name: "Crab",
			kind: "crab",
			frames: [
				[
					".BB.......BB.",
					"BB.B.E.E.B.BB",
					".BBB.D.D.BBB.",
					"...DBBBBBD...",
					"..DBBBBBBBD..",
					"..BBBBBBBBB..",
					".D.D.D.D.D.D.",
					"D.D...D...D.D"
				],
				[
					".BB.......BB.",
					"BB.B.E.E.B.BB",
					".BBB.D.D.BBB.",
					"...DBBBBBD...",
					"..DBBBBBBBD..",
					"..BBBBBBBBB..",
					".D.D.D.D.D.D.",
					".D..D...D..D."
				]
			],
			speed: 6,
			palettes: [
				{ B: "#e04a2a", D: "#8a2410", E: "#101010" },
				{ B: "#d08a30", D: "#7a4a14", E: "#101010" }
			]
		}
	};

	var CHEST = {
		closed: [
			"............",
			"............",
			".DDDDDDDDDD.",
			"DBBBBBBBBBBD",
			"DAAAAAAAAAAD",
			"DBBBBAABBBBD",
			"DBBBBAABBBBD",
			"DDDDDDDDDDDD"
		],
		open: [
			".DDDDDDDDDD.",
			"DBBBBBBBBBBD",
			"DGGWGGGGWGGD",
			"DGGGGGGGGGGD",
			"DAAAAAAAAAAD",
			"DBBBBAABBBBD",
			"DBBBBAABBBBD",
			"DDDDDDDDDDDD"
		],
		palette: { B: "#7a4a22", D: "#3b230f", A: "#e8c040", G: "#ffd84a", W: "#fffbe0" }
	};

	root.PixelAquariumSprites = {
		SPECIES: SPECIES,
		CHEST: CHEST,
		COLOR_KEYS: COLOR_KEYS
	};
})(typeof window !== "undefined" ? window : this);
