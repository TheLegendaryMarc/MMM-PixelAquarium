# MMM-PixelAquarium

Ein animiertes Aquarium im Pixel-Art-Stil als Vollbild-Hintergrund für [MagicMirror²](https://magicmirror.builders/).

![Screenshot](screenshot.png)

- 9 Tierarten: Neonsalmler (schwimmen im Schwarm), Goldfisch, Clownfisch, Skalar, Kugelfisch (bläst sich ab und zu auf), Kampffisch, Doktorfisch, Qualle und Krabbe
- Pflanzen, die in der Strömung schwingen: Seegras, Kelp, Gras, Korallen und Anemonen
- Luftblasen aus Sprudelsteinen und einer Schatzkiste, die sich ab und zu öffnet
- Lichtstrahlen, Wasseroberfläche, Lichtmuster auf dem Sand, Schwebeteilchen und Vignette
- Fütterung: Futterflocken sinken ab und die Fische jagen ihnen nach
- Optional ein Tag-Nacht-Modus, der das Aquarium nachts abdunkelt und die Fische langsamer macht
- Alles ist einstellbar: Arten, Anzahl, Farben, Geschwindigkeit, Pixelgröße, FPS und jeder Effekt

## Läuft flüssig auf dem Raspberry Pi 4

Die Szene wird auf einer kleinen Leinwand gezeichnet (Bildschirmgröße geteilt durch `pixelScale`, bei Full HD also 480×270) und vom Browser hochskaliert. Wasser, Sand, Steine, Lichtstrahlen und jede Fisch-Animation werden einmal beim Start vorgerendert. Pro Frame entstehen keine neuen Objekte, die Bildrate ist begrenzt (Standard 30 FPS) und die Animation pausiert, wenn das Modul oder die Seite ausgeblendet ist.

Mit sechsfach gedrosselter CPU braucht ein Frame in Full HD etwa 7 ms, das Budget bei 30 FPS liegt bei 33 ms.

## Installation

```bash
cd ~/MagicMirror/modules
git clone https://github.com/TheLegendaryMarc/MMM-PixelAquarium.git
```

Es gibt keine Abhängigkeiten, `npm install` ist nicht nötig.

## Konfiguration

Minimal, in `config/config.js`:

```js
{
	module: "MMM-PixelAquarium",
	position: "fullscreen_below"
},
```

Ein ausführlicheres Beispiel:

```js
{
	module: "MMM-PixelAquarium",
	position: "fullscreen_below",
	config: {
		pixelScale: 4,
		fps: 30,
		speed: 1,
		opacity: 0.85,

		fish: [
			{ type: "neon", count: 12 },
			{ type: "goldfish", count: 3 },
			{ type: "clownfish", count: 2 },
			{ type: "angelfish", count: 2, colors: { body: "#f0c040" } },
			{ type: "betta", count: 1, colors: { body: "#2050ff", fin: "rgba(70,130,255,0.75)" } },
			{ type: "puffer", count: 1 },
			{ type: "jellyfish", count: 2, speed: 0.8 },
			{ type: "crab", count: 2 }
		],

		plants: { seaweed: 8, kelp: 2, coral: 4 },

		waterTop: "#0d5a8c",
		waterBottom: "#04182c",

		autoFeedInterval: 120,

		dayNight: true,
		nightStart: 23,
		nightEnd: 6
	}
},
```

Tipp: Damit die Texte der anderen Module gut lesbar bleiben, hilft `opacity` (z. B. `0.7`) oder etwas dunklere Wasserfarben.

### Allgemein

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `pixelScale` | `4` | Bildschirmpixel pro Art-Pixel. Größer heißt gröber und schneller. Für 4K-Bildschirme `8` nehmen. |
| `fps` | `30` | Maximale Bildrate. `20` spart auf dem Pi noch mehr Leistung, `60` ist noch flüssiger. |
| `speed` | `1` | Globale Geschwindigkeit aller Animationen (Fische, Blasen, Teilchen). |
| `opacity` | `1` | Deckkraft des ganzen Aquariums (0 bis 1). |
| `seed` | `null` | Zahl für ein immer gleiches Layout von Pflanzen und Steinen. `null` heißt bei jedem Start zufällig. |
| `pauseWhenHidden` | `true` | Animation anhalten, wenn die Seite nicht sichtbar ist. |
| `showFps` | `false` | Zeigt oben links die aktuelle Bildrate an, praktisch zum Testen. |

### Fische

`fish` ist eine Liste. Jeder Eintrag hat:

| Feld | Beschreibung |
| --- | --- |
| `type` | `neon`, `goldfish`, `clownfish`, `angelfish`, `puffer`, `betta`, `tang`, `jellyfish` oder `crab` |
| `count` | Anzahl (Standard `1`) |
| `speed` | Geschwindigkeitsfaktor nur für diesen Eintrag (Standard `1`) |
| `colors` | Optionale eigene Farben, siehe unten |
| `zone` | Optional, in welcher Tiefe die Art schwimmt, als Anteil der Wasserhöhe, z. B. `[0.1, 0.5]` für die obere Hälfte |

Ohne `colors` bekommt jeder Fisch zufällig eine der eingebauten Farbvarianten (Goldfische gibt es z. B. in Orange, Weiß-Orange und Rot, Kampffische in Rot, Blau und Lila). Die Neonsalmler eines Eintrags schwimmen immer zusammen im Schwarm.

Mögliche Farbnamen in `colors`: `body`, `shade` (Umriss/Schatten), `belly`, `fin`, `stripe`, `accent`, `eye`, `highlight`. Wenn du nur `body` angibst, werden Schatten, Bauch und Flossen passend dazu berechnet. Erlaubt sind Hex-Farben (`"#ff8800"`) und `rgba(...)` für durchsichtige Flossen.

Standard:

```js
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
]
```

### Pflanzen und Deko

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `plants` | `{ seaweed: 7, kelp: 2, grass: 16, coral: 3, anemone: 2 }` | Anzahl je Pflanzenart. Du musst nur die Arten angeben, die du ändern willst, `0` entfernt eine Art. |
| `plantSway` | `1` | Wie stark die Pflanzen schwingen (`0` = still). |
| `seaweedColors` | `["#1f7a3a", "#2fae4e", "#6ad46a"]` | Seegras: dunkel, mittel, hell |
| `kelpColors` | `["#4a5a1a", "#7a8a2a", "#b0b84a"]` | Kelp: Stängel, Blätter, Glanzlicht |
| `grassColors` | `["#2a8a3a", "#48b048", "#80d860"]` | Gras: zwei Halmfarben und Spitzen |
| `coralColors` | `["#ff6a8a", "#ff9a4a", "#b06aff", "#ffd24a"]` | Jede Koralle nimmt zufällig eine davon. |
| `anemoneColors` | `["#ff7ab0", "#c08aff", "#ffa060"]` | Jede Anemone nimmt zufällig eine davon. |
| `rocks` | `4` | Anzahl Steine |
| `rockColor` | `"#6a6a78"` | Grundfarbe der Steine |
| `chest` | `true` | Schatzkiste, die sich ab und zu öffnet und Blasen ausstößt |

### Wasser und Sand

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `waterTop` | `"#0d5a8c"` | Wasserfarbe oben |
| `waterBottom` | `"#04182c"` | Wasserfarbe unten |
| `sandColor` | `"#d2b070"` | Sandfarbe |
| `sandShadow` | `"#8a6a3a"` | Dunkle Sandfarbe nach unten hin |
| `sandHeight` | `0.12` | Höhe des Sandbodens als Anteil der Bildschirmhöhe |
| `dithering` | `true` | Pixel-Raster bei Farbverläufen (typischer Retro-Look) |
| `backgroundSilhouettes` | `true` | Hügel und Pflanzen-Silhouetten im Hintergrund |

### Effekte

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `bubbles` | `true` | Luftblasen an/aus |
| `bubblers` | `2` | Anzahl Sprudelsteine |
| `bubbleRate` | `1` | Wie viele Blasen die Sprudelsteine erzeugen (Faktor) |
| `fishBubbles` | `true` | Fische lassen ab und zu eine Blase steigen |
| `lightRays` | `true` | Lichtstrahlen von oben |
| `lightRayCount` | `5` | Anzahl Lichtstrahlen |
| `lightRayColor` | `"#c8ecff"` | Farbe der Lichtstrahlen |
| `lightRayIntensity` | `0.14` | Helligkeit der Lichtstrahlen (0 bis 1) |
| `surface` | `true` | Bewegte Wasseroberfläche |
| `caustics` | `true` | Lichtmuster auf dem Sand |
| `particles` | `true` | Schwebeteilchen im Wasser |
| `particleCount` | `40` | Anzahl Schwebeteilchen |
| `vignette` | `true` | Dunklere Bildränder |

### Füttern

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `feeding` | `true` | Fütterung erlauben |
| `autoFeedInterval` | `0` | Automatisch alle X Minuten füttern, `0` = aus |
| `foodAmount` | `12` | Anzahl Futterflocken pro Fütterung |

Füttern geht auch per Notification von anderen Modulen, z. B. über MMM-Remote-Control oder einen Knopf:

```js
this.sendNotification("AQUARIUM_FEED");               // Standardmenge
this.sendNotification("AQUARIUM_FEED", { amount: 20 });
this.sendNotification("AQUARIUM_PAUSE");
this.sendNotification("AQUARIUM_RESUME");
```

### Tag und Nacht

| Option | Standard | Beschreibung |
| --- | --- | --- |
| `dayNight` | `false` | Nachts abdunkeln und Fische langsamer schwimmen lassen |
| `nightStart` | `22` | Beginn der Nacht (Stunde, 0 bis 23) |
| `nightEnd` | `7` | Ende der Nacht (Stunde, 0 bis 23) |
| `nightDim` | `0.55` | Wie stark nachts abgedunkelt wird (0 bis 1) |

## Vorschau ohne MagicMirror

`demo.html` im Browser öffnen. Optionen lassen sich über die URL setzen, z. B. `demo.html?pixelScale=3&fps=60&showFps=true`. Ein Klick oder die Taste `F` füttert die Fische.

## Performance-Tipps für den Pi

- `fps: 20` bis `30` reicht für ruhige Bewegungen völlig aus.
- Bei 4K-Bildschirmen `pixelScale: 8` nehmen, dann ist die Leinwand genauso klein wie bei Full HD mit `4`.
- Hardware-Beschleunigung von Electron nicht abschalten.
- Wenn es trotzdem ruckelt: `particles`, `caustics` und `vignette` auf `false` setzen und weniger Pflanzen verwenden.
