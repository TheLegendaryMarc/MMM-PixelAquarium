/* MagicMirror²
 * Module: MMM-PixelAquarium
 *
 * A pixel-art aquarium as fullscreen background.
 * MIT Licensed.
 */
/* global Module, Log, PixelAquarium */
Module.register("MMM-PixelAquarium", {
	// All options and their defaults are listed in aquarium/engine.js
	// (PixelAquarium.DEFAULTS) and documented in the README.
	// Anything you leave out of your config falls back to those defaults.
	defaults: {},

	getScripts: function () {
		return [this.file("aquarium/sprites.js"), this.file("aquarium/engine.js")];
	},

	getStyles: function () {
		return ["MMM-PixelAquarium.css"];
	},

	start: function () {
		this.wrapper = null;
		this.aquarium = null;
		Log.info("Starting module: " + this.name);
	},

	getDom: function () {
		// The canvas lives for the whole session: never rebuild it on updateDom().
		if (this.wrapper) return this.wrapper;

		var wrapper = document.createElement("div");
		wrapper.className = "pixel-aquarium";
		if (this.config.opacity !== undefined) wrapper.style.opacity = this.config.opacity;

		var canvas = document.createElement("canvas");
		wrapper.appendChild(canvas);
		this.wrapper = wrapper;

		try {
			this.aquarium = new PixelAquarium(canvas, this.config);
		} catch (e) {
			Log.error("[MMM-PixelAquarium] could not start: " + e);
		}
		return wrapper;
	},

	notificationReceived: function (notification, payload) {
		if (!this.aquarium) return;
		switch (notification) {
			case "DOM_OBJECTS_CREATED":
				this.aquarium.start();
				break;
			case "AQUARIUM_FEED":
				this.aquarium.feed(payload && payload.amount);
				break;
			case "AQUARIUM_PAUSE":
				this.aquarium.stop();
				break;
			case "AQUARIUM_RESUME":
				this.aquarium.start();
				break;
		}
	},

	suspend: function () {
		if (this.aquarium) this.aquarium.stop();
	},

	resume: function () {
		if (this.aquarium) this.aquarium.start();
	}
});
