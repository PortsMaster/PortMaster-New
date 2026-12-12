'use strict';

// Blackmoon Prophecy Remake: UltraMode7 compatibility.
//
// UltraMode7 (Blizzard, v2.1.1) draws Mode 7 maps by replacing the pixi-tilemap
// WebGL renderer with its own raw-GL shader path. PMJS renders tile layers
// natively and refuses replaced tile render methods, so with the plugin as-is
// every map (not only Mode 7 maps) fails to draw.
//
// This patch keeps the plugin loaded, so its script calls and plugin commands
// (UltraMode7.animatePitch, etc.) keep working, but turns Mode 7 off: those maps
// draw top-down like every other map. Every UltraMode7 render override is a
// pass-through while Mode 7 is off, so the stock methods are restored for PMJS.

(function() {
  var stock = null;

  function capture(target, names) {
    var methods = {};
    if (!target) return methods;
    names.forEach(function(name) {
      if (Object.prototype.hasOwnProperty.call(target, name)) methods[name] = target[name];
    });
    return { target: target, methods: methods };
  }

  PMJS.phases.on('beforePlugins', 'port.blackmoon.ultramode7-capture', function() {
    var tilemap = PIXI.tilemap || {};
    stock = [
      capture(Tilemap.prototype, ['initialize']),
      capture(typeof ShaderTilemap === 'function' && ShaderTilemap.prototype,
        ['updateTransform', '_createLayers', '_paintAllTiles']),
      capture(tilemap.RectTileLayer && tilemap.RectTileLayer.prototype,
        ['renderWebGL', 'renderWebGLCore', 'destroyVb']),
      capture(tilemap.TileRenderer && tilemap.TileRenderer.prototype,
        ['onContextChange', 'bindTextures', 'destroy', 'getShader', 'getVb'])
    ].filter(function(entry) { return entry && entry.target; });
  });

  PMJS.phases.on('afterGuestPlugins', 'port.blackmoon.ultramode7-flat', function() {
    if (typeof UltraMode7 === 'undefined' || !UltraMode7 || !Game_Map.prototype.setupUltraMode7) return;

    var restored = [];
    (stock || []).forEach(function(entry) {
      Object.keys(entry.methods).forEach(function(name) {
        if (entry.target[name] !== entry.methods[name]) {
          entry.target[name] = entry.methods[name];
          restored.push(name);
        }
      });
    });
    if (PIXI.tilemap && PIXI.tilemap.RectTileLayer) {
      delete PIXI.tilemap.RectTileLayer.prototype.ultraMode7Render;
      delete PIXI.tilemap.RectTileLayer.prototype.getUltraMode7Vb;
    }

    UltraMode7.isActive = function() { return false; };

    var setup = Game_Map.prototype.setupUltraMode7;
    Game_Map.prototype.setupUltraMode7 = function() {
      setup.apply(this, arguments);
      this._useUltraMode7 = false;
    };

    // Saves made with Mode 7 active (for example on the PC build) store the flag.
    var extract = DataManager.extractSaveContents;
    DataManager.extractSaveContents = function() {
      extract.apply(this, arguments);
      if ($gameMap) $gameMap._useUltraMode7 = false;
    };

    console.log('[blackmoon] UltraMode7 drawn top-down; restored ' + restored.length + ' stock render methods');
  });
})();
