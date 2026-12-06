// BEGIN runtime-engine
globalThis.PMJS_RUNTIME_ENGINE = "mv";
// END runtime-engine

// BEGIN detected-game
globalThis.PMJS_RUNTIME_GAME = {"engine":"mv","engineVersion":"1.6.1","pixiPath":"js/libs/pixi.js","pixiVersion":"4.5.4","pixiTilemapPath":"js/libs/pixi-tilemap.js"};
// END detected-game

// BEGIN config.json
globalThis.PMJS_GAME_CONFIG = {
  "title": "Blackmoon Prophecy Remake",
  "display": {
    "width": 816,
    "height": 624
  },
  "fonts": {
    "GameFont": "fonts/DePixelHalbfett.ttf"
  }
};
// END config.json

// BEGIN js/pmjs-core/config.js
globalThis.PMJS = globalThis.PMJS || {};
PMJS.config = globalThis.PMJS_GAME_CONFIG || {};

(function() {
  var steam = Object.assign({}, PMJS.config.steam);
  if (steam.provider === undefined) {
    steam.provider = typeof NativeHost !== 'undefined' && NativeHost.greenworks ? 'greenworks' : 'portable';
  }
  PMJS.config.steam = steam;
})();
// END js/pmjs-core/config.js

// BEGIN js/pmjs-core/intl-warmup.js
function warmIntl(config) {
  if (!config) return;
  if (config.numberEn) (1234567).toLocaleString('en');
  if (config.dateEn) new Date(0).toLocaleDateString('en');
  if (config.collatorEn) 'b'.localeCompare('a', 'en');
}

warmIntl(PMJS.config.intlWarmup);
// END js/pmjs-core/intl-warmup.js

// BEGIN js/pmjs-core/optimizations.js
// Per-optimization compatibility controls.
//
// Required runtime capabilities are never gated here. Optimizations are
// default-enabled accelerators with an ordinary/reference fallback.
//
// This module owns disable policy, effective state, validation, diagnostics,
// and registry lifetime. Implementations are registered by their owning
// module: pmjs-pixi4 and pmjs-mv register shared caches, and pmjs-plugins registers
// plugin accelerators. Core never catalogs game plugins.
//
// Requested disables (configuration, then PMJS_DISABLE_OPT) may precede
// registration. finalize() rejects unresolved IDs and freezes registration
// before game boot. Lifecycle: module evaluation -> plugin setup hooks ->
// afterPlugins -> beforeBoot (last registration seam) -> finalize().
//
// An owner must register an optimization only when disabling it genuinely
// bypasses the accelerator and reaches its verified ordinary fallback.
// Runtime guards report rejected uses through reportFallback(id, reason, detail).
// Reasons are stable owner-defined strings, logged once per ID/reason without
// changing policy. Normal cache misses and work outside the accelerator's scope
// stay quiet. dump() exposes fallbackReasons and fallbackCounts separately from
// a global refusalReason.

(function() {
function pmjsOptimizationEnv(name) {
  try {
    if (typeof NativeHost !== 'undefined' && NativeHost.runtime &&
        typeof NativeHost.runtime.env === 'function') {
      return NativeHost.runtime.env(name);
    }
  } catch (_) {}
  return undefined;
}

function pmjsOptimizationParseList(value) {
  if (value === undefined || value === null) return [];
  var text = String(value);
  var seen = Object.create(null);
  var result = [];
  text.split(',').forEach(function(raw) {
    var id = raw.trim();
    if (!id || seen[id]) return;
    seen[id] = true;
    result.push(id);
  });
  return result;
}

function pmjsOptimizationConfigDisables() {
  var config = PMJS.config;
  var disables = config.disableOptimizations;
  if (disables === undefined) return [];
  if (!Array.isArray(disables)) {
    throw new Error('PMJS disableOptimizations must be an array of optimization IDs');
  }
  var seen = Object.create(null);
  disables.forEach(function(id) {
    if (typeof id !== 'string' || !id) {
      throw new Error('PMJS disableOptimizations must be an array of unique nonempty strings');
    }
    if (seen[id]) {
      throw new Error('PMJS disableOptimizations must be an array of unique nonempty strings');
    }
    seen[id] = true;
  });
  return disables.slice();
}

// Requested disables, parsed at load and kept pending until owners register.
// disabledBy per id: null (enabled default) | 'configuration' | 'PMJS_DISABLE_OPT'.
var pmjsOptimizationConfigDisabled = Object.create(null);
var pmjsOptimizationEnvDisabled = Object.create(null);
var pmjsOptimizationStates = Object.create(null);
var pmjsOptimizationFinalized = false;

pmjsOptimizationConfigDisables().forEach(function(id) {
  pmjsOptimizationConfigDisabled[id] = true;
});
pmjsOptimizationParseList(pmjsOptimizationEnv('PMJS_DISABLE_OPT')).forEach(function(id) {
  pmjsOptimizationEnvDisabled[id] = true;
});

function pmjsOptimizationState(id) {
  var state = pmjsOptimizationStates[id];
  if (!state) {
    throw new Error('Unknown PMJS optimization: ' + id);
  }
  return state;
}

function pmjsLogOptimizationPolicy() {
  var diagnostics = pmjsOptimizationEnv('PMJS_OPT_DIAGNOSTICS') === '1';
  var bootDiagnostics = pmjsOptimizationEnv('PMJS_BOOT_DIAGNOSTICS') === '1';
  if (!diagnostics && !bootDiagnostics) return;
  Object.keys(pmjsOptimizationStates).forEach(function(id) {
    var state = pmjsOptimizationStates[id];
    if (!diagnostics && state.enabled) return;
    try {
      console.log('[pmjs-opt] ' + id + ' ' + PMJS.optimizations.reason(id));
    } catch (_) {}
  });
}

globalThis.PMJS = globalThis.PMJS || {};
PMJS.optimizations = {
  register: function(definition) {
    var id = definition && definition.id;
    if (pmjsOptimizationFinalized) {
      throw new Error('PMJS optimizations are finalized; cannot register: ' + id);
    }
    if (!definition || typeof id !== 'string' || !id) {
      throw new Error('PMJS optimization registration requires a nonempty string id');
    }
    if (typeof definition.owner !== 'string' || !definition.owner) {
      throw new Error('PMJS optimization registration requires a nonempty string owner: ' + id);
    }
    if (typeof definition.fallback !== 'string' || !definition.fallback) {
      throw new Error('PMJS optimization registration requires a nonempty string fallback: ' + id);
    }
    if (pmjsOptimizationStates[id]) {
      throw new Error('PMJS optimization already registered: ' + id);
    }
    var disabledBy = pmjsOptimizationEnvDisabled[id] ? 'PMJS_DISABLE_OPT' :
      (pmjsOptimizationConfigDisabled[id] ? 'configuration' : null);
    pmjsOptimizationStates[id] = { enabled: disabledBy === null,
      disabledBy: disabledBy, owner: definition.owner,
      fallback: definition.fallback, fallbackReasons: Object.create(null) };
  },
  isEnabled: function(id) {
    return pmjsOptimizationState(id).enabled;
  },
  reason: function(id) {
    var state = pmjsOptimizationState(id);
    if (state.enabled) return 'enabled';
    if (state.disabledBy === 'refusal') {
      return 'refused: ' + state.refusalReason;
    }
    return 'disabled by ' + state.disabledBy;
  },
  refuse: function(id, reason) {
    if (pmjsOptimizationFinalized) {
      throw new Error('PMJS optimizations are finalized; cannot refuse: ' + id);
    }
    var state = pmjsOptimizationState(id);
    if (typeof reason !== 'string' || !reason) {
      throw new Error('PMJS optimization refusal requires a nonempty string reason: ' + id);
    }
    if (!state.enabled) return state.disabledBy;
    state.enabled = false;
    state.disabledBy = 'refusal';
    state.refusalReason = reason;
    try {
      console.warn('[pmjs-opt] ' + id + ' refused: ' + reason +
        '; fallback: ' + state.fallback);
    } catch (_) {}
    return state.disabledBy;
  },
  // A rejected use does not disable other eligible objects or change boot policy.
  reportFallback: function(id, reason, detail) {
    var state = pmjsOptimizationState(id);
    if (typeof reason !== 'string' || !reason) {
      throw new Error('PMJS optimization fallback requires a nonempty string reason: ' + id);
    }
    if (!state.enabled) return;
    var count = state.fallbackReasons[reason] || 0;
    state.fallbackReasons[reason] = count + 1;
    if (count) return;
    try {
      var message = '[pmjs-opt] ' + id + ' refused for this use: ' + reason;
      if (detail) {
        try { message += ' (' + String(detail.message || detail) + ')'; } catch (_) {}
      }
      console.warn(message + '; fallback: ' + state.fallback);
    } catch (_) {}
  },
  ids: function() {
    return Object.keys(pmjsOptimizationStates);
  },
  dump: function() {
    return Object.keys(pmjsOptimizationStates).map(function(id) {
      var state = pmjsOptimizationStates[id];
      return { id: id, owner: state.owner, fallback: state.fallback,
        enabled: state.enabled, disabledBy: state.disabledBy,
        refusalReason: state.refusalReason || null,
        fallbackReasons: Object.keys(state.fallbackReasons),
        fallbackCounts: { ...state.fallbackReasons } };
    });
  },
  finalize: function() {
    if (pmjsOptimizationFinalized) return;
    var seen = Object.create(null);
    var unknown = [];
    Object.keys(pmjsOptimizationConfigDisabled)
      .concat(Object.keys(pmjsOptimizationEnvDisabled)).forEach(function(id) {
        if (seen[id] || pmjsOptimizationStates[id]) return;
        seen[id] = true;
        unknown.push(id);
      });
    if (unknown.length) {
      throw new Error('Unknown PMJS optimization: ' + unknown.join(', '));
    }
    pmjsOptimizationFinalized = true;
    pmjsLogOptimizationPolicy();
  }
};
})();
// END js/pmjs-core/optimizations.js

// BEGIN js/pmjs-core/compatibility.js
(function() {
var nativeCompatibilityHits = Object.create(null);
var renderCompatibilityHits = 0;
var nativeCompatibilityObservations = Object.create(null);
var nativeCompatibilityStrict =
  NativeHost.runtime.env('PMJS_STRICT_COMPAT') === '1';
var nativeCompatibilityVerbose =
  NativeHost.runtime.env('PMJS_COMPAT_VERBOSE') === '1';
function nativeCompatibilityHit(capability, detail) {
  var count = (nativeCompatibilityHits[capability] || 0) + 1;
  nativeCompatibilityHits[capability] = count;
  if (capability.indexOf('render.') === 0) renderCompatibilityHits++;
  if (count === 1) {
    var message = '[pmjs-compat] ' + capability + (detail ? ': ' + String(detail) : '');
    if (typeof console !== 'undefined' && console.warn) {
      console.warn(message);
      if (nativeCompatibilityVerbose) {
        console.warn(new Error().stack || '');
      }
    } else if (typeof console !== 'undefined' && console.log) {
      console.log(message);
      if (nativeCompatibilityVerbose) {
        console.log(new Error().stack || '');
      }
    }
  }
  if (nativeCompatibilityStrict) {
    throw new Error('unsupported native capability: ' + capability +
      (detail ? ': ' + String(detail) : ''));
  }
}

function nativeCompatibilityObserved(capability, detail) {
  var details = nativeCompatibilityObservations[capability];
  if (!details) details = nativeCompatibilityObservations[capability] = [];
  if (details.length >= 16) return;
  var text = detail ? String(detail) : '';
  if (details.indexOf(text) !== -1) return;
  details.push(text);
  var event = {
    capability: capability,
    detail: detail || '',
    frame: typeof Graphics === 'function' ? Graphics.frameCount : 0
  };
  console.log('[pmjs-compat] ' + JSON.stringify(event));
}

PMJS.compat = {
  hit: nativeCompatibilityHit,
  audit: nativeCompatibilityStrict || nativeCompatibilityVerbose,
  observed: nativeCompatibilityObserved,
  count: function(prefix) {
    if (prefix === 'render.') return renderCompatibilityHits;
    var total = 0;
    for (var capability in nativeCompatibilityHits) {
      if (!prefix || capability.indexOf(prefix) === 0) {
        total += nativeCompatibilityHits[capability];
      }
    }
    return total;
  },
  dump: function() { return Object.assign({}, nativeCompatibilityHits); }
};
})();
// END js/pmjs-core/compatibility.js

// BEGIN js/pmjs-core/methods.js
'use strict';

(function() {
  var sourceOf = Function.prototype.call.bind(Function.prototype.toString);
  var methods = Object.create(null);
  var order = [];
  var installed = false;
  var installationError = null;
  var installationFailed = false;

  function fail(message) {
    throw new Error('PMJS methods: ' + message);
  }

  function targetOf(record) {
    return record.getTarget() || null;
  }

  function methodSnapshot(record) {
    try {
      var target = targetOf(record);
      var owner = target;
      while (owner) {
        var descriptor = Object.getOwnPropertyDescriptor(owner, record.method);
        if (descriptor) return { target: target, owner: owner, descriptor: descriptor };
        owner = Object.getPrototypeOf(owner);
      }
      return { target: target, owner: null, descriptor: {} };
    } catch (_) {
      // Missing diagnostic evidence must not change guest plugin execution.
      return null;
    }
  }

  function sameSnapshot(before, after) {
    if (before.target !== after.target || before.owner !== after.owner) return false;
    return ['value', 'get', 'set', 'writable', 'enumerable', 'configurable'].every(function(key) {
      return before.descriptor[key] === after.descriptor[key];
    });
  }

  function register(definition, mode) {
    var def = definition || {};
    if (typeof def.key !== 'string' || !def.key ||
        typeof def.id !== 'string' || !def.id ||
        typeof def.method !== 'string' || !def.method ||
        typeof def.getTarget !== 'function' ||
        typeof def[mode === 'wrap' ? 'wrap' : 'replace'] !== 'function') {
      fail('invalid ' + mode + ' registration');
    }
    if (methods[def.key]) fail('method already registered: ' + def.key);
    if (installed) fail('method registered after install: ' + def.key);
    methods[def.key] = {
      key: def.key, id: def.id, method: def.method,
      getTarget: def.getTarget, mode: mode,
      build: mode === 'wrap' ? def.wrap : def.replace,
      state: 'pending', reason: 'registered', mutations: []
    };
    order.push(def.key);
    return def.id;
  }

  function installRecord(record) {
    try {
      var target = targetOf(record);
      var original = target ? target[record.method] : undefined;
      if (!target || typeof original !== 'function') {
        record.state = 'skipped';
        record.reason = target ? 'method is not a function' : 'target unavailable';
        return record.state;
      }
      var replacement = record.build(original);
      if (typeof replacement !== 'function') {
        fail(record.id + ' did not return a function');
      }
      target[record.method] = replacement;
      if (target[record.method] !== replacement) {
        fail(record.id + ' replacement did not become the effective method');
      }
      record.state = 'installed';
      record.reason = 'installed';
    } catch (error) {
      record.state = 'failed';
      installationError = error;
      installationFailed = true;
      try { record.reason = String((error && error.message) || error); }
      catch (_) { record.reason = 'unprintable installation error'; }
      throw error;
    }
    return record.state;
  }

  globalThis.PMJS = globalThis.PMJS || {};
  PMJS.methods = {
    sourceOf: sourceOf,

    // Exact source strings or SHA-256 digests; callers also guard mutable dependencies.
    matchesSource: function(fn, expected) {
      if (typeof fn !== 'function') return false;
      var source = sourceOf(fn);
      var accepted = Array.isArray(expected) ? expected : [expected];
      if (accepted.includes(source)) return true;
      if (typeof globalThis.__pmjsBuiltinRequire !== 'function') return false;
      var digest = __pmjsBuiltinRequire('crypto').createHash('sha256')
        .update(source).digest('hex');
      return accepted.includes(digest);
    },

    wrap: function(definition) { return register(definition, 'wrap'); },
    own: function(definition) { return register(definition, 'own'); },

    install: function() {
      if (installationFailed) throw installationError;
      if (installed) return [];
      installed = true;
      return order.map(function(key) {
        return { key: key, state: installRecord(methods[key]) };
      });
    },

    beginPlugin: function(pluginName) {
      var token = { name: String(pluginName), snapshots: Object.create(null) };
      order.forEach(function(key) { token.snapshots[key] = methodSnapshot(methods[key]); });
      return token;
    },

    endPlugin: function(token, options) {
      if (!token || typeof token.name !== 'string' || !token.snapshots) {
        fail('endPlugin requires a token from beginPlugin');
      }
      order.forEach(function(key) {
        var before = token.snapshots[key];
        var after = methodSnapshot(methods[key]);
        if (!before || !after || sameSnapshot(before, after)) return;
        methods[key].mutations.push({
          plugin: token.name, failed: !!(options && (options.failed || options.error))
        });
      });
      return token.name;
    },

    dump: function() {
      return order.map(function(key) {
        var record = methods[key];
        return {
          key: key, id: record.id, mode: record.mode,
          state: record.state, reason: record.reason,
          mutations: record.mutations.map(function(mutation) {
            return { plugin: mutation.plugin, failed: mutation.failed };
          })
        };
      });
    }
  };
})();
// END js/pmjs-core/methods.js

// BEGIN js/pmjs-rpgmaker/lifecycle.js
'use strict';

(function() {
  var registry = Object.create(null);
  var fired = Object.create(null);
  var failures = Object.create(null);

  function on(name, owner, callback) {
    if (typeof owner === 'function') {
      callback = owner;
      owner = 'anonymous';
    }
    if (typeof callback !== 'function') return;
    if (failures[name]) throw failures[name];
    if (fired[name]) {
      try { callback(); } catch (error) {
        console.error('[pmjs] error running late phase ' + name +
          ' (owner ' + owner + '):', error);
        failures[name] = error;
        throw error;
      }
      return;
    }
    (registry[name] || (registry[name] = [])).push({
      owner: owner, callback: callback
    });
  }

  function emit(name) {
    if (failures[name]) throw failures[name];
    if (fired[name]) return false;
    fired[name] = true;
    var entries = registry[name] || [];
    delete registry[name];
    entries.forEach(function(entry) {
      try { entry.callback(); } catch (error) {
        console.error('[pmjs] error running phase ' + name +
          ' (owner ' + entry.owner + '):', error);
        failures[name] = error;
        throw error;
      }
    });
    return true;
  }

  globalThis.PMJS = globalThis.PMJS || {};
  PMJS.phases = { on: on, emit: emit };
})();
// END js/pmjs-rpgmaker/lifecycle.js

// BEGIN js/pmjs-rpgmaker/plugins.js
'use strict';

(function() {
  var originalManifest = null;
  var effectiveManifest = null;
  var guests = Object.create(null);
  var order = [];
  var loadSequence = 0;
  var callbacks = Object.create(null);
  var loadingCallbacks = Object.create(null);
  var finished = false;
  var bootError = null;
  var optimizationRequirements = [];

  function key(name) {
    var value = String(name).replace(/\.js$/i, '');
    // MZ registers script names and parameters by filename even when the
    // manifest stores a subdirectory. MV retains the complete plugin name.
    if (globalThis.PMJS_RUNTIME_ENGINE === 'mz') value = value.split('/').pop();
    return value.toLowerCase();
  }

  function copyManifest(records) {
    return (Array.isArray(records) ? records : []).filter(function(record) {
      return record && typeof record.name === 'string' && record.name;
    }).map(function(record) {
      return { name: record.name, status: record.status !== false };
    });
  }

  function guest(name) {
    var canonical = key(name);
    if (!guests[canonical]) {
      guests[canonical] = {
        id: 'game:' + canonical, key: canonical,
        name: String(name).replace(/\.js$/i, ''), enabled: true,
        state: 'discovered', reason: 'loaded without manifest entry',
        loadOrder: null, error: null
      };
      order.push(canonical);
    }
    return guests[canonical];
  }

  function invokeCallback(plugin, owner, callback, phase, receiver) {
    try { Reflect.apply(callback, receiver, []); } catch (error) {
      console.error('[pmjs] error running ' + phase + ' callback for ' + plugin +
        ' (owner ' + owner + '):', error);
      throw error;
    }
  }

  function loaded(name) {
    var entry = guest(name);
    entry.state = 'loaded';
    entry.reason = 'loaded via PluginManager.setup';
    entry.loadOrder = loadSequence++;
    var listeners = callbacks[entry.key] || [];
    delete callbacks[entry.key];
    listeners.forEach(function(listener) {
      invokeCallback(entry.key, listener.owner, listener.callback, 'loaded', listener);
    });
  }

  function failed(name, error) {
    var entry = guest(name);
    entry.state = 'failed';
    entry.reason = 'failed during setup';
    try { entry.error = String((error && error.message) || error); }
    catch (_) { entry.error = 'unprintable plugin error'; }
  }

  function isLoaded(name) {
    var entry = guests[key(name)];
    return !!entry && entry.state === 'loaded';
  }

  function reportRuntime() {
    var snapshot = PMJS.plugins.dump();
    var counts = snapshot.counts;
    console.log('[pmjs] guest plugins: ' + counts.total +
      ' manifest, ' + counts.loaded + ' loaded' +
      (counts.disabled ? ', ' + counts.disabled + ' disabled' : '') +
      (counts.unloaded ? ', ' + counts.unloaded + ' UNLOADED' : '') +
      (counts.failed ? ', ' + counts.failed + ' FAILED' : ''));
    snapshot.guest.forEach(function(entry) {
      if (entry.state === 'loaded' || entry.state === 'discovered') return;
      console.log('[pmjs]   ' + entry.name + ' ' + entry.state +
        (entry.reason ? ' (' + entry.reason + ')' : ''));
    });
    if (snapshot.original.join('|') !== snapshot.effective.join('|')) {
      console.log('[pmjs]   original manifest differs from effective plan');
      console.log('[pmjs]     original: ' + snapshot.original.join(', '));
      console.log('[pmjs]     effective: ' + snapshot.effective.join(', '));
    }
    PMJS.methods.dump().forEach(function(method) {
      if (method.state === 'failed') {
        console.error('[pmjs] failed method installer ' + method.key + ': ' + method.reason);
      }
      if (method.mode !== 'own' || method.mutations.length === 0) return;
      console.log('[pmjs] owned method ' + method.key +
        ' superseded guest changes from ' + method.mutations.map(function(mutation) {
          return mutation.plugin;
        }).join(', '));
    });
  }

  function boot(installManagerHooks, afterPlugins) {
    if (bootError) throw bootError;
    try {
      installManagerHooks();
      PMJS.phases.emit('beforePlugins');
      PMJS.plugins.snapshotEffectiveManifest(
        (typeof $plugins !== 'undefined') ? $plugins : undefined);
      if (typeof $plugins !== 'undefined' && Array.isArray($plugins)) {
        PluginManager.setup($plugins);
      }
      PMJS.plugins.finish();
      PMJS.phases.emit('afterGuestPlugins');
      PMJS.phases.emit('afterPlugins');
      if (typeof afterPlugins === 'function') afterPlugins();
      PMJS.methods.install();
      reportRuntime();
      if (typeof nativeBootPhase === 'function') nativeBootPhase('plugins-loaded');
    } catch (error) {
      bootError = error;
      throw error;
    }
  }

  function loadManifest() {
    NativeHost.runtime.loadScript('js/plugins.js');
    PMJS.plugins.snapshotOriginalManifest(
      (typeof $plugins !== 'undefined') ? $plugins : undefined);
  }

  globalThis.PMJS = globalThis.PMJS || {};
  PMJS.plugins = PMJS.plugins || {};
  Object.assign(PMJS.plugins, {
    registerOptimization: function(name, definition) {
      if (finished) throw new Error('PMJS plugins: optimization registration after resolution');
      PMJS.optimizations.register(definition);
      optimizationRequirements.push({ plugin: key(name), id: definition.id });
    },

    snapshotOriginalManifest: function(records) {
      if (originalManifest) throw new Error('PMJS plugins: original manifest already captured');
      originalManifest = copyManifest(records);
      return originalManifest.length;
    },

    snapshotEffectiveManifest: function(records) {
      if (effectiveManifest) throw new Error('PMJS plugins: effective manifest already captured');
      effectiveManifest = copyManifest(records);
      effectiveManifest.forEach(function(record) {
        var entry = guest(record.name);
        entry.enabled = record.status;
        entry.reason = record.status ? 'in game manifest' : 'disabled in game manifest';
        entry.state = record.status ? 'discovered' : 'disabled';
      });
      return effectiveManifest.length;
    },

    onLoaded: function(name, owner, callback) {
      if (typeof owner === 'function') {
        callback = owner;
        owner = 'anonymous';
      }
      if (typeof callback !== 'function') return;
      var canonical = key(name);
      if (isLoaded(name)) {
        invokeCallback(canonical, owner, callback, 'loaded', undefined);
        return;
      }
      (callbacks[canonical] || (callbacks[canonical] = [])).push({
        owner: owner, callback: callback
      });
    },

    onLoading: function(name, owner, callback) {
      var canonical = key(name);
      if (finished || (guests[canonical] && guests[canonical].state !== 'discovered')) {
        throw new Error('PMJS plugins: loading callback registered after execution: ' + name);
      }
      if (typeof callback !== 'function') return;
      (loadingCallbacks[canonical] || (loadingCallbacks[canonical] = [])).push({
        owner: owner, callback: callback
      });
    },

    execute: function(name, load) {
      var token = null;
      var error = null;
      var loadFailed = false;
      try {
        token = PMJS.methods.beginPlugin(name);
        var listeners = loadingCallbacks[key(name)] || [];
        delete loadingCallbacks[key(name)];
        listeners.forEach(function(listener) {
          invokeCallback(key(name), listener.owner, listener.callback, 'loading', listener);
        });
        load();
      } catch (caught) {
        error = caught;
        loadFailed = true;
        failed(name, caught);
        throw caught;
      } finally {
        if (token) {
          try { PMJS.methods.endPlugin(token, { error: error, failed: loadFailed }); }
          catch (auditError) {
            if (!loadFailed) { failed(name, auditError); throw auditError; }
            // A secondary diagnostic cannot replace the original load failure.
            try { console.error('[pmjs] method audit failed for ' + name + ':', auditError); }
            catch (_) { /* The original load failure is already propagating. */ }
          }
        }
      }
      loaded(name);
      return true;
    },

    finish: function() {
      if (!effectiveManifest) throw new Error('PMJS plugins: effective manifest not captured');
      if (finished) return false;
      finished = true;
      order.forEach(function(canonical) {
        var entry = guests[canonical];
        if (entry.enabled && entry.state === 'discovered') {
          entry.state = 'unloaded';
          entry.reason = 'enabled in manifest but no load event observed';
        }
      });
      optimizationRequirements.forEach(function(requirement) {
        var entry = guests[requirement.plugin];
        if (!entry || entry.state !== 'loaded') {
          PMJS.optimizations.refuse(requirement.id,
            'required guest plugin ' + requirement.plugin + ' unavailable: ' +
            (entry ? entry.state : 'not discovered'));
        }
      });
      return true;
    },

    dump: function() {
      var list = order.map(function(canonical) {
        var entry = guests[canonical];
        return {
          id: entry.id, key: entry.key, name: entry.name,
          manifestEnabled: entry.enabled, state: entry.state,
          reason: entry.reason, loadOrder: entry.loadOrder, error: entry.error
        };
      });
      var counts = { total: list.length, loaded: 0, disabled: 0,
        unloaded: 0, failed: 0, discovered: 0 };
      list.forEach(function(entry) { counts[entry.state]++; });
      var original = originalManifest || effectiveManifest || [];
      return {
        manifestSeen: !!effectiveManifest,
        originalManifestSeen: !!originalManifest,
        guest: list, counts: counts,
        original: original.map(function(record) { return record.name; }),
        effective: (effectiveManifest || []).map(function(record) {
          return record.name;
        })
      };
    }
  });

  globalThis.pmjsInitializeRpgMakerPlugins = boot;
  globalThis.pmjsLoadRpgMakerPluginManifest = loadManifest;
})();
// END js/pmjs-rpgmaker/plugins.js

// BEGIN js/pmjs-rpgmaker/bootstrap.js
'use strict';

(function() {
  function prepareBoot() {
    PMJS.phases.emit('beforeBoot');
    if (typeof PMJS !== 'undefined' && PMJS.optimizations &&
        typeof PMJS.optimizations.finalize === 'function') {
      PMJS.optimizations.finalize();
    }
  }

  function bootStarted() {
    PMJS.phases.emit('windowLoaded');
    if (typeof nativeBootPhase === 'function') {
      nativeBootPhase('scene-boot-started');
    }
  }

  globalThis.pmjsPrepareRpgMakerBoot = prepareBoot;
  globalThis.pmjsRpgMakerBootStarted = bootStarted;
})();
// END js/pmjs-rpgmaker/bootstrap.js

// BEGIN js/pmjs-web/runtime.js
'use strict';

globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.top = globalThis;
globalThis.parent = globalThis;
globalThis.focus = function() {};
globalThis.PMJS = globalThis.PMJS || {};
PMJS.web = PMJS.web || {};
var nativeWindowState = { focused: true, visible: true };
globalThis.__pmjsUpdateWindowState = function(state) {
  if (!state || typeof state !== 'object') return;
  var resized = Number(state.width) > 0 && Number(state.height) > 0 &&
    (nativeWindowWidth !== Number(state.width) || nativeWindowHeight !== Number(state.height));
  if (Number(state.width) > 0) nativeWindowWidth = Number(state.width);
  if (Number(state.height) > 0) nativeWindowHeight = Number(state.height);
  if (resized && typeof globalThis.dispatchEvent === 'function') {
    globalThis.dispatchEvent({ type: 'resize', target: globalThis });
  }
  var wasFocused = nativeWindowState.focused;
  var wasVisible = nativeWindowState.visible;
  nativeWindowState.focused = state.focused !== false;
  nativeWindowState.visible = state.visible !== false;
  if (wasFocused && !nativeWindowState.focused) {
    pendingKeyReleases.length = 0;
    pendingPadReleases.length = 0;
    for (var padIndex = 0; padIndex < nativeGamepads.length; padIndex++) {
      var pad = nativeGamepads[padIndex];
      if (!pad) continue;
      for (var buttonIndex = 0; buttonIndex < pad.buttons.length; buttonIndex++) pad.buttons[buttonIndex]._value = 0;
      pad.axes = [0, 0, 0, 0];
    }
  }
  if (wasFocused !== nativeWindowState.focused &&
      typeof globalThis.dispatchEvent === 'function') {
    globalThis.dispatchEvent({
      type: nativeWindowState.focused ? 'focus' : 'blur', target: globalThis
    });
  }
  if (wasVisible !== nativeWindowState.visible && globalThis.document &&
      typeof globalThis.document.dispatchEvent === 'function') {
    globalThis.document.dispatchEvent({ type: 'visibilitychange', target: document });
  }
};
var nativeLogicalWidth = (globalThis.__pmjsGameInfo && Number(globalThis.__pmjsGameInfo.width)) ||
  Number(NativeHost.runtime.env('PMJS_GAME_WIDTH') || 640);
var nativeLogicalHeight = (globalThis.__pmjsGameInfo && Number(globalThis.__pmjsGameInfo.height)) ||
  Number(NativeHost.runtime.env('PMJS_GAME_HEIGHT') || 480);
function normalizeLogicalDimension(value) {
  var number = Number(value);
  if (!Number.isFinite(number) || number < 1 || number > 16384) {
    throw new RangeError('logical viewport dimensions must be between 1 and 16384');
  }
  return Math.floor(number);
}
globalThis.__pmjsCommitLogicalSize = function(width, height) {
  nativeLogicalWidth = normalizeLogicalDimension(width);
  nativeLogicalHeight = normalizeLogicalDimension(height);
  if (globalThis.__pmjsGameInfo) {
    globalThis.__pmjsGameInfo.width = nativeLogicalWidth;
    globalThis.__pmjsGameInfo.height = nativeLogicalHeight;
  }
};
globalThis.__pmjsSetWindowTitle = function(value) {
  var title = String(value);
  if (globalThis.__pmjsGameInfo) globalThis.__pmjsGameInfo.title = title;
  if (typeof NativeHost.runtime.setWindowTitle === 'function') {
    NativeHost.runtime.setWindowTitle(title);
  }
};
var nativeDisplayWidth = (globalThis.__pmjsGameInfo && Number(globalThis.__pmjsGameInfo.displayWidth)) ||
  (typeof NativeHost !== 'undefined' && NativeHost.runtime &&
   typeof NativeHost.runtime.displaySize === 'function' &&
   Number(NativeHost.runtime.displaySize().width)) ||
  Number(NativeHost.runtime.env('PMJS_SCREEN_WIDTH') || 640);
var nativeDisplayHeight = (globalThis.__pmjsGameInfo && Number(globalThis.__pmjsGameInfo.displayHeight)) ||
  (typeof NativeHost !== 'undefined' && NativeHost.runtime &&
   typeof NativeHost.runtime.displaySize === 'function' &&
   Number(NativeHost.runtime.displaySize().height)) ||
  Number(NativeHost.runtime.env('PMJS_SCREEN_HEIGHT') || 480);
var nativeWindowSize = typeof NativeHost.runtime.windowSize === 'function'
  ? NativeHost.runtime.windowSize()
  : { width: nativeDisplayWidth, height: nativeDisplayHeight };
var nativeWindowWidth = Number(nativeWindowSize.width) || nativeDisplayWidth;
var nativeWindowHeight = Number(nativeWindowSize.height) || nativeDisplayHeight;
var nativePlatform = typeof NativeHost.runtime.platform === 'function'
  ? NativeHost.runtime.platform() : { platform: 'linux', arch: 'unknown' };
globalThis.screen = {
  get width() {
    return nativeDisplayWidth;
  },
  get height() {
    return nativeDisplayHeight;
  },
  get availWidth() {
    return nativeDisplayWidth;
  },
  get availHeight() {
    return nativeDisplayHeight;
  }
};
Object.defineProperty(globalThis, 'innerWidth', {
  configurable: true,
  enumerable: true,
  get: function() {
    return nativeWindowWidth;
  }
});
Object.defineProperty(globalThis, 'innerHeight', {
  configurable: true,
  enumerable: true,
  get: function() {
    return nativeWindowHeight;
  }
});
globalThis.moveBy = function() {};
globalThis.moveTo = function() {};
globalThis.resizeBy = function() {};
globalThis.scrollBy = function() {};
globalThis.scrollTo = function() {};

function GamepadButton() { this._value = 0; }
Object.defineProperties(GamepadButton.prototype, {
  pressed: { get: function() { return this._value > 0.5; } },
  touched: { get: function() { return this._value > 0; } },
  value: { get: function() { return this._value; } }
});
globalThis.GamepadButton = GamepadButton;
var nativeGamepads = [];
var nativeGamepadExposed = false;
var nativeGamepadObserving = false;
var nativeGamepadExposurePending = false;
var pendingKeyReleases = [];
var pendingPadReleases = [];
var pendingGamepadRemovals = [];
PMJS.web.consumeGamepadRemovals = function() {
  var removals = pendingGamepadRemovals;
  pendingGamepadRemovals = [];
  return removals;
};
PMJS.web.observeGamepads = function() {
  nativeGamepadObserving = true;
};
function queueGamepadConnection(pad) {
  PMJS.tasks.enqueue(function() {
    if (pad.connected && nativeGamepads[pad.index] === pad) {
      globalThis.dispatchEvent({ type: 'gamepadconnected', gamepad: pad });
    }
  }, { errorMode: 'event' });
}
function exposeNativeGamepads() {
  if (nativeGamepadExposed || nativeGamepadExposurePending) return;
  nativeGamepadExposurePending = true;
  PMJS.tasks.enqueue(function() {
    nativeGamepadExposurePending = false;
    if (!nativeWindowState.focused || !nativeWindowState.visible) return;
    nativeGamepadExposed = true;
    nativeGamepads.forEach(function(pad) {
      if (pad && pad.connected) {
        globalThis.dispatchEvent({ type: 'gamepadconnected', gamepad: pad });
      }
    });
  }, { errorMode: 'event' });
}
function dispatchNativeKey(source) {
  if (!globalThis.document || typeof document.dispatchEvent !== 'function') return;
  var target = document.activeElement || document;
  if (source.text !== undefined) {
    if (typeof target._insertText === 'function') target._insertText(source.text);
    return;
  }
  var event = { type: source.down ? 'keydown' : 'keyup',
    keyCode: source.keyCode, which: source.keyCode,
    code: source.code || '', key: source.key || '', repeat: !!source.repeat,
    altKey: !!source.alt, ctrlKey: !!source.ctrl, shiftKey: !!source.shift,
    metaKey: !!source.meta,
    getModifierState: function(name) { return name === 'CapsLock' && !!source.capsLock; },
    preventDefault: function() { this.defaultPrevented = true; },
    stopPropagation: function() { this._pmjsPropagationStopped = true; } };
  var current = target;
  while (current && current !== document && !event._pmjsPropagationStopped) {
    current.dispatchEvent(event); current = current.parentNode;
  }
  if (!event._pmjsPropagationStopped) document.dispatchEvent(event);
  if (!event.defaultPrevented && source.down && typeof target._editKey === 'function') target._editKey(event);
}
var nativePointerDownTarget = null;
function dispatchNativePointer(source) {
  if (!globalThis.document) return;
  var target = PMJS.web.presentation ?
    PMJS.web.presentation.pointerTarget(source.x, source.y) : document;
  target = target || document;
  function dispatch(type) {
    var event = { type: type, target: target, bubbles: true,
      pageX: source.x, pageY: source.y, clientX: source.x, clientY: source.y,
      button: source.button || 0, buttons: source.buttons || 0,
      deltaX: source.deltaX || 0, deltaY: source.deltaY || 0, deltaMode: 0,
      preventDefault: function() { this.defaultPrevented = true; },
      stopPropagation: function() { this._pmjsPropagationStopped = true; } };
    var current = target;
    while (current && current !== document && !event._pmjsPropagationStopped) {
      current.dispatchEvent(event); current = current.parentNode;
    }
    if (!event._pmjsPropagationStopped) document.dispatchEvent(event);
  }
  if (source.type === 'mousedown' && source.button === 0) nativePointerDownTarget = target;
  dispatch(source.type);
  if (source.type === 'mouseup' && source.button === 0) {
    if (!source.cancelled && nativePointerDownTarget === target) dispatch('click');
    nativePointerDownTarget = null;
  }
}
Object.defineProperty(globalThis, 'navigator', { configurable: true, writable: true, value: {
  userAgent: 'pmjs native runtime',
  platform: nativePlatform.platform === 'linux'
    ? 'Linux ' + (nativePlatform.arch === 'x64' ? 'x86_64' : nativePlatform.arch)
    : nativePlatform.platform + ' ' + nativePlatform.arch,
  language: 'en-US',
  isCocoonJS: false,
  plugins: { namedItem: function() { return null; } },
  getGamepads: function() {
    PMJS.web.observeGamepads();
    return nativeGamepadExposed ? nativeGamepads.slice() : [];
  }
} });
globalThis.__pmjsReceiveInput = function(state) {
  if (!state) return;
  globalThis.__pmjsInputSnapshot = state;
  if (PMJS.web.presentation) PMJS.web.presentation.sync();
  (state.pointerEvents || []).forEach(dispatchNativePointer);
  var pads = state.gamepads || [];
  if (!nativeGamepadObserving) pads = [];
  var gamepadActive = nativeWindowState.focused && nativeWindowState.visible;
  var gamepadInteraction = false;
  for (var index = 0; index < nativeGamepads.length; index++) {
    var oldPad = nativeGamepads[index];
    if (oldPad && (!pads[index] || pads[index].connected === false ||
        pads[index].instance !== oldPad._instance)) {
      pendingPadReleases = pendingPadReleases.filter(function(release) { return release.pad !== oldPad; });
      oldPad.connected = false;
      for (var cleared = 0; cleared < oldPad.buttons.length; cleared++) oldPad.buttons[cleared]._value = 0;
      oldPad.axes = [0, 0, 0, 0];
      if (nativeGamepadExposed) {
        pendingGamepadRemovals.push(oldPad.index);
        PMJS.tasks.enqueue((function(removed) {
          return function() {
            globalThis.dispatchEvent({ type: 'gamepaddisconnected', gamepad: removed });
          };
        })(oldPad), { errorMode: 'event' });
      }
      nativeGamepads[index] = null;
    }
  }
  for (var i = 0; i < pads.length; i++) {
    var sourcePad = pads[i];
    if (!sourcePad || sourcePad.connected === false) {
      nativeGamepads[i] = null;
      continue;
    }
    var pad = nativeGamepads[i];
    if (!pad || pad._instance !== sourcePad.instance) {
      pad = { id: sourcePad.id, index: i, connected: true, mapping: 'standard',
        timestamp: 0, buttons: [], axes: [0, 0, 0, 0], _instance: sourcePad.instance,
        _neutralButtons: [], _neutralAxes: [] };
      for (var button = 0; button < 17; button++) pad.buttons.push(new GamepadButton());
      nativeGamepads[i] = pad;
      if (nativeGamepadExposed) queueGamepadConnection(pad);
    }
    pad.timestamp = Date.now();
    pad.axes = (sourcePad.axes || [0, 0, 0, 0]).slice();
    for (var axis = 0; axis < pad.axes.length; axis++) {
      if (!gamepadActive) pad.axes[axis] = 0;
      // A newly observed control must first report rest before it can interact.
      if (!pad._neutralAxes[axis]) {
        if (gamepadActive && Math.abs(pad.axes[axis]) < 0.1) pad._neutralAxes[axis] = true;
        else pad.axes[axis] = 0;
      }
      if (Math.abs(pad.axes[axis]) > 0.5) gamepadInteraction = true;
    }
    for (var j = 0; j < 17; j++) {
      var held = gamepadActive && sourcePad.buttonsDown.indexOf(j) >= 0;
      var edge = gamepadActive && sourcePad.buttonsPressed.indexOf(j) >= 0;
      if (!pad._neutralButtons[j]) {
        if (gamepadActive && !held && !edge) pad._neutralButtons[j] = true;
        else { held = false; edge = false; }
      }
      if (held || edge) gamepadInteraction = true;
      var pending = pendingPadReleases.some(function(release) {
        return release.pad === pad && release.button === j;
      });
      if (!nativeGamepadExposed && !held && !edge && !pending && pad.buttons[j].pressed) {
        pendingPadReleases.push({ pad: pad, button: j });
        pending = true;
      }
      if (held && pending) {
        pendingPadReleases = pendingPadReleases.filter(function(release) {
          return release.pad !== pad || release.button !== j;
        });
        pending = false;
      }
      pad.buttons[j]._value = held || edge || pending ? 1 : 0;
      if (edge && !held && !pending) pendingPadReleases.push({ pad: pad, button: j });
    }
  }
  nativeGamepads.length = pads.length;
  if (gamepadInteraction && gamepadActive) {
    exposeNativeGamepads();
  }
  var events = state.keyEvents || [];
  var pressed = state.keysPressed || [];
  var heldKeys = state.keysDown || [];
  pendingKeyReleases = pendingKeyReleases.filter(function(release) {
    return heldKeys.indexOf(release.keyCode) < 0;
  });
  for (var k = 0; k < events.length; k++) {
    var source = events[k];
    if (source.down) {
      pendingKeyReleases = pendingKeyReleases.filter(function(release) {
        return release.keyCode !== source.keyCode;
      });
    }
    if (!source.down && pressed.indexOf(source.keyCode) >= 0 &&
        heldKeys.indexOf(source.keyCode) < 0) pendingKeyReleases.push(source);
    else dispatchNativeKey(source);
  }
  var input = PMJS.web.input;
  if (input && (input.dispatchEvent !== pmjsDispatchEvent ||
      input._listeners.snapshot && input._listeners.snapshot.length ||
      typeof input.onsnapshot === 'function')) {
    input.dispatchEvent({ type: 'snapshot', snapshot: state });
  }
};
globalThis.__pmjsFinishInputStep = function() {
  for (var i = 0; i < pendingKeyReleases.length; i++) dispatchNativeKey(pendingKeyReleases[i]);
  pendingKeyReleases.length = 0;
  // A hidden controller's first tap is not consumed by an empty guest poll.
  if (!nativeGamepadExposed) return;
  for (var j = 0; j < pendingPadReleases.length; j++) {
    var release = pendingPadReleases[j];
    release.pad.buttons[release.button]._value = 0;
  }
  pendingPadReleases.length = 0;
};
globalThis.nw = { App: { argv: [] } };
globalThis.location = {
  href: 'file:///game/index.html',
  origin: 'file://',
  protocol: 'file:',
  pathname: '/game/index.html',
  search: ''
};
globalThis.performance = {
  now: function() { return NativeHost.runtime.now(); }
};
var nativeBootStarted = performance.now();
function nativeBootPhase(name) {
  if (NativeHost.runtime.env('PMJS_BOOT_DIAGNOSTICS') === '1') {
    console.log('[pmjs-boot] phase=' + name + ' elapsed_ms=' +
      Math.round(performance.now() - nativeBootStarted));
  }
}
function encodeUtf8(text) {
  var value = String(text);
  var bytes = [];
  for (var index = 0; index < value.length; index++) {
    var codePoint = value.charCodeAt(index);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
      var low = index + 1 < value.length ? value.charCodeAt(index + 1) : 0;
      if (low >= 0xdc00 && low <= 0xdfff) {
        codePoint = 0x10000 + ((codePoint - 0xd800) << 10) + low - 0xdc00;
        index++;
      } else {
        codePoint = 0xfffd;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }
    if (codePoint <= 0x7f) bytes.push(codePoint);
    else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(0xf0 | (codePoint >> 18), 0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}
if (typeof globalThis.TextEncoder !== 'function') {
  globalThis.TextEncoder = function TextEncoder() {};
  globalThis.TextEncoder.prototype.encode = function(input) {
    return encodeUtf8(input === undefined ? '' : input);
  };
}
// END js/pmjs-web/runtime.js

// BEGIN js/pmjs-web/scheduler.js
'use strict';

(function() {
  var host = typeof NativeHost !== 'undefined' && NativeHost.runtime && NativeHost.runtime.scheduling ||
    globalThis.__pmjsBuiltinRequire('node:timers');
  var hostNextTick = host.nextTick;
  if (typeof hostNextTick !== 'function' && typeof globalThis.__pmjsBuiltinRequire === 'function') {
    var hostProcess = globalThis.__pmjsBuiltinRequire('node:process');
    hostNextTick = hostProcess.nextTick.bind(hostProcess);
  }
  if (typeof hostNextTick !== 'function') hostNextTick = host.setImmediate;
  var nextId = 1;
  var tasks = [], head = 0, continuations = [];
  var scheduled = null, stopped = false, rendering = false, frame = null;
  var clock = performance.now.bind(performance);
  var frameTasks = 0, frameStartedAt = 0, idleWaiters = [];
  var stopListeners = new Set();
  var nodeListenerExceptions = new WeakMap();
  var guestPromiseOrigins = new WeakMap();
  var runningTask = false;
  var rafs = new Map(), timers = new Map(), immediates = new Set(), timerWake = null;

  function report(error) {
    if (typeof pmjsReportEventError === 'function') pmjsReportEventError(error);
    else console.error('[pmjs] async error:', error);
  }
  function reportUncaught(error) {
    if (typeof pmjsReportNodeException === 'function') pmjsReportNodeException(error);
    else console.error('[pmjs] uncaught exception in Node callback:', error);
  }
  function nodeListenerException(error) {
    var marker = {};
    nodeListenerExceptions.set(marker, error);
    return marker;
  }
  function trackGuestPromise(value, origin) {
    if (value !== null && (typeof value === 'object' || typeof value === 'function')) {
      guestPromiseOrigins.set(value, origin);
    }
    return value;
  }
  function wrapNodeEmitter(emitter, synchronousMethods) {
    // Tag only guest listener throws so unrelated failures in the same I/O task stay fatal.
    var synchronousDispatch = 0;
    var originalEmit = emitter.emit;
    var methods = ['on', 'addListener', 'once', 'prependListener', 'prependOnceListener'];
    var synchronous = synchronousMethods || ['emit', 'push', 'read', 'write'];
    emitter.emit = function(event) {
      if (event === 'error' && !synchronousDispatch && emitter.listenerCount('error') === 0) {
        var error = arguments[1];
        if (runningTask) throw nodeListenerException(error);
        reportUncaught(error);
        return false;
      }
      return originalEmit.apply(this, arguments);
    };
    var guestEmitter;
    guestEmitter = new Proxy(emitter, {
      get: function(target, property) {
        if (methods.indexOf(property) >= 0) return function(event, listener) {
          if (typeof listener !== 'function') return target[property].call(target, event, listener);
          var wrapped = function() {
            try { return trackGuestPromise(listener.apply(guestEmitter, arguments), 'node'); }
            catch (error) {
              if (synchronousDispatch) throw error;
              if (runningTask) throw nodeListenerException(error);
              reportUncaught(error);
            }
          };
          wrapped.pmjsGuestNodeListener = true;
          wrapped.listener = listener;
          var result = target[property].call(target, event, wrapped);
          return result === target ? guestEmitter : result;
        };
        if (property === 'rawListeners') return function(event) {
          return target.rawListeners(event).map(function(listener) {
            return listener && listener.pmjsGuestNodeListener ? listener.listener : listener;
          });
        };
        if (property === 'removeListener' || property === 'off') return function(event, listener) {
          var raw = target.rawListeners(event), wrapped = null;
          for (var index = raw.length - 1; index >= 0 && !wrapped; index--) {
            var candidate = raw[index];
            while (candidate && !candidate.pmjsGuestNodeListener) candidate = candidate.listener;
            if (candidate && candidate.listener === listener) wrapped = candidate;
          }
          var result = target.removeListener(event, wrapped || listener);
          return result === target ? guestEmitter : result;
        };
        var value = Reflect.get(target, property, target);
        if (typeof value !== 'function') return value;
        if (synchronous.indexOf(property) >= 0) return function() {
          synchronousDispatch++;
          try {
            var result = value.apply(target, arguments);
            return result === target ? guestEmitter : result;
          } finally { synchronousDispatch--; }
        };
        return function() {
          var result = value.apply(target, arguments);
          return result === target ? guestEmitter : result;
        };
      },
      set: function(target, property, value) { target[property] = value; return true; }
    });
    return guestEmitter;
  }
  function wake() {
    if (!stopped && scheduled === null) scheduled = host.setImmediate(step);
  }
  function discard(options) {
    if (!options.discard) return;
    try { options.discard(); } catch (error) { report(error); }
  }
  function enqueue(callback, options) {
    options = options || {};
    if (stopped) {
      discard(options);
      return false;
    }
    tasks.push({ callback: callback, options: options });
    wake();
    return true;
  }
  function invoke(callback, errorMode, renderingCallback) {
    return new Promise(function(resolve, reject) {
      var entry = { callback: function() {
        try { resolve(callback()); }
        catch (error) {
          if (errorMode === 'event') { report(error); resolve(); }
          else reject(error);
        }
      }, options: { discard: function() { resolve(); } } };
      if (stopped) { resolve(); return; }
      if (rendering && renderingCallback) continuations.push(entry);
      else tasks.push(entry);
      wake();
    });
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    if (scheduled !== null) host.clearImmediate(scheduled);
    if (timerWake !== null) host.clearTimeout(timerWake);
    scheduled = timerWake = null;
    timers.clear(); rafs.clear(); immediates.clear();
    stopListeners.forEach(function(callback) { try { callback(); } catch (error) { report(error); } });
    stopListeners.clear();
    var discarded = tasks.slice(head).concat(continuations);
    tasks = []; head = 0; continuations = [];
    discarded.forEach(function(entry) {
      discard(entry.options);
    });
    if (frame) { frame.resolve(); frame = null; }
    idleWaiters.splice(0).forEach(function(resolve) { resolve(); });
  }
  function fatal(error) {
    stop();
    if (typeof host.onFatal === 'function') host.onFatal(error);
    else throw error;
  }
  function step() {
    scheduled = null;
    if (stopped) return;
    // Bound resource admission across host turns without losing Promise checkpoints.
    if (!rendering && frame && (head === tasks.length || frameTasks >= 64 ||
      (frameTasks > 0 && clock() - frameStartedAt >= 4))) {
      var active = frame; frame = null;
      rendering = true;
      var result;
      try { result = active.callback(); }
      catch (error) { rendering = false; active.reject(error); return; }
      Promise.resolve(result).then(function(value) {
        rendering = false; active.resolve(value); wake();
      }, function(error) {
        rendering = false; active.reject(error); wake();
      });
      return;
    }
    var entry;
    if (rendering) entry = continuations.shift();
    else if (head < tasks.length) { entry = tasks[head]; tasks[head++] = null; }
    if (!entry) {
      if (!rendering) {
        tasks = []; head = 0;
        idleWaiters.splice(0).forEach(function(resolve) { resolve(); });
      }
      return;
    }
    if (!rendering && frame) {
      if (frameTasks === 0) frameStartedAt = clock();
      frameTasks++;
    }
    runningTask = true;
    try {
      var result = entry.callback();
      if (entry.options.errorMode === 'uncaught') trackGuestPromise(result, 'node');
    }
    catch (error) {
      runningTask = false;
      if (nodeListenerExceptions.has(error)) reportUncaught(nodeListenerExceptions.get(error));
      else if (entry.options.errorMode === 'event') report(error);
      else if (entry.options.errorMode === 'uncaught') reportUncaught(error);
      else { fatal(error); return; }
    } finally { runningTask = false; }
    if (!rendering && head >= tasks.length) { tasks = []; head = 0; }
    // Amortize compaction across the queue; consumed slots release callbacks above.
    else if (!rendering && head > 64 && head * 2 >= tasks.length) { tasks.splice(0, head); head = 0; }
    // Return to Node even when the last callback only queues Promise work.
    wake();
  }
  PMJS.tasks = {
    enqueue: enqueue,
    nextTick: function(callback, args) {
      if (typeof callback !== 'function') throw new TypeError('nextTick callback must be a function');
      if (stopped) return false;
      hostNextTick(function() {
        if (stopped) return;
        runningTask = true;
        try { trackGuestPromise(callback.apply(undefined, args || []), 'node'); }
        catch (error) {
          reportUncaught(nodeListenerExceptions.has(error) ? nodeListenerExceptions.get(error) : error);
        } finally { runningTask = false; }
      });
      return true;
    },
    invoke: invoke,
    nodeListenerException: nodeListenerException,
    trackGuestPromise: trackGuestPromise,
    guestPromiseOrigin: function(promise) { return guestPromiseOrigins.get(promise); },
    wrapNodeEmitter: wrapNodeEmitter,
    invokeRendering: function(callback, errorMode) { return invoke(callback, errorMode, true); },
    idle: function() {
      return new Promise(function(resolve) {
        if (stopped) resolve();
        else { idleWaiters.push(resolve); wake(); }
      });
    },
    runFrame: function(callback) {
      return new Promise(function(resolve, reject) {
        if (stopped) { resolve(); return; }
        if (frame || rendering) { reject(new Error('overlapping rendering phases')); return; }
        frame = { callback: callback, resolve: resolve, reject: reject };
        frameTasks = 0;
        wake();
      });
    },
    stop: stop,
    onStop: function(callback) {
      if (stopped) callback();
      else stopListeners.add(callback);
      return function() { stopListeners.delete(callback); };
    },
    get stopped() { return stopped; }
  };

  function armTimers() {
    if (timerWake !== null) host.clearTimeout(timerWake);
    timerWake = null;
    if (stopped) return;
    var deadline = Infinity;
    timers.forEach(function(timer) {
      if (!timer.queued) deadline = Math.min(deadline, timer.deadline);
    });
    if (deadline !== Infinity) timerWake = host.setTimeout(queueDueTimers,
      Math.max(0, deadline - performance.now()));
  }
  function queueDueTimers() {
    timerWake = null;
    var now = performance.now(), due = [];
    timers.forEach(function(timer) {
      if (!timer.queued && timer.deadline <= now) due.push(timer);
    });
    due.sort(function(a, b) { return a.deadline - b.deadline || a.id - b.id; });
    due.forEach(function(timer) {
      timer.queued = true;
      enqueue(function() {
        if (!timers.has(timer.id)) return;
        if (!timer.interval) timers.delete(timer.id);
        try {
          if (typeof timer.callback === 'function') trackGuestPromise(timer.callback.apply(globalThis, timer.args), 'browser');
          else if (typeof timer.callback === 'string') trackGuestPromise((0, eval)(timer.callback), 'browser');
        } finally {
          if (timer.interval && timers.has(timer.id)) {
            var now = performance.now();
            timer.deadline += Math.max(1, Math.floor((now - timer.deadline) / timer.interval) + 1) * timer.interval;
            timer.queued = false;
          }
          armTimers();
        }
      }, { errorMode: 'event' });
    });
    armTimers();
  }
  function addTimer(callback, delay, interval, args) {
    var id = nextId++;
    delay = Math.max(interval ? 1 : 0, Number(delay) || 0);
    if (!stopped) {
      timers.set(id, { id: id, callback: callback, args: args,
        deadline: performance.now() + delay, interval: interval ? delay : 0, queued: false });
      armTimers();
    }
    return id;
  }
  function clearTimer(id) { timers.delete(id); armTimers(); }
  function addImmediate(callback, args) {
    if (typeof callback !== 'function') throw new TypeError('setImmediate callback must be a function');
    var referenced = true;
    var handle = {
      ref: function() { referenced = true; return handle; },
      unref: function() { referenced = false; return handle; },
      hasRef: function() { return referenced && immediates.has(handle); }
    };
    immediates.add(handle);
    enqueue(function() {
      if (!immediates.delete(handle)) return;
      return callback.apply(globalThis, args);
    }, { errorMode: 'uncaught', discard: function() { immediates.delete(handle); } });
    return handle;
  }
  globalThis.setTimeout = function(callback, delay) {
    return addTimer(callback, delay, false, Array.prototype.slice.call(arguments, 2));
  };
  globalThis.setInterval = function(callback, delay) {
    return addTimer(callback, delay, true, Array.prototype.slice.call(arguments, 2));
  };
  globalThis.clearTimeout = globalThis.clearInterval = clearTimer;
  globalThis.setImmediate = function(callback) {
    return addImmediate(callback, Array.prototype.slice.call(arguments, 1));
  };
  globalThis.clearImmediate = function(handle) { immediates.delete(handle); };
  globalThis.requestAnimationFrame = function(callback) {
    if (typeof callback !== 'function') throw new TypeError('requestAnimationFrame callback must be a function');
    var id = nextId++;
    if (!stopped) rafs.set(id, callback);
    return id;
  };
  globalThis.cancelAnimationFrame = function(id) { rafs.delete(id); };
  globalThis.pmjsDrainScheduler = function(now) {
    if (typeof now !== 'number') now = performance.now();
    var snapshot = Array.from(rafs.keys());
    var chain = Promise.resolve();
    snapshot.forEach(function(id) {
      chain = chain.then(function() {
        return invoke(function() {
          var callback = rafs.get(id);
          if (!callback) return;
          rafs.delete(id);
          trackGuestPromise(callback(now), 'browser');
        }, 'event', true);
      });
    });
    return chain;
  };
})();
// END js/pmjs-web/scheduler.js

// BEGIN js/pmjs-web/events.js
function EventTarget() {
  this._listeners = Object.create(null);
  this._eventHandlers = Object.create(null);
}

var reportingEventError = false;
function pmjsReportEventError(error) {
  if (reportingEventError) {
    console.error('[pmjs] event error:', error);
    return;
  }
  reportingEventError = true;
  try {
    var event = {
      type: 'error', error: error,
      message: error && error.message ? error.message : String(error),
      filename: '', lineno: 0, colno: 0, defaultPrevented: false,
      preventDefault: function() { this.defaultPrevented = true; }
    };
    if (typeof globalThis.onerror === 'function') {
      try {
        if (globalThis.onerror(event.message, '', 0, 0, error) === true) {
          event.preventDefault();
        }
      } catch (handlerError) {
        console.error('[pmjs] error handler failed:', handlerError);
      }
    }
    if (typeof globalThis.dispatchEvent === 'function') {
      globalThis.dispatchEvent(event);
    }
    if (!event.defaultPrevented) console.error('[pmjs] event error:', error);
  } catch (reportError) {
    console.error('[pmjs] error handler failed:', reportError);
  } finally {
    reportingEventError = false;
  }
}

function pmjsInvokeEventHandler(target, handler, event) {
  if (typeof handler !== 'function') return undefined;
  try {
    var result = handler.call(target, event);
    if (PMJS.tasks && typeof PMJS.tasks.trackGuestPromise === 'function') {
      PMJS.tasks.trackGuestPromise(result, 'browser');
    }
    return result;
  } catch (error) {
    pmjsReportEventError(error);
    return undefined;
  }
}

EventTarget.prototype.addEventListener = function(type, listener) {
  if (typeof listener !== 'function') return;
  var listeners = this._listeners[type];
  if (!listeners) {
    listeners = [];
    this._listeners[type] = listeners;
  }
  if (!listeners.some(function(entry) { return entry.callback === listener; })) {
    listeners.push({ callback: listener, removed: false });
  }
  if (typeof documentTarget !== 'undefined' && this === documentTarget &&
      (type === 'gamepadconnected' || type === 'gamepaddisconnected')) {
    PMJS.web.observeGamepads();
  }
};

EventTarget.prototype.removeEventListener = function(type, listener) {
  var listeners = this._listeners[type];
  if (!listeners) return;
  var index = listeners.findIndex(function(entry) { return entry.callback === listener; });
  if (index >= 0) {
    // Dispatch snapshots retain registrations, so removal must invalidate them too.
    listeners[index].removed = true;
    listeners.splice(index, 1);
  }
};

EventTarget.defineEventHandlerProperty = function(prototype, type) {
  Object.defineProperty(prototype, 'on' + type, {
    configurable: true,
    get: function() { return this._eventHandlers[type] || null; },
    set: function(handler) {
      var previous = this._eventHandlers[type];
      if (previous) this.removeEventListener(type, previous);
      this._eventHandlers[type] = typeof handler === 'function' ? handler : null;
      if (this._eventHandlers[type]) this.addEventListener(type, this._eventHandlers[type]);
    }
  });
};

function pmjsDispatchEvent(event) {
  if (!event || typeof event.type !== 'string') {
    throw new TypeError('event must have a string type');
  }
  var listeners = (this._listeners[event.type] || []).slice();
  event.target = event.target || this;
  event.currentTarget = this;
  if (!event._pmjsHandlerInvoked && !this._eventHandlers[event.type]) {
    var returned = pmjsInvokeEventHandler(this, this['on' + event.type], event);
    if (returned === false && typeof event.preventDefault === 'function') event.preventDefault();
  }
  for (var index = 0; index < listeners.length; index++) {
    if (!listeners[index].removed) pmjsInvokeEventHandler(this, listeners[index].callback, event);
  }
  return !event.defaultPrevented;
}
EventTarget.prototype.dispatchEvent = pmjsDispatchEvent;

globalThis.EventTarget = EventTarget;
function pmjsDispatchHostEvent(target, event, isCurrent) {
  event.target = event.target || target;
  event.currentTarget = target;
  var listeners = (target._listeners[event.type] || []).slice();
  if (!target._eventHandlers[event.type] && typeof target['on' + event.type] === 'function') {
    listeners.unshift({ callback: target['on' + event.type], removed: false });
  }
  var chain = Promise.resolve();
  listeners.forEach(function(listener) {
    chain = chain.then(function() {
      return PMJS.tasks.invoke(function() {
        if (listener.removed || PMJS.tasks.stopped || isCurrent && !isCurrent()) return;
        pmjsInvokeEventHandler(target, listener.callback, event);
      }, 'event');
    });
  });
  return chain.then(function() {
    return !PMJS.tasks.stopped && (!isCurrent || isCurrent());
  });
}

globalThis.PMJS = globalThis.PMJS || {};
PMJS.web = PMJS.web || {};
PMJS.web.input = PMJS.web.input || new EventTarget();
// END js/pmjs-web/events.js

// BEGIN js/pmjs-web/storage.js
var storageValues = Object.create(null);
function webStoragePath(key) {
  return 'web-storage-v2/k-' + encodeURIComponent(String(key));
}
function legacyWebStoragePath(key) {
  key = String(key);
  return key === '' || key === '.' || key === '..' ? null : 'web-storage/' + encodeURIComponent(key);
}
function readWebStorage(key) {
  var value = NativeHost.storage.readText(webStoragePath(key));
  var legacy = legacyWebStoragePath(key);
  return value === null && legacy ? NativeHost.storage.readText(legacy) : value;
}
globalThis.localStorage = {
  getItem: function(key) {
    if (NativeHost.storage) return readWebStorage(key);
    return Object.prototype.hasOwnProperty.call(storageValues, key) ? storageValues[key] : null;
  },
  setItem: function(key, value) {
    if (NativeHost.storage) {
      NativeHost.storage.writeText(webStoragePath(key), String(value));
      var legacy = legacyWebStoragePath(key);
      if (legacy) NativeHost.storage.remove(legacy);
    }
    else storageValues[key] = String(value);
  },
  removeItem: function(key) {
    if (NativeHost.storage) {
      NativeHost.storage.remove(webStoragePath(key));
      var legacy = legacyWebStoragePath(key);
      if (legacy) NativeHost.storage.remove(legacy);
    }
    else delete storageValues[key];
  },
  clear: function() {
    if (NativeHost.storage) {
      var entries = NativeHost.storage.readDirectory('web-storage');
      if (entries) {
        for (var index = 0; index < entries.length; index++) {
          NativeHost.storage.remove('web-storage/' + entries[index]);
        }
      }
      entries = NativeHost.storage.readDirectory('web-storage-v2');
      if (entries) {
        for (var nextIndex = 0; nextIndex < entries.length; nextIndex++) {
          NativeHost.storage.remove('web-storage-v2/' + entries[nextIndex]);
        }
      }
    } else {
      storageValues = Object.create(null);
    }
  }
};

// Session data belongs to this guest instance and is discarded on restart.
var sessionValues = Object.create(null);
globalThis.sessionStorage = {
  get length() { return Object.keys(sessionValues).length; },
  key: function(index) {
    var keys = Object.keys(sessionValues), key = keys[Number(index) >>> 0];
    return key === undefined ? null : key;
  },
  getItem: function(key) {
    key = String(key);
    return Object.prototype.hasOwnProperty.call(sessionValues, key) ? sessionValues[key] : null;
  },
  setItem: function(key, value) { sessionValues[String(key)] = String(value); },
  removeItem: function(key) { delete sessionValues[String(key)]; },
  clear: function() { sessionValues = Object.create(null); }
};
// END js/pmjs-web/storage.js

// BEGIN js/pmjs-web/filesystem.js
var posixPath = globalThis.__pmjsBuiltinRequire('path').posix;
function normalizePath(path) {
  return posixPath.normalize(String(path).replace(/\\/g, '/'));
}
function dirname(path) { return posixPath.dirname(path); }

function decodeResourceUrlPath(url) {
  return decodeURIComponent(url.split('?')[0].replace(/%(?![0-9a-f]{2})/gi, '%25'));
}

function gamePath(path) {
  var normalized = normalizePath(path);
  if (normalized === '/game') return '.';
  if (normalized.indexOf('/game/') === 0) return normalized.slice(6);
  return normalized.charAt(0) === '/' ? normalized.slice(1) : normalized;
}

function gameReadPath(path) {
  var resolved = gamePath(path);
  var aliases = PMJS.config.virtualFiles &&
    PMJS.config.virtualFiles.extensionAliases || {};
  var extension = pathModule.extname(resolved);
  var replacement = aliases[extension.toLowerCase()];
  return replacement === undefined
    ? resolved : resolved.slice(0, -extension.length) + replacement;
}

function gameDirectoryEntries(path, entries) {
  var aliases = PMJS.config.virtualFiles &&
    PMJS.config.virtualFiles.directoryEntryAliases || {};
  var directories = normalizePath(path).replace(/\/$/, '').toLowerCase().split('/');
  var extensions;
  for (var index = directories.length - 1; index >= 0; index--) {
    extensions = aliases[directories[index]];
    if (extensions) break;
  }
  if (!extensions) return entries;
  return entries.map(function(name) {
    var extension = pathModule.extname(name);
    var replacement = extensions[extension.toLowerCase()];
    return replacement === undefined
      ? name : name.slice(0, -extension.length) + replacement;
  });
}

function writablePath(path) {
  var normalized = normalizePath(path);
  if (normalized === '/save' || normalized === '/save/') return '';
  return normalized.indexOf('/save/') === 0 ? normalized.slice(6) : null;
}

var pathModule = Object.assign({}, posixPath, {
  resolve: function() {
    return posixPath.resolve.apply(posixPath, ['/game'].concat(Array.prototype.slice.call(arguments)));
  },
  relative: function(from, to) {
    return posixPath.relative(pathModule.resolve(from), pathModule.resolve(to));
  }
});
pathModule.posix = pathModule;

function fsReadContents(path, options) {
  var writable = writablePath(path);
  var host = writable !== null && NativeHost.storage ? NativeHost.storage : NativeHost.fs;
  var resolved = writable !== null && NativeHost.storage ? writable : gameReadPath(path);
  var result = host.readBytes(resolved);
  return fsDecodeContents(path, options, result);
}

function fsReadContentsAsync(path, options) {
  var writable = writablePath(path);
  var host = writable !== null && NativeHost.storage ? NativeHost.storage : NativeHost.fs;
  var resolved = writable !== null && NativeHost.storage ? writable : gameReadPath(path);
  return host.readBytesAsync(resolved).then(function(result) {
    return fsDecodeContents(path, options, result);
  });
}

function fsDecodeContents(path, options, result) {
  var writable = writablePath(path);
  var encoding = typeof options === 'string' ? options : options && options.encoding;
  var missingFiles = PMJS.config.missingTextFiles || {};
  if (result === null && writable !== null &&
      Object.prototype.hasOwnProperty.call(missingFiles, writable)) {
    result = Buffer.from(String(missingFiles[writable]), 'utf8');
  }
  if (result === null) {
    var error = new Error('ENOENT: ' + path);
    error.code = 'ENOENT';
    throw error;
  }
  var buffer = ArrayBuffer.isView(result)
    ? Buffer.from(result.buffer, result.byteOffset, result.byteLength)
    : Buffer.from(result);
  return encoding ? buffer.toString(encoding) : Buffer.from(buffer);
}

function fsCloseDiscardedReader(reader) {
  Promise.resolve().then(function() { return reader.close(); }).catch(function(error) {
    console.error('[pmjs] file close failed:', error);
  });
}

function fsReaderStopListener(reader) {
  // A shutdown listener must not retain an abandoned reader.
  var weak = new WeakRef(reader);
  return PMJS.tasks.onStop(function() {
    var opened = weak.deref();
    if (opened) fsCloseDiscardedReader(opened);
  });
}

function FsReadStream(path, options) {
  options = typeof options === 'string' ? { encoding: options } : options || {};
  var start = options.start === undefined ? 0 : options.start;
  var end = options.end === undefined ? Infinity : options.end;
  function validateRange(value, name, infinity) {
    var error;
    if (typeof value !== 'number') {
      error = new TypeError(name + ' must be a number'); error.code = 'ERR_INVALID_ARG_TYPE';
    } else if (!(infinity && value === Infinity) && (!Number.isSafeInteger(value) || value < 0)) {
      error = new RangeError(name + ' must be a non-negative safe integer'); error.code = 'ERR_OUT_OF_RANGE';
    }
    if (error) throw error;
  }
  validateRange(start, 'start', false);
  validateRange(end, 'end', true);
  if (start > end) {
    var rangeError = new RangeError('start must not exceed end');
    rangeError.code = 'ERR_OUT_OF_RANGE'; throw rangeError;
  }
  var Readable = globalThis.__pmjsBuiltinRequire('stream').Readable;
  var reader, demand = 0, queued = false, position = start;
  function discardReader() {
    var closing = reader; reader = null;
    if (closing) fsCloseDiscardedReader(closing);
  }
  function scheduleRead() {
    if (!reader || !demand || queued || stream.destroyed) return;
    queued = true;
    PMJS.tasks.enqueue(function() {
      if (stream.destroyed) { queued = false; return; }
      var size = Math.min(demand, end === Infinity ? Infinity : end - position + 1);
      var reading = reader;
      demand = 0;
      Promise.resolve().then(function() { return reading.readAsync(size); }).then(function(contents) {
        PMJS.tasks.enqueue(function() {
          queued = false;
          if (stream.destroyed) return;
          position += contents.byteLength;
          if (!contents.byteLength) { stream.push(null); return; }
          stream.push(contents);
          if (!stream.destroyed && position > end) stream.push(null);
          scheduleRead();
        }, { discard: discardReader });
      }, function(error) {
        PMJS.tasks.enqueue(function() { queued = false; stream.destroy(error); }, { discard: discardReader });
      });
    }, { discard: discardReader });
  }

  var stream = new Readable({
    encoding: options.encoding,
    highWaterMark: options.highWaterMark === undefined ? 64 * 1024 : options.highWaterMark,
    read: function(size) { demand = size || 1; scheduleRead(); },
    destroy: function(error, callback) {
      if (removeStopListener) removeStopListener();
      var closing = reader; reader = null;
      Promise.resolve().then(function() { if (closing) return closing.close(); }).then(
        function() { callback(error); }, function(closeError) { callback(error || closeError); });
    }
  });
  var guestStream = typeof PMJS.tasks.wrapNodeEmitter === 'function'
    ? PMJS.tasks.wrapNodeEmitter(stream, ['emit', 'push', 'read']) : stream;
  var removeStopListener;
  stream.path = path;
  PMJS.tasks.enqueue(function() {
    if (stream.destroyed) return;
    Promise.resolve().then(function() {
      var writable = writablePath(path);
      var host = writable !== null && NativeHost.storage ? NativeHost.storage : NativeHost.fs;
      var resolved = writable !== null && NativeHost.storage ? writable : gameReadPath(path);
      return host.openReadAsync(resolved, start).then(function(opened) {
        var missingFiles = PMJS.config.missingTextFiles || {};
        if (!opened && writable !== null && Object.prototype.hasOwnProperty.call(missingFiles, writable)) {
          var bytes = Buffer.from(String(missingFiles[writable]), 'utf8'), offset = start;
          opened = { readAsync: function(size) {
            var chunk = bytes.subarray(offset, offset + size); offset += chunk.length;
            return Promise.resolve(chunk);
          }, close: function() { bytes = null; } };
        }
        if (!opened) {
          var error = new Error('ENOENT: ' + path); error.code = 'ENOENT'; throw error;
        }
        PMJS.tasks.enqueue(function() {
          if (stream.destroyed) { fsCloseDiscardedReader(opened); return; }
          reader = opened;
          if (PMJS.tasks.onStop) removeStopListener = fsReaderStopListener(opened);
          stream.emit('open', 0);
          stream.emit('ready');
          scheduleRead();
        }, { discard: function() {
          fsCloseDiscardedReader(opened);
        } });
      });
    }).catch(function(error) { PMJS.tasks.enqueue(function() { stream.destroy(error); }); });
  });
  return guestStream;
}

// Callbacks given to game code follow NW.js uncaught-exception semantics (see scheduler.js).
function deliverNodeCallback(callback) {
  PMJS.tasks.enqueue(callback, { errorMode: 'uncaught' });
}
var readFileCallbackWarningEmitted = false;
function warnMissingReadFileCallback() {
  if (readFileCallbackWarningEmitted) return;
  readFileCallbackWarningEmitted = true;
  var warning = new Error('Calling an asynchronous function without callback is deprecated.');
  warning.name = 'DeprecationWarning';
  warning.code = 'DEP0013';
  if (!globalThis.process || !globalThis.process.emit || !globalThis.process.emit('warning', warning)) {
    console.warn(warning.stack || warning);
  }
}

var fsModule = {
  existsSync: function(path) {
    var writable = writablePath(path);
    return writable !== null && NativeHost.storage
      ? (writable === '' || NativeHost.storage.exists(writable))
      : NativeHost.fs.exists(gameReadPath(path));
  },
  readFileSync: function(path, options) {
    return fsReadContents(path, options);
  },
  readFile: function(path, options, callback) {
    if (typeof options === 'function') { callback = options; options = undefined; }
    if (typeof callback !== 'function') {
      warnMissingReadFileCallback();
      callback = function(error) { if (error) throw error; };
    }
    PMJS.tasks.enqueue(function() {
      Promise.resolve().then(function() { return fsReadContentsAsync(path, options); }).then(
        function(result) { deliverNodeCallback(function() { return callback(null, result); }); },
        function(error) { deliverNodeCallback(function() { return callback(error, null); }); });
    });
  },
  createReadStream: function(path, options) { return new FsReadStream(path, options); },
  writeFileSync: function(path, contents, options) {
    var writable = writablePath(path);
    var host = writable !== null ? NativeHost.storage : NativeHost.fs;
    if (!host) throw new Error('EACCES: ' + path);
    var encoding = typeof options === 'string' ? options : options && options.encoding;
    var flag = typeof options === 'object' && options ? options.flag : 'w';
    if (flag !== undefined && ['w', 'wx', 'a', 'ax'].indexOf(flag) < 0) {
      throw Object.assign(new Error('unsupported filesystem write flag: ' + flag), { code: 'EINVAL' });
    }
    var bytes = ArrayBuffer.isView(contents)
      ? Buffer.from(contents.buffer, contents.byteOffset, contents.byteLength)
      : Buffer.from(String(contents), encoding || 'utf8');
    var resolved = writable !== null ? writable : gameReadPath(path);
    if (typeof host.writeBytes === 'function') host.writeBytes(resolved, bytes, { flag: flag || 'w' });
    else if (writable !== null && (flag || 'w') === 'w' && typeof contents === 'string' && (!encoding || encoding === 'utf8')) {
      host.writeText(resolved, contents);
    } else throw new Error('filesystem byte writes are unavailable');
  },
  writeFile: function(path, contents, options, callback) {
    if (typeof options === 'function') { callback = options; options = undefined; }
    var error = null;
    try { fsModule.writeFileSync(path, contents, options); } catch (caught) { error = caught; }
    deliverNodeCallback(function() { if (callback) return callback(error); });
  },
  appendFileSync: function(path, contents, options) {
    var encoding = typeof options === 'string' ? options : options && options.encoding;
    var bytes = ArrayBuffer.isView(contents)
      ? Buffer.from(contents.buffer, contents.byteOffset, contents.byteLength)
      : Buffer.from(String(contents), encoding || 'utf8');
    var writable = writablePath(path);
    if (writable !== null && NativeHost.storage && typeof NativeHost.storage.writeBytes === 'function') {
      if (fsModule.existsSync(path)) {
        NativeHost.storage.writeBytes(writable, bytes, { flag: 'a' });
        return;
      }
      var initial = Buffer.alloc(0);
      try { initial = fsReadContents(path); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      fsModule.writeFileSync(path, Buffer.concat([initial, bytes]));
      return;
    }
    fsModule.writeFileSync(path, bytes, { flag: 'a' });
  },
  mkdirSync: function(path, options) {
    var writable = writablePath(path);
    var host = writable !== null ? NativeHost.storage : NativeHost.fs;
    if (!host) throw new Error('EACCES: ' + path);
    if (writable === '' && !(options && options.recursive)) throw Object.assign(new Error('EEXIST: ' + path), { code: 'EEXIST' });
    if (writable !== '') (host.mkdir || host.makeDirectory).call(host, writable !== null ? writable : gamePath(path), options);
  },
  mkdir: function(path, options, callback) {
    if (typeof options === 'function') { callback = options; options = undefined; }
    var error = null;
    try { fsModule.mkdirSync(path, options); } catch (caught) { error = caught; }
    deliverNodeCallback(function() { if (callback) return callback(error); });
  },
  unlinkSync: function(path) {
    var writable = writablePath(path);
    var host = writable !== null ? NativeHost.storage : NativeHost.fs;
    if (!host) throw new Error('EACCES: ' + path);
    if (!fsModule.existsSync(path)) throw Object.assign(new Error('ENOENT: ' + path), { code: 'ENOENT' });
    if (fsModule.statSync(path).isDirectory()) throw Object.assign(new Error('EISDIR: ' + path), { code: 'EISDIR' });
    host.remove(writable !== null ? writable : gameReadPath(path));
  },
  unlink: function(path, callback) {
    var error = null;
    try { fsModule.unlinkSync(path); } catch (caught) { error = caught; }
    deliverNodeCallback(function() { if (callback) return callback(error); });
  },
  renameSync: function(from, to) {
    var source = writablePath(from);
    var destination = writablePath(to);
    if ((source === null) !== (destination === null)) {
      var error = new Error('EXDEV: ' + from);
      error.code = 'EXDEV';
      throw error;
    }
    var host = source !== null ? NativeHost.storage : NativeHost.fs;
    host.rename(source !== null ? source : gameReadPath(from),
      destination !== null ? destination : gameReadPath(to));
  },
  rename: function(from, to, callback) {
    var error = null;
    try { fsModule.renameSync(from, to); } catch (caught) { error = caught; }
    deliverNodeCallback(function() { if (callback) return callback(error); });
  },
  readdirSync: function(path, options) {
    if (!fsModule.statSync(path).isDirectory()) throw Object.assign(new Error('ENOTDIR: ' + path),
      { code: 'ENOTDIR', path: String(path), syscall: 'scandir' });
    var writable = writablePath(path);
    var entries = writable !== null && NativeHost.storage
      ? NativeHost.storage.readDirectory(writable)
      : NativeHost.fs.readDirectory(gamePath(path));
    if (entries === null) throw Object.assign(new Error('ENOENT: ' + path), { code: 'ENOENT' });
    var names = gameDirectoryEntries(path, entries);
    if (options && options.withFileTypes) return names.map(function(name) {
      var stats = fsModule.lstatSync(pathModule.join(String(path), name));
      return { name: name, isFile: stats.isFile.bind(stats), isDirectory: stats.isDirectory.bind(stats),
        isSymbolicLink: stats.isSymbolicLink.bind(stats) };
    });
    var encoding = typeof options === 'string' ? options : options && options.encoding;
    return encoding === 'buffer' ? names.map(function(name) { return Buffer.from(name); }) : names;
  },
  statSync: function(path, options) { return fsMetadata('stat', path, options); },
  lstatSync: function(path, options) { return fsMetadata('lstat', path, options); },
  accessSync: function(path, mode) { return fsMetadata('access', path, mode || 0); },
  rmdirSync: function(path, options) { return fsMetadata('removeDirectory', path, options); },
  rmSync: function(path, options) {
    if (options && options.force && !fsModule.existsSync(path)) return;
    if (fsModule.statSync(path).isDirectory()) {
      if (!options || !options.recursive) throw Object.assign(new Error('EISDIR: ' + path), { code: 'EISDIR' });
      return fsMetadata('removeDirectory', path, options);
    }
    return fsModule.unlinkSync(path);
  },
  realpathSync: function(path) { fsModule.statSync(path); return pathModule.resolve(path); },
  copyFileSync: function(source, destination, flags) {
    if (flags && (flags & 1) && fsModule.existsSync(destination)) {
      throw Object.assign(new Error('EEXIST: ' + destination), { code: 'EEXIST' });
    }
    fsModule.writeFileSync(destination, fsModule.readFileSync(source));
  },
  stat: function(path, options, callback) {
    if (typeof options === 'function') { callback = options; options = undefined; }
    if (typeof callback !== 'function') throw new TypeError('stat requires a callback');
    var result, error = null;
    try { result = fsModule.statSync(path, options); } catch (caught) { error = caught; }
    deliverNodeCallback(function() { return callback(error, result); });
  }
};

function fsMetadata(method, path, options) {
  var writable = writablePath(path);
  var host = writable !== null ? NativeHost.storage : NativeHost.fs;
  try { return host[method](writable !== null ? writable : gameReadPath(path), options); }
  catch (error) {
    if ((method === 'stat' || method === 'lstat') && options && options.throwIfNoEntry === false && error.code === 'ENOENT') return;
    if (error.code) {
      error.path = String(path);
      if (!error.syscall) error.syscall = method;
    }
    throw error;
  }
}
fsModule.constants = globalThis.__pmjsBuiltinRequire('fs').constants;
['appendFile', 'readdir', 'lstat', 'access', 'rmdir', 'rm', 'realpath', 'copyFile'].forEach(function(name) {
  fsModule[name] = function() {
    var args = Array.prototype.slice.call(arguments), callback = args.pop();
    if (typeof callback !== 'function') throw new TypeError(name + ' requires a callback');
    var result, error = null;
    try { result = fsModule[name + 'Sync'].apply(fsModule, args); } catch (caught) { error = caught; }
    deliverNodeCallback(function() {
      if (['access', 'rmdir', 'rm', 'appendFile', 'copyFile'].indexOf(name) >= 0) return callback(error);
      return callback(error, result);
    });
  };
});
fsModule.promises = {};
['readFile', 'writeFile', 'appendFile', 'mkdir', 'unlink', 'rename', 'readdir', 'stat',
  'lstat', 'access', 'rmdir', 'rm', 'realpath', 'copyFile'].forEach(function(name) {
  fsModule.promises[name] = function() {
    var args = Array.prototype.slice.call(arguments);
    return new Promise(function(resolve, reject) {
      args.push(function(error, result) { if (error) reject(error); else resolve(result); });
      fsModule[name].apply(fsModule, args);
    });
  };
});
// END js/pmjs-web/filesystem.js

// BEGIN js/pmjs-web/fonts.js
'use strict';

(function() {
  globalThis.PMJS = globalThis.PMJS || {};

  var registeredFamilies = Object.create(null);
  var descriptorCache = Object.create(null);

  function normalizeFontUrl(url, basePath) {
    if (!url || typeof url !== 'string') return '';

    var clean = url.trim();
    var qIdx = clean.indexOf('?');
    if (qIdx >= 0) clean = clean.slice(0, qIdx);
    var hIdx = clean.indexOf('#');
    if (hIdx >= 0) clean = clean.slice(0, hIdx);

    try {
      if (clean.indexOf('%') >= 0) clean = decodeURIComponent(clean);
    } catch (_) {}

    var relativeToStylesheet = true;

    if (/^[a-z][a-z0-9+.-]*:/i.test(clean)) {
      if (/^file:(?:\/\/localhost)?\/{1,3}game\//i.test(clean)) {
        clean = clean.replace(/^file:(?:\/\/localhost)?\/{1,3}game\//i, '');
        relativeToStylesheet = false;
      } else {
        return '';
      }
    }

    clean = clean.replace(/\\/g, '/');

    if (clean.indexOf('/game/') === 0) {
      clean = clean.slice(6);
      relativeToStylesheet = false;
    } else if (clean.indexOf('game/') === 0) {
      clean = clean.slice(5);
      relativeToStylesheet = false;
    } else if (clean.charAt(0) === '/') {
      clean = clean.slice(1);
      relativeToStylesheet = false;
    }

    if (relativeToStylesheet && basePath && typeof basePath === 'string') {
      var baseDir = '.';
      var slash = basePath.replace(/\\/g, '/').lastIndexOf('/');
      if (slash >= 0) baseDir = basePath.slice(0, slash);
      if (baseDir !== '.' && baseDir !== '') {
        clean = baseDir + '/' + clean;
      }
    }

    var parts = clean.split('/');
    var resolvedParts = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p === '.') continue;
      if (p === '..') {
        if (!resolvedParts.length) {
          return '';
        }
        resolvedParts.pop();
      } else {
        resolvedParts.push(p);
      }
    }

    return resolvedParts.join('/');
  }

  function registerFace(family, filePath, options) {
    if (!family || !filePath) return false;
    var normFamily = String(family).trim().replace(/^['"]|['"]$/g, '');
    if (!normFamily) return false;
    var normPath = normalizeFontUrl(filePath, options && options.basePath);
    if (!normPath) return false;

    var key = normFamily.toLowerCase();
    var existing = registeredFamilies[key];
    if (existing && existing.isOverride && (options && (options.fromCss || options.fromGame))) {
      return false;
    }

    var style = (options && options.style) || 'normal';
    var weight = (options && options.weight) || 400;
    if (existing && existing.path === normPath && existing.style === style &&
        existing.weight === weight) {
      return true;
    }

    registeredFamilies[key] = {
      family: normFamily,
      path: normPath,
      style: style,
      weight: weight,
      state: 'unknown',
      isOverride: !!(options && options.isOverride)
    };

    descriptorCache = Object.create(null);
    return true;
  }

  function registerFontFaceRule(cssRule, basePath) {
    if (!cssRule || typeof cssRule !== 'string') return false;
    if (!/@font-face/i.test(cssRule)) return false;

    var familyMatch = /font-family\s*:\s*['"]?([^'";}]+)['"]?/i.exec(cssRule);
    if (!familyMatch) return false;
    var family = familyMatch[1].trim();

    var srcMatch = /src\s*:\s*([^;]+);?/i.exec(cssRule);
    if (!srcMatch) return false;
    var srcValue = srcMatch[1];

    var styleMatch = /font-style\s*:\s*['"]?([^'";}]+)['"]?/i.exec(cssRule);
    var weightMatch = /font-weight\s*:\s*['"]?([^'";}]+)['"]?/i.exec(cssRule);
    var options = {
      basePath: basePath,
      style: styleMatch ? styleMatch[1].trim().toLowerCase() : 'normal',
      weight: weightMatch ? weightMatch[1].trim().toLowerCase() : 400,
      fromCss: true
    };

    var urlRegex = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
    var match;
    while ((match = urlRegex.exec(srcValue)) !== null) {
      var candidateUrl = match[1].trim();
      if (registerFace(family, candidateUrl, options)) {
        return true;
      }
    }

    return false;
  }

  function registerStylesheet(cssText, stylesheetPath) {
    if (!cssText || typeof cssText !== 'string') return;
    if (PMJS.web && typeof PMJS.web.registerStylesheet === 'function') {
      PMJS.web.registerStylesheet(cssText, stylesheetPath);
      return;
    }
    var ruleRegex = /@font-face\s*\{[^}]+\}/gi;
    var match;
    while ((match = ruleRegex.exec(cssText)) !== null) {
      registerFontFaceRule(match[0], stylesheetPath);
    }
  }

  function initConfigFonts() {
    var config = PMJS.config;
    var fonts = config.fonts || {};
    Object.keys(fonts).forEach(function(family) {
      if (fonts[family]) {
        registerFace(family, fonts[family], { isOverride: true });
      }
    });
  }

  initConfigFonts();

  function probeFontFile(path) {
    if (!path) return false;
    if (typeof NativeHost !== 'undefined' && NativeHost.canvas &&
        typeof NativeHost.canvas.canLoadFont === 'function') {
      try {
        return Boolean(NativeHost.canvas.canLoadFont(path));
      } catch (_) {
        return false;
      }
    }
    if (typeof NativeHost !== 'undefined' && NativeHost.fs &&
        typeof NativeHost.fs.exists === 'function') {
      try {
        return Boolean(NativeHost.fs.exists(path));
      } catch (_) {
        return false;
      }
    }
    return false;
  }

  function ensureFaceReady(entry) {
    if (!entry) return false;
    if (entry.state === 'ready') return true;
    if (entry.state === 'failed') return false;

    if (probeFontFile(entry.path)) {
      entry.state = 'ready';
      return true;
    }
    entry.state = 'failed';
    return false;
  }

  function isFamilyLoaded(family) {
    if (!family || typeof family !== 'string') return false;
    var norm = family.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
    if (!norm) return false;

    var entry = registeredFamilies[norm];
    if (!entry) return false;
    return ensureFaceReady(entry);
  }

  function hasFamily(family) {
    if (!family) return false;
    var key = String(family).trim().replace(/^['"]|['"]$/g, '').toLowerCase();
    return Object.prototype.hasOwnProperty.call(registeredFamilies, key);
  }

  function parseDescriptor(fontString) {
    var raw = String(fontString || '').trim();
    if (!raw) {
      return { size: 10, style: 'normal', weight: 400, families: ['GameFont'] };
    }

    var sizeMatch = /(\d+(?:\.\d+)?)px/i.exec(raw);
    var size = sizeMatch ? Math.max(1, Number(sizeMatch[1])) : 10;
    var sizeEndIndex = sizeMatch ? sizeMatch.index + sizeMatch[0].length : 0;

    var prefix = raw.slice(0, sizeMatch ? sizeMatch.index : 0).toLowerCase();
    var style = prefix.indexOf('italic') >= 0 ? 'italic' : (prefix.indexOf('oblique') >= 0 ? 'oblique' : 'normal');
    var weight = 400;
    if (prefix.indexOf('bold') >= 0) weight = 700;
    var weightMatch = /\b([1-9]00)\b/.exec(prefix);
    if (weightMatch) weight = Number(weightMatch[1]);

    var familyPart = raw.slice(sizeEndIndex).trim();
    var families = [];
    var current = '';
    var inQuote = null;
    for (var i = 0; i < familyPart.length; i++) {
      var ch = familyPart.charAt(i);
      if (inQuote) {
        if (ch === inQuote) {
          inQuote = null;
        } else {
          current += ch;
        }
      } else if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === ',') {
        var trimmed = current.trim();
        if (trimmed) families.push(trimmed);
        current = '';
      } else {
        current += ch;
      }
    }
    var lastTrimmed = current.trim();
    if (lastTrimmed) families.push(lastTrimmed);

    if (!families.length) families.push('GameFont');

    return {
      size: size,
      style: style,
      weight: weight,
      families: families
    };
  }

  function resolveDescriptor(canvasFontString) {
    var cacheKey = String(canvasFontString || '').trim();
    if (cacheKey && descriptorCache[cacheKey]) {
      return descriptorCache[cacheKey];
    }

    var descriptor = parseDescriptor(canvasFontString);
    var matchedFaces = [];

    for (var i = 0; i < descriptor.families.length; i++) {
      var fam = descriptor.families[i];
      var key = fam.toLowerCase();
      var entry = registeredFamilies[key];
      if (entry && ensureFaceReady(entry)) {
        if (!matchedFaces.some(function(face) { return face.path === entry.path; })) {
          matchedFaces.push({ family: entry.family, path: entry.path });
        }
      }
    }

    var gameFontEntry = registeredFamilies.gamefont || registeredFamilies['rmmz-mainfont'];
    if (!matchedFaces.length && gameFontEntry && ensureFaceReady(gameFontEntry)) {
      matchedFaces.push({ family: gameFontEntry.family, path: gameFontEntry.path });
    }
    if (!matchedFaces.length) {
      var defaultPath = (gameFontEntry && gameFontEntry.path) ? gameFontEntry.path : 'fonts/gamefont.ttf';
      matchedFaces.push({ family: 'GameFont', path: defaultPath });
    }

    var resolved = {
      size: descriptor.size,
      style: descriptor.style,
      weight: descriptor.weight,
      families: descriptor.families,
      faces: matchedFaces
    };

    if (cacheKey) {
      descriptorCache[cacheKey] = resolved;
    }

    return resolved;
  }

  function getRegisteredFaces() {
    var snapshot = Object.create(null);
    var keys = Object.keys(registeredFamilies);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var e = registeredFamilies[k];
      snapshot[k] = {
        family: e.family,
        path: e.path,
        style: e.style,
        weight: e.weight,
        state: e.state
      };
    }
    return snapshot;
  }

  PMJS.fonts = {
    normalizeFontUrl: normalizeFontUrl,
    registerFace: registerFace,
    registerFontFaceRule: registerFontFaceRule,
    registerStylesheet: registerStylesheet,
    hasFamily: hasFamily,
    isFamilyLoaded: isFamilyLoaded,
    parseDescriptor: parseDescriptor,
    resolveDescriptor: resolveDescriptor,
    getRegisteredFaces: getRegisteredFaces
  };
})();
// END js/pmjs-web/fonts.js

// BEGIN js/pmjs-core/achievements.js
'use strict';

(function() {
  var FILE = 'achievements.json';
  var VERSION = 1;
  function own(object, key) { return Object.prototype.hasOwnProperty.call(object, key); }
  function progress(value) {
    return value && typeof value.stat === 'string' && value.stat &&
      typeof value.target === 'number' && isFinite(value.target)
      ? { stat: value.stat, target: value.target } : null;
  }
  function achievement(id, value) {
    value = value && typeof value === 'object' ? value : {};
    return {
      name: typeof value.name === 'string' && value.name ? value.name : id,
      description: typeof value.description === 'string' ? value.description : '',
      hidden: value.hidden === true,
      icon: typeof value.icon === 'string' && value.icon ? value.icon : null,
      progress: progress(value.progress),
      unlocked: value.unlocked === true,
      unlockedAt: value.unlocked === true && typeof value.unlockedAt === 'string'
        ? value.unlockedAt : null
    };
  }
  function createPortableAchievements(options) {
    options = options || {};
    var storage = options.storage;
    var catalog = Array.isArray(options.catalog) ? options.catalog : [];
    var now = options.now || function() { return new Date().toISOString(); };
    var nowMs = options.nowMilliseconds || function() { return Date.now(); };
    var warn = options.warn || function(message) {
      if (typeof console !== 'undefined' && console.warn) console.warn(message);
    };
    var state = null;
    var dirty = false;
    if (!storage || typeof storage.readText !== 'function' || typeof storage.writeText !== 'function')
      throw new Error('portable achievements require NativeHost.storage');
    function empty() {
      return { schemaVersion: VERSION, achievements: Object.create(null), stats: Object.create(null) };
    }
    function mergeCatalog(target) {
      var changed = false;
      catalog.forEach(function(configured) {
        if (!configured || typeof configured.id !== 'string' || !configured.id) {
          warn('Ignoring achievement catalog entry without a non-empty id'); return;
        }
        var id = configured.id;
        var previous = own(target.achievements, id) ? achievement(id, target.achievements[id]) : achievement(id, {});
        var merged = achievement(id, Object.assign({}, previous, configured, {
          unlocked: previous.unlocked, unlockedAt: previous.unlockedAt
        }));
        if (JSON.stringify(target.achievements[id]) !== JSON.stringify(merged)) changed = true;
        target.achievements[id] = merged;
      });
      return changed;
    }
    function normalize(parsed) {
      if (!parsed || parsed.schemaVersion !== VERSION || !parsed.achievements ||
          typeof parsed.achievements !== 'object' || Array.isArray(parsed.achievements) ||
          !parsed.stats || typeof parsed.stats !== 'object' || Array.isArray(parsed.stats))
        throw new Error('unsupported achievements file schema');
      var result = empty();
      Object.keys(parsed.achievements).forEach(function(id) {
        result.achievements[id] = achievement(id, parsed.achievements[id]);
      });
      Object.keys(parsed.stats).forEach(function(name) {
        var value = parsed.stats[name];
        if (typeof value === 'number' && isFinite(value)) result.stats[name] = value;
      });
      return result;
    }
    function clone(value) {
      var result = JSON.parse(JSON.stringify(value));
      result.achievements = Object.assign(Object.create(null), result.achievements);
      result.stats = Object.assign(Object.create(null), result.stats);
      return result;
    }
    function persist(value) { storage.writeText(FILE, JSON.stringify(value, null, 2) + '\n'); }
    function initialize() {
      if (state) return state;
      var text = storage.readText(FILE);
      var write = text === null || typeof text === 'undefined';
      var next;
      if (write) next = empty();
      else try { next = normalize(JSON.parse(text)); }
      catch (error) {
        if (typeof storage.rename === 'function') {
          var base = FILE + '.corrupt-' + nowMs();
          var backup = base;
          var suffix = 1;
          while (typeof storage.exists === 'function' && storage.exists(backup))
            backup = base + '-' + suffix++;
          storage.rename(FILE, backup); warn('Preserved unreadable achievements data as ' + backup);
        }
        warn('Rebuilding achievements data: ' + error.message); next = empty(); write = true;
      }
      if (mergeCatalog(next)) write = true;
      if (write) persist(next);
      state = next;
      dirty = false;
      return state;
    }
    function validateId(id) {
      if (typeof id !== 'string' || !id) throw new TypeError('achievement id must be a non-empty string');
    }
    function names() { initialize(); return Object.keys(state.achievements); }
    function isUnlocked(id) {
      validateId(id); initialize();
      return own(state.achievements, id) && state.achievements[id].unlocked;
    }
    function setUnlocked(id, unlocked) {
      validateId(id); initialize();
      var learned = !own(state.achievements, id);
      var desired = unlocked === true;
      if (!learned && state.achievements[id].unlocked === desired) return false;
      var next = clone(state);
      if (learned) next.achievements[id] = achievement(id, {});
      next.achievements[id].unlocked = desired;
      next.achievements[id].unlockedAt = desired ? now() : null;
      persist(next);
      state = next;
      dirty = false;
      return true;
    }
    function getStat(name) {
      if (typeof name !== 'string' || !name) throw new TypeError('stat name must be a non-empty string');
      initialize(); return own(state.stats, name) ? state.stats[name] : 0;
    }
    function setStat(name, value) {
      if (typeof name !== 'string' || !name) throw new TypeError('stat name must be a non-empty string');
      if (typeof value !== 'number' || !isFinite(value)) throw new TypeError('stat value must be finite');
      initialize();
      if (own(state.stats, name) && state.stats[name] === value) return false;
      var next = clone(state);
      var unlockedAchievement = false;
      next.stats[name] = value;
      Object.keys(next.achievements).forEach(function(id) {
        var entry = next.achievements[id];
        if (!entry.unlocked && entry.progress && entry.progress.stat === name && value >= entry.progress.target) {
          entry.unlocked = true; entry.unlockedAt = now();
          unlockedAchievement = true;
        }
      });
      if (unlockedAchievement) {
        persist(next);
        dirty = false;
      } else {
        dirty = true;
      }
      state = next;
      return true;
    }
    function resetStats(clearAchievements) {
      initialize();
      var next = clone(state);
      next.stats = Object.create(null);
      if (clearAchievements === true) Object.keys(next.achievements).forEach(function(id) {
        next.achievements[id].unlocked = false; next.achievements[id].unlockedAt = null;
      });
      state = next;
      dirty = true;
      return true;
    }
    function flush() {
      initialize();
      if (!dirty) return false;
      persist(state);
      dirty = false;
      return true;
    }
    return { get initialized() { return state !== null; }, initialize: initialize, names: names, isUnlocked: isUnlocked,
      setUnlocked: setUnlocked, getStat: getStat, setStat: setStat,
      resetStats: resetStats, flush: flush };
  }
  globalThis.createPortableAchievements = createPortableAchievements;
  var config = PMJS.config.achievements || {};
  globalThis.pmjsAchievements = createPortableAchievements({ storage: NativeHost.storage, catalog: config.catalog });
})();
// END js/pmjs-core/achievements.js

// BEGIN js/pmjs-web/modules.js
var moduleCache = Object.create(null);
var registeredCommonJsModules = Object.create(null);
var guestTimersModule;
function registerCommonJsModule(names, exports) {
  var requestedNames = Array.isArray(names) ? names : [names];
  if (!requestedNames.length) throw new Error('module registration requires a name');
  for (var index = 0; index < requestedNames.length; index++) {
    var name = requestedNames[index];
    if (typeof name !== 'string' || !name) {
      throw new Error('module registration names must be non-empty strings');
    }
    if (Object.prototype.hasOwnProperty.call(registeredCommonJsModules, name)) {
      throw new Error("module '" + name + "' is already registered");
    }
    registeredCommonJsModules[name] = exports;
  }
}
function countNwCompatibilityUse(method) {
  PMJS.compat.hit('browser.nwGui', method);
}
function compatibilityCountedNoop(method) {
  return function() { countNwCompatibilityUse(method); };
}
function unavailableDevTools() {
  // Error reporting must preserve the game exception.
  try { PMJS.compat.observed('browser.devtools', 'Developer tools are unavailable'); } catch (_) {}
  return false;
}
var NwEventEmitter = globalThis.__pmjsBuiltinRequire('events').EventEmitter;
var nativeWindow = new NwEventEmitter();
var guestNativeWindow = typeof PMJS.tasks.wrapNodeEmitter === 'function'
  ? PMJS.tasks.wrapNodeEmitter(nativeWindow, ['emit']) : nativeWindow;
if (NativeHost.runtime.interceptWindowClose) NativeHost.runtime.interceptWindowClose(true);
function dispatchNodeEmitterEvent(emitter, event, args) {
  try { return emitter.emit.apply(emitter, [event].concat(args || [])); }
  catch (error) {
    if (typeof PMJS.tasks.nodeListenerException === 'function') {
      throw PMJS.tasks.nodeListenerException(error);
    }
    if (typeof pmjsReportNodeException === 'function') pmjsReportNodeException(error);
    else console.error('[pmjs] uncaught exception in Node callback:', error);
    return false;
  }
}
function windowState() { return NativeHost.runtime.windowState(); }
function windowCommand(name, x, y) {
  NativeHost.runtime.windowCommand(name, Number(x) || 0, Number(y) || 0);
  globalThis.__pmjsUpdateWindowState(windowState());
}
var nativeWindowClosed = false;
function closeNativeWindow(force, nodeEvent) {
  if (nativeWindowClosed) return;
  if (!force && nativeWindow.listenerCount('close')) {
    if (nodeEvent) dispatchNodeEmitterEvent(nativeWindow, 'close');
    else nativeWindow.emit('close');
  }
  else {
    nativeWindowClosed = true;
    NativeHost.runtime.quit();
    if (nodeEvent) dispatchNodeEmitterEvent(nativeWindow, 'closed');
    else nativeWindow.emit('closed');
  }
}
function reloadNativeSession() { return NativeHost.runtime.reload(); }
Object.assign(nativeWindow, {
  showDevTools: unavailableDevTools, closeDevTools: unavailableDevTools,
  isDevToolsOpen: function() { return false; },
  close: closeNativeWindow, reload: reloadNativeSession, reloadIgnoringCache: reloadNativeSession,
  focus: function() { windowCommand('focus'); },
  blur: function() { countNwCompatibilityUse('Window.blur'); },
  show: function() { windowCommand('show'); }, hide: function() { windowCommand('hide'); },
  maximize: function() { windowCommand('maximize'); },
  unmaximize: function() { windowCommand('restore'); },
  minimize: function() { windowCommand('minimize'); }, restore: function() { windowCommand('restore'); },
  enterFullscreen: function() { NativeHost.runtime.setFullscreen(true); },
  leaveFullscreen: function() { NativeHost.runtime.setFullscreen(false); },
  toggleFullscreen: function() { NativeHost.runtime.setFullscreen(!NativeHost.runtime.isFullscreen()); },
  moveTo: function(x, y) { windowCommand('move', x, y); },
  moveBy: function(x, y) { var state = windowState(); windowCommand('move', state.x + x, state.y + y); },
  resizeTo: function(width, height) { windowCommand('resize', width, height); },
  resizeBy: function(width, height) { var state = windowState(); windowCommand('resize', state.width + width, state.height + height); },
  setPosition: function(position) {
    if (position !== 'center') throw new RangeError('unsupported window position: ' + position);
    var state = windowState();
    windowCommand('move', (screen.availWidth - state.width) / 2, (screen.availHeight - state.height) / 2);
  },
  setMaximumSize: function(width, height) { windowCommand('maximum', width, height); },
  setMinimumSize: function(width, height) { windowCommand('minimum', width, height); },
  setAlwaysOnTop: function(enabled) { windowCommand('alwaysOnTop', enabled ? 1 : 0); },
  setShowInTaskbar: compatibilityCountedNoop('Window.setShowInTaskbar'),
  setResizable: function(enabled) { windowCommand('resizable', enabled ? 1 : 0); },
  capturePage: function(callback, options) {
    if (typeof callback !== 'function') throw new TypeError('capturePage requires a callback');
    options = typeof options === 'string' ? { format: options } : options || {};
    var format = options.format || 'jpeg', datatype = options.datatype || 'datauri';
    if (['png', 'jpeg', 'jpg'].indexOf(format) < 0 || ['buffer', 'raw', 'datauri'].indexOf(datatype) < 0) {
      throw new TypeError('unsupported capturePage format or datatype');
    }
    captureRequests.push({ callback: callback, format: format, datatype: datatype });
  },
  zoomLevel: 0, menu: null
});
Object.defineProperties(nativeWindow, {
  isFullscreen: { get: function() { return NativeHost.runtime.isFullscreen(); } },
  x: { get: function() { return windowState().x; }, set: function(value) { this.moveTo(value, this.y); } },
  y: { get: function() { return windowState().y; }, set: function(value) { this.moveTo(this.x, value); } },
  width: { get: function() { return nativeWindowWidth; }, set: function(value) { this.resizeTo(value, this.height); } },
  height: { get: function() { return nativeWindowHeight; }, set: function(value) { this.resizeTo(this.width, value); } },
  title: { get: function() { return globalThis.__pmjsGameInfo && globalThis.__pmjsGameInfo.title || PMJS.config.title || 'PMJS'; },
    set: function(value) { globalThis.__pmjsSetWindowTitle(value); } }
});
var nativeApp = new NwEventEmitter();
Object.assign(nativeApp, { argv: [], fullArgv: [], dataPath: '/save', manifest: {},
  quit: function() { closeNativeWindow(true); },
  clearCache: compatibilityCountedNoop('App.clearCache'),
  crashBrowser: compatibilityCountedNoop('App.crashBrowser'),
  setCrashDumpDir: compatibilityCountedNoop('App.setCrashDumpDir') });
var nativeScreen = new NwEventEmitter();
var guestNativeScreen = typeof PMJS.tasks.wrapNodeEmitter === 'function'
  ? PMJS.tasks.wrapNodeEmitter(nativeScreen, ['emit']) : nativeScreen;
nativeScreen.Init = function() {
  nativeScreen.screens = typeof NativeHost.runtime.screens === 'function' ? NativeHost.runtime.screens() : [{ id: 0, bounds: { x: 0, y: 0, width: screen.width, height: screen.height },
    work_area: { x: 0, y: 0, width: screen.availWidth, height: screen.availHeight }, scaleFactor: 1 }];
};
var nativeNwGui = {
  App: nativeApp,
  Window: { get: function() { return guestNativeWindow; }, open: function(url) {
    if (/^(https?:\/\/|mailto:)/i.test(String(url))) { openNativeExternal(url); return; }
    var error = new Error('Secondary HTML windows are unavailable');
    error.code = 'ERR_NW_UNSUPPORTED_WINDOW';
    throw error;
  } },
  Screen: guestNativeScreen,
  Shell: { openExternal: function(url) { return openNativeExternal(url); },
    openItem: compatibilityCountedNoop('Shell.openItem'),
    showItemInFolder: compatibilityCountedNoop('Shell.showItemInFolder') },
  Menu: function(options) {
    this.type = options && options.type || 'contextmenu';
    this.items = [];
    this.append = function(item) { this.items.push(item); };
    this.insert = function(item, index) { this.items.splice(index, 0, item); };
    this.remove = function(item) { var index = this.items.indexOf(item); if (index >= 0) this.items.splice(index, 1); };
    this.removeAt = function(index) { this.items.splice(index, 1); };
    this.popup = compatibilityCountedNoop('Menu.popup');
    this.createMacBuiltin = compatibilityCountedNoop('Menu.createMacBuiltin');
  },
  MenuItem: function(options) { Object.assign(this, { type: 'normal', label: '', enabled: true, checked: false }, options); },
  Tray: function() { this.remove = compatibilityCountedNoop('Tray.remove'); },
  Clipboard: { get: function() { return {
    get: function(type) {
      if (type && type !== 'text') throw new TypeError('only text clipboard data is supported');
      return NativeHost.runtime.clipboardText();
    },
    set: function(text, type) {
      if (type && type !== 'text') throw new TypeError('only text clipboard data is supported');
      NativeHost.runtime.clipboardText(String(text));
    }, clear: function() { NativeHost.runtime.clipboardText(''); }
  }; } }
};
if (PMJS.phases) PMJS.phases.on('windowLoaded', 'pmjs.desktop.loaded', function() {
  PMJS.tasks.enqueue(function() { dispatchNodeEmitterEvent(nativeWindow, 'loaded'); }, { errorMode: 'event' });
});
var captureRequests = [];
PMJS.tasks.onStop(function() { captureRequests.length = 0; });
globalThis.__pmjsAfterPresent = function() {
  if (!captureRequests.length) return;
  var pending = captureRequests.splice(0);
  pending.forEach(function(request) {
    var canvas = NativeHost.canvas.captureDrawable().handle, data;
    try {
      var png = request.format === 'png';
      data = Buffer.from(png ? NativeHost.canvas.encodePng(canvas) : NativeHost.canvas.encodeJpeg(canvas, 0.9));
      if (request.datatype !== 'buffer') data = (request.datatype === 'datauri' ? 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' : '') + data.toString('base64');
    } finally { NativeHost.canvas.release(canvas); }
    PMJS.tasks.enqueue(function() { return request.callback(data); }, { errorMode: 'uncaught' });
  });
};
var previousNwFullscreen = NativeHost.runtime.isFullscreen();
globalThis.__pmjsDispatchWindowEvents = function(events) {
  events.forEach(function(event) {
    if (event.type === 'display') {
      var old = nativeScreen.screens || [];
      nativeScreen.Init();
      var current = nativeScreen.screens;
      if (current.length > old.length) dispatchNodeEmitterEvent(nativeScreen, 'displayAdded', [current[event.x]]);
      else if (current.length < old.length) dispatchNodeEmitterEvent(nativeScreen, 'displayRemoved', [event.x]);
      else dispatchNodeEmitterEvent(nativeScreen, 'displayBoundsChanged', [current[event.x]]);
    } else if (event.type === 'enter-fullscreen' || event.type === 'leave-fullscreen') {
      previousNwFullscreen = event.type === 'enter-fullscreen';
      dispatchNodeEmitterEvent(nativeWindow, event.type);
    } else if (event.type === 'close') closeNativeWindow(false, true);
    else if (event.type === 'move' || event.type === 'resize') dispatchNodeEmitterEvent(nativeWindow, event.type, [event.x, event.y]);
    else dispatchNodeEmitterEvent(nativeWindow, event.type);
  });
  var fullscreen = NativeHost.runtime.isFullscreen();
  if (fullscreen !== previousNwFullscreen) {
    previousNwFullscreen = fullscreen;
    dispatchNodeEmitterEvent(nativeWindow, fullscreen ? 'enter-fullscreen' : 'leave-fullscreen');
  }
};
globalThis.moveTo = nativeWindow.moveTo;
globalThis.moveBy = nativeWindow.moveBy;
globalThis.resizeTo = nativeWindow.resizeTo;
globalThis.resizeBy = nativeWindow.resizeBy;
globalThis.focus = nativeWindow.focus;
['screenX', 'screenY', 'outerWidth', 'outerHeight'].forEach(function(name, index) {
  Object.defineProperty(globalThis, name, { configurable: true, get: function() {
    return windowState()[['x', 'y', 'width', 'height'][index]];
  } });
});
globalThis.location.reload = reloadNativeSession;
globalThis.chrome = { runtime: { reload: reloadNativeSession } };
function registeredModule(request, parentDirectory) {
  if (Object.prototype.hasOwnProperty.call(registeredCommonJsModules, request)) return request;
  if (request.charAt(0) === '.' || request.charAt(0) === '/') {
    var absolute = pathModule.resolve(parentDirectory || '/game', request);
    var names = Object.keys(registeredCommonJsModules);
    for (var index = 0; index < names.length; index++) {
      if (names[index].charAt(0) !== '.') continue;
      var candidate = pathModule.resolve('/game', names[index]);
      if (candidate === absolute || candidate.replace(/\.js$/, '') === absolute.replace(/\.js$/, '')) return names[index];
    }
  }
  return null;
}
function resolveModule(request, parentDirectory) {
  function file(base) {
    var candidates = [base, base + '.js', base + '.json'];
    for (var index = 0; index < candidates.length; index++) {
      if (fsModule.existsSync(candidates[index]) && !fsModule.statSync(candidates[index]).isDirectory()) return candidates[index];
    }
    return null;
  }
  function directory(base) {
    if (!fsModule.existsSync(base) || !fsModule.statSync(base).isDirectory()) return null;
    var manifest = pathModule.join(base, 'package.json');
    if (fsModule.existsSync(manifest)) {
      var entry = JSON.parse(fsModule.readFileSync(manifest, 'utf8')).main;
      if (typeof entry === 'string' && entry) {
        var target = pathModule.resolve(base, entry);
        var resolved = file(target) || file(pathModule.join(target, 'index'));
        if (resolved) return resolved;
      }
    }
    return file(pathModule.join(base, 'index'));
  }
  var registered = registeredModule(request, parentDirectory);
  if (registered !== null) return registered;
  if (request.charAt(0) === '.' || request.charAt(0) === '/') {
    var base = pathModule.resolve(parentDirectory, request);
    var resolved = file(base) || directory(base);
    if (resolved) return resolved;
  } else {
    var parent = pathModule.resolve(parentDirectory);
    for (;;) {
      var candidate = pathModule.join(parent, 'node_modules', request);
      var found = file(candidate) || directory(candidate);
      if (found) return found;
      if (parent === '/game' || parent === '/') break;
      parent = pathModule.dirname(parent);
    }
    // Older desktop plugins also resolve bare game-relative scripts.
    var local = pathModule.resolve('/game', request);
    var fallback = file(local) || directory(local);
    if (fallback) return fallback;
  }
  var error = new Error("Cannot find module '" + request + "'");
  error.code = 'MODULE_NOT_FOUND';
  throw error;
}

var guestMainModule = { id: '.', filename: '/game/index.html', exports: {}, loaded: true, children: [] };
function createGuestRequire(directory, parent) {
  var localRequire = function(request) { return requireModule(request, directory, parent); };
  localRequire.resolve = function(request) {
    var builtin = guestBuiltin(request);
    return builtin !== undefined ? request : resolveModule(request, directory);
  };
  localRequire.cache = moduleCache;
  localRequire.main = guestMainModule;
  return localRequire;
}
function loadCommonJs(filename, parent) {
  if (moduleCache[filename]) return moduleCache[filename].exports;
  var source = fsModule.readFileSync(filename, 'utf8').replace(/^\uFEFF/, '');
  var module = { id: filename, filename: filename, exports: {}, loaded: false,
    parent: parent || guestMainModule, children: [], paths: [] };
  module.require = createGuestRequire(dirname(filename), module);
  moduleCache[filename] = module;
  module.parent.children.push(module);
  try {
    if (filename.endsWith('.json')) module.exports = JSON.parse(source);
    else {
      var wrapper = Function('exports', 'require', 'module', '__filename', '__dirname',
        source.replace(/^#![^\n]*\n/, '\n'));
      wrapper.call(module.exports, module.exports, module.require, module, filename, dirname(filename));
    }
    module.loaded = true;
  } catch (error) {
    delete moduleCache[filename];
    module.parent.children.splice(module.parent.children.indexOf(module), 1);
    throw error;
  }
  return module.exports;
}
function guestBuiltin(request) {
  var name = request.replace(/^node:/, '');
  if (name === 'path') return pathModule;
  if (name === 'fs') return fsModule;
  if (name === 'fs/promises') return fsModule.promises;
  if (name === 'nw.gui' || name === 'nw') return nativeNwGui;
  if (name === 'child_process') return NativeHost.runtime.childProcess;
  if (name === 'timers' && globalThis.__pmjsBuiltinRequire) {
    if (!guestTimersModule) {
      guestTimersModule = {
        setTimeout: globalThis.setTimeout,
        clearTimeout: globalThis.clearTimeout,
        setInterval: globalThis.setInterval,
        clearInterval: globalThis.clearInterval,
        setImmediate: globalThis.setImmediate,
        clearImmediate: globalThis.clearImmediate
      };
    }
    return guestTimersModule;
  }
  if (name === 'os') {
    var os = globalThis.__pmjsBuiltinRequire('os');
    return Object.assign({}, os, { homedir: function() { return '/save'; } });
  }
  if (['crypto', 'buffer', 'zlib', 'events', 'util', 'stream', 'string_decoder', 'assert', 'dns',
    'url', 'querystring'].indexOf(name) >= 0 && globalThis.__pmjsBuiltinRequire) {
    return globalThis.__pmjsBuiltinRequire(name);
  }
}
function requireModule(request, parentDirectory, parent) {
  if (typeof request !== 'string' || !request) throw new TypeError('module name must be a non-empty string');
  var builtin = guestBuiltin(request);
  if (builtin !== undefined) return builtin;
  var filename = resolveModule(request, parentDirectory || '/game');
  if (Object.prototype.hasOwnProperty.call(registeredCommonJsModules, filename)) return registeredCommonJsModules[filename];
  if (filename.endsWith('.node')) throw new Error('Native guest addons are unavailable: ' + filename);
  return loadCommonJs(filename, parent);
}

globalThis.require = createGuestRequire('/game', guestMainModule);
guestMainModule.require = globalThis.require;
guestMainModule.paths = ['/game/node_modules'];
globalThis.nw = nativeNwGui;
var hostProcessVersions = typeof process !== 'undefined' && process.versions ? process.versions : {};
var hostProcessHrtime = typeof process !== 'undefined' ? process.hrtime : undefined;
var hostProcessPid = typeof process !== 'undefined' ? process.pid : undefined;
var guestArguments = NativeHost.runtime.arguments || [];
var nwCompatVersion = PMJS.config.nwVersion || (globalThis.PMJS_RUNTIME_ENGINE === 'mz' ? '0.48.4' : '0.29.0');
var guestProcess = new NwEventEmitter();
var guestNodeMajor = 9;
Object.assign(guestProcess, {
  pid: hostProcessPid,
  platform: nativePlatform.platform,
  arch: nativePlatform.arch,
  env: { APPDATA: '/save/', LOCALAPPDATA: '/save/', HOME: '/save' },
  mainModule: guestMainModule,
  argv: ['/game/pmjs', '/game/index.html'].concat(guestArguments),
  cwd: function() { return '/game'; },
  nextTick: function(callback) {
    var args = Array.prototype.slice.call(arguments, 1);
    PMJS.tasks.nextTick(callback, args);
  },
  hrtime: hostProcessHrtime,
  execPath: '/game/pmjs',
  version: 'v' + (hostProcessVersions.node || '12.0.0'),
  versions: Object.assign({}, hostProcessVersions, { nw: nwCompatVersion, 'node-webkit': nwCompatVersion, 'nw-flavor': 'sdk' })
});
globalThis.process = guestProcess;
globalThis.pmjsReportNodeException = function(error) {
  if (guestProcess.listenerCount('uncaughtException')) {
    guestProcess.emit('uncaughtException', error);
  } else {
    console.error('[pmjs] uncaught exception in Node callback:', error);
  }
};
var guestUnhandledPromiseIds = new WeakMap();
var guestUnhandledPromiseId = 0;
var guestUnhandledDeprecationWarned = false;
function emitGuestPromiseWarning(name, message, code, stack) {
  var warning = new Error(message);
  warning.name = name;
  if (code) warning.code = code;
  if (stack) warning.stack = stack;
  if (!guestProcess.emit('warning', warning)) {
    console.warn((warning.code ? '[' + warning.code + '] ' : '') + (warning.stack || warning));
  }
}
function rejectedValueText(reason) {
  try { return reason && reason.stack ? reason.stack : String(reason); }
  catch (_) { return '<unprintable rejection reason>'; }
}
function rejectedValueStack(reason) {
  try { return reason && reason.stack; }
  catch (_) { return undefined; }
}
globalThis.pmjsReportUnhandledPromiseRejection = function(reason, promise, origin) {
  if (origin === 'browser') {
    var event = { type: 'unhandledrejection', reason: reason, promise: promise,
      cancelable: true, defaultPrevented: false,
      preventDefault: function() { this.defaultPrevented = true; } };
    if (typeof globalThis.dispatchEvent === 'function') globalThis.dispatchEvent(event);
    if (!event.defaultPrevented) console.error('[pmjs] unhandled promise rejection:', reason);
    return;
  }
  var id = ++guestUnhandledPromiseId;
  guestUnhandledPromiseIds.set(promise, id);
  if (guestProcess.emit('unhandledRejection', reason, promise)) return;
  emitGuestPromiseWarning('UnhandledPromiseRejectionWarning', rejectedValueText(reason));
  var modeHint = guestNodeMajor >= 12
    ? ' To terminate the node process on unhandled promise rejection, use the CLI flag `--unhandled-rejections=strict` (see https://nodejs.org/api/cli.html#cli_unhandled_rejections_mode).'
    : '';
  emitGuestPromiseWarning('UnhandledPromiseRejectionWarning',
    'Unhandled promise rejection. This error originated either by throwing inside of an async function without a catch block, ' +
    'or by rejecting a promise which was not handled with .catch().' + modeHint + ' (rejection id: ' + id + ')', null,
    rejectedValueStack(reason));
  if (!guestUnhandledDeprecationWarned) {
    guestUnhandledDeprecationWarned = true;
    emitGuestPromiseWarning('DeprecationWarning', 'Unhandled promise rejections are deprecated. In the future, promise ' +
      'rejections that are not handled will terminate the Node.js process with a non-zero exit code.', 'DEP0018');
  }
};
globalThis.pmjsReportHandledPromiseRejection = function(promise, origin) {
  if (origin === 'browser') {
    var event = { type: 'rejectionhandled', promise: promise };
    if (typeof globalThis.dispatchEvent === 'function') globalThis.dispatchEvent(event);
    return;
  }
  var id = guestUnhandledPromiseIds.get(promise);
  guestUnhandledPromiseIds.delete(promise);
  if (!guestProcess.emit('rejectionHandled', promise) && id !== undefined) {
    emitGuestPromiseWarning('PromiseRejectionHandledWarning',
      'Promise rejection was handled asynchronously (rejection id: ' + id + ')');
  }
};
var packageText = NativeHost.fs.readText('package.json');
nativeNwGui.App.manifest = packageText === null ? NativeHost.runtime.manifest || {} : JSON.parse(packageText);
nativeNwGui.App.argv = guestArguments.slice();
nativeNwGui.App.fullArgv = process.argv.slice();

function openNativeExternal(url) {
  var address = String(url);
  if (!/^(https?:\/\/|mailto:)/i.test(address) || /[\x00-\x20]/.test(address)) {
    return false;
  }
  var opened = !!NativeHost.runtime.openExternal(address);
  if (!opened) console.warn('[pmjs] system browser could not open URL: ' + address);
  return opened;
}

globalThis.open = function(url) {
  // An external browser has no guest WindowProxy to return.
  if (url !== undefined && String(url) !== '') openNativeExternal(url);
  return null;
};
globalThis.close = closeNativeWindow;
// END js/pmjs-web/modules.js

// BEGIN js/pmjs-core/steam.js
'use strict';

(function() {
  var config = PMJS.config.steam || {};
  if (config.provider !== 'portable') return;
  var storage = NativeHost.storage;
  var initialized = false, profile = null, cloud = null;
  var events = new (globalThis.__pmjsBuiltinRequire('events').EventEmitter)();
  var quota = 1024 * 1024 * 1024;

  function unavailable(service) {
    var error = new Error(service + ' is unavailable in the local Steam provider');
    error.code = 'ERR_STEAM_UNAVAILABLE';
    return error;
  }
  function complete(callback, args) {
    if (typeof callback === 'function') PMJS.tasks.enqueue(function() {
      callback.apply(undefined, args);
    }, { errorMode: 'event' });
  }
  function call(operation, success, failure, resultArguments) {
    var result;
    try { result = operation(); }
    catch (error) {
      if (typeof failure === 'function') complete(failure, [error]);
      else console.error('[pmjs] local Steam operation failed:', error);
      return { ok: false };
    }
    complete(success, resultArguments ? resultArguments(result) : []);
    return { ok: true, value: result };
  }
  function readJson(name) {
    var text = storage.readText(name);
    return text === null ? null : JSON.parse(text);
  }
  function writeJson(name, value) { storage.writeText(name, JSON.stringify(value, null, 2) + '\n'); }
  function getProfile() {
    if (!profile) {
      var next = readJson('steam-profile.json');
      if (!next) {
        var bytes = globalThis.__pmjsBuiltinRequire('crypto').randomBytes(4);
        var accountId = bytes.readUInt32LE(0) || 1;
        next = { screenName: 'Offline Player', accountId: accountId,
          steamId: String(76561197960265728n + BigInt(accountId)), level: 0 };
        writeJson('steam-profile.json', next);
      }
      if (!Number.isInteger(next.accountId) || next.accountId <= 0 ||
          !/^\d+$/.test(String(next.steamId)) || typeof next.screenName !== 'string') {
        throw new Error('invalid local Steam profile');
      }
      profile = next;
    }
    var value = Object.assign({}, profile);
    ['screenName', 'steamId', 'accountId', 'level', 'staticAccountId'].forEach(function(key) {
      if (config[key] !== undefined) value[key] = config[key];
    });
    if (value.staticAccountId === undefined) value.staticAccountId = value.accountId;
    return value;
  }
  function steamId() {
    var user = getProfile();
    var staticKey = config.staticAccountId === undefined
      ? String(BigInt(user.steamId) & ~(0xfffffn << 32n)) : String(config.staticAccountId);
    return Object.assign({}, user, {
      isValid: config.validSteamId !== false,
      getPersonaName: function() { return user.screenName; },
      getAccountID: function() { return user.accountId; },
      getRawSteamID: function() { return user.steamId; },
      getStaticAccountKey: function() { return staticKey; },
      getSteamLevel: function() { return user.level; }
    });
  }
  function cloudState() {
    if (!cloud) {
      var next = readJson('steam-cloud.json') || { enabled: true };
      if (typeof next.enabled !== 'boolean') throw new Error('invalid local Steam cloud state');
      cloud = next;
    }
    return cloud;
  }
  function cloudPath(name) {
    if (typeof name !== 'string' || !name || name.indexOf('\0') >= 0 ||
        /^[\\/]/.test(name) || name.replace(/\\/g, '/').split('/').some(function(part) {
          return part === '..' || part === '.' || part === '';
        })) throw new TypeError('invalid Steam cloud filename');
    return 'steam-cloud/files/' + name.replace(/\\/g, '/');
  }
  function cloudFiles() {
    var result = [];
    function visit(directory, prefix) {
      (storage.readDirectory(directory) || []).forEach(function(name) {
        var relative = directory + '/' + name;
        if (storage.isDirectory(relative)) visit(relative, prefix + name + '/');
        else result.push({ name: prefix + name, size: storage.readBytes(relative).byteLength });
      });
    }
    visit('steam-cloud/files', '');
    return result.sort(function(a, b) { return a.name.localeCompare(b.name); });
  }
  function initialize() {
    if (initialized) return true;
    getProfile();
    cloudState();
    pmjsAchievements.initialize();
    initialized = true;
    return true;
  }
  globalThis.pmjsSteam = {
    initialize: initialize,
    get initialized() { return initialized; },
    profile: getProfile, steamId: steamId, events: events,
    call: call, complete: complete, unavailable: unavailable,
    flush: function() { if (pmjsAchievements.initialized) pmjsAchievements.flush(); },
    cloud: {
      enabled: function() { return cloudState().enabled; },
      accountEnabled: function() { return true; },
      enable: function(enabled) {
        var next = { enabled: !!enabled };
        writeJson('steam-cloud.json', next);
        cloud = next;
      },
      read: function(name) {
        if (!cloudState().enabled) throw unavailable('Cloud files');
        var contents = storage.readText(cloudPath(name));
        if (contents === null) throw Object.assign(new Error('Cloud file not found: ' + name), { code: 'ENOENT' });
        return contents;
      },
      write: function(name, contents) {
        if (!cloudState().enabled) throw unavailable('Cloud files');
        var target = cloudPath(name), text = String(contents);
        var old = storage.readBytes(target);
        var used = cloudFiles().reduce(function(total, file) { return total + file.size; }, 0);
        if (used - (old ? old.byteLength : 0) + Buffer.byteLength(text) > quota) {
          throw Object.assign(new Error('Local cloud quota exceeded'), { code: 'ENOSPC' });
        }
        storage.writeText(target, text);
      },
      remove: function(name) {
        if (!cloudState().enabled) throw unavailable('Cloud files');
        var target = cloudPath(name);
        if (storage.readBytes(target) === null) throw Object.assign(new Error('Cloud file not found: ' + name), { code: 'ENOENT' });
        storage.remove(target);
      },
      files: cloudFiles,
      quota: function() {
        var used = cloudFiles().reduce(function(total, file) { return total + file.size; }, 0);
        return [String(quota), String(Math.max(0, quota - used))];
      }
    }
  };
})();
// END js/pmjs-core/steam.js

// BEGIN js/pmjs-plugins/greenworks/compat.js
'use strict';
(function() {
  var noop = function() {};
  var steam = PMJS.config.steam || {};
  if (steam.provider !== 'portable' && steam.provider !== 'greenworks') return;
  var names = ['greenworks', 'greenworks.js', './greenworks', './greenworks.js',
    './js/libs/greenworks', './js/libs/greenworks.js',
    './greenworks/greenworks', './greenworks/greenworks.js'];
  ['osx', 'win32', 'win64', 'linux32', 'linux64'].forEach(function(platform) {
    ['./lib/', './js/libs/lib/', './greenworks/lib/'].forEach(function(directory) {
      ['.js', '.node', ''].forEach(function(extension) { names.push(directory + 'greenworks-' + platform + extension); });
    });
  });
  if (steam.provider === 'greenworks') {
    if (!NativeHost.greenworks) {
      throw new Error('Greenworks provider requires --greenworks-module with a compatible host backend');
    }
    registerCommonJsModule(names, NativeHost.greenworks);
    return;
  }
  var backend = pmjsSteam;
  function call(operation, success, failure, resultArguments) {
    return backend.call(operation, success, failure, resultArguments).ok;
  }
  function valueArgument(value) { return [value]; }
  function networkFailure(success, failure) {
    return call(function() { throw backend.unavailable('Online services'); }, success, failure);
  }
  var compat = backend.events;
  Object.assign(compat, {
    init: backend.initialize,
    initAPI: function() {
      try { return backend.initialize(); }
      catch (error) { console.error('[pmjs] local Steam initialization failed:', error); return false; }
    },
    isSteamRunning: function() { return true; },
    restartAppIfNecessary: function() { return false; },
    getAppId: function() { return steam.appId || 0; },
    getSteamId: backend.steamId,
    getCurrentUILanguage: function() { return steam.language || 'english'; },
    getCurrentGameLanguage: function() { return steam.language || 'english'; },
    getNumberOfAchievements: function() { return pmjsAchievements.names().length; },
    getAchievementNames: function() { return pmjsAchievements.names(); },
    getAchievement: function(id, success, failure) {
      var result = backend.call(function() { return pmjsAchievements.isUnlocked(id); },
        success, failure, valueArgument);
      return result.ok ? result.value : false;
    },
    activateAchievement: function(id, success, failure) {
      return call(function() { pmjsAchievements.setUnlocked(id, true); }, success, failure);
    },
    clearAchievement: function(id, success, failure) {
      return call(function() { pmjsAchievements.setUnlocked(id, false); }, success, failure);
    },
    getStatInt: function(name) { return Math.trunc(pmjsAchievements.getStat(name)); },
    getStatFloat: function(name) { return pmjsAchievements.getStat(name); },
    setStat: function(name, value) { return call(function() { pmjsAchievements.setStat(name, value); }); },
    resetAllStats: function(withAchievements) { return pmjsAchievements.resetStats(withAchievements); },
    storeStats: function(success, failure) {
      return call(function() { pmjsAchievements.flush(); }, success, failure);
    },
    indicateAchievementProgress: function(id, current, maximum) {
      if (typeof id !== 'string' || !id || !Number.isFinite(current) || !Number.isFinite(maximum) ||
          current < 0 || maximum <= 0 || current > maximum) return false;
      backend.complete(function() { compat.emit('achievement-progress', id, current, maximum); }, []);
      return true;
    },
    activateGameOverlay: noop, isGameOverlayEnabled: function() { return false; },
    activateGameOverlayToWebPage: function(url) { return openNativeExternal(url); },
    isSubscribedApp: function() { return false; },
    getDLCCount: function() { return 0; }, isDLCInstalled: function() { return false; },
    installDLC: noop, uninstallDLC: noop,
    isCloudEnabled: backend.cloud.enabled, isCloudEnabledForUser: backend.cloud.accountEnabled,
    enableCloud: backend.cloud.enable,
    saveTextToFile: function(name, contents, success, failure) {
      return call(function() { backend.cloud.write(name, contents); }, success, failure);
    },
    readTextFromFile: function(name, success, failure) {
      return call(function() { return backend.cloud.read(name); }, success, failure, valueArgument);
    },
    deleteFile: function(name, success, failure) {
      return call(function() { backend.cloud.remove(name); }, success, failure);
    },
    getFileCount: function() { return backend.cloud.files().length; },
    getFileNameAndSize: function(index) { return backend.cloud.files()[index]; },
    getCloudQuota: function(success, failure) {
      return call(backend.cloud.quota, success, failure, function(result) { return result; });
    },
    getNumberOfPlayers: networkFailure,
    getFriendCount: function() { return 0; }, getFriends: function() { return []; },
    isLoggedOn: function() { return false; },
    FriendFlags: { None: 0, Immediate: 4, All: 511 }
  });
  registerCommonJsModule(names, compat);
})();
// END js/pmjs-plugins/greenworks/compat.js

// BEGIN js/pmjs-plugins/steamworks/compat.js
'use strict';
(function() {
  var steam = PMJS.config.steam || {};
  if (steam.provider !== 'portable') return;
  function createClient(appId) {
    var effectiveAppId = appId || steam.appId || 0;
    return {
      cloud: {
        isEnabledForAccount: pmjsSteam.cloud.accountEnabled,
        isEnabledForApp: pmjsSteam.cloud.enabled,
        setEnabledForApp: pmjsSteam.cloud.enable,
        readFile: pmjsSteam.cloud.read,
        writeFile: function(name, contents) { pmjsSteam.cloud.write(name, contents); return true; },
        deleteFile: function(name) { pmjsSteam.cloud.remove(name); return true; },
        fileExists: function(name) { return pmjsSteam.cloud.files().some(function(file) { return file.name === name; }); },
        listFiles: function() { return pmjsSteam.cloud.files().map(function(file) {
          return { name: file.name, size: BigInt(file.size) };
        }); }
      },
      achievement: {
        activate: function(id) { pmjsAchievements.setUnlocked(id, true); return true; },
        isActivated: function(id) { return pmjsAchievements.isUnlocked(id); },
        clear: function(id) { pmjsAchievements.setUnlocked(id, false); return true; },
        names: function() { return pmjsAchievements.names(); }
      },
      stats: {
        getFloat: function(name) { return pmjsAchievements.getStat(name); },
        setFloat: function(name, value) { pmjsAchievements.setStat(name, value); return true; },
        getInt: function(name) { return Math.trunc(pmjsAchievements.getStat(name)); },
        setInt: function(name, value) {
          pmjsAchievements.setStat(name, Math.trunc(value));
          return true;
        },
        store: function() { pmjsAchievements.flush(); return true; },
        resetAll: function(withAchievements) { return pmjsAchievements.resetStats(withAchievements); }
      },
      localplayer: {
        getName: function() { return pmjsSteam.profile().screenName; },
        getSteamId: function() {
          var user = pmjsSteam.profile();
          return { steamId64: BigInt(user.steamId), accountId: user.accountId,
            steamId32: 'STEAM_1:' + user.accountId % 2 + ':' + Math.floor(user.accountId / 2) };
        },
        getLevel: function() { return pmjsSteam.profile().level; }
      },
      utils: { getAppId: function() { return effectiveAppId; } }
    };
  }
  var compat = {
    init: function(appId) { pmjsSteam.initialize(); return createClient(appId); },
    restartAppIfNecessary: function() { return false; }, runCallbacks: function() {},
    electronEnableSteamOverlay: function() {}
  };
  registerCommonJsModule('steamworks.js', compat);
})();
// END js/pmjs-plugins/steamworks/compat.js

// BEGIN js/pmjs-web/canvas.js
function CanvasContext2D(canvas) {
  this.canvas = canvas;
  // Reserve double storage before the integer default so fractional opacity
  // does not invalidate context layout checks embedded by V8.
  this._globalAlpha = NaN;
  resetCanvasContextState(this);
}

function resetCanvasContextState(context) {
  context._fillStyle = '#000000';
  context._strokeStyle = '#000000';
  context._globalAlpha = 1;
  context._compositeOperation = 'source-over';
  context._font = '10px sans-serif';
  context.textAlign = 'start';
  context.textBaseline = 'alphabetic';
  context._lineWidth = 1;
  context._lineCap = 'butt';
  context._lineJoin = 'miter';
  context._miterLimit = 10;
  context._imageSmoothingEnabled = true;
  context._lineDashOffset = 0;
  context._shadowColor = 'rgba(0, 0, 0, 0)';
  context._shadowBlur = 0;
  context._shadowOffsetX = 0;
  context._shadowOffsetY = 0;
  context._transform = [1, 0, 0, 1, 0, 0];
  context._stateStack = [];
  context._circlePath = null;
  context._pendingArc = null;
  context._path = [];
  context._subpath = null;
  context._currentPathPoint = null;
  context._clipPaths = [];
  context._lineDash = [];
}
function canvasTransformInvertible(context) {
  var t = context._transform;
  var determinant = t[0] * t[3] - t[1] * t[2];
  return Number.isFinite(determinant) && determinant !== 0;
}
function canvasIndexSizeError(message) {
  if (typeof DOMException === 'function') return new DOMException(message, 'IndexSizeError');
  var error = new Error(message); error.name = 'IndexSizeError'; error.code = 1; return error;
}

['lineDashOffset', 'shadowBlur', 'shadowOffsetX', 'shadowOffsetY'].forEach(function(name) {
  Object.defineProperty(CanvasContext2D.prototype, name, {
    get: function() { return this['_' + name]; },
    set: function(value) {
      value = +value;
      if (Number.isFinite(value) && (name !== 'shadowBlur' || value >= 0)) this['_' + name] = value;
    }
  });
});
Object.defineProperty(CanvasContext2D.prototype, 'shadowColor', {
  get: function() { return this._shadowColor; },
  set: function(value) { var color = canvasSerializedColor(value); if (color !== null) this._shadowColor = color; }
});
CanvasContext2D.prototype.setLineDash = function(segments) {
  if (!segments || typeof segments[Symbol.iterator] !== 'function') throw new TypeError('line dash must be iterable');
  var dash = Array.from(segments, function(value) { return +value; });
  if (!dash.every(function(value) { return Number.isFinite(value) && value >= 0; })) return;
  this._lineDash = dash.length % 2 ? dash.concat(dash) : dash;
};
CanvasContext2D.prototype.getLineDash = function() { return this._lineDash.slice(); };

function canvasPathCommands(paths) {
  if (!paths.some(function(path) { return path.commands; })) return [];
  var commands = [];
  paths.forEach(function(path) {
    if (path.commands) commands = commands.concat(path.commands);
    else {
      path.forEach(function(point, index) { commands.push(index ? 1 : 0, point[0], point[1]); });
      if (path.closed) commands.push(4);
    }
  });
  return commands;
}
function canvasPathBounds(path, point) {
  if (!path.bounds) path.bounds = [point.slice(), point.slice()];
  for (var axis = 0; axis < 2; axis++) {
    path.bounds[0][axis] = Math.min(path.bounds[0][axis], point[axis]);
    path.bounds[1][axis] = Math.max(path.bounds[1][axis], point[axis]);
  }
}
function canvasFlattenCurve(points, path) {
  var remaining = 8192;
  function flatten(curve, depth) {
    var first = curve[0], last = curve[curve.length - 1];
    var dx = last[0] - first[0], dy = last[1] - first[1], length = Math.hypot(dx, dy);
    var flat = curve.slice(1, -1).every(function(control) {
      return length ? Math.abs(dx * (control[1] - first[1]) - dy * (control[0] - first[0])) <= length * 0.01 :
        Math.hypot(control[0] - first[0], control[1] - first[1]) <= 0.01;
    });
    if (flat || depth >= 16 || remaining <= 1) { path.push(last); remaining--; return; }
    var left = [first], right = [last], row = curve;
    while (row.length > 1) {
      row = row.slice(1).map(function(point, index) { return [(row[index][0] + point[0]) / 2, (row[index][1] + point[1]) / 2]; });
      left.push(row[0]); right.unshift(row[row.length - 1]);
    }
    flatten(left, depth + 1); flatten(right, depth + 1);
  }
  flatten(points, 0);
}
function canvasFlattenPath(path) {
  if (!path.needsFlatten) return;
  var points = [], commands = path.commands;
  for (var i = 0; i < commands.length;) {
    var verb = commands[i++];
    if (verb === 4) points.push(points[0].slice());
    else if (verb === 5) {
      var x = commands[i++], y = commands[i++], radius = commands[i++];
      var start = commands[i++], sweep = commands[i++], t = commands.slice(i, i + 6); i += 6;
      var extent = radius * (Math.hypot(t[0], t[1]) + Math.hypot(t[2], t[3]));
      var segments = Math.min(8192, Math.max(16, Math.ceil(Math.abs(sweep) * Math.sqrt(extent * 2))));
      for (var index = 0; index <= segments; index++) {
        var angle = start + sweep * index / segments;
        var px = x + Math.cos(angle) * radius, py = y + Math.sin(angle) * radius;
        var point = [t[0] * px + t[2] * py + t[4], t[1] * px + t[3] * py + t[5]];
        if (index || !points.length || point[0] !== points[points.length - 1][0] || point[1] !== points[points.length - 1][1]) points.push(point);
      }
    } else if (verb === 2 || verb === 3) {
      var curve = [points[points.length - 1]];
      for (var end = i + (verb === 3 ? 6 : 4); i < end; i += 2) curve.push([commands[i], commands[i + 1]]);
      canvasFlattenCurve(curve, points);
    } else {
      points.push([commands[i], commands[i + 1]]); i += 2;
    }
  }
  path.length = 0;
  for (var index = 0; index < points.length; index++) path.push(points[index]);
  path.needsFlatten = false;
}
function canvasCurve(context, values, cubic) {
  if (values.length < (cubic ? 6 : 4)) throw new TypeError('not enough curve arguments');
  values = values.map(function(value) { return Math.fround(+value); });
  if (!values.every(Number.isFinite) || !canvasTransformInvertible(context)) return;
  materializeCanvasArc(context); context._circlePath = null;
  if (!context._subpath) context.moveTo(values[0], values[1]);
  if (context._subpath.closed) {
    context._subpath = [context._subpath[0].slice()]; context._path.push(context._subpath);
  }
  var path = context._subpath;
  if (!path.commands) {
    path.commands = [];
    path.forEach(function(point, index) { path.commands.push(index ? 1 : 0, point[0], point[1]); });
  }
  var points = [context._currentPathPoint.slice()], command = [cubic ? 3 : 2];
  for (var i = 0; i < values.length; i += 2) {
    var point = transformedPoint(context, values[i], values[i + 1]);
    points.push(point); command.push(point[0], point[1]);
  }
  path.commands.push.apply(path.commands, command);
  points.forEach(function(point) { canvasPathBounds(path, point); });
  path.needsFlatten = true;
  path.push(points[points.length - 1]);
  context._currentPathPoint = points[points.length - 1].slice();
}
CanvasContext2D.prototype.quadraticCurveTo = function(cpx, cpy, x, y) {
  canvasCurve(this, Array.prototype.slice.call(arguments, 0, 4), false);
};
CanvasContext2D.prototype.bezierCurveTo = function(cp1x, cp1y, cp2x, cp2y, x, y) {
  canvasCurve(this, Array.prototype.slice.call(arguments, 0, 6), true);
};

function multiplyTransform(left, right) {
  return [left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5]];
}

function axisAlignedRect(context, x, y, width, height) {
  var t = context._transform;
  if (t[1] !== 0 || t[2] !== 0) return null;
  var x0 = t[0] * x + t[4];
  var y0 = t[3] * y + t[5];
  var x1 = t[0] * (x + width) + t[4];
  var y1 = t[3] * (y + height) + t[5];
  return { x: Math.min(x0, x1), y: Math.min(y0, y1),
    width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) };
}

function canvasSourceDimensions(source) {
  if (source && 'videoWidth' in source) return [Number(source.videoWidth), Number(source.videoHeight)];
  if (source && 'naturalWidth' in source) return [Number(source.naturalWidth), Number(source.naturalHeight)];
  return [Number(source.width) || 0, Number(source.height) || 0];
}
function canvasReferenceEngine() {
  return globalThis.PMJS_RUNTIME_ENGINE || (globalThis.PMJS_RUNTIME_GAME && PMJS_RUNTIME_GAME.engine);
}

function canvasSourcePixels(source, nativeSource, region) {
  var x = region ? region.x : 0;
  var y = region ? region.y : 0;
  var width = region ? region.width : source.width;
  var height = region ? region.height : source.height;
  if (source && source._nativeCanvas) {
    var canvasPixels = NativeHost.canvas.readPremultipliedPixels(nativeSource.handle, x, y, width, height);
    return canvasPixels;
  }
  var temporary = NativeHost.canvas.create(width, height);
  try {
    NativeHost.canvas.drawImage(temporary.handle, nativeSource.handle,
      x, y, width, height, 0, 0, width, height, 1);
    var imagePixels = NativeHost.canvas.readPremultipliedPixels(temporary.handle, 0, 0, width, height);
    return imagePixels;
  } finally {
    releaseNativeResource(temporary, 'canvas');
  }
}

var canvasFontValues = new Map();
function canvasFontValue(value) {
  if (value.length > 256) return parseCanvasFontValue(value);
  if (canvasFontValues.has(value)) return canvasFontValues.get(value);
  var result = parseCanvasFontValue(value);
  if (canvasFontValues.size >= 128) canvasFontValues.clear();
  canvasFontValues.set(value, result);
  return result;
}
function parseCanvasFontValue(value) {
  var match = /^\s*((?:(?:normal|italic|oblique|small-caps|bold|bolder|lighter|[1-9]00)\s+)*)(\d+(?:\.\d+)?|\.\d+)(px|pt|pc|in|cm|mm|em|rem|%)\s*(?:\/\s*(?:normal|\d+(?:\.\d+)?(?:px|pt|em|%)?)\s+)?(.+?)\s*$/i.exec(value);
  if (!match || !(Number(match[2]) > 0)) return null;
  var prefix = match[1].trim().split(/\s+/).filter(Boolean);
  var style = prefix.filter(function(token) { return /^(italic|oblique)$/i.test(token); });
  var weight = prefix.filter(function(token) { return /^(bold|bolder|lighter|[1-9]00)$/i.test(token); });
  if (style.length > 1 || weight.length > 1 || prefix.filter(function(token) { return token === 'small-caps'; }).length > 1) return null;
  var families = match[4].match(/"[^"\r\n]+"|'[^'\r\n]+'|[^,]+/g);
  if (!families || families.join(',').replace(/\s+/g, '') !== match[4].replace(/\s+/g, '')) return null;
  for (var i = 0; i < families.length; i++) {
    var family = families[i].trim();
    if (!/^(?:"[^"\r\n]+"|'[^'\r\n]+'|(?:--|-?[_a-zA-Z\u0080-\uffff])[-_a-zA-Z0-9\u0080-\uffff]*(?:\s+(?:--|-?[_a-zA-Z\u0080-\uffff])[-_a-zA-Z0-9\u0080-\uffff]*)*)$/.test(family)) return null;
    if (/^(inherit|initial|unset|revert|default)$/i.test(family)) return null;
  }
  var factors = { px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, em: 16, rem: 16, '%': 0.16 };
  var size = Number(match[2]) * factors[match[3].toLowerCase()];
  if (!Number.isFinite(size)) return null;
  var parts = prefix.filter(function(token) { return token !== 'normal'; });
  return parts.concat([size + 'px', families.map(function(family) { return family.trim(); }).join(', ')]).join(' ');
}
Object.defineProperty(CanvasContext2D.prototype, 'font', {
  get: function() { return this._font; },
  set: function(value) { var font = canvasFontValue(String(value)); if (font !== null) this._font = font; }
});

Object.defineProperty(CanvasContext2D.prototype, 'imageSmoothingEnabled', {
  get: function() { return this._imageSmoothingEnabled; },
  set: function(value) { this._imageSmoothingEnabled = !!value; }
});

Object.defineProperty(CanvasContext2D.prototype, 'globalAlpha', {
  get: function() { return this._globalAlpha; },
  set: function(value) {
    value = +value;
    if (Number.isFinite(value) && value >= 0 && value <= 1) this._globalAlpha = value;
  }
});

Object.defineProperty(CanvasContext2D.prototype, 'lineWidth', {
  get: function() { return this._lineWidth; },
  set: function(value) {
    value = +value;
    if (Number.isFinite(value) && value > 0) this._lineWidth = value;
  }
});

[['lineCap', ['butt', 'round', 'square']], ['lineJoin', ['miter', 'round', 'bevel']]].forEach(function(entry) {
  Object.defineProperty(CanvasContext2D.prototype, entry[0], {
    get: function() { return this['_' + entry[0]]; },
    set: function(value) {
      value = String(value);
      if (entry[1].indexOf(value) >= 0) this['_' + entry[0]] = value;
    }
  });
});
Object.defineProperty(CanvasContext2D.prototype, 'miterLimit', {
  get: function() { return this._miterLimit; },
  set: function(value) {
    value = +value;
    if (Number.isFinite(value) && value > 0) this._miterLimit = value;
  }
});
function canvasPaintEmpty(style) {
  return !!(style && style._pmjsStyle === 'linear-gradient' && style.x0 === style.x1 && style.y0 === style.y1);
}
function canvasImageSmoothing(context, sw, sh, dw, dh) {
  var t = context._transform;
  return context.imageSmoothingEnabled ||
    dw * dw * (t[0] * t[0] + t[1] * t[1]) < sw * sw &&
    dh * dh * (t[2] * t[2] + t[3] * t[3]) < sh * sh;
}
function nativeCanvasPath(context, paths, stroke, clear, rule) {
  return typeof NativeHost.canvas.paintPath === 'function' &&
    NativeHost.canvas.paintPath(context.canvas._ensureNativeCanvas().handle, {
      // Native coverage bounds must include the control hull before subdivision.
      paths: paths.map(function(path) { return path.bounds ? path.concat(path.bounds) : path; }),
      closed: paths.map(function(path) { return !!path.closed; }),
      commands: canvasPathCommands(paths), dash: stroke ? context._lineDash : [],
      dashOffset: context.lineDashOffset,
      transform: context._transform, paint: canvasNativePaint(clear ? '#00000000' :
        stroke ? context.strokeStyle : context.fillStyle, context),
      globalAlpha: context.globalAlpha, composite: context.globalCompositeOperation,
      clips: context._clipPaths, stroke: stroke ? context.lineWidth : 0,
      cap: ['butt', 'round', 'square'].indexOf(context.lineCap),
      join: ['miter', 'round', 'bevel'].indexOf(context.lineJoin),
      miterLimit: context.miterLimit, clear: !!clear, rule: rule || 'nonzero'
    });
}
var canvasCompositeOperations = [
  'source-over', 'source-in', 'source-out', 'source-atop', 'destination-over',
  'destination-in', 'destination-out', 'destination-atop', 'lighter', 'copy', 'xor',
  'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn',
  'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'
];
Object.defineProperty(CanvasContext2D.prototype, 'globalCompositeOperation', {
  get: function() { return this._compositeOperation || 'source-over'; },
  set: function(value) {
    value = String(value);
    if (canvasCompositeOperations.indexOf(value) >= 0) this._compositeOperation = value;
  }
});
function canvasCompositeRegion(context, left, top, right, bottom) {
  var operation = context.globalCompositeOperation;
  if (operation === 'copy' || operation === 'source-in' || operation === 'source-out' ||
      operation === 'destination-in' || operation === 'destination-atop') {
    return [0, 0, context.canvas.width, context.canvas.height];
  }
  return [left, top, right, bottom];
}
function canvasNativePaint(style, context) {
  if (style && style._pmjsStyle === 'pattern') {
    return { kind: 'pattern', width: style.width, height: style.height,
      repeat: style.repeat, pixels: style.pixels, smoothing: context ? context.imageSmoothingEnabled : true, transform: context ? multiplyTransform(context._transform, style.transform) : style.transform };
  }
  if (style && (style._pmjsStyle === 'linear-gradient' || style._pmjsStyle === 'radial-gradient')) {
    return { kind: style._pmjsStyle === 'linear-gradient' ? 'linear' : 'radial',
      geometry: [style.x0, style.y0, style.r0 || 0, style.x1, style.y1, style.r1 || 0],
      offsets: style.stops.map(function(stop) { return stop.offset; }),
      colors: style.stops.map(function(stop) { return colorToRgba(stop.color); }),
      transform: context ? context._transform : [1, 0, 0, 1, 0, 0] };
  }
  return { kind: 'solid', color: colorToRgba(style) };
}

function drawAffineImage(context, source, nativeSource, sx, sy, sw, sh,
    dx, dy, dw, dh, paintStyle, smoothing) {
  if (!sw || !sh || !dw || !dh || source.width <= 0 || source.height <= 0) return;
  var t = context._transform;
  var determinant = t[0] * t[3] - t[1] * t[2];
  if (!Number.isFinite(determinant) || determinant === 0) return;
  if (smoothing === undefined) smoothing = context.imageSmoothingEnabled;
  if (typeof NativeHost.canvas.drawAffineImage === 'function') {
    var target = context.canvas._ensureNativeCanvas();
    var descriptor = {
      geometry: [sx, sy, sw, sh, dx, dy, dw, dh], transform: t,
      globalAlpha: context.globalAlpha, smoothing: smoothing,
      composite: context.globalCompositeOperation, clips: context._clipPaths
    };
    if (paintStyle) descriptor.paint = canvasNativePaint(paintStyle, { _transform: context._paintTransform || t, imageSmoothingEnabled: context.imageSmoothingEnabled });
    NativeHost.canvas.drawAffineImage(target.handle, nativeSource.handle, descriptor);
    return;
  }
  var corners = [[dx, dy], [dx + dw, dy], [dx + dw, dy + dh], [dx, dy + dh]];
  for (var index = 0; index < corners.length; index++) {
    var point = corners[index], px = point[0], py = point[1];
    point[0] = t[0] * px + t[2] * py + t[4];
    point[1] = t[1] * px + t[3] * py + t[5];
  }
  var left = Math.max(0, Math.floor(Math.min.apply(null, corners.map(function(p) { return p[0]; }))));
  var top = Math.max(0, Math.floor(Math.min.apply(null, corners.map(function(p) { return p[1]; }))));
  var right = Math.min(context.canvas.width, Math.ceil(Math.max.apply(null, corners.map(function(p) { return p[0]; }))));
  var bottom = Math.min(context.canvas.height, Math.ceil(Math.max.apply(null, corners.map(function(p) { return p[1]; }))));
  var region = canvasCompositeRegion(context, left, top, right, bottom);
  left = region[0]; top = region[1]; right = region[2]; bottom = region[3];
  if (right <= left || bottom <= top) return;
  var sourceLeft = Math.max(0, Math.min(source.width - 1,
    Math.floor(Math.min(sx, sx + sw) - (smoothing ? 1 : 0))));
  var sourceTop = Math.max(0, Math.min(source.height - 1,
    Math.floor(Math.min(sy, sy + sh) - (smoothing ? 1 : 0))));
  var sourceRight = Math.max(sourceLeft + 1, Math.min(source.width,
    smoothing ? Math.ceil(Math.max(sx, sx + sw) + 1) :
      Math.floor(Math.max(sx, sx + sw)) + 1));
  var sourceBottom = Math.max(sourceTop + 1, Math.min(source.height,
    smoothing ? Math.ceil(Math.max(sy, sy + sh) + 1) :
      Math.floor(Math.max(sy, sy + sh)) + 1));
  var sourceWidth = sourceRight - sourceLeft;
  var sourcePixels = canvasSourcePixels(source, nativeSource, {
    x: sourceLeft, y: sourceTop, width: sourceWidth,
    height: sourceBottom - sourceTop
  });
  var destination = context.canvas._ensureNativeCanvas();
  var paintPixels = new Uint8Array((right - left) * (bottom - top) * 4);
  var clipMask = new Uint8Array((right - left) * (bottom - top));
  var inverseA = t[3] / determinant, inverseB = -t[1] / determinant;
  var inverseC = -t[2] / determinant, inverseD = t[0] / determinant;
  var alpha = Math.max(0, Math.min(1, Number(context.globalAlpha)));
  var axis = t[1] === 0 && t[2] === 0;
  var startX = Math.floor((sx + ((left + 0.5 - t[4]) / t[0] - dx) / dw * sw - 0.5) * 65536);
  var startY = Math.floor((sy + ((top + 0.5 - t[5]) / t[3] - dy) / dh * sh - 0.5) * 65536);
  var stepX = Math.trunc(sw / (dw * t[0]) * 65536), stepY = Math.trunc(sh / (dh * t[3]) * 65536);
  for (var y = top; y < bottom; y++) for (var x = left; x < right; x++) {
    var shiftedX = x + 0.5 - t[4], shiftedY = y + 0.5 - t[5];
    var localX = inverseA * shiftedX + inverseC * shiftedY;
    var localY = inverseB * shiftedX + inverseD * shiftedY;
    var u = (localX - dx) / dw, v = (localY - dy) / dh;
    if (!passesCanvasClip(context, x + 0.5, y + 0.5)) continue;
    var index = (y - top) * (right - left) + x - left;
    clipMask[index] = 255;
    if (u < 0 || u >= 1 || v < 0 || v >= 1) continue;
    var sampleX = sx + u * sw, sampleY = sy + v * sh;
    if (smoothing) {
      sampleX = Math.max(0, Math.min(source.width - 1, axis ? (startX + (x - left) * stepX) / 65536 : sampleX - 0.5));
      sampleY = Math.max(0, Math.min(source.height - 1, axis ? (startY + (y - top) * stepY) / 65536 : sampleY - 0.5));
      var x0 = Math.floor(sampleX), y0 = Math.floor(sampleY);
      var x1 = Math.min(source.width - 1, x0 + 1), y1 = Math.min(source.height - 1, y0 + 1);
      // The low-quality raster filter uses four fractional bits.
      var fx = Math.floor((sampleX - x0) * 16 + 0.00001) / 16, fy = Math.floor((sampleY - y0) * 16 + 0.00001) / 16;
      var p00 = ((y0 - sourceTop) * sourceWidth + x0 - sourceLeft) * 4;
      var p10 = ((y0 - sourceTop) * sourceWidth + x1 - sourceLeft) * 4;
      var p01 = ((y1 - sourceTop) * sourceWidth + x0 - sourceLeft) * 4;
      var p11 = ((y1 - sourceTop) * sourceWidth + x1 - sourceLeft) * 4;
      for (var channel = 0; channel < 4; channel++) {
        paintPixels[index * 4 + channel] = Math.round(
          (sourcePixels[p00 + channel] * (1 - fx) + sourcePixels[p10 + channel] * fx) * (1 - fy) +
          (sourcePixels[p01 + channel] * (1 - fx) + sourcePixels[p11 + channel] * fx) * fy);
      }
    } else {
      sampleX = Math.max(0, Math.min(source.width - 1,
        Math.floor(axis ? (startX + (x - left) * stepX + 32768) / 65536 : sampleX)));
      sampleY = Math.max(0, Math.min(source.height - 1,
        Math.floor(axis ? (startY + (y - top) * stepY + 32768) / 65536 : sampleY)));
      var sourceOffset = ((sampleY - sourceTop) * sourceWidth + sampleX - sourceLeft) * 4;
      paintPixels.set(sourcePixels.subarray(sourceOffset, sourceOffset + 4), index * 4);
    }
  }
  if (paintStyle) {
    for (var py = top; py < bottom; py++) for (var px = left; px < right; px++) {
      var offset = ((py - top) * (right - left) + px - left) * 4;
      var coverage = paintPixels[offset + 3] / 255;
      var rgba = canvasStylePremultiplied(paintStyle, px + 0.5, py + 0.5, 1, context._paintTransform || t, context.imageSmoothingEnabled);
      for (var channel = 0; channel < 4; channel++)
        paintPixels[offset + channel] = Math.round(((rgba >>> ((3 - channel) * 8)) & 255) * coverage);
    }
  }
  NativeHost.canvas.compositePixels(destination.handle, left, top,
    right - left, bottom - top, paintPixels, clipMask, context.globalCompositeOperation, alpha);
}

function canvasPolygonCoverage(points, x, y) {
  var polygon = points;
  [[0, x, 1], [0, x + 1, -1], [1, y, 1], [1, y + 1, -1]].forEach(function(boundary) {
    var clipped = [], axis = boundary[0], limit = boundary[1], sign = boundary[2];
    for (var i = 0; i < polygon.length; i++) {
      var a = polygon[i], b = polygon[(i + 1) % polygon.length];
      var insideA = sign * (a[axis] - limit) >= 0, insideB = sign * (b[axis] - limit) >= 0;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        var amount = (limit - a[axis]) / (b[axis] - a[axis]);
        clipped.push([a[0] + amount * (b[0] - a[0]), a[1] + amount * (b[1] - a[1])]);
      }
    }
    polygon = clipped;
  });
  var area = 0;
  for (var i = 0; i < polygon.length; i++) {
    var a = polygon[i], b = polygon[(i + 1) % polygon.length]; area += a[0] * b[1] - a[1] * b[0];
  }
  return Math.min(1, Math.abs(area) / 2);
}

function paintAffineRectangle(context, x, y, width, height, rgba, clear) {
  if (!width || !height || !canvasTransformInvertible(context)) return;
  var t = context._transform;
  var points = [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
  for (var index = 0; index < 4; index++) {
    var px = points[index][0], py = points[index][1];
    points[index] = [t[0] * px + t[2] * py + t[4],
      t[1] * px + t[3] * py + t[5]];
  }
  points.closed = true;
  if (nativeCanvasPath(context, [points], false, clear)) return;
  var left = Math.max(0, Math.floor(Math.min.apply(null, points.map(function(p) { return p[0]; }))));
  var top = Math.max(0, Math.floor(Math.min.apply(null, points.map(function(p) { return p[1]; }))));
  var right = Math.min(context.canvas.width, Math.ceil(Math.max.apply(null, points.map(function(p) { return p[0]; }))));
  var bottom = Math.min(context.canvas.height, Math.ceil(Math.max.apply(null, points.map(function(p) { return p[1]; }))));
  if (!clear) {
    var region = canvasCompositeRegion(context, left, top, right, bottom);
    left = region[0]; top = region[1]; right = region[2]; bottom = region[3];
  }
  if (right <= left || bottom <= top) return;
  var canvas = context.canvas._ensureNativeCanvas();
  var pixels = new Uint8Array((right - left) * (bottom - top) * 4);
  var clipMask = new Uint8Array((right - left) * (bottom - top));
  var dynamicStyle = rgba && typeof rgba === 'object';
  for (var targetY = top; targetY < bottom; targetY++) for (var targetX = left; targetX < right; targetX++) {
    var inside = true, sign = 0;
    for (var edge = 0; edge < 4; edge++) {
      var first = points[edge], second = points[(edge + 1) & 3];
      var cross = (second[0] - first[0]) * (targetY + 0.5 - first[1]) -
        (second[1] - first[1]) * (targetX + 0.5 - first[0]);
      if (Math.abs(cross) < 0.000001) continue;
      var currentSign = cross < 0 ? -1 : 1;
      if (sign && sign !== currentSign) { inside = false; break; }
      sign = currentSign;
    }
    if (!passesCanvasClip(context, targetX + 0.5, targetY + 0.5) || clear && !inside) continue;
    var index = (targetY - top) * (right - left) + targetX - left;
    clipMask[index] = 255;
    var coverage = clear ? 0 : canvasPolygonCoverage(points, targetX, targetY);
    if (clear || !coverage) continue;
    var offset = index * 4;
    var pixelRgba = dynamicStyle ? canvasStylePremultiplied(rgba,
      targetX + 0.5, targetY + 0.5, context.globalAlpha, context._transform, context.imageSmoothingEnabled) : premultiplyCanvasColor(rgba);
    var scale = Math.round(coverage * 255) + 1;
    pixels[offset] = (pixelRgba >>> 24) * scale >> 8;
    pixels[offset + 1] = (pixelRgba >>> 16 & 255) * scale >> 8;
    pixels[offset + 2] = (pixelRgba >>> 8 & 255) * scale >> 8;
    pixels[offset + 3] = (pixelRgba & 255) * scale >> 8;
  }
  NativeHost.canvas.compositePixels(canvas.handle, left, top,
    right - left, bottom - top, pixels, clipMask, clear ? 'copy' : context.globalCompositeOperation, 1);
}

function transformedPoint(context, x, y) {
  var t = context._transform;
  return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
}

function premultiplyCanvasColor(rgba) {
  var alpha = rgba & 255;
  return ((Math.floor(((rgba >>> 24) * alpha + 127) / 255) << 24) |
    (Math.floor(((rgba >>> 16 & 255) * alpha + 127) / 255) << 16) |
    (Math.floor(((rgba >>> 8 & 255) * alpha + 127) / 255) << 8) | alpha) >>> 0;
}
function canvasStylePremultiplied(style, x, y, alpha, transform, smoothing) {
  if (style && style._pmjsStyle === 'pattern') style = Object.assign({}, style, { smoothing: smoothing !== false });
  var rgba = canvasStyleRgba(style, x, y, alpha, transform);
  if (!style || style._pmjsStyle !== 'pattern') return premultiplyCanvasColor(rgba);
  // Pattern samples already contain premultiplied colors.
  return ((Math.round((rgba >>> 24) * alpha) << 24) |
    (Math.round((rgba >>> 16 & 255) * alpha) << 16) |
    (Math.round((rgba >>> 8 & 255) * alpha) << 8) | (rgba & 255)) >>> 0;
}

function canvasStyleRgba(style, x, y, alpha, transform) {
  if (style && style._pmjsStyle === 'pattern') {
    var patternTransform = style.transform || [1, 0, 0, 1, 0, 0];
    if (transform) patternTransform = multiplyTransform(transform, patternTransform);
    var determinant = patternTransform[0] * patternTransform[3] -
      patternTransform[1] * patternTransform[2];
    if (!Number.isFinite(determinant) || determinant === 0) return 0;
    var shiftedX = x - patternTransform[4], shiftedY = y - patternTransform[5];
    var sampleX = (patternTransform[3] * shiftedX - patternTransform[2] * shiftedY) / determinant;
    var sampleY = (-patternTransform[1] * shiftedX + patternTransform[0] * shiftedY) / determinant;
    function sample(px, py) {
      if (style.repeat === 'repeat' || style.repeat === 'repeat-x') px = ((px % style.width) + style.width) % style.width;
      else if (px < 0 || px >= style.width) return [0, 0, 0, 0];
      if (style.repeat === 'repeat' || style.repeat === 'repeat-y') py = ((py % style.height) + style.height) % style.height;
      else if (py < 0 || py >= style.height) return [0, 0, 0, 0];
      var offset = (py * style.width + px) * 4;
      return Array.prototype.slice.call(style.pixels, offset, offset + 4);
    }
    var channels;
    if (style.smoothing === false) channels = sample(Math.floor(sampleX), Math.floor(sampleY));
    else {
      var x0 = Math.floor(sampleX - 0.5), y0 = Math.floor(sampleY - 0.5);
      var fx = Math.floor((sampleX - 0.5 - x0) * 16) / 16, fy = Math.floor((sampleY - 0.5 - y0) * 16) / 16;
      var a = sample(x0, y0), b = sample(x0 + 1, y0), c = sample(x0, y0 + 1), d = sample(x0 + 1, y0 + 1);
      channels = a.map(function(value, i) { return Math.floor(
        (value * (1 - fx) + b[i] * fx) * (1 - fy) + (c[i] * (1 - fx) + d[i] * fx) * fy); });
    }
    return ((channels[0] << 24) | (channels[1] << 16) | (channels[2] << 8) | Math.round(channels[3] * alpha)) >>> 0;
  }
  if (!style || (style._pmjsStyle !== 'linear-gradient' &&
      style._pmjsStyle !== 'radial-gradient')) {
    return colorWithGlobalAlpha(style, alpha);
  }
  if (transform) {
    var det = transform[0] * transform[3] - transform[1] * transform[2];
    if (!Number.isFinite(det) || det === 0) return 0;
    var localX = x - transform[4], localY = y - transform[5];
    x = (transform[3] * localX - transform[2] * localY) / det;
    y = (-transform[1] * localX + transform[0] * localY) / det;
  }
  if (!style.stops.length) return 0;
  var amount;
  if (style._pmjsStyle === 'radial-gradient') {
    var centerDx = style.x1 - style.x0, centerDy = style.y1 - style.y0;
    var radiusDelta = style.r1 - style.r0;
    var pointX = x - style.x0, pointY = y - style.y0;
    if (Math.abs(centerDx) < 0.000001 && Math.abs(centerDy) < 0.000001) {
      amount = radiusDelta ?
        (Math.sqrt(pointX * pointX + pointY * pointY) - style.r0) / radiusDelta : 0;
    } else {
      var quadraticA = centerDx * centerDx + centerDy * centerDy -
        radiusDelta * radiusDelta;
      var quadraticB = -2 * (pointX * centerDx + pointY * centerDy +
        style.r0 * radiusDelta);
      var quadraticC = pointX * pointX + pointY * pointY - style.r0 * style.r0;
      var discriminant = quadraticB * quadraticB - 4 * quadraticA * quadraticC;
      if (discriminant < 0) amount = 0;
      else if (Math.abs(quadraticA) < 0.000001) {
        amount = Math.abs(quadraticB) < 0.000001 ? 0 : -quadraticC / quadraticB;
      } else {
        amount = (-quadraticB + Math.sqrt(discriminant)) / (2 * quadraticA);
      }
    }
  } else {
    var dx = style.x1 - style.x0, dy = style.y1 - style.y0;
    var length = dx * dx + dy * dy;
    if (!length) return 0;
    amount = ((x - style.x0) * dx + (y - style.y0) * dy) / length;
  }
  amount = Math.max(0, Math.min(1, amount));
  var lower = style.stops[0], upper = style.stops[style.stops.length - 1];
  for (var index = 1; index < style.stops.length; index++) {
    if (style.stops[index].offset >= amount) {
      lower = style.stops[index - 1]; upper = style.stops[index]; break;
    }
  }
  var span = upper.offset - lower.offset;
  var mix = span ? Math.max(0, Math.min(1, (amount - lower.offset) / span)) : 0;
  var first = colorToRgba(lower.color), second = colorToRgba(upper.color);
  var channel = function(shift) {
    return Math.round(((first >>> shift) & 255) * (1 - mix) +
      ((second >>> shift) & 255) * mix);
  };
  return ((channel(24) << 24) | (channel(16) << 16) | (channel(8) << 8) |
    Math.round(channel(0) * Math.max(0, Math.min(1, alpha)))) >>> 0;
}

function fillAxisAlignedRadialGradient(context, rectangle, style) {
  if (!style || style._pmjsStyle !== 'radial-gradient' ||
      !style.nativeConcentric || !style.stops.length || style.stops.length > 64 || context._clipPaths.length ||
      ![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(Number.isInteger) ||
      (context.globalCompositeOperation !== 'source-over' &&
       context.globalCompositeOperation !== 'lighter') ||
      typeof NativeHost.canvas.fillRadialGradient !== 'function') return false;
  var transform = context._transform;
  if (transform[1] !== 0 || transform[2] !== 0 || transform[0] !== transform[3] || transform[0] <= 0) return false;
  style = Object.assign({}, style, {
    x0: style.x0 * transform[0] + transform[4], y0: style.y0 * transform[3] + transform[5],
    x1: style.x1 * transform[0] + transform[4], y1: style.y1 * transform[3] + transform[5],
    r0: style.r0 * transform[0], r1: style.r1 * transform[0]
  });

  var left = Math.floor(rectangle.x);
  var top = Math.floor(rectangle.y);
  var width = Math.ceil(rectangle.x + rectangle.width) - left;
  var height = Math.ceil(rectangle.y + rectangle.height) - top;
  NativeHost.canvas.fillRadialGradient(context.canvas._ensureNativeCanvas().handle,
    left, top, width, height, style.x0, style.y0, style.r0, style.r1,
    style.stops.map(function(stop) { return stop.offset; }),
    style.stops.map(function(stop) {
      return colorWithGlobalAlpha(stop.color, context.globalAlpha);
    }), context.globalCompositeOperation === 'lighter');
  return true;
}

function fillAxisAlignedLinearGradient(context, rectangle, style) {
  if (!style || style._pmjsStyle !== 'linear-gradient' ||
      !style.stops.length || (style.x0 === style.x1 && style.y0 === style.y1) || context._clipPaths.length ||
      context.globalCompositeOperation !== 'source-over') return false;
  var transform = context._transform;
  if (transform[1] !== 0 || transform[2] !== 0 || transform[0] !== transform[3] || transform[0] <= 0) return false;
  style = Object.assign({}, style, {
    x0: style.x0 * transform[0] + transform[4], y0: style.y0 * transform[3] + transform[5],
    x1: style.x1 * transform[0] + transform[4], y1: style.y1 * transform[3] + transform[5],
    r0: style.r0 * transform[0], r1: style.r1 * transform[0]
  });
  if (style.stops.length <= 64 && NativeHost.canvas.paintRect &&
      NativeHost.canvas.paintRect(context.canvas._ensureNativeCanvas().handle,
        rectangle.x, rectangle.y, rectangle.width, rectangle.height, colorWithGlobalAlpha('#fff', context.globalAlpha), 0,
        style.x0, style.y0, style.x1, style.y1,
        style.stops.map(function(stop) { return stop.offset; }),
        style.stops.map(function(stop) { return colorToRgba(stop.color); }))) return true;
  if (![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(Number.isInteger)) return false;
  var dx = style.x1 - style.x0;
  var dy = style.y1 - style.y0;
  var horizontal = Math.abs(dy) < 0.000001;
  var vertical = Math.abs(dx) < 0.000001;
  if (!horizontal && !vertical) return false;
  var canvas = context.canvas._ensureNativeCanvas();
  var left = Math.floor(rectangle.x);
  var top = Math.floor(rectangle.y);
  var width = Math.ceil(rectangle.x + rectangle.width) - left;
  var height = Math.ceil(rectangle.y + rectangle.height) - top;
  var strips = horizontal ? width : height;
  for (var offset = 0; offset < strips; offset++) {
    var sampleX = horizontal ? left + offset + 0.5 : left + width * 0.5;
    var sampleY = vertical ? top + offset + 0.5 : top + height * 0.5;
    var rgba = canvasStyleRgba(style, sampleX, sampleY, context.globalAlpha);
    NativeHost.canvas.fillRect(canvas.handle,
      horizontal ? left + offset : left,
      vertical ? top + offset : top,
      horizontal ? 1 : width,
      vertical ? 1 : height,
      rgba);
  }
  return true;
}

function pointInCanvasPaths(paths, x, y, rule) {
  var crossings = 0, winding = 0;
  for (var pathIndex = 0; pathIndex < paths.length; pathIndex++) {
    var path = paths[pathIndex];
    for (var index = 0, previous = path.length - 1; index < path.length;
         previous = index++) {
      var first = path[index], second = path[previous];
      if ((first[1] > y) !== (second[1] > y) &&
          x < (second[0] - first[0]) * (y - first[1]) /
          (second[1] - first[1]) + first[0]) {
        crossings++;
        winding += second[1] > first[1] ? 1 : -1;
      }
    }
  }
  return rule === 'evenodd' ? (crossings & 1) !== 0 : winding !== 0;
}

function passesCanvasClip(context, x, y) {
  for (var index = 0; index < context._clipPaths.length; index++) {
    var clip = context._clipPaths[index];
    if (!pointInCanvasPaths(clip.paths, x, y, clip.rule)) return false;
  }
  return true;
}

function canvasDashedPaths(context, paths) {
  var dash = context._lineDash, total = dash.reduce(function(sum, value) { return sum + value; }, 0);
  if (!total) return paths;
  var t = context._transform, determinant = t[0] * t[3] - t[1] * t[2], result = [];
  paths.forEach(function(path) {
    var index = 0, phase = (context.lineDashOffset % total + total) % total;
    while (phase >= dash[index]) { phase -= dash[index]; index = (index + 1) % dash.length; }
    var remaining = dash[index] - phase, active = null;
    var local = path.map(function(point) {
      var x = point[0] - t[4], y = point[1] - t[5];
      return [(t[3] * x - t[2] * y) / determinant, (-t[1] * x + t[0] * y) / determinant];
    });
    for (var i = 1; i < local.length; i++) {
      var a = local[i - 1], b = local[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (var distance = 0; distance < length;) {
        if (!remaining) { index = (index + 1) % dash.length; remaining = dash[index]; active = null; continue; }
        var step = Math.min(remaining, length - distance);
        if (!(index % 2)) {
          if (!active) { active = [transformedPoint(context, a[0] + (b[0] - a[0]) * distance / length, a[1] + (b[1] - a[1]) * distance / length)]; result.push(active); }
          active.push(transformedPoint(context, a[0] + (b[0] - a[0]) * (distance + step) / length, a[1] + (b[1] - a[1]) * (distance + step) / length));
        }
        distance += step; remaining -= step;
      }
    }
  });
  return result;
}
function canvasStrokePolygons(context, paths) {
  paths = canvasDashedPaths(context, paths);
  // Stored path points are in destination space; stroke outlines belong in current user space.
  var t = context._transform, determinant = t[0] * t[3] - t[1] * t[2];
  var radius = context.lineWidth / 2, polygons = [];
  function circle(point) {
    var polygon = [], extent = radius * (Math.hypot(t[0], t[1]) + Math.hypot(t[2], t[3]));
    var count = Math.min(8192, Math.max(16, Math.ceil(Math.PI * 2 * Math.sqrt(extent * 2))));
    for (var i = 0; i < count; i++) {
      var angle = i * Math.PI * 2 / count;
      polygon.push([point[0] + radius * Math.cos(angle), point[1] + radius * Math.sin(angle)]);
    }
    polygons.push(polygon);
  }
  paths.forEach(function(path) {
    var local = path.map(function(point) {
      var x = point[0] - t[4], y = point[1] - t[5];
      return [(t[3] * x - t[2] * y) / determinant, (-t[1] * x + t[0] * y) / determinant];
    });
    var edges = [];
    for (var i = 1; i < local.length; i++) {
      var a = local[i - 1], b = local[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (length) edges.push({ a: a, b: b, dx: (b[0] - a[0]) / length, dy: (b[1] - a[1]) / length });
    }
    if (!edges.length) {
      if (!path.closed && context.lineCap === 'round') circle(local[0]);
      else if (!path.closed && context.lineCap === 'square') {
        var point = local[0];
        polygons.push([[point[0] - radius, point[1] - radius], [point[0] + radius, point[1] - radius],
          [point[0] + radius, point[1] + radius], [point[0] - radius, point[1] + radius]]);
      }
      return;
    }
    edges.forEach(function(edge, index) {
      var nx = -edge.dy * radius, ny = edge.dx * radius;
      var start = !path.closed && context.lineCap === 'square' && index === 0 ? radius : 0;
      var end = !path.closed && context.lineCap === 'square' && index === edges.length - 1 ? radius : 0;
      var ax = edge.a[0] - edge.dx * start, ay = edge.a[1] - edge.dy * start;
      var bx = edge.b[0] + edge.dx * end, by = edge.b[1] + edge.dy * end;
      polygons.push([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]]);
      if (index === edges.length - 1 && !path.closed) return;
      var next = edges[(index + 1) % edges.length], point = edge.b;
      var cross = edge.dx * next.dy - edge.dy * next.dx;
      if (context.lineJoin === 'round') { circle(point); return; }
      if (Math.abs(cross) < 0.000001) return;
      var side = cross > 0 ? -1 : 1;
      var first = [point[0] - edge.dy * radius * side, point[1] + edge.dx * radius * side];
      var second = [point[0] - next.dy * radius * side, point[1] + next.dx * radius * side];
      var join = [point, first];
      if (context.lineJoin === 'miter') {
        var distance = ((second[0] - first[0]) * next.dy - (second[1] - first[1]) * next.dx) / cross;
        var miter = [first[0] + edge.dx * distance, first[1] + edge.dy * distance];
        if (Math.hypot(miter[0] - point[0], miter[1] - point[1]) <= radius * context.miterLimit) join.push(miter);
      }
      join.push(second); polygons.push(join);
    });
    if (!path.closed && context.lineCap === 'round') { circle(edges[0].a); circle(edges[edges.length - 1].b); }
  });
  return polygons.map(function(polygon) {
    return polygon.map(function(point) { return transformedPoint(context, point[0], point[1]); });
  });
}

function rasterPath(context, stroke, rule, drawingPaths) {
  if (!canvasTransformInvertible(context) || !context.canvas.width || !context.canvas.height) return;
  if (canvasPaintEmpty(stroke ? context.strokeStyle : context.fillStyle)) return;
  if (stroke || !context._circlePath) materializeCanvasArc(context);
  var paths = (drawingPaths || context._path).filter(function(path) { return path.length > 1; });
  if (!paths.length && !context._circlePath) return;
  if (stroke && nativeCanvasPath(context, paths, true, false)) return;
  var circle = !stroke && context._circlePath;
  if (circle) {
    NativeHost.canvas.paintCircle(context.canvas._ensureNativeCanvas().handle, {
      geometry: [circle.x, circle.y, circle.radius], transform: circle.transform,
      paint: canvasNativePaint(context.fillStyle, context),
      globalAlpha: Math.max(0, Math.min(1, Number(context.globalAlpha))),
      composite: context.globalCompositeOperation, clips: context._clipPaths
    });
    return;
  }
  if (!stroke && nativeCanvasPath(context, paths, false, false, rule)) return;
  paths.forEach(canvasFlattenPath);
  if (stroke) paths = canvasStrokePolygons(context, paths);
  if (!paths.length) return;
  var all = [].concat.apply([], paths);
  var radius = 0;
  var left = Math.max(0, Math.floor(Math.min.apply(null, all.map(function(p) { return p[0]; })) - radius));
  var top = Math.max(0, Math.floor(Math.min.apply(null, all.map(function(p) { return p[1]; })) - radius));
  var right = Math.min(context.canvas.width, Math.ceil(Math.max.apply(null, all.map(function(p) { return p[0]; })) + radius));
  var bottom = Math.min(context.canvas.height, Math.ceil(Math.max.apply(null, all.map(function(p) { return p[1]; })) + radius));
  var region = canvasCompositeRegion(context, left, top, right, bottom);
  left = region[0]; top = region[1]; right = region[2]; bottom = region[3];
  if (right <= left || bottom <= top) return;
  var canvas = context.canvas._ensureNativeCanvas();
  var pixels = new Uint8Array((right - left) * (bottom - top) * 4);
  var clipMask = new Uint8Array((right - left) * (bottom - top));
  var style = stroke ? context.strokeStyle : context.fillStyle;
  for (var y = top; y < bottom; y++) for (var x = left; x < right; x++) {
    var px = x + 0.5, py = y + 0.5, covered = false;
    if (stroke) {
      covered = paths.some(function(path) { return pointInCanvasPaths([path], px, py, 'nonzero'); });
    } else {
      covered = pointInCanvasPaths(paths, px, py, rule);
    }
    if (!passesCanvasClip(context, px, py)) continue;
    var index = (y - top) * (right - left) + x - left;
    clipMask[index] = 255;
    if (!covered) continue;
    var offset = index * 4;
    var rgba = canvasStylePremultiplied(style, px, py, context.globalAlpha, context._transform, context.imageSmoothingEnabled);
    pixels[offset] = rgba >>> 24; pixels[offset + 1] = rgba >>> 16 & 255;
    pixels[offset + 2] = rgba >>> 8 & 255; pixels[offset + 3] = rgba & 255;
  }
  NativeHost.canvas.compositePixels(canvas.handle, left, top, right - left,
    bottom - top, pixels, clipMask, context.globalCompositeOperation, 1);
}

// CSS Color named values: https://www.w3.org/TR/css-color-4/#named-colors
var canvasNamedColors = {
  aliceblue: 0xf0f8ff, antiquewhite: 0xfaebd7, aqua: 0x00ffff, aquamarine: 0x7fffd4,
  azure: 0xf0ffff, beige: 0xf5f5dc, bisque: 0xffe4c4, black: 0x000000,
  blanchedalmond: 0xffebcd, blue: 0x0000ff, blueviolet: 0x8a2be2, brown: 0xa52a2a,
  burlywood: 0xdeb887, cadetblue: 0x5f9ea0, chartreuse: 0x7fff00, chocolate: 0xd2691e,
  coral: 0xff7f50, cornflowerblue: 0x6495ed, cornsilk: 0xfff8dc, crimson: 0xdc143c,
  cyan: 0x00ffff, darkblue: 0x00008b, darkcyan: 0x008b8b, darkgoldenrod: 0xb8860b,
  darkgray: 0xa9a9a9, darkgreen: 0x006400, darkgrey: 0xa9a9a9, darkkhaki: 0xbdb76b,
  darkmagenta: 0x8b008b, darkolivegreen: 0x556b2f, darkorange: 0xff8c00, darkorchid: 0x9932cc,
  darkred: 0x8b0000, darksalmon: 0xe9967a, darkseagreen: 0x8fbc8f, darkslateblue: 0x483d8b,
  darkslategray: 0x2f4f4f, darkslategrey: 0x2f4f4f, darkturquoise: 0x00ced1, darkviolet: 0x9400d3,
  deeppink: 0xff1493, deepskyblue: 0x00bfff, dimgray: 0x696969, dimgrey: 0x696969,
  dodgerblue: 0x1e90ff, firebrick: 0xb22222, floralwhite: 0xfffaf0, forestgreen: 0x228b22,
  fuchsia: 0xff00ff, gainsboro: 0xdcdcdc, ghostwhite: 0xf8f8ff, gold: 0xffd700,
  goldenrod: 0xdaa520, gray: 0x808080, green: 0x008000, greenyellow: 0xadff2f,
  grey: 0x808080, honeydew: 0xf0fff0, hotpink: 0xff69b4, indianred: 0xcd5c5c,
  indigo: 0x4b0082, ivory: 0xfffff0, khaki: 0xf0e68c, lavender: 0xe6e6fa,
  lavenderblush: 0xfff0f5, lawngreen: 0x7cfc00, lemonchiffon: 0xfffacd, lightblue: 0xadd8e6,
  lightcoral: 0xf08080, lightcyan: 0xe0ffff, lightgoldenrodyellow: 0xfafad2, lightgray: 0xd3d3d3,
  lightgreen: 0x90ee90, lightgrey: 0xd3d3d3, lightpink: 0xffb6c1, lightsalmon: 0xffa07a,
  lightseagreen: 0x20b2aa, lightskyblue: 0x87cefa, lightslategray: 0x778899, lightslategrey: 0x778899,
  lightsteelblue: 0xb0c4de, lightyellow: 0xffffe0, lime: 0x00ff00, limegreen: 0x32cd32,
  linen: 0xfaf0e6, magenta: 0xff00ff, maroon: 0x800000, mediumaquamarine: 0x66cdaa,
  mediumblue: 0x0000cd, mediumorchid: 0xba55d3, mediumpurple: 0x9370db, mediumseagreen: 0x3cb371,
  mediumslateblue: 0x7b68ee, mediumspringgreen: 0x00fa9a, mediumturquoise: 0x48d1cc, mediumvioletred: 0xc71585,
  midnightblue: 0x191970, mintcream: 0xf5fffa, mistyrose: 0xffe4e1, moccasin: 0xffe4b5,
  navajowhite: 0xffdead, navy: 0x000080, oldlace: 0xfdf5e6, olive: 0x808000,
  olivedrab: 0x6b8e23, orange: 0xffa500, orangered: 0xff4500, orchid: 0xda70d6,
  palegoldenrod: 0xeee8aa, palegreen: 0x98fb98, paleturquoise: 0xafeeee, palevioletred: 0xdb7093,
  papayawhip: 0xffefd5, peachpuff: 0xffdab9, peru: 0xcd853f, pink: 0xffc0cb,
  plum: 0xdda0dd, powderblue: 0xb0e0e6, purple: 0x800080, rebeccapurple: 0x663399,
  red: 0xff0000, rosybrown: 0xbc8f8f, royalblue: 0x4169e1, saddlebrown: 0x8b4513,
  salmon: 0xfa8072, sandybrown: 0xf4a460, seagreen: 0x2e8b57, seashell: 0xfff5ee,
  sienna: 0xa0522d, silver: 0xc0c0c0, skyblue: 0x87ceeb, slateblue: 0x6a5acd,
  slategray: 0x708090, slategrey: 0x708090, snow: 0xfffafa, springgreen: 0x00ff7f,
  steelblue: 0x4682b4, tan: 0xd2b48c, teal: 0x008080, thistle: 0xd8bfd8,
  tomato: 0xff6347, turquoise: 0x40e0d0, violet: 0xee82ee, wheat: 0xf5deb3,
  white: 0xffffff, whitesmoke: 0xf5f5f5, yellow: 0xffff00, yellowgreen: 0x9acd32
};

var canvasColorValues = new Map();
function parseCanvasColor(color) {
  // HWB acceptance depends on the current reference engine.
  if (typeof color !== 'string' || color.length > 256 || /hwb/i.test(color)) return parseCanvasColorValue(color);
  if (canvasColorValues.has(color)) return canvasColorValues.get(color);
  var result = parseCanvasColorValue(color);
  if (canvasColorValues.size >= 256) canvasColorValues.clear();
  canvasColorValues.set(color, result);
  return result;
}
function parseCanvasColorValue(color) {
  if (typeof color === 'number' && Number.isFinite(color)) return ((color & 0xffffff) << 8 | 255) >>> 0;
  if (typeof color !== 'string') return null;
  var text = color.trim().toLowerCase();
  if (text === 'transparent') return 0;
  if (Object.prototype.hasOwnProperty.call(canvasNamedColors, text)) return (canvasNamedColors[text] * 256 + 255) >>> 0;
  var hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(text);
  if (hex) {
    var digits = hex[1];
    if (digits.length < 5) digits = digits.split('').map(function(digit) { return digit + digit; }).join('');
    if (digits.length === 6) digits += 'ff';
    return parseInt(digits, 16) >>> 0;
  }
  var functional = /^(rgba?|hsla?|hwb)\((.*)\)$/.exec(text);
  if (!functional) return null;
  if (functional[1] === 'hwb' && canvasReferenceEngine()) return null;
  var body = functional[2], comma = body.indexOf(',') >= 0;
  if (comma && body.indexOf('/') >= 0) return null;
  var sections = comma ? [body] : body.split('/');
  if (sections.length > 2) return null;
  var parts = sections[0].trim().split(comma ? /\s*,\s*/ : /\s+/);
  var alpha = comma && parts.length === 4 ? parts.pop() : sections[1];
  if (parts.length !== 3 || functional[1] === 'hwb' && comma) return null;
  function component(value, scale, percentageOnly) {
    if (value === 'none' && !comma) return 0;
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?%?$/.test(value)) return NaN;
    var percent = value.endsWith('%');
    if (percentageOnly && !percent) return NaN;
    return Number(percent ? value.slice(0, -1) : value) * (percent ? scale / 100 : 1);
  }
  var opacity = alpha === undefined ? 1 : component(alpha.trim(), 1, false);
  var channels;
  if (functional[1].slice(0, 3) === 'rgb') {
    if (comma && parts.some(function(part) { return part.endsWith('%') !== parts[0].endsWith('%'); })) return null;
    channels = parts.map(function(part) { return component(part, 255, false); });
  } else {
    var hue = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)?$/.exec(parts[0]);
    if (!hue && parts[0] !== 'none') return null;
    var angle = hue ? Number(hue[1]) * ({ deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 }[hue[2] || 'deg']) : 0;
    angle = ((angle % 360) + 360) % 360 / 60;
    var first = component(parts[1], 1, true), second = component(parts[2], 1, true);
    if (![first, second, angle].every(Number.isFinite)) return null;
    first = Math.max(0, Math.min(1, first)); second = Math.max(0, Math.min(1, second));
    var chroma = functional[1] === 'hwb' ? 1 : (1 - Math.abs(2 * second - 1)) * first;
    var middle = chroma * (1 - Math.abs(angle % 2 - 1));
    var rgb = [[chroma, middle, 0], [middle, chroma, 0], [0, chroma, middle],
      [0, middle, chroma], [middle, 0, chroma], [chroma, 0, middle]][Math.floor(angle)];
    channels = rgb.map(function(channel) {
      if (functional[1] === 'hwb') return 255 * (first + second >= 1 ? first / (first + second) : channel * (1 - first - second) + first);
      return 255 * (channel + second - chroma / 2);
    });
  }
  if (!channels.concat([opacity]).every(Number.isFinite)) return null;
  var bytes = channels.map(function(channel) { return Math.round(Math.max(0, Math.min(255, channel))); });
  return (bytes[0] * 0x1000000 + bytes[1] * 0x10000 + bytes[2] * 0x100 + Math.round(Math.max(0, Math.min(1, opacity)) * 255)) >>> 0;
}

function colorToRgba(color) {
  var rgba = parseCanvasColor(color);
  return rgba === null ? 0x000000ff : rgba;
}
function canvasSerializedColor(value) {
  var rgba = parseCanvasColor(String(value));
  if (rgba === null) return null;
  var alpha = rgba & 255;
  if (alpha === 255) return '#' + (rgba >>> 8).toString(16).padStart(6, '0');
  var fraction = alpha ? String(alpha / 255).slice(2) : '0';
  var zeros = (fraction.match(/^0*/) || [''])[0];
  var significant = fraction.slice(zeros.length);
  // Decimal serialization rounds the shortest decimal representation to
  // fifteen significant digits, without a second binary floating conversion.
  if (significant.length > 15) significant = String(Number(significant.slice(0, 15)) + (Number(significant[15]) >= 5 ? 1 : 0));
  var serializedAlpha = alpha ? ('0.' + zeros + significant).replace(/0+$/, '') : '0';
  return 'rgba(' + [rgba >>> 24, rgba >>> 16 & 255, rgba >>> 8 & 255, serializedAlpha].join(', ') + ')';
}

['fillStyle', 'strokeStyle'].forEach(function(property) {
  Object.defineProperty(CanvasContext2D.prototype, property, {
    get: function() { return this['_' + property]; },
    set: function(value) {
      if (value && typeof value === 'object' && value._pmjsStyle) { this['_' + property] = value; return; }
      var color = canvasSerializedColor(value);
      if (color !== null) this['_' + property] = color;
    }
  });
});

function colorWithGlobalAlpha(color, globalAlpha) {
  var rgba = colorToRgba(color);
  var sourceAlpha = rgba & 255;
  // Chromium 65 scales paint alpha with an eight-bit fixed-point factor.
  var scale = Math.round(Math.max(0, Math.min(1, Number(globalAlpha))) * 256);
  var alpha = (sourceAlpha * scale) >> 8;
  return ((rgba & 0xffffff00) | alpha) >>> 0;
}

var canvasTextBackend;
function usesLegacyText() {
  if (canvasTextBackend === undefined) {
    canvasTextBackend = typeof NativeHost.canvas.glyphStats === 'function' ?
      NativeHost.canvas.glyphStats().backend : 'skia65';
  }
  return canvasTextBackend === 'freetype';
}
function canvasFontSize(size) {
  return usesLegacyText() ? Math.max(1, Math.round(size)) : size;
}

function contextFont(context) {
  var fontStr = (context && typeof context === 'object') ? context.font : context;
  if (globalThis.PMJS && PMJS.fonts && typeof PMJS.fonts.resolveDescriptor === 'function') {
    var resolved = PMJS.fonts.resolveDescriptor(fontStr);
    return {
      paths: resolved.faces.map(function(face) { return face.path; }),
      size: canvasFontSize(resolved.size), style: resolved.style, weight: resolved.weight,
      family: (resolved.faces && resolved.faces[0] && resolved.faces[0].family) || 'GameFont'
    };
  }
  var sizeMatch = /(\d+(?:\.\d+)?)px/.exec(String(fontStr));
  var size = sizeMatch ? Math.max(1, Number(sizeMatch[1])) : 10;
  var config = PMJS.config;
  var files = config.fonts || {};
  var family = String(fontStr).split(/\s+/).pop().replace(/["']/g, '');
  return { paths: [files[family] || files.GameFont || 'fonts/gamefont.ttf'],
    size: canvasFontSize(size), family: family,
    style: /\b(italic|oblique)\b/.test(String(fontStr)) ? 'italic' : 'normal',
    weight: /\bbold\b/.test(String(fontStr)) ? 700 : Number((/\b([1-9]00)\b/.exec(String(fontStr)) || [0, 400])[1]) };
}


var nativeCanvasReleaseStats = { explicit: 0, finalizer: 0, sceneLifecycle: 0 };
function noteCanvasRelease(reason) {
  try {
    if (reason === 'explicit') nativeCanvasReleaseStats.explicit++;
    else if (reason === 'finalizer') nativeCanvasReleaseStats.finalizer++;
    else if (reason === 'scene-lifecycle') {
      nativeCanvasReleaseStats.sceneLifecycle++;
      try {
        PMJS.compat.hit('canvas.release.sceneLifecycle',
          'total=' + nativeCanvasReleaseStats.sceneLifecycle);
      } catch (_) {}
      try {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[pmjs] canvas released by scene lifecycle (ownership violation risk)');
        }
      } catch (_) {}
    }
  } catch (_) {}
}
var nativeResourceFinalizer = typeof FinalizationRegistry === 'function'
  ? new FinalizationRegistry(function(resource) {
      try {
        if (resource.kind === 'image') NativeHost.images.release(resource.handle);
        else if (resource.kind === 'canvas') {
          noteCanvasRelease('finalizer');
          NativeHost.canvas.release(resource.handle);
        }
      } catch (_) {}
    })
  : null;
function trackNativeResource(resource, kind) {
  if (resource && nativeResourceFinalizer) {
    nativeResourceFinalizer.register(resource,
      { kind: kind, handle: resource.handle }, resource);
  }
  return resource;
}
function releaseNativeResource(resource, kind) {
  if (!resource) return;
  if (nativeResourceFinalizer) nativeResourceFinalizer.unregister(resource);
  if (kind === 'image') NativeHost.images.release(resource.handle);
  else if (kind === 'canvas') {
    noteCanvasRelease('explicit');
    NativeHost.canvas.release(resource.handle);
  }
}
globalThis.__pmjsCanvasReleaseStats = function() {
  return { explicit: nativeCanvasReleaseStats.explicit,
    finalizer: nativeCanvasReleaseStats.finalizer,
    sceneLifecycle: nativeCanvasReleaseStats.sceneLifecycle };
};


CanvasContext2D.prototype.save = function() {
  this._stateStack.push({
    _transform: this._transform.slice(),
    _clipPaths: this._clipPaths.map(function(region) {
      return { rule: region.rule, paths: region.paths.map(function(path) {
        return path.map(function(point) { return point.slice(); });
      }) };
    }),
    _fillStyle: this._fillStyle,
    _strokeStyle: this._strokeStyle,
    _globalAlpha: this._globalAlpha,
    _compositeOperation: this._compositeOperation,
    _font: this._font,
    textAlign: this.textAlign,
    textBaseline: this.textBaseline,
    _lineWidth: this._lineWidth,
    _lineCap: this._lineCap,
    _lineJoin: this._lineJoin,
    _miterLimit: this._miterLimit,
    _imageSmoothingEnabled: this._imageSmoothingEnabled,
    _lineDashOffset: this._lineDashOffset,
    _shadowColor: this._shadowColor,
    _shadowBlur: this._shadowBlur,
    _shadowOffsetX: this._shadowOffsetX,
    _shadowOffsetY: this._shadowOffsetY,
    _lineDash: this._lineDash.slice()
  });
};
CanvasContext2D.prototype.restore = function() {
  if (!this._stateStack.length) return;
  var state = this._stateStack.pop();
  this._transform = state._transform;
  this._clipPaths = state._clipPaths;
  this._fillStyle = state._fillStyle;
  this._strokeStyle = state._strokeStyle;
  this._globalAlpha = state._globalAlpha;
  this._compositeOperation = state._compositeOperation;
  this._font = state._font;
  this.textAlign = state.textAlign;
  this.textBaseline = state.textBaseline;
  this._lineWidth = state._lineWidth;
  this._lineCap = state._lineCap;
  this._lineJoin = state._lineJoin;
  this._miterLimit = state._miterLimit;
  this._imageSmoothingEnabled = state._imageSmoothingEnabled;
  this._lineDashOffset = state._lineDashOffset;
  this._shadowColor = state._shadowColor;
  this._shadowBlur = state._shadowBlur;
  this._shadowOffsetX = state._shadowOffsetX;
  this._shadowOffsetY = state._shadowOffsetY;
  this._lineDash = state._lineDash;
};
CanvasContext2D.prototype.setTransform = function(a, b, c, d, e, f) {
  if (arguments.length < 6 && canvasReferenceEngine() === 'mv') throw new TypeError('setTransform requires six arguments');
  var transform = arguments.length === 1 && a ?
    [Number(a.a), Number(a.b), Number(a.c), Number(a.d), Number(a.e), Number(a.f)] :
    [Number(a), Number(b), Number(c), Number(d), Number(e), Number(f)];
  if (transform.every(Number.isFinite)) this._transform = transform;
};
CanvasContext2D.prototype.resetTransform = function() {
  this._transform = [1, 0, 0, 1, 0, 0];
};
CanvasContext2D.prototype.transform = function(a, b, c, d, e, f) {
  var transform = [Number(a), Number(b), Number(c), Number(d), Number(e), Number(f)];
  if (transform.every(Number.isFinite)) this._transform = multiplyTransform(this._transform, transform);
};
CanvasContext2D.prototype.scale = function(x, y) { this.transform(x, 0, 0, y, 0, 0); };
CanvasContext2D.prototype.translate = function(x, y) { this.transform(1, 0, 0, 1, x, y); };
CanvasContext2D.prototype.rotate = function(angle) {
  var cosine = Math.cos(angle), sine = Math.sin(angle);
  this.transform(cosine, sine, -sine, cosine, 0, 0);
};
CanvasContext2D.prototype.clearRect = function(x, y, width, height) {
  x = +x; y = +y; width = +width; height = +height;
  if (![x, y, width, height].every(Number.isFinite) || !canvasTransformInvertible(this) ||
      !this.canvas.width || !this.canvas.height) return;
  if (!width || !height) return;
  var rectangle = axisAlignedRect(this, x, y, width, height);
  if (!rectangle || this._clipPaths.length ||
      ![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(Number.isInteger)) {
    paintAffineRectangle(this, x, y, width, height, 0, true); return;
  }
  x = rectangle.x; y = rectangle.y; width = rectangle.width; height = rectangle.height;
  var canvas = this.canvas._ensureNativeCanvas();
  if (x <= 0 && y <= 0 && x + width >= this.canvas.width && y + height >= this.canvas.height) {
    NativeHost.canvas.clear(canvas.handle);
  } else {
    NativeHost.canvas.clearRect(canvas.handle,
      Math.floor(x), Math.floor(y), Math.floor(width), Math.floor(height));
  }
};
CanvasContext2D.prototype.fillRect = function(x, y, width, height) {
  if (canvasPaintEmpty(this.fillStyle)) return;
  x = +x; y = +y; width = +width; height = +height;
  if (![x, y, width, height].every(Number.isFinite) || !canvasTransformInvertible(this) ||
      !this.canvas.width || !this.canvas.height) return;
  if (!width || !height) return;
  var rectangle = axisAlignedRect(this, x, y, width, height);
  if (rectangle && fillAxisAlignedRadialGradient(this, rectangle, this.fillStyle)) return;
  if (rectangle && fillAxisAlignedLinearGradient(this, rectangle, this.fillStyle)) return;
  if (!rectangle || this._clipPaths.length || typeof this.fillStyle === 'object' ||
      ![rectangle.x, rectangle.y, rectangle.width, rectangle.height].every(Number.isInteger) ||
      this.globalCompositeOperation !== 'source-over') {
    paintAffineRectangle(this, x, y, width, height,
      typeof this.fillStyle === 'object' ? this.fillStyle :
        colorWithGlobalAlpha(this.fillStyle, this.globalAlpha), false);
    return;
  }
  var canvas = this.canvas._ensureNativeCanvas();
  NativeHost.canvas.fillRect(canvas.handle, rectangle.x, rectangle.y,
    rectangle.width, rectangle.height,
    colorWithGlobalAlpha(this.fillStyle, this.globalAlpha));
};
CanvasContext2D.prototype.strokeRect = function(x, y, width, height) {
  if (canvasPaintEmpty(this.strokeStyle)) return;
  x = +x; y = +y; width = +width; height = +height;
  if (![x, y, width, height].every(Number.isFinite) || !canvasTransformInvertible(this) ||
      !this.canvas.width || !this.canvas.height) return;
  var line = Number(this.lineWidth);
  if (!(line > 0) || !Number.isFinite(line)) return;
  if (!width || !height) {
    if (!width && !height) return;
    var segment = [transformedPoint(this, x, y), transformedPoint(this, x + width, y + height)];
    var drawing = Object.create(this); drawing.lineCap = 'butt';
    rasterPath(drawing, true, 'nonzero', [segment]);
    return;
  }
  var rectangle = axisAlignedRect(this, x, y, width, height);
  if (rectangle && Math.abs(this._transform[0]) === Math.abs(this._transform[3]) &&
      this.lineJoin === 'miter' && this.miterLimit === 10 &&
      !this._lineDash.length &&
      !this._clipPaths.length && this.globalCompositeOperation === 'source-over' &&
      typeof this.strokeStyle !== 'object' && NativeHost.canvas.paintRect &&
      NativeHost.canvas.paintRect(this.canvas._ensureNativeCanvas().handle,
        rectangle.x, rectangle.y, rectangle.width, rectangle.height,
        colorWithGlobalAlpha(this.strokeStyle, this.globalAlpha), line * Math.abs(this._transform[0]),
        0, 0, 0, 0, [], [])) return;
  var context = this;
  var outline = [[x, y], [x + width, y], [x + width, y + height],
    [x, y + height], [x, y]].map(function(point) {
      return transformedPoint(context, point[0], point[1]);
    });
  outline.closed = true;
  rasterPath(this, true, 'nonzero', [outline]);
};
CanvasContext2D.prototype.drawImage = function(source) {
  var nativeSource = source && (typeof source._pmjsNativeTextureSource === 'function'
    ? source._pmjsNativeTextureSource() : (source._nativeImage || source._nativeCanvas));
  if (!nativeSource && source && 'videoWidth' in source) return;
  if (!nativeSource && !(source instanceof NativeImage) &&
      !(source && typeof source._ensureNativeCanvas === 'function')) {
    throw new TypeError('drawImage source has no native resource');
  }

  var sx = 0;
  var sy = 0;
  var dimensions = canvasSourceDimensions(source);
  var sw = dimensions[0];
  var sh = dimensions[1];
  var dx;
  var dy;
  var dw;
  var dh;
  if (arguments.length === 3) {
    dx = +arguments[1]; dy = +arguments[2]; dw = sw; dh = sh;
  } else if (arguments.length === 5) {
    dx = +arguments[1]; dy = +arguments[2]; dw = +arguments[3]; dh = +arguments[4];
  } else if (arguments.length === 9) {
    sx = +arguments[1]; sy = +arguments[2]; sw = +arguments[3]; sh = +arguments[4];
    dx = +arguments[5]; dy = +arguments[6]; dw = +arguments[7]; dh = +arguments[8];
  } else {
    throw new TypeError('unsupported drawImage overload');
  }
  // HTML Canvas drawImage is a no-op if any numeric argument is NaN or infinite.
  if (!Number.isFinite(sx) || !Number.isFinite(sy) ||
      !Number.isFinite(sw) || !Number.isFinite(sh) ||
      !Number.isFinite(dx) || !Number.isFinite(dy) ||
      !Number.isFinite(dw) || !Number.isFinite(dh)) return;
  if (!sw || !sh || !dw || !dh || !dimensions[0] || !dimensions[1] ||
      !this.canvas.width || !this.canvas.height || !canvasTransformInvertible(this)) return;
  if (source._pmjsPrimitiveContent) {
    source._pmjsPrimitiveContent.materialize();
    nativeSource = source._nativeImage || source._nativeCanvas;
  }
  if (!nativeSource && typeof source._ensureNativeCanvas === 'function') {
    nativeSource = source._ensureNativeCanvas();
  }
  if (!nativeSource && source instanceof NativeImage) return;
  if (!nativeSource) throw new TypeError('drawImage source has no native resource');
  // Negative dimensions grow the rectangle backwards without reflecting pixels.
  if (sw < 0) { sx += sw; sw = -sw; }
  if (sh < 0) { sy += sh; sh = -sh; }
  if (dw < 0) { dx += dw; dw = -dw; }
  if (dh < 0) { dy += dh; dh = -dh; }
  if (!sw || !sh || !dw || !dh) return;
  var sourceWidth = nativeSource.width || source.width;
  var sourceHeight = nativeSource.height || source.height;
  var clippedLeft = Math.max(0, sx), clippedTop = Math.max(0, sy);
  var clippedRight = Math.min(sourceWidth, sx + sw);
  var clippedBottom = Math.min(sourceHeight, sy + sh);
  if (clippedRight <= clippedLeft || clippedBottom <= clippedTop) return;
  // Crop the destination proportionally, before transforming or compositing it.
  dx += (clippedLeft - sx) / sw * dw;
  dy += (clippedTop - sy) / sh * dh;
  dw *= (clippedRight - clippedLeft) / sw;
  dh *= (clippedBottom - clippedTop) / sh;
  sx = clippedLeft; sy = clippedTop;
  sw = clippedRight - clippedLeft; sh = clippedBottom - clippedTop;
  if (!this.canvas.width || !this.canvas.height || !dimensions[0] || !dimensions[1] ||
      !canvasTransformInvertible(this)) return;
  var smoothing = canvasImageSmoothing(this, sw, sh, dw, dh);
  var transformed = axisAlignedRect(this, dx, dy, dw, dh);
  if (!transformed || this._transform[0] < 0 || this._transform[3] < 0 ||
      this._clipPaths.length ||
      this.globalCompositeOperation !== 'source-over') {
    var bitmapSource = { width: dimensions[0], height: dimensions[1], _nativeCanvas: source._nativeCanvas };
    drawAffineImage(this, bitmapSource, nativeSource, sx, sy, sw, sh,
      dx, dy, dw, dh, null, smoothing);
    return;
  }
  dx = transformed.x; dy = transformed.y; dw = transformed.width; dh = transformed.height;
  var destination = this.canvas._ensureNativeCanvas();
  NativeHost.canvas.drawImage(
    destination.handle, nativeSource.handle,
    sx, sy, sw, sh, dx, dy, dw, dh,
    Math.max(0, Math.min(1, Number(this.globalAlpha))), smoothing);
};
function nativeTextStyle(context, font) {
  return { bold: font.weight >= 600, italic: font.style === 'italic' || font.style === 'oblique',
    lineJoin: context.lineJoin || 'miter', lineCap: context.lineCap || 'butt',
    miterLimit: context.miterLimit || 10 };
}
function canvasTextPosition(context, text, x, y) {
  var font = contextFont(context);
  var width = NativeHost.canvas.measureText(font.paths, String(text), font.size, nativeTextStyle(context, font));
  if (context.textAlign === 'center') x -= width / 2;
  else if (context.textAlign === 'right' || context.textAlign === 'end') x -= width;
  var baseline = context.textBaseline;
  if (baseline !== 'alphabetic' && typeof NativeHost.canvas.measureTextMetrics === 'function') {
    var metrics = NativeHost.canvas.measureTextMetrics(font.paths, String(text), font.size, nativeTextStyle(context, font));
    var ascent = Math.round(metrics.fontBoundingBoxAscent), descent = Math.round(metrics.fontBoundingBoxDescent);
    var tiny = ascent < 3 || ascent + descent < 2;
    if (tiny) { ascent = metrics.fontBoundingBoxAscent; descent = metrics.fontBoundingBoxDescent; }
    if (baseline === 'top') y += ascent;
    else if (baseline === 'hanging') y += tiny ? ascent * 0.8 : Math.floor(ascent * 80 / 100);
    else if (baseline === 'middle') y += -descent + (tiny ? (ascent + descent) / 2 : Math.floor((ascent + descent) / 2));
    else if (baseline === 'bottom' || baseline === 'ideographic') y -= descent;
  }
  return { font: font, width: width, x: x, top: y - font.size };
}

function drawCanvasText(context, text, x, y, stroke, maxWidth) {
  text = String(text);
  x = +x; y = +y;
  var suppliedWidth = maxWidth !== undefined;
  maxWidth = suppliedWidth ? +maxWidth : Infinity;
  if (!Number.isFinite(x) || !Number.isFinite(y) ||
      (suppliedWidth && !Number.isFinite(maxWidth)) || !(maxWidth > 0) ||
      !canvasTransformInvertible(context) || !context.canvas.width || !context.canvas.height) return;
  if (canvasPaintEmpty(stroke ? context.strokeStyle : context.fillStyle)) return;
  var placement = canvasTextPosition(context, text, x, y);
  var horizontalScale = placement.width > maxWidth ? maxWidth / placement.width : 1;
  if (horizontalScale < 1) {
    var removedWidth = placement.width - maxWidth;
    if (context.textAlign === 'center') placement.x += removedWidth / 2;
    else if (context.textAlign === 'right' || context.textAlign === 'end') {
      placement.x += removedWidth;
    }
  }
  var t = context._transform;
  var style = stroke ? context.strokeStyle : context.fillStyle;
  var dynamicStyle = style && typeof style === 'object';
  var color = colorWithGlobalAlpha(style, context.globalAlpha);
  var strokeWidth = stroke ? Math.max(0, usesLegacyText() ? Math.round(context.lineWidth) : Number(context.lineWidth)) : 0;
  if (!dynamicStyle && !context._clipPaths.length && context.globalCompositeOperation === 'source-over' &&
      (!usesLegacyText() || (t[0] === 1 && t[1] === 0 && t[2] === 0 && t[3] === 1 && horizontalScale === 1))) {
    var options = nativeTextStyle(context, placement.font);
    var directX = placement.x + t[4], directY = placement.top + placement.font.size + t[5];
    if (t[0] !== 1 || t[1] !== 0 || t[2] !== 0 || t[3] !== 1 || horizontalScale < 1) {
      options.transform = multiplyTransform(t, [horizontalScale, 0, 0, 1, placement.x, placement.top + placement.font.size]);
      directX = directY = 0;
    }
    NativeHost.canvas.drawText(context.canvas._ensureNativeCanvas().handle,
      placement.font.paths, text, directX, directY,
      placement.font.size, color, strokeWidth, options);
    return;
  }
  if (!usesLegacyText()) {
    var transform = horizontalScale < 1 ?
      multiplyTransform(t, [horizontalScale, 0, 0, 1, placement.x, placement.top + placement.font.size]) : t;
    var textStyle = nativeTextStyle(context, placement.font); textStyle.transform = transform;
    var mask = NativeHost.canvas.create(context.canvas.width, context.canvas.height);
    try {
      NativeHost.canvas.drawText(mask.handle, placement.font.paths, text, horizontalScale < 1 ? 0 : placement.x,
        horizontalScale < 1 ? 0 : placement.top + placement.font.size, placement.font.size, 0xffffffff, strokeWidth, textStyle);
      var drawing = Object.create(context); drawing._transform = [1, 0, 0, 1, 0, 0];
      drawing._paintTransform = transform;
      drawAffineImage(drawing, mask, mask, 0, 0, mask.width, mask.height,
        0, 0, mask.width, mask.height, style, false);
    } finally { releaseNativeResource(mask, 'canvas'); }
    return;
  }
  var padding = strokeWidth + 2;
  var temporary = NativeHost.canvas.create(
    Math.max(1, Math.ceil(Math.ceil(placement.width) + padding * 2)),
    Math.max(1, Math.ceil(placement.font.size * 2 + padding * 2)));
  try {
    NativeHost.canvas.drawText(temporary.handle, placement.font.paths, text,
      padding, padding + placement.font.size, placement.font.size,
      dynamicStyle ? 0xffffffff : colorToRgba(style), strokeWidth, nativeTextStyle(context, placement.font));
    var source = { width: temporary.width, height: temporary.height,
      _nativeCanvas: temporary };
    drawAffineImage(context, source, temporary, 0, 0, temporary.width,
      temporary.height, placement.x - padding, placement.top - padding,
      temporary.width * horizontalScale, temporary.height, dynamicStyle ? style : null);
  } finally {
    releaseNativeResource(temporary, 'canvas');
  }
}
CanvasContext2D.prototype.fillText = function(text, x, y, maxWidth) {
  drawCanvasText(this, text, x, y, false, maxWidth);
};
CanvasContext2D.prototype.strokeText = function(text, x, y, maxWidth) {
  drawCanvasText(this, text, x, y, true, maxWidth);
};
CanvasContext2D.prototype.beginPath = function() {
  this._pendingArc = null;
  this._circlePath = null;
  this._path = []; this._subpath = null; this._currentPathPoint = null;
};
CanvasContext2D.prototype.closePath = function() {
  materializeCanvasArc(this);
  if (this._subpath && this._subpath.length > 1 && !this._subpath.closed) {
    this._subpath.push(this._subpath[0].slice());
    this._subpath.closed = true;
    if (this._subpath.commands) this._subpath.commands.push(4);
    this._currentPathPoint = this._subpath[0].slice();
  }
};
CanvasContext2D.prototype.moveTo = function(x, y) {
  x = Math.fround(+x); y = Math.fround(+y);
  if (![x, y].every(Number.isFinite) || !canvasTransformInvertible(this)) return;
  materializeCanvasArc(this);
  this._circlePath = null;
  this._currentPathPoint = transformedPoint(this, Number(x), Number(y));
  this._subpath = [transformedPoint(this, Number(x), Number(y))];
  this._path.push(this._subpath);
};
CanvasContext2D.prototype.lineTo = function(x, y) {
  x = Math.fround(+x); y = Math.fround(+y);
  if (![x, y].every(Number.isFinite) || !canvasTransformInvertible(this)) return;
  materializeCanvasArc(this);
  this._circlePath = null;
  if (!this._subpath) this.moveTo(x, y);
  else {
    if (this._subpath.closed) {
      this._subpath = [this._subpath[0].slice()];
      this._path.push(this._subpath);
    }
    this._currentPathPoint = transformedPoint(this, Number(x), Number(y));
    this._subpath.push(transformedPoint(this, Number(x), Number(y)));
    if (this._subpath.commands) this._subpath.commands.push(1, this._currentPathPoint[0], this._currentPathPoint[1]);
  }
};
function appendCanvasArc(context, arc) {
  var t = arc.transform;
  if (context._subpath && context._subpath.closed) {
    context._subpath = [context._subpath[0].slice()];
    context._path.push(context._subpath);
  }
  function pointAt(angle) {
    var x = arc.x + Math.cos(angle) * arc.radius, y = arc.y + Math.sin(angle) * arc.radius;
    return [t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]];
  }
  var startPoint = pointAt(arc.start);
  if (!context._subpath) { context._subpath = [startPoint]; context._path.push(context._subpath); }
  var path = context._subpath;
  if (!path.commands) {
    path.commands = [];
    path.forEach(function(point, index) { path.commands.push(index ? 1 : 0, point[0], point[1]); });
  }
  path.push(startPoint, pointAt(arc.start + arc.sweep));
  path.commands.push.apply(path.commands, [5, arc.x, arc.y, arc.radius, arc.start, arc.sweep].concat(t));
  var cx = t[0] * arc.x + t[2] * arc.y + t[4], cy = t[1] * arc.x + t[3] * arc.y + t[5];
  var rx = arc.radius * (Math.abs(t[0]) + Math.abs(t[2]));
  var ry = arc.radius * (Math.abs(t[1]) + Math.abs(t[3]));
  canvasPathBounds(path, [cx - rx, cy - ry]); canvasPathBounds(path, [cx + rx, cy + ry]);
  path.needsFlatten = true;
}
function materializeCanvasArc(context) {
  if (!context._pendingArc) return;
  var arc = context._pendingArc;
  context._pendingArc = null;
  appendCanvasArc(context, arc);
}
CanvasContext2D.prototype.arc = function(x, y, radius, start, end, anticlockwise) {
  radius = Math.fround(+radius);
  x = Math.fround(+x); y = Math.fround(+y); start = Math.fround(+start); end = Math.fround(+end);
  if (![x, y, radius, start, end].every(Number.isFinite)) return;
  if (radius < 0) throw canvasIndexSizeError('negative arc radius');
  if (!canvasTransformInvertible(this)) return;
  materializeCanvasArc(this);
  var difference = end - start, tau = Math.PI * 2;
  var sweep;
  if (!anticlockwise && difference >= tau) sweep = tau;
  else if (anticlockwise && difference <= -tau) sweep = -tau;
  else {
    sweep = (difference % tau + tau) % tau;
    if (!sweep && difference) sweep = anticlockwise ? -tau : tau;
    else if (anticlockwise && sweep > 0) sweep -= tau;
  }
  var arc = { x: x, y: y, radius: radius, start: start, sweep: sweep, transform: this._transform.slice() };
  this._circlePath = !this._path.length && Math.abs(sweep) >= tau ? arc : null;
  if (this._circlePath) this._pendingArc = arc;
  else appendCanvasArc(this, arc);
  this._currentPathPoint = transformedPoint(this, x + Math.cos(start + sweep) * radius,
    y + Math.sin(start + sweep) * radius);
};
CanvasContext2D.prototype.arcTo = function(x1, y1, x2, y2, radius) {
  x1 = Math.fround(+x1); y1 = Math.fround(+y1); x2 = Math.fround(+x2); y2 = Math.fround(+y2);
  radius = Math.fround(+radius);
  if (![x1, y1, x2, y2, radius].every(Number.isFinite)) return;
  if (radius < 0) throw canvasIndexSizeError('negative arcTo radius');
  if (!canvasTransformInvertible(this)) return;
  if (!this._currentPathPoint) { this.moveTo(x1, y1); return; }
  var t = this._transform, determinant = t[0] * t[3] - t[1] * t[2];
  // The raster path reports its last stored vertex after a close verb.
  var current = this._subpath && this._subpath.closed ?
    this._subpath[this._subpath.length - 2] : this._currentPathPoint;
  var px = current[0] - t[4], py = current[1] - t[5];
  var x0 = (t[3] * px - t[2] * py) / determinant;
  var y0 = (-t[1] * px + t[0] * py) / determinant;
  var firstX = x0 - x1, firstY = y0 - y1;
  var secondX = x2 - x1, secondY = y2 - y1;
  var firstLength = Math.hypot(firstX, firstY);
  var secondLength = Math.hypot(secondX, secondY);
  var cross = firstX * secondY - firstY * secondX;
  if (!radius || !firstLength || !secondLength || Math.abs(cross) < 0.000001) {
    this.lineTo(x1, y1); return;
  }
  firstX /= firstLength; firstY /= firstLength;
  secondX /= secondLength; secondY /= secondLength;
  var cosine = Math.max(-1, Math.min(1, firstX * secondX + firstY * secondY));
  var halfAngle = Math.acos(cosine) / 2;
  var tangentDistance = radius / Math.tan(halfAngle);
  var tangent1X = x1 + firstX * tangentDistance;
  var tangent1Y = y1 + firstY * tangentDistance;
  var tangent2X = x1 + secondX * tangentDistance;
  var tangent2Y = y1 + secondY * tangentDistance;
  var normalX = cross < 0 ? firstY : -firstY;
  var normalY = cross < 0 ? -firstX : firstX;
  var centerX = tangent1X + normalX * radius;
  var centerY = tangent1Y + normalY * radius;
  this.lineTo(tangent1X, tangent1Y);
  this.arc(centerX, centerY, radius,
    Math.atan2(tangent1Y - centerY, tangent1X - centerX),
    Math.atan2(tangent2Y - centerY, tangent2X - centerX), cross > 0);
};
CanvasContext2D.prototype.ellipse = function(x, y, radiusX, radiusY, rotation, start, end) {
  materializeCanvasArc(this);
  if (arguments.length < 7) throw new TypeError('ellipse requires seven arguments');
  // The reference canvas path stores float geometry, including its angles.
  x = Math.fround(+x); y = Math.fround(+y);
  radiusX = Math.fround(+radiusX); radiusY = Math.fround(+radiusY);
  rotation = Math.fround(+rotation); start = Math.fround(+start); end = Math.fround(+end);
  var anticlockwise = !!arguments[7];
  if (![x, y, radiusX, radiusY, rotation, start, end].every(Number.isFinite)) return;
  if (radiusX < 0 || radiusY < 0) {
    if (typeof DOMException === 'function') throw new DOMException('negative ellipse radius', 'IndexSizeError');
    var error = new Error('negative ellipse radius');
    error.name = 'IndexSizeError'; error.code = 1;
    throw error;
  }
  var transform = this._transform;
  if (transform[0] * transform[3] - transform[1] * transform[2] === 0) return;
  var tau = Math.fround(Math.PI * 2), quarter = Math.PI / 2;
  var normalizedStart = Math.fround(start % tau);
  if (normalizedStart < 0) {
    normalizedStart = Math.fround(normalizedStart + tau);
    if (normalizedStart >= tau) normalizedStart = Math.fround(normalizedStart - tau);
  }
  end = Math.fround(end + Math.fround(normalizedStart - start)); start = normalizedStart;
  var difference = Math.fround(end - start), sweep;
  if (!anticlockwise && difference >= tau) sweep = tau;
  else if (anticlockwise && -difference >= tau) sweep = -tau;
  else if (!anticlockwise && start > end) sweep = tau - Math.fround((start - end) % tau);
  else if (anticlockwise && start < end) sweep = -(tau - Math.fround((end - start) % tau));
  else sweep = difference;
  var cosine = Math.cos(rotation), sine = Math.sin(rotation);
  var ellipseTransform = multiplyTransform(transform,
    [cosine * radiusX, sine * radiusX, -sine * radiusY, cosine * radiusY, x, y]);
  // Skia treats float sweeps within 1/4096 degree of a turn as a full oval.
  var sweepDegrees = Math.fround(Math.fround(Math.fround(sweep) * 180) / Math.fround(Math.PI));
  var fullTurn = Math.abs(Math.abs(sweepDegrees) - 360) <= 1 / 4096;
  this._circlePath = !this._path.length && radiusX && radiusY && fullTurn ?
    { x: 0, y: 0, radius: 1, transform: ellipseTransform } : null;
  var context = this;
  function append(angle) {
    var u = radiusX * Math.cos(angle), v = radiusY * Math.sin(angle);
    var local = [x + cosine * u - sine * v, y + sine * u + cosine * v];
    var point = transformedPoint(context, local[0], local[1]);
    if (!context._subpath) { context._subpath = [point]; context._path.push(context._subpath); }
    else context._subpath.push(point);
    if (context._subpath.commands) context._subpath.commands.push(1, point[0], point[1]);
    context._currentPathPoint = point.slice();
  }
  append(start);
  if (!sweep || (!radiusX && !radiusY)) return;
  if (!radiusX || !radiusY) {
    // A collapsed ellipse still traverses its extrema before reaching the end.
    var direction = sweep < 0 ? -1 : 1;
    var extremum = (direction > 0 ? Math.floor(start / quarter) + 1 : Math.ceil(start / quarter) - 1) * quarter;
    for (; direction * (start + sweep - extremum) > 0; extremum += direction * quarter) append(extremum);
  } else {
    var extent = Math.hypot(ellipseTransform[0], ellipseTransform[1]) +
      Math.hypot(ellipseTransform[2], ellipseTransform[3]);
    // Bound polygon work for huge radii; ordinary paths target subpixel chords.
    var segments = Math.min(8192, Math.max(4, Math.ceil(Math.abs(sweep) * Math.sqrt(extent * 2))));
    for (var index = 1; index < segments; index++) append(start + sweep * index / segments);
  }
  append(start + sweep);
};
CanvasContext2D.prototype.rect = function(x, y, width, height) {
  x = Math.fround(+x); y = Math.fround(+y); width = Math.fround(+width); height = Math.fround(+height);
  if (![x, y, width, height].every(Number.isFinite) || !canvasTransformInvertible(this)) return;
  this.moveTo(x, y); this.lineTo(x + width, y); this.lineTo(x + width, y + height);
  this.lineTo(x, y + height); this.closePath();
};
CanvasContext2D.prototype.clip = function(rule) {
  materializeCanvasArc(this);
  rule = rule === undefined ? 'nonzero' : String(rule);
  if (rule !== 'nonzero' && rule !== 'evenodd') throw new TypeError('invalid fill rule');
  if (!canvasTransformInvertible(this)) return;
  this._clipPaths.push({ rule: rule, paths: this._path.map(function(path) {
    canvasFlattenPath(path);
    return path.map(function(point) { return point.slice(); });
  }) });
};
CanvasContext2D.prototype.fill = function(rule) {
  rule = rule === undefined ? 'nonzero' : String(rule);
  if (rule !== 'nonzero' && rule !== 'evenodd') throw new TypeError('invalid fill rule');
  rasterPath(this, false, rule);
};
CanvasContext2D.prototype.stroke = function() { rasterPath(this, true, 'nonzero'); };
function CanvasGradient() {
  this.stops = [];
}
CanvasGradient.prototype.addColorStop = function(offset, color) {
  offset = Number(offset);
  if (!isFinite(offset) || offset < 0 || offset > 1) throw new RangeError('invalid color stop');
  if (parseCanvasColor(color) === null) throw new SyntaxError('Invalid color');
  this.stops.push({ offset: offset, color: color });
  this.stops.sort(function(left, right) { return left.offset - right.offset; });
};
globalThis.CanvasGradient = CanvasGradient;

CanvasContext2D.prototype.createLinearGradient = function() {
  var first = [Number(arguments[0]), Number(arguments[1])];
  var second = [Number(arguments[2]), Number(arguments[3])];
  if (!first.concat(second).every(Number.isFinite)) throw new TypeError('invalid linear gradient');
  return Object.assign(new CanvasGradient(), { _pmjsStyle: 'linear-gradient',
    x0: first[0], y0: first[1], x1: second[0], y1: second[1] });
};
CanvasContext2D.prototype.createRadialGradient = function(x0, y0, r0, x1, y1, r1) {
  x0 = Number(x0); y0 = Number(y0); r0 = Number(r0);
  x1 = Number(x1); y1 = Number(y1); r1 = Number(r1);
  if (![x0, y0, r0, x1, y1, r1].every(Number.isFinite)) {
    throw new TypeError('invalid radial gradient');
  }
  if (r0 < 0 || r1 < 0) throw canvasIndexSizeError('negative radial gradient radius');
  return Object.assign(new CanvasGradient(), { _pmjsStyle: 'radial-gradient', x0: x0, y0: y0, r0: r0,
    x1: x1, y1: y1, r1: r1,
    nativeConcentric: x0 === x1 && y0 === y1 && r1 > r0 });
};
CanvasContext2D.prototype.createPattern = function(source, repetition) {
  if (source && source._pmjsPrimitiveContent) source._pmjsPrimitiveContent.materialize();
  var dimensions = canvasSourceDimensions(source);
  if (!dimensions[0] || !dimensions[1]) {
    if (source && typeof source._ensureNativeCanvas === 'function') {
      if (typeof DOMException === 'function') throw new DOMException('empty pattern source', 'InvalidStateError');
      var error = new Error('empty pattern source'); error.name = 'InvalidStateError'; error.code = 11; throw error;
    }
    return null;
  }
  var nativeSource = source && (typeof source._pmjsNativeTextureSource === 'function'
    ? source._pmjsNativeTextureSource() : (source._nativeImage || source._nativeCanvas));
  if (!nativeSource && source && typeof source._ensureNativeCanvas === 'function') {
    nativeSource = source._ensureNativeCanvas();
  }
  if (!nativeSource || !dimensions[0] || !dimensions[1]) return null;
  repetition = repetition || 'repeat';
  if (['repeat', 'repeat-x', 'repeat-y', 'no-repeat'].indexOf(repetition) < 0) {
    throw new TypeError('invalid pattern repetition');
  }
  var pattern = { _pmjsStyle: 'pattern', repeat: repetition,
    width: dimensions[0], height: dimensions[1],
    pixels: canvasSourcePixels(source, nativeSource, { x: 0, y: 0, width: dimensions[0], height: dimensions[1] }), transform: [1, 0, 0, 1, 0, 0],
    setTransform: function(matrix) {
      matrix = matrix || {};
      var values = [matrix.a === undefined ? 1 : Number(matrix.a), Number(matrix.b) || 0,
        Number(matrix.c) || 0, matrix.d === undefined ? 1 : Number(matrix.d),
        Number(matrix.e) || 0, Number(matrix.f) || 0];
      if (!values.every(Number.isFinite)) throw new TypeError('invalid pattern transform');
      this.transform = values;
    } };
  if (canvasReferenceEngine() === 'mv') delete pattern.setTransform;
  return pattern;
};
CanvasContext2D.prototype.measureText = function(text) {
  var font = contextFont(this);
  return NativeHost.canvas.measureTextMetrics(font.paths, String(text), font.size, nativeTextStyle(this, font));
};
function canvasImageDataInteger(value) {
  return +value | 0;
}
function canvasImageDataSize(width, height) {
  if (!width || !height) {
    if (typeof DOMException === 'function') throw new DOMException('zero ImageData dimension', 'IndexSizeError');
    var error = new Error('zero ImageData dimension'); error.name = 'IndexSizeError'; error.code = 1; throw error;
  }
  return [Math.abs(width), Math.abs(height)];
}
CanvasContext2D.prototype.createImageData = function(width, height) {
  if (arguments.length === 1) {
    if (!(width instanceof ImageData)) throw new TypeError('invalid ImageData');
    height = width.height; width = width.width;
  } else {
    if (arguments.length < 2) throw new TypeError('createImageData requires two dimensions');
    width = canvasImageDataInteger(width); height = canvasImageDataInteger(height);
  }
  var size = canvasImageDataSize(width, height);
  return new ImageData(size[0], size[1]);
};
CanvasContext2D.prototype.getImageData = function(x, y, width, height) {
  if (arguments.length < 4) throw new TypeError('getImageData requires four arguments');
  x = canvasImageDataInteger(x); y = canvasImageDataInteger(y);
  width = canvasImageDataInteger(width); height = canvasImageDataInteger(height);
  if (width < 0) x += width;
  if (height < 0) y += height;
  var size = canvasImageDataSize(width, height);
  width = size[0]; height = size[1];
  if (!this.canvas.width || !this.canvas.height) return new ImageData(width, height);
  var canvas = this.canvas._ensureNativeCanvas();
  var pixels = NativeHost.canvas.readPixels(canvas.handle, x, y, width, height);
  return new ImageData(new Uint8ClampedArray(pixels.buffer, pixels.byteOffset, pixels.byteLength), width, height);
};
CanvasContext2D.prototype.putImageData = function(imageData, x, y) {
  if (!imageData || !imageData.data) throw new TypeError('invalid ImageData');
  x = canvasImageDataInteger(x); y = canvasImageDataInteger(y);
  var sourceX = arguments.length >= 7 ? canvasImageDataInteger(arguments[3]) : 0;
  var sourceY = arguments.length >= 7 ? canvasImageDataInteger(arguments[4]) : 0;
  var width = arguments.length >= 7 ? canvasImageDataInteger(arguments[5]) : imageData.width;
  var height = arguments.length >= 7 ? canvasImageDataInteger(arguments[6]) : imageData.height;
  if (width < 0) { sourceX += width; width = -width; }
  if (height < 0) { sourceY += height; height = -height; }
  var right = Math.min(imageData.width, sourceX + width);
  var bottom = Math.min(imageData.height, sourceY + height);
  sourceX = Math.max(0, sourceX);
  sourceY = Math.max(0, sourceY);
  width = right - sourceX;
  height = bottom - sourceY;
  if (width <= 0 || height <= 0 || !this.canvas.width || !this.canvas.height) return;
  var pixels = imageData.data;
  if (sourceX !== 0 || sourceY !== 0 || width !== imageData.width ||
      height !== imageData.height) {
    pixels = new Uint8ClampedArray(width * height * 4);
    for (var row = 0; row < height; row++) {
      var start = ((sourceY + row) * imageData.width + sourceX) * 4;
      pixels.set(imageData.data.subarray(start, start + width * 4), row * width * 4);
    }
  }
  var canvas = this.canvas._ensureNativeCanvas();
  NativeHost.canvas.writePixels(canvas.handle, x + sourceX,
    y + sourceY, width, height, pixels);
};

function canvasShadowSourceBounds(context, args, method) {
  var points = [], rectangle;
  if (method === 'fillRect' || method === 'strokeRect') rectangle = Array.prototype.slice.call(args, 0, 4);
  else if (method === 'drawImage' && (args.length === 5 || args.length === 9))
    rectangle = Array.prototype.slice.call(args, args.length - 4);
  else if (method === 'fill' || method === 'stroke') {
    context._path.forEach(function(path) {
      path.forEach(function(point) { points.push(point); });
      if (path.bounds) path.bounds.forEach(function(point) { points.push(point); });
    });
    var arc = context._pendingArc;
    if (arc) {
      var t = arc.transform, cx = t[0] * arc.x + t[2] * arc.y + t[4], cy = t[1] * arc.x + t[3] * arc.y + t[5];
      var rx = arc.radius * (Math.abs(t[0]) + Math.abs(t[2])), ry = arc.radius * (Math.abs(t[1]) + Math.abs(t[3]));
      points.push([cx - rx, cy - ry], [cx + rx, cy + ry]);
    }
  } else return null;
  if (rectangle) {
    if (rectangle.length !== 4 || !rectangle.every(Number.isFinite)) return null;
    for (var corner = 0; corner < 4; corner++) points.push(transformedPoint(context,
      rectangle[0] + (corner & 1 ? rectangle[2] : 0), rectangle[1] + (corner & 2 ? rectangle[3] : 0)));
  }
  if (!points.length) return null;
  var bounds = [Infinity, Infinity, -Infinity, -Infinity];
  points.forEach(function(point) {
    bounds[0] = Math.min(bounds[0], point[0]); bounds[1] = Math.min(bounds[1], point[1]);
    bounds[2] = Math.max(bounds[2], point[0]); bounds[3] = Math.max(bounds[3], point[1]);
  });
  var padding = 2;
  if (/^stroke/.test(method)) {
    var transform = context._transform;
    padding += context.lineWidth * Math.max(1, context.lineJoin === 'miter' ? context.miterLimit : 1) *
      (Math.hypot(transform[0], transform[1]) + Math.hypot(transform[2], transform[3])) / 2;
  }
  return [Math.floor(bounds[0] - padding), Math.floor(bounds[1] - padding),
    Math.ceil(bounds[2] + padding), Math.ceil(bounds[3] + padding)];
}

function drawCanvasShadow(context, draw, args, method) {
  if (!context.canvas.width || !context.canvas.height || !canvasTransformInvertible(context)) return;
  var geometryMask = method !== 'drawImage';
  var source = args[0];
  var opaqueImage = !geometryMask && source && (source._context2d && source._context2d._alpha === false ||
    source._nativeImage && NativeHost.images.isOpaque(source._nativeImage.handle));
  // Capture only geometry that can contribute to the destination after shifting and blurring.
  // The mask and image blur implementations clamp sigma to different finite limits.
  var sigma = context.shadowBlur ? 0.288675 * context.shadowBlur + 0.5 : 0;
  var margin = Math.ceil(Math.min(sigma, geometryMask || opaqueImage ? 136 : 532) * 3) + 2;
  // Geometry loopers translate before rasterization; image filters translate the captured pixels.
  var geometryOffsetX = geometryMask || opaqueImage ? context.shadowOffsetX : 0;
  var geometryOffsetY = geometryMask || opaqueImage ? context.shadowOffsetY : 0;
  var filterOffsetX = context.shadowOffsetX - geometryOffsetX;
  var filterOffsetY = context.shadowOffsetY - geometryOffsetY;
  var originX = Math.floor(-filterOffsetX) - margin;
  var originY = Math.floor(-filterOffsetY) - margin;
  var right = Math.ceil(context.canvas.width - filterOffsetX) + margin;
  var bottom = Math.ceil(context.canvas.height - filterOffsetY) + margin;
  var bounds = canvasShadowSourceBounds(context, args, method);
  if (bounds && bounds.every(Number.isFinite)) {
    if (opaqueImage && (bounds[2] - 2 <= 0 || bounds[3] - 2 <= 0 ||
        bounds[0] + 2 >= context.canvas.width || bounds[1] + 2 >= context.canvas.height)) return;
    originX = Math.max(originX, Math.floor(bounds[0] + geometryOffsetX));
    originY = Math.max(originY, Math.floor(bounds[1] + geometryOffsetY));
    right = Math.min(right, Math.ceil(bounds[2] + geometryOffsetX));
    bottom = Math.min(bottom, Math.ceil(bounds[3] + geometryOffsetY));
  }
  if (right <= originX || bottom <= originY) {
    if (['source-in', 'source-out', 'destination-in', 'destination-atop'].indexOf(context.globalCompositeOperation) < 0) return;
    // An empty shadow still participates in full-canvas compositing.
    right = originX + 1; bottom = originY + 1;
  }
  var shiftX = geometryOffsetX - originX, shiftY = geometryOffsetY - originY;
  var mask = new CanvasElement();
  mask.width = right - originX; mask.height = bottom - originY;
  var drawing = Object.create(context); drawing.canvas = mask;
  drawing._transform = multiplyTransform([1, 0, 0, 1, shiftX, shiftY], context._transform);
  drawing._clipPaths = []; drawing.globalAlpha = 1;
  drawing.globalCompositeOperation = 'source-over'; drawing.shadowColor = 'transparent';
  // Image filters blur premultiplied alpha; geometry shadows blur coverage.
  if (!geometryMask && !opaqueImage) drawing.globalAlpha = context.globalAlpha;
  var shadowStyle = /^stroke/.test(method) ? context.strokeStyle : context.fillStyle;
  if (geometryMask && canvasPaintEmpty(shadowStyle)) return;
  var shadowPaint = geometryMask ? canvasNativePaint(shadowStyle, drawing) : null;
  if (geometryMask) drawing.fillStyle = drawing.strokeStyle = 'white';
  drawing._path = context._path.map(function(path) {
    var shifted = path.map(function(point) { return [point[0] + shiftX, point[1] + shiftY]; });
    shifted.closed = path.closed;
    shifted.needsFlatten = path.needsFlatten;
    if (path.bounds) shifted.bounds = path.bounds.map(function(point) { return [point[0] + shiftX, point[1] + shiftY]; });
    if (path.commands) {
      shifted.commands = path.commands.slice();
      for (var i = 0; i < shifted.commands.length;) {
        var verb = shifted.commands[i++], count = verb === 5 ? 11 : verb === 4 ? 0 : verb === 3 ? 6 : verb === 2 ? 4 : 2;
        if (verb === 5) { shifted.commands[i + 9] += shiftX; shifted.commands[i + 10] += shiftY; i += count; }
        else for (var end = i + count; i < end; i += 2) {
          shifted.commands[i] += shiftX; shifted.commands[i + 1] += shiftY;
        }
      }
    }
    return shifted;
  });
  drawing._subpath = null;
  ['_circlePath', '_pendingArc'].forEach(function(key) {
    if (context[key]) {
      drawing[key] = Object.assign({}, context[key]);
      drawing[key].transform = multiplyTransform([1, 0, 0, 1, shiftX, shiftY], context[key].transform);
    }
  });
  try {
    draw.apply(drawing, args);
    if (!mask._nativeCanvas) return;
    var shadow = {
      x: filterOffsetX + originX, y: filterOffsetY + originY,
      blur: context.shadowBlur, color: colorToRgba(context.shadowColor),
      globalAlpha: geometryMask || opaqueImage ? context.globalAlpha : 1,
      composite: context.globalCompositeOperation, clips: context._clipPaths
    };
    if (geometryMask) shadow.paint = shadowPaint;
    var operation = context.globalCompositeOperation;
    if (opaqueImage) shadow.paint = {kind: 'solid', color: 0xffffffff};
    var grouped = !geometryMask && operation !== 'source-over' && operation !== 'copy' &&
      operation !== 'source-in' && operation !== 'source-out' &&
      operation !== 'destination-in' && operation !== 'destination-atop' && !opaqueImage;
    if (grouped) {
      // Translucent image shadows merge with the foreground before blending.
      // Opaque images and full-canvas composite modes use separate passes.
      var group = new CanvasElement();
      group.width = context.canvas.width; group.height = context.canvas.height;
      try {
        shadow.composite = 'source-over'; shadow.clips = [];
        NativeHost.canvas.paintShadow(group._ensureNativeCanvas().handle, mask._nativeCanvas.handle, shadow);
        var foreground = Object.create(context); foreground.canvas = group;
        foreground._clipPaths = []; foreground.globalCompositeOperation = 'source-over';
        draw.apply(foreground, args);
        var composition = Object.create(context); composition._transform = [1, 0, 0, 1, 0, 0];
        composition.globalAlpha = 1; composition.imageSmoothingEnabled = false;
        draw.call(composition, group, 0, 0);
        return true;
      } finally { group._releaseNativeCanvas(); }
    }
    NativeHost.canvas.paintShadow(context.canvas._ensureNativeCanvas().handle, mask._nativeCanvas.handle, shadow);
  } finally { mask._releaseNativeCanvas(); }
}

[
  'clearRect', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText',
  'fill', 'stroke', 'putImageData'
].forEach(function(method) {
  var mutate = CanvasContext2D.prototype[method];
  CanvasContext2D.prototype[method] = function() {
    try {
      if (method !== 'clearRect' && method !== 'putImageData' && (colorToRgba(this.shadowColor) & 255) &&
          this.globalCompositeOperation !== 'copy' && (this.shadowBlur || this.shadowOffsetX || this.shadowOffsetY) &&
          drawCanvasShadow(this, mutate, arguments, method)) return;
      return mutate.apply(this, arguments);
    } finally {
      if (this.canvas && typeof this.canvas._pmjsContentChanged === 'function') {
        this.canvas._pmjsContentChanged();
      }
    }
  };
});


globalThis.PMJS = globalThis.PMJS || {};
PMJS.web = PMJS.web || {};
PMJS.web.canvas = PMJS.web.canvas || {};

function canvasIsUntransformedSourceOver(context) {
  var transform = context && context._transform;
  return !!(transform && transform.length === 6 &&
    transform[0] === 1 && transform[1] === 0 && transform[2] === 0 &&
    transform[3] === 1 && transform[4] === 0 && transform[5] === 0 &&
    !(context._clipPaths && context._clipPaths.length) &&
    !((colorToRgba(context.shadowColor) & 255) && (context.shadowBlur || context.shadowOffsetX || context.shadowOffsetY)) &&
    context.globalCompositeOperation === 'source-over');
}

var mvBlurCanvasMethods = ['drawImage', 'fillRect', 'save', 'restore'].map(function(name) {
  return { name: name, method: CanvasContext2D.prototype[name] };
});
var nativeTextCanvasMethods = ['fillText', 'strokeText', 'save', 'restore'].map(function(name) {
  return { name: name, method: CanvasContext2D.prototype[name] };
});

var batchDrawImageMethod = CanvasContext2D.prototype.drawImage;

Object.assign(PMJS.web.canvas, {
  drawImageBatch: function(context, source, rectangles) {
    if (!canvasIsUntransformedSourceOver(context) || context.drawImage !== batchDrawImageMethod ||
        !(source instanceof CanvasElement) || typeof NativeHost.canvas.drawImageBatch !== 'function' ||
        !context.canvas.width || !context.canvas.height || !Number.isFinite(context.globalAlpha)) return false;
    if (rectangles.length % 8 || rectangles.length > 8 * 4096) return false;
    var rows = new Float32Array(rectangles.length / 8 * 9);
    for (var i = 0, out = 0; i < rectangles.length; i += 8, out += 9) {
      for (var j = 0; j < 8; j++) {
        var value = rectangles[i + j];
        if (!Number.isFinite(value) || !Number.isFinite(Math.fround(value))) return false;
        rows[out + j] = value;
      }
      if (rows[out] < 0 || rows[out+1] < 0 || rows[out+2] <= 0 || rows[out+3] <= 0 ||
          rows[out+6] <= 0 || rows[out+7] <= 0 ||
          rows[out] + rows[out+2] > source.width || rows[out+1] + rows[out+3] > source.height) return false;
      rows[out+8] = canvasImageSmoothing(context, rows[out+2], rows[out+3], rows[out+6], rows[out+7]) ? 1 : 0;
    }
    if (source._pmjsPrimitiveContent) source._pmjsPrimitiveContent.materialize();
    var nativeSource = typeof source._pmjsNativeTextureSource === 'function'
      ? source._pmjsNativeTextureSource() : source._nativeCanvas;
    if (!nativeSource) nativeSource = source._ensureNativeCanvas();
    try {
      NativeHost.canvas.drawImageBatch(context.canvas._ensureNativeCanvas().handle,
        nativeSource.handle, rows, Math.max(0, Math.min(1, context.globalAlpha)));
    } finally { context.canvas._pmjsContentChanged(); }
    return true;
  },
  blur: function(canvas) {
    NativeHost.canvas.blur(canvas._ensureNativeCanvas().handle);
  },
  blurMv: function(context) {
    if (!canvasIsUntransformedSourceOver(context) || context.globalAlpha !== 1 ||
        typeof NativeHost.canvas.blurMv !== 'function' ||
        !mvBlurCanvasMethods.every(function(entry) {
          return context[entry.name] === entry.method;
        })) return false;
    return NativeHost.canvas.blurMv(context.canvas._ensureNativeCanvas().handle);
  },
  readPixel: function(canvas, context, x, y) {
    if (canvas && (!canvas.width || !canvas.height)) return [0, 0, 0, 0];
    if (canvas && canvas._nativeCanvas) {
      x = canvasImageDataInteger(x);
      y = canvasImageDataInteger(y);
      if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return [0, 0, 0, 0];
      var rgba = NativeHost.canvas.pixel(canvas._ensureNativeCanvas().handle, x, y);
      return [(rgba >>> 24) & 255, (rgba >>> 16) & 255,
        (rgba >>> 8) & 255, rgba & 255];
    }
    if (context && typeof context.getImageData === 'function') {
      return context.getImageData(x, y, 1, 1).data;
    }
    return null;
  },
  supportsNativeText: function(context, maxWidth, align, style) {
    return context instanceof CanvasContext2D && context.canvas instanceof CanvasElement &&
      canvasIsUntransformedSourceOver(context) && nativeTextCanvasMethods.every(function(entry) {
        return context[entry.name] === entry.method;
      }) &&
      (!style || [style.outlineColor, style.color].every(function(color) {
        return typeof color === 'string' && parseCanvasColor(color) !== null;
      })) &&
      (!(maxWidth || (align && align !== 'left')) ||
        (!usesLegacyText() && typeof NativeHost.canvas.drawOutlinedText === 'function'));
  },
  drawNativeText: function(context, text, x, baseline, style) {
    var font = contextFont(style.font);
    var canvas = context.canvas._ensureNativeCanvas();
    var options = nativeTextStyle(context, font);
    options.lineJoin = 'round'; // MV Bitmap._drawTextOutline sets this before stroking.
    var outlineWidth = +style.outlineWidth;
    if (!Number.isFinite(outlineWidth) || !(outlineWidth > 0)) outlineWidth = context.lineWidth;
    if (!usesLegacyText() && typeof NativeHost.canvas.drawOutlinedText === 'function') {
      var maxWidth = style.maxWidth || 0xffffffff;
      if (!(maxWidth > 0)) return;
      NativeHost.canvas.drawOutlinedText(canvas.handle, font.paths, text, x, baseline,
        font.size, colorWithGlobalAlpha(style.outlineColor, 1), outlineWidth,
        colorWithGlobalAlpha(style.color, context.globalAlpha), maxWidth, style.align || 'left', options);
      return;
    }
    NativeHost.canvas.drawText(canvas.handle, font.paths, text,
      x, baseline, font.size, colorWithGlobalAlpha(style.outlineColor, 1),
      outlineWidth, options);
    NativeHost.canvas.drawText(canvas.handle, font.paths, text,
      x, baseline, font.size,
      colorWithGlobalAlpha(style.color, context.globalAlpha), 0, options);
  },
  measureTextWidth: function(text, descriptor) {
    var font = contextFont(descriptor);
    return NativeHost.canvas.measureText(font.paths, String(text), font.size, nativeTextStyle({}, font));
  }
});

['blur', 'blurMv', 'drawNativeText'].forEach(function(name) {
  var mutate = PMJS.web.canvas[name];
  PMJS.web.canvas[name] = function(target) {
    var result;
    try {
      result = mutate.apply(this, arguments);
      return result;
    } finally {
      var canvas = name === 'blur' ? target : target && target.canvas;
      if (result !== false && canvas && canvas._pmjsContentChanged) canvas._pmjsContentChanged();
    }
  };
});

// A full opaque red-channel fill proves unit weight for the sprite mask shader.
// Keep proof state private; consumers receive only a validated rectangle.
(function() {
  var maskProofs = new WeakMap();
  var maskFillMethods = ['fillRect', 'save', 'restore'].map(function(name) {
    return { name: name, method: CanvasContext2D.prototype[name] };
  });
  PMJS.web.canvas.trackMaskFill = function(context, x, y, width, height, color, draw) {
    var canvas = context && context.canvas;
    var eligible = context instanceof CanvasContext2D && canvas instanceof CanvasElement &&
      maskFillMethods.every(function(entry) { return context[entry.name] === entry.method; }) &&
      Number.isFinite(canvas.__pmjsContentRevision) &&
      Number(x) === 0 && Number(y) === 0 &&
      Number(width) === canvas.width && Number(height) === canvas.height &&
      Number(context.globalAlpha) === 1 &&
      canvasIsUntransformedSourceOver(context);
    if (eligible) {
      var rgba = colorToRgba(color);
      eligible = ((rgba >>> 24) & 255) === 255 && (rgba & 255) === 255;
    }
    var result = draw();
    if (eligible) {
      maskProofs.set(canvas, { width: Number(width), height: Number(height),
        revision: canvas.__pmjsContentRevision });
    }
    return result;
  };
  PMJS.web.canvas.unitMaskRect = function(canvas) {
    var proof = canvas && maskProofs.get(canvas);
    if (!proof) return null;
    if (proof.revision !== canvas.__pmjsContentRevision ||
        proof.width !== canvas.width || proof.height !== canvas.height) {
      maskProofs.delete(canvas);
      return null;
    }
    return { x: 0, y: 0, width: proof.width, height: proof.height };
  };
})();
// END js/pmjs-web/canvas.js

// BEGIN js/pmjs-web/dialogs.js
(function installBrowserDialogs() {
  if (typeof NativeHost === 'undefined' || !NativeHost.dialog ||
      typeof NativeHost.runtime === 'undefined' ||
      typeof NativeHost.runtime.env !== 'function') {
    return;
  }

  var mode = 'interactive';
  try {
    var configured = NativeHost.runtime.env('PMJS_DIALOG_MODE');
    if (configured === 'strict' || configured === 'headless') mode = configured;
  } catch (_) {}

  var headlessAnswers = { confirm: false, prompt: null };
  if (mode === 'headless') {
    try {
      var parsed = JSON.parse(NativeHost.runtime.env('PMJS_DIALOG_HEADLESS') || '{}');
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.confirm !== 'undefined') {
          headlessAnswers.confirm = !!parsed.confirm;
        }
        if (typeof parsed.prompt !== 'undefined') headlessAnswers.prompt = parsed.prompt;
      }
    } catch (_) {}
  }

  function noteDialogHit(capability, message) {
    PMJS.compat.observed(capability, String(message).slice(0, 160));
  }

  try {
    var candidates = [];
    if (PMJS.config.fonts && PMJS.config.fonts.GameFont) {
      candidates.push(String(PMJS.config.fonts.GameFont));
    }
    if (globalThis.PMJS && PMJS.fonts && typeof PMJS.fonts.resolveDescriptor === 'function') {
      var resolvedGameFont = PMJS.fonts.resolveDescriptor('16px GameFont');
      if (resolvedGameFont && resolvedGameFont.faces && resolvedGameFont.faces[0] &&
          resolvedGameFont.faces[0].path) {
        candidates.push(resolvedGameFont.faces[0].path);
      }
    }
    candidates.push('fonts/mplus-1m-regular.ttf', 'fonts/mplus-1mn-regular.ttf',
      'fonts/gamefont.ttf');
    for (var i = 0; i < candidates.length; i++) {
      if (NativeHost.fs && NativeHost.fs.exists(candidates[i]) &&
          !NativeHost.fs.isDirectory(candidates[i])) {
        NativeHost.dialog.setFont(candidates[i]);
        break;
      }
    }
  } catch (_) {}

  function strictDialog(capability) {
    return function(message) {
      noteDialogHit(capability, message);
      throw new Error('unsupported native capability: ' + capability);
    };
  }

  function dialogMessage(value) {
    return value === undefined ? '' : String(value);
  }

  if (mode === 'strict') {
    globalThis.alert = strictDialog('browser.dialog.alert');
    globalThis.confirm = strictDialog('browser.dialog.confirm');
    globalThis.prompt = strictDialog('browser.dialog.prompt');
    return;
  }

  if (mode === 'headless') {
    globalThis.alert = function(message) {
      noteDialogHit('browser.dialog.alert', message);
    };
    globalThis.confirm = function(message) {
      noteDialogHit('browser.dialog.confirm', message);
      return headlessAnswers.confirm;
    };
    globalThis.prompt = function(message, defaultValue) {
      noteDialogHit('browser.dialog.prompt', message);
      return (typeof headlessAnswers.prompt === 'undefined' ||
        headlessAnswers.prompt === null) ? null :
        String(headlessAnswers.prompt);
    };
    return;
  }

  globalThis.alert = function(message) {
    noteDialogHit('browser.dialog.alert', message);
    NativeHost.dialog.alert(dialogMessage(message));
  };
  globalThis.confirm = function(message) {
    noteDialogHit('browser.dialog.confirm', message);
    return !!NativeHost.dialog.confirm(dialogMessage(message));
  };
})();
// END js/pmjs-web/dialogs.js

// BEGIN js/pmjs-web/object-urls.js
'use strict';

(function() {
  var objectUrls = new Map();
  var nextObjectUrl = 1;
  var nativeUrl = globalThis.URL;

  function createObjectURL(blob) {
    if (typeof Blob !== 'undefined' && !(blob instanceof Blob)) {
      throw new TypeError('URL.createObjectURL requires a Blob');
    }
    var url = 'blob:pmjs/' + nextObjectUrl++;
    objectUrls.set(url, blob);
    return url;
  }

  function revokeObjectURL(url) {
    objectUrls.delete(String(url));
  }

  function resolveObjectURL(url) {
    return objectUrls.get(String(url)) || null;
  }

  function isObjectURL(url) {
    return String(url).indexOf('blob:pmjs/') === 0;
  }

  if (typeof nativeUrl === 'function') {
    nativeUrl.createObjectURL = createObjectURL;
    nativeUrl.revokeObjectURL = revokeObjectURL;
  } else {
    globalThis.URL = {
      createObjectURL: createObjectURL,
      revokeObjectURL: revokeObjectURL
    };
  }
  globalThis.pmjsIsObjectURL = isObjectURL;
  globalThis.pmjsResolveObjectURL = resolveObjectURL;
})();
// END js/pmjs-web/object-urls.js

// BEGIN js/pmjs-web/images.js
'use strict';

(function() {
  var retentionRules = [];
  var completionListeners = [];

  globalThis.PMJS = globalThis.PMJS || {};
  PMJS.images = {
    addRetentionRule: function(rule) {
      retentionRules.push(rule);
    },
    shouldRetainPixels: function(path) {
      return retentionRules.some(function(rule) { return rule(path); });
    },
    onLoadComplete: function(callback) {
      completionListeners.push(callback);
    },
    loadCompleted: function(image) {
      completionListeners.slice().forEach(function(callback) { callback(image); });
    }
  };
})();
// END js/pmjs-web/images.js

// BEGIN js/pmjs-web/elements.js
function ImageData(data, width, height) {
  if (arguments.length < 2) throw new TypeError('ImageData requires two arguments');
  var suppliedPixels = data instanceof Uint8ClampedArray;
  if (!suppliedPixels) {
    height = +width >>> 0;
    width = +data >>> 0;
    if (!width || !height) throw canvasIndexSizeError('ImageData dimensions must be nonzero');
    data = new Uint8ClampedArray(width * height * 4);
  } else {
    width = +width >>> 0;
    if (!width || !data.length || data.length % (width * 4)) {
      throw canvasIndexSizeError('ImageData data does not form complete rows');
    }
    var inferredHeight = data.length / (width * 4);
    height = height === undefined ? inferredHeight : +height >>> 0;
    if (!height || height !== inferredHeight) throw canvasIndexSizeError('ImageData height does not match data');
  }
  if (!(data instanceof Uint8ClampedArray) || width <= 0 || height <= 0 ||
      data.length !== width * height * 4) {
    throw new TypeError('invalid ImageData constructor arguments');
  }
  this.data = data;
  this.width = width;
  this.height = height;
}
globalThis.ImageData = ImageData;

function base64Bytes(bytes) {
  var alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  var encoded = '';
  for (var index = 0; index < bytes.length; index += 3) {
    var first = bytes[index];
    var second = index + 1 < bytes.length ? bytes[index + 1] : 0;
    var third = index + 2 < bytes.length ? bytes[index + 2] : 0;
    encoded += alphabet[first >> 2];
    encoded += alphabet[(first & 3) << 4 | second >> 4];
    encoded += index + 1 < bytes.length ?
      alphabet[(second & 15) << 2 | third >> 6] : '=';
    encoded += index + 2 < bytes.length ? alphabet[third & 63] : '=';
  }
  return encoded;
}

function CSSStyleDeclaration() {}
function cssPropertyName(name) {
  return String(name).replace(/-([a-z])/g, function(_, letter) { return letter.toUpperCase(); });
}
CSSStyleDeclaration.prototype.setProperty = function(name, value) {
  this[cssPropertyName(name)] = String(value);
};
CSSStyleDeclaration.prototype.getPropertyValue = function(name) {
  var value = this[cssPropertyName(name)];
  return value === undefined ? '' : String(value);
};
CSSStyleDeclaration.prototype.removeProperty = function(name) {
  var previous = this.getPropertyValue(name);
  delete this[cssPropertyName(name)];
  return previous;
};
Object.defineProperty(CSSStyleDeclaration.prototype, 'cssText', {
  get: function() {
    return Object.keys(this).map(function(name) {
      return name.replace(/[A-Z]/g, function(letter) { return '-' + letter.toLowerCase(); }) + ': ' + this[name] + ';';
    }, this).join(' ');
  },
  set: function(text) {
    Object.keys(this).forEach(function(name) { delete this[name]; }, this);
    String(text).split(';').forEach(function(declaration) {
      var colon = declaration.indexOf(':');
      if (colon > 0) this.setProperty(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
    }, this);
  }
});
['transform', 'transformOrigin', 'perspective', 'perspectiveOrigin', 'opacity', 'visibility',
  'display', 'position', 'left', 'top', 'right', 'bottom', 'width', 'height', 'maxWidth', 'maxHeight',
  'color', 'backgroundColor', 'fontSize', 'fontFamily', 'fontWeight', 'fontStyle', 'lineHeight',
  'padding', 'margin', 'border', 'zIndex', 'overflow', 'filter', 'imageRendering', 'src'].forEach(function(name) {
  Object.defineProperty(CSSStyleDeclaration.prototype, name, { value: '', writable: true, configurable: true });
});
globalThis.CSSStyleDeclaration = CSSStyleDeclaration;

function Node() { EventTarget.call(this); this.children = []; this.parentNode = null; }
Node.prototype = Object.create(EventTarget.prototype);
Node.prototype.constructor = Node;
function Element() { Node.call(this); }
Element.prototype = Object.create(Node.prototype);
Element.prototype.constructor = Element;
function HTMLElement(tagName) {
  Element.call(this);
  this.tagName = String(tagName).toUpperCase();
  this.nodeType = 1;
  this.style = new CSSStyleDeclaration();
}
HTMLElement.prototype = Object.create(Element.prototype);
HTMLElement.prototype.constructor = HTMLElement;
globalThis.Node = Node;
globalThis.Element = Element;
globalThis.HTMLElement = HTMLElement;

function GenericElement(tagName) { HTMLElement.call(this, tagName); }
GenericElement.prototype = Object.create(HTMLElement.prototype);
GenericElement.prototype.constructor = GenericElement;

function CanvasElement() {
  GenericElement.call(this, 'canvas');
  this._width = 300;
  this._height = 150;
  this.__pmjsContentRevision = 0;
  this.screencanvas = false;
  this._context2d = null;
  this._nativeCanvas = null;
}

CanvasElement.prototype = Object.create(GenericElement.prototype);
CanvasElement.prototype.constructor = CanvasElement;
CanvasElement.prototype._pmjsContentChanged = function() {
  this.__pmjsContentRevision++;
};


CanvasElement.prototype._releaseNativeCanvas = function() {
  if (this._pmjsPrimitiveContent) this._pmjsPrimitiveContent.reset();
  releaseNativeResource(this._nativeCanvas, 'canvas');
  this._nativeCanvas = null;
  this._pmjsContentChanged();
};
CanvasElement.prototype._ensureNativeCanvas = function() {
  if (this._pmjsPrimitiveContent) this._pmjsPrimitiveContent.materialize();
  if (!this._nativeCanvas) {
    var width = Math.max(1, this.width);
    var height = Math.max(1, this.height);
    this._nativeCanvas = trackNativeResource(
      NativeHost.canvas.create(width, height, !!(this._context2d && this._context2d._alpha === false)),
      'canvas');
  }
  return this._nativeCanvas;
};
Object.defineProperty(CanvasElement.prototype, 'width', {
  get: function() { return this._width; },
  set: function(value) {
    this._width = Math.max(0, Number(value) | 0);
    this._releaseNativeCanvas();
    if (this._context2d) resetCanvasContextState(this._context2d);
  }
});
Object.defineProperty(CanvasElement.prototype, 'height', {
  get: function() { return this._height; },
  set: function(value) {
    this._height = Math.max(0, Number(value) | 0);
    this._releaseNativeCanvas();
    if (this._context2d) resetCanvasContextState(this._context2d);
  }
});
CanvasElement.prototype.getContext = function(type, options) {
  if (type === '2d') {
    if (!this._context2d) {
      this._context2d = new CanvasContext2D(this);
      this._context2d._alpha = !options || options.alpha === undefined || !!options.alpha;
    }
    return this._context2d;
  }
  return null;
};
CanvasElement.prototype.toDataURL = function(type, quality) {
  if (!this.width || !this.height) return 'data:,';
  type = type === undefined ? 'image/png' : String(type).toLowerCase();
  var handle = this._ensureNativeCanvas().handle;
  var suppliedQuality = typeof quality === 'number' && quality >= 0 && quality <= 1;
  var bytes;
  if (type === 'image/jpeg') bytes = NativeHost.canvas.encodeJpeg(handle, suppliedQuality ? quality : 0.92);
  else if (type === 'image/webp') bytes = NativeHost.canvas.encodeWebP(handle, suppliedQuality ? quality : 0.8);
  else { type = 'image/png'; bytes = NativeHost.canvas.encodePng(handle); }
  return 'data:' + type + ';base64,' + base64Bytes(bytes);
};
CanvasElement.prototype.getBoundingClientRect = function() {
  if (this._pmjsNativePresentation && NativeHost.render && NativeHost.render.presentation) {
    var geometry = NativeHost.render.presentation();
    var size = NativeHost.runtime.windowSize();
    var ratioX = geometry.drawableWidth / size.width, ratioY = geometry.drawableHeight / size.height;
    return { left: geometry.viewportX / ratioX, top: geometry.viewportY / ratioY,
      width: geometry.viewportWidth / ratioX, height: geometry.viewportHeight / ratioY };
  }
  return this._pmjsPresentationRect || { left: 0, top: 0, width: this.width, height: this.height };
};

Object.defineProperties(CanvasElement.prototype, {
  offsetLeft: { get: function() { return this.getBoundingClientRect().left; } },
  offsetTop: { get: function() { return this.getBoundingClientRect().top; } }
});

GenericElement.prototype.appendChild = function(child) {
  for (var ancestor = this; ancestor; ancestor = ancestor.parentNode) {
    if (ancestor === child) throw new Error('Cannot append an ancestor');
  }
  if (child.parentNode) child.parentNode.removeChild(child);
  child.parentNode = this;
  this.children.push(child);
  if (this instanceof ScriptElement) this._prepare();
  prepareConnectedScripts(child);
  return child;
};
function removeElementChild(parent, child) {
  if (parent.children.indexOf(child) < 0) throw new Error('The node is not a child of this element');
  if (typeof documentTarget !== 'undefined' && child.contains(documentTarget.activeElement)) {
    documentTarget.activeElement.blur();
  }
  var index = parent.children.indexOf(child);
  if (index >= 0) {
    parent.children.splice(index, 1);
    child.parentNode = null;
  }
  return child;
}
GenericElement.prototype.removeChild = function(child) { return removeElementChild(this, child); };
GenericElement.prototype.setAttribute = function(name, value) { this[name] = String(value); };
GenericElement.prototype.getAttribute = function(name) { return this[name] || null; };
GenericElement.prototype.removeAttribute = function(name) {
  name = String(name);
  if (Object.prototype.hasOwnProperty.call(this, name)) {
    delete this[name];
    return;
  }
  var descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(this), name);
  if (descriptor && descriptor.set) this[name] = '';
};
GenericElement.prototype.remove = function() {
  if (this.parentNode) this.parentNode.removeChild(this);
};
GenericElement.prototype.contains = function(node) {
  for (; node; node = node.parentNode) if (node === this) return true;
  return false;
};
Node.prototype.contains = GenericElement.prototype.contains;
Node.prototype.removeChild = GenericElement.prototype.removeChild;
Node.prototype.remove = GenericElement.prototype.remove;
Object.defineProperty(GenericElement.prototype, 'isConnected', {
  get: function() { return typeof documentTarget !== 'undefined' && documentTarget.documentElement.contains(this); }
});
GenericElement.prototype.getElementsByTagName = function(tagName) {
  var name = String(tagName).toUpperCase(), results = [];
  function visit(node) {
    (node.children || []).forEach(function(child) {
      if (child.nodeType === 1 && (name === '*' || child.tagName === name)) results.push(child);
      visit(child);
    });
  }
  visit(this);
  results.item = function(index) { return this[index] || null; };
  return results;
};
GenericElement.prototype.getBoundingClientRect = function() {
  var left = parseFloat(this.style.left) || 0, top = parseFloat(this.style.top) || 0;
  var width = parseFloat(this.style.width) || 0, height = parseFloat(this.style.height) || 0;
  return { x: left, y: top, left: left, top: top, width: width, height: height,
    right: left + width, bottom: top + height };
};

function escapeElementText(text) {
  return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function TextNode(text) {
  Node.call(this);
  this.nodeType = 3;
  this.textContent = String(text);
}
TextNode.prototype = Object.create(Node.prototype);
TextNode.prototype.constructor = TextNode;
Object.defineProperty(TextNode.prototype, 'outerHTML', {
  get: function() { return escapeElementText(this.textContent); }
});
globalThis.Text = TextNode;
Object.defineProperties(GenericElement.prototype, {
  textContent: {
    configurable: true,
    get: function() {
      var text = this._innerHTML === undefined ? this._textContent || '' :
        this._innerHTML.replace(/<[^>]*>/g, '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, function(_, entity) {
          if (entity[0] === '#') return String.fromCodePoint(parseInt(entity.slice(entity[1].toLowerCase() === 'x' ? 2 : 1), entity[1].toLowerCase() === 'x' ? 16 : 10));
          return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[entity.toLowerCase()];
        });
      return text + this.children.map(function(child) { return child.textContent || ''; }).join('');
    },
    set: function(value) {
      while (this.children.length) removeElementChild(this, this.children[0]);
      this._innerHTML = undefined;
      this._textContent = value === null ? '' : String(value);
    }
  },
  innerHTML: {
    configurable: true,
    get: function() {
      return (this._innerHTML === undefined ? escapeElementText(this._textContent || '') : this._innerHTML) +
        this.children.map(function(child) { return child.outerHTML || ''; }).join('');
    },
    set: function(value) {
      this.textContent = '';
      this._innerHTML = value === null ? '' : String(value);
    }
  },
  outerHTML: {
    get: function() {
      if (this.tagName === '#TEXT') return escapeElementText(this.textContent);
      var tag = this.tagName.toLowerCase();
      return '<' + tag + (this.id ? ' id="' + escapeElementText(this.id).replace(/"/g, '&quot;') + '"' : '') +
        '>' + this.innerHTML + '</' + tag + '>';
    }
  }
});

function prepareConnectedScripts(node) {
  if (node instanceof ScriptElement) node._prepare();
  (node.children || []).slice().forEach(prepareConnectedScripts);
}

function ScriptElement() {
  GenericElement.call(this, 'script');
  this.src = '';
  this.type = '';
  this._started = false;
}
ScriptElement.prototype = Object.create(GenericElement.prototype);
ScriptElement.prototype.constructor = ScriptElement;
ScriptElement.prototype._prepare = function() {
  if (this._started || this.src) return;
  var root = this;
  while (root.parentNode) root = root.parentNode;
  if (root !== documentTarget) return;
  var type = String(this.type || '').trim().toLowerCase();
  if (type && type !== 'text/javascript' && type !== 'application/javascript') return;
  if (!this.textContent) return;
  this._started = true;
  var script = this;
  try { pmjsExecuteScriptElement(script); }
  catch (error) { pmjsReportEventError(error); }
};
Object.defineProperties(ScriptElement.prototype, {
  textContent: {
    configurable: true,
    get: function() {
      return this.children.map(function(child) { return child.textContent || ''; }).join('');
    },
    set: function(value) {
      this.children.forEach(function(child) { child.parentNode = null; });
      var text = new TextNode(value === null ? '' : String(value));
      text.parentNode = this;
      this.children = [text];
      this._prepare();
    }
  },
  text: {
    configurable: true,
    get: function() { return this.textContent; },
    set: function(value) { this.textContent = value; }
  }
});

function AudioElement() {
  GenericElement.call(this, 'audio');
}

AudioElement.prototype = Object.create(GenericElement.prototype);
AudioElement.prototype.constructor = AudioElement;
AudioElement.prototype.canPlayType = function(type) {
  return /^audio\//.test(String(type)) ? 'maybe' : '';
};

function InputElement() {
  GenericElement.call(this, 'input');
  this.type = 'text';
  this.maxLength = -1;
  this._value = '';
  this.selectionStart = this.selectionEnd = 0;
}
InputElement.prototype = Object.create(GenericElement.prototype);
InputElement.prototype.constructor = InputElement;
Object.defineProperty(InputElement.prototype, 'value', {
  get: function() { return this._value; },
  set: function(value) {
    this._value = String(value);
    this.selectionStart = this.selectionEnd = this._value.length;
  }
});
InputElement.prototype.setAttribute = function(name, value) {
  if (String(name).toLowerCase() === 'maxlength') this.maxLength = Number(value);
  else GenericElement.prototype.setAttribute.call(this, name, value);
};
InputElement.prototype.setSelectionRange = function(start, end) {
  this.selectionEnd = Math.max(0, Math.min(this.value.length, Number(end) || 0));
  this.selectionStart = Math.max(0, Math.min(this.selectionEnd, Number(start) || 0));
};
InputElement.prototype._insertText = function(text) {
  if (this.disabled || this.readOnly || this.type !== 'text') return;
  var start = this.selectionStart, end = this.selectionEnd;
  text = String(text);
  if (this.maxLength >= 0) text = text.slice(0, Math.max(0, this.maxLength - this.value.length + end - start));
  if (!text && start === end) return;
  this._value = this.value.slice(0, start) + text + this.value.slice(end);
  this.selectionStart = this.selectionEnd = start + text.length;
  this.dispatchEvent({ type: 'input', target: this });
};
InputElement.prototype._editKey = function(event) {
  var start = this.selectionStart, end = this.selectionEnd;
  if (event.keyCode === 8 || event.keyCode === 46) {
    if (start === end) {
      if (event.keyCode === 8) start = Math.max(0, start - 1);
      else end = Math.min(this.value.length, end + 1);
      // Keep UTF-16 surrogate pairs intact when deleting a character.
      if (start > 0 && /[\uDC00-\uDFFF]/.test(this.value[start])) start--;
      if (end < this.value.length && /[\uDC00-\uDFFF]/.test(this.value[end])) end++;
    }
    this.setSelectionRange(start, end); this._insertText('');
  } else if (event.keyCode === 36) this.setSelectionRange(0, 0);
  else if (event.keyCode === 35) this.setSelectionRange(this.value.length, this.value.length);
  else if (event.keyCode === 37) this.setSelectionRange(Math.max(0, start - 1), Math.max(0, start - 1));
  else if (event.keyCode === 39) this.setSelectionRange(Math.min(this.value.length, end + 1), Math.min(this.value.length, end + 1));
  else if ((event.ctrlKey || event.metaKey) && event.keyCode === 65) this.setSelectionRange(0, this.value.length);
};
globalThis.HTMLInputElement = InputElement;
// END js/pmjs-web/elements.js

// BEGIN js/pmjs-web/video-element.js
var VideoElement = (function() {
var nativeVideos = [];
var nativeVideoFinalizer = typeof FinalizationRegistry === 'function'
  ? new FinalizationRegistry(function(handles) {
      try { NativeHost.media.releaseVideo(handles.video); } catch (_) {}
      try { if (handles.audio) NativeHost.media.releaseAudio(handles.audio); } catch (_) {}
    }) : null;
function videoTelemetry(event, details) {
  try {
    if (typeof NativeHost === 'undefined' || !NativeHost.runtime ||
        NativeHost.runtime.env('PMJS_VIDEO_TELEMETRY') !== '1') return;
    console.log('[pmjs-video-lifecycle] ' + JSON.stringify(
      Object.assign({ event: event, timeMs: performance.now() }, details || {})));
  } catch (_) {}
}
function VideoElement() {
  GenericElement.call(this, 'video');
  this._src = ''; this._media = null;
  this._nativeImage = null; this._nativeCanvas = null; this._presentationImage = null;
  this._currentTime = 0; this._startedAt = 0; this._startOffset = 0;
  this.duration = 0; this.videoWidth = 0; this.videoHeight = 0;
  this.width = 0; this.height = 0; this._volume = 1; this._playbackRate = 1;
  this.loop = false; this._muted = false; this.paused = true; this.ended = false;
  this.preload = 'auto'; this._loadGeneration = 0; this._playGeneration = 0;
  this._loading = false; this._playRequested = false;
  this._pendingPlayPromises = [];
  this.readyState = 0; this.HAVE_NOTHING = 0; this.HAVE_METADATA = 1;
  this.HAVE_CURRENT_DATA = 2; this.HAVE_FUTURE_DATA = 3; this.HAVE_ENOUGH_DATA = 4;
}
VideoElement.prototype = Object.create(GenericElement.prototype);
VideoElement.prototype.constructor = VideoElement;
['loadedmetadata', 'loadeddata', 'canplay', 'canplaythrough', 'error',
  'play', 'pause', 'ended'].forEach(function(type) {
  EventTarget.defineEventHandlerProperty(VideoElement.prototype, type);
});
Object.defineProperty(VideoElement.prototype, 'src', {
  get: function() { return this._src; },
  set: function(value) {
    this._src = String(value);
    var generation = ++this._loadGeneration;
    this._releaseMedia();
    this._loading = false;
    this._playRequested = false;
    if (!this._src) {
      return;
    }
    if (this.preload === 'none') return;
    this._queueLoad(generation);
  }
});
Object.defineProperty(VideoElement.prototype, 'currentTime', {
  get: function() {
    if (!this.paused && this._audio && NativeHost.media.audioIsPlaying(this._audio.handle)) {
      var time = NativeHost.media.audioPosition(this._audio.handle);
      // Hold an explicit seek while shorter audio clamps or rounds it.
      // Otherwise continue from audio when its stream ends before the movie.
      if (time >= this._startOffset) {
        this._startOffset = time;
        this._startedAt = performance.now();
      }
      return this._startOffset;
    }
    if (!this.paused) return this._startOffset +
      (performance.now() - this._startedAt) / 1000 * this._playbackRate;
    return this._currentTime;
  },
  set: function(value) {
    this._currentTime = Math.max(0, Number(value) || 0);
    this._startOffset = this._currentTime; this._startedAt = performance.now();
    if (!this.paused && this._audio) NativeHost.media.playAudio(
      this._audio.handle, false, this._currentTime);
  }
});
Object.defineProperty(VideoElement.prototype, 'playbackRate', {
  get: function() { return this._playbackRate; },
  set: function(value) {
    var time = this.currentTime;
    this._playbackRate = Math.max(0.05, Math.min(8, Number(value) || 1));
    this._currentTime = this._startOffset = time; this._startedAt = performance.now();
    if (this._audio) NativeHost.media.setAudioParameters(this._audio.handle,
      this._muted ? 0 : this._volume, this._playbackRate, 0);
  }
});
Object.defineProperty(VideoElement.prototype, 'muted', {
  get: function() { return this._muted; },
  set: function(value) {
    this._muted = !!value;
    if (this._audio) NativeHost.media.setAudioParameters(this._audio.handle,
      this._muted ? 0 : this._volume, this._playbackRate, 0);
  }
});
Object.defineProperty(VideoElement.prototype, 'volume', {
  get: function() { return this._volume; },
  set: function(value) {
    this._volume = Math.max(0, Math.min(1, Number(value) || 0));
    if (this._audio) NativeHost.media.setAudioParameters(
      this._audio.handle, this._muted ? 0 : this._volume, this._playbackRate, 0);
  }
});
VideoElement.prototype.canPlayType = function(type) {
  return /^video\//.test(String(type)) ? 'maybe' : '';
};
VideoElement.prototype._releaseMedia = function() {
  this._settlePlayPromises(videoAbortError('The media resource was replaced'));
  if (nativeVideoFinalizer) nativeVideoFinalizer.unregister(this);
  if (this._media) NativeHost.media.releaseVideo(this._media.handle);
  if (this._audio) NativeHost.media.releaseAudio(this._audio.handle);
  this._media = null; this._audio = null;
  this._nativeImage = null; this._nativeCanvas = null; this._presentationImage = null;
  this.readyState = this.HAVE_NOTHING;
  this.duration = 0; this.videoWidth = 0; this.videoHeight = 0;
  this._currentTime = 0; this._startOffset = 0; this._decodedTime = undefined;
  this.paused = true; this.ended = false;
  var index = nativeVideos.indexOf(this);
  if (index >= 0) nativeVideos.splice(index, 1);
};
VideoElement.prototype._pmjsNativeTextureSource = function() {
  if (this._media && typeof NativeHost.media.videoCanvasImage === 'function') {
    var handle = NativeHost.media.videoCanvasImage(this._media.handle);
    if (!handle) return null;
    if (!this._nativeImage || this._nativeImage.handle !== handle) {
      this._nativeImage = { handle: handle, width: this.videoWidth, height: this.videoHeight };
    }
  }
  return this._nativeImage || this._nativeCanvas;
};
VideoElement.prototype._pmjsNativePresentationSource = function() {
  return this._presentationImage || this._nativeImage || this._nativeCanvas;
};
function videoAbortError(message) {
  var error = new Error(message);
  error.name = 'AbortError';
  return error;
}
VideoElement.prototype._settlePlayPromises = function(error) {
  var pending = this._pendingPlayPromises.splice(0);
  pending.forEach(function(entry) {
    if (error) entry.reject(error);
    else entry.resolve();
  });
};
VideoElement.prototype._failLoad = function(generation, error) {
  if (generation !== this._loadGeneration) return;
  this._loading = false;
  this._playRequested = false;
  this._settlePlayPromises(error || new Error('Video load failed'));
  videoTelemetry('load-failed', {
    generation: generation,
    queueMs: this._loadRequestedAt === undefined ? null :
      performance.now() - this._loadRequestedAt,
    error: error && error.message || String(error || 'Video load failed')
  });
  var event = { type: 'error', target: this, error: error };
  this.dispatchEvent(event);
};
VideoElement.prototype._loadNow = function(generation) {
  var video = this;
  var source = this._src;
  if (!source && this.children.length) source = this.children[0].src || '';
  if (!source) return;
  var loadPromise;
  try {
    var encoded = source.split('?')[0].replace(/%(?![0-9a-f]{2})/gi, '%25');
    var path = decodeURIComponent(encoded).replace(/^file:\/\/\/game\//, '').replace(/^\.\//, '');
    this._loading = true;
    this._nativeLoadStartedAt = performance.now();
    videoTelemetry('native-load-start', {
      generation: generation,
      queueMs: this._loadRequestedAt === undefined ? null :
        this._nativeLoadStartedAt - this._loadRequestedAt
    });
    loadPromise = NativeHost.media.loadVideoAsync(path,
      PMJS.config && PMJS.config.videoColorProfile || 'chromium65');
  } catch (error) {
    this._failLoad(generation, error);
    return;
  }
  loadPromise.then(function(media) {
    function discard() {
      try { NativeHost.media.releaseVideo(media.handle); }
      finally { if (media.audio) NativeHost.media.releaseAudio(media.audio); }
    }
    PMJS.tasks.enqueue(function() {
      if (generation !== video._loadGeneration) {
        discard();
        return;
      }
      video._loading = false;
      video._media = { handle: media.handle };
      video._audio = media.audio ? { handle: media.audio } : null;
      var nativeTexture = { handle: media.image, width: media.width, height: media.height };
      video._nativeImage = nativeTexture;
      video._presentationImage = nativeTexture;
      video.videoWidth = media.width; video.videoHeight = media.height;
      if (!video.width) video.width = video.videoWidth;
      if (!video.height) video.height = video.videoHeight;
      video.duration = media.duration; video.readyState = video.HAVE_ENOUGH_DATA;
      video.ended = false;
      if (nativeVideoFinalizer) nativeVideoFinalizer.register(video, {
        video: media.handle, audio: media.audio || 0
      }, video);
      videoTelemetry('first-frame-ready', {
        generation: generation,
        queueMs: video._loadRequestedAt === undefined ? null :
          performance.now() - video._loadRequestedAt,
        nativeMs: video._nativeLoadStartedAt === undefined ? null :
          performance.now() - video._nativeLoadStartedAt,
        width: media.width,
        height: media.height
      });
      video.dispatchEvent({ type: 'loadedmetadata', target: video });
      if (generation !== video._loadGeneration) return;
      video.dispatchEvent({ type: 'loadeddata', target: video });
      if (generation !== video._loadGeneration) return;
      var graphics = typeof Graphics !== 'undefined' ? Graphics : null;
      videoTelemetry('loadeddata-dispatched', {
        generation: generation,
        videoLoading: !!(graphics && graphics._videoLoading),
        canvasOpacity: graphics && graphics._canvas && graphics._canvas.style
          ? graphics._canvas.style.opacity : null,
        videoOpacity: video.style ? video.style.opacity : null
      });
      video.dispatchEvent({ type: 'canplay', target: video });
      if (generation !== video._loadGeneration) return;
      video.dispatchEvent({ type: 'canplaythrough', target: video });
      if (generation !== video._loadGeneration) return;
      if (video._playRequested) video._startPlayback();
    }, { errorMode: 'event', discard: discard });
  }, function(error) {
    PMJS.tasks.enqueue(function() { video._failLoad(generation, error); }, { errorMode: 'event' });
  });
};
VideoElement.prototype.load = function() {
  var generation = ++this._loadGeneration;
  this._releaseMedia();
  this._loading = false;
  this._playRequested = false;
  if (!this._src && !this.children.length) return;
  this._queueLoad(generation);
};
VideoElement.prototype._queueLoad = function(generation) {
  var video = this;
  this._loading = true;
  this._loadRequestedAt = performance.now();
  this._nativeLoadStartedAt = undefined;
  videoTelemetry('load-queued', { generation: generation });
  PMJS.tasks.enqueue(function() {
    if (generation === video._loadGeneration && video._loading) {
      video._loadNow(generation);
    }
  }, { errorMode: 'event' });
};
VideoElement.prototype.play = function() {
  ++this._playGeneration;
  if (!this._media && !this._loading) this.load();
  var video = this;
  var promise = new Promise(function(resolve, reject) {
    video._pendingPlayPromises.push({ resolve: resolve, reject: reject });
  });
  if (!this._media && !this._loading) {
    this._playRequested = false;
    this._settlePlayPromises(new Error('No video source is available'));
  } else {
    this._playRequested = true;
    this._startPlayback();
  }
  return promise;
};
VideoElement.prototype._startPlayback = function() {
  if (!this._media || !this._playRequested) return;
  this._playRequested = false;
  if (!this.paused) {
    this._settlePlayPromises();
    return;
  }
  if (this.ended) this._currentTime = 0;
  this.paused = false; this.ended = false; this._startOffset = this._currentTime;
  this._startedAt = performance.now();
  // The video timeline owns looping; shorter audio must not wrap independently.
  if (this._audio) {
    NativeHost.media.setAudioParameters(this._audio.handle,
      this._muted ? 0 : this._volume, this._playbackRate, 0);
    NativeHost.media.playAudio(this._audio.handle, false, this._currentTime);
  }
  if (nativeVideos.indexOf(this) < 0) nativeVideos.push(this);
  this.dispatchEvent({ type: 'play', target: this });
  this._settlePlayPromises();
};
VideoElement.prototype.pause = function() {
  ++this._playGeneration;
  this._playRequested = false;
  this._settlePlayPromises(videoAbortError('Playback was interrupted by pause'));
  this._currentTime = this.currentTime; this.paused = true;
  if (this._audio) NativeHost.media.stopAudio(this._audio.handle);
  var index = nativeVideos.indexOf(this);
  if (index >= 0) nativeVideos.splice(index, 1);
  this.dispatchEvent({ type: 'pause', target: this });
};
VideoElement.prototype._update = function() {
  if (this.paused || !this._media) return false;
  var time = this.currentTime;
  if (this.duration > 0 && time >= this.duration) {
    if (this.loop) { this.currentTime = time % this.duration; time = this.currentTime; }
    else {
      this._currentTime = this.duration; this.paused = true; this.ended = true;
      if (this._audio) NativeHost.media.stopAudio(this._audio.handle);
      this.dispatchEvent({ type: 'ended', target: this });
      return !this.paused && !!this._media;
    }
  }
  var frameTime = time;
  if (frameTime !== this._decodedTime) {
    try {
      this._decodedTime = NativeHost.media.updateVideo(this._media.handle, frameTime);
      var nativeEnded = !(this.duration > 0) && NativeHost.media.videoEnded(this._media.handle, time);
    } catch (error) {
      this._currentTime = time;
      this.paused = true;
      this._playRequested = false;
      if (this._audio) NativeHost.media.stopAudio(this._audio.handle);
      this._settlePlayPromises(error);
      this.dispatchEvent({ type: 'error', target: this, error: error });
      return !this.paused && !!this._media;
    }
    if (nativeEnded) {
      if (this.loop) { this.currentTime = 0; this._decodedTime = undefined; }
      else {
        this._currentTime = time; this.paused = true; this.ended = true;
        if (this._audio) NativeHost.media.stopAudio(this._audio.handle);
        this.dispatchEvent({ type: 'ended', target: this });
        return !this.paused && !!this._media;
      }
    }
  }
  return true;
};

globalThis.PMJS = globalThis.PMJS || {};
PMJS.web = PMJS.web || {};
PMJS.web.video = {
  update: function() {
    for (var index = nativeVideos.length - 1; index >= 0; index--) {
      var video = nativeVideos[index];
      if (!video) continue;
      var playGeneration = video._playGeneration;
      var loadGeneration = video._loadGeneration;
      if (!video._update() && video._playGeneration === playGeneration &&
          video._loadGeneration === loadGeneration) {
        var currentIndex = nativeVideos.indexOf(video);
        if (currentIndex >= 0) nativeVideos.splice(currentIndex, 1);
      }
    }
    return nativeVideos.length;
  },
  diagnostics: function() {
    return nativeVideos.map(function(video) {
      var source = video._pmjsNativePresentationSource();
      return { media: video._media && video._media.handle,
        image: source && source.handle, readyState: video.readyState,
        paused: video.paused };
    });
  }
};

return VideoElement;
})();
// END js/pmjs-web/video-element.js

// BEGIN js/pmjs-web/image-element.js
var NativeImage = (function() {
function NativeImage() {
  GenericElement.call(this, 'img');
  this.width = 0;
  this.height = 0;
  this.naturalWidth = 0;
  this.naturalHeight = 0;
  this.complete = true;
  this._src = '';
  this._nativeImage = null;
  this._nativeCanvas = null;
  this._pmjsCanvasOwner = null;
  this._loadGeneration = 0;
  this._pmjsPreparedTileSet = PMJS.images.preparedTileSet || "";
  this._pmjsLoadFailed = false;
  this._pmjsLoadError = null;
  if (!Object.prototype.hasOwnProperty.call(PMJS.images, 'pendingLoads')) {
    Object.defineProperty(PMJS.images, 'pendingLoads', {
      get: function() { return pendingNativeImageLoads; }
    });
  }
}

var pendingNativeImageLoads = 0;

NativeImage.prototype = Object.create(GenericElement.prototype);
NativeImage.prototype.constructor = NativeImage;
Object.defineProperty(NativeImage.prototype, 'src', {
  get: function() { return this._src; },
  set: function(url) {
    if (this._pmjsCanvasOwner) {
      this._pmjsCanvasOwner._releaseNativeCanvas();
      this._pmjsCanvasOwner = null;
    } else if (this._nativeCanvas) {
      releaseNativeResource(this._nativeCanvas, 'canvas');
    }
    this._nativeCanvas = null;
    this._src = String(url);
    var source = this._src;
    var generation = ++this._loadGeneration;
    this._pmjsLoadFailed = false;
    this._pmjsLoadError = null;
    if (!this._src) {
      releaseNativeResource(this._nativeImage, 'image');
      this._nativeImage = null;
      this.width = this.height = this.naturalWidth = this.naturalHeight = 0;
      this.complete = true;
      return;
    }
    var objectUrl = typeof globalThis.pmjsIsObjectURL === 'function' &&
      globalThis.pmjsIsObjectURL(source);
    var image = this;
    var preparedTileSet = this._pmjsPreparedTileSet;
    image.complete = false;
    PMJS.tasks.enqueue(function() {
      if (generation !== image._loadGeneration) return;
      pendingNativeImageLoads++;
      function current() { return generation === image._loadGeneration; }
      var loading = Promise.resolve().then(function() {
        if (objectUrl) {
          var blob = typeof globalThis.pmjsResolveObjectURL === 'function'
            ? globalThis.pmjsResolveObjectURL(source) : null;
          if (!blob) throw new Error('object URL is unavailable');
          return blob.arrayBuffer().then(function(buffer) {
            if (!current() || PMJS.tasks.stopped) return null;
            return NativeHost.images.loadBytesAsync(buffer, PMJS.images.shouldRetainPixels(source));
          });
        }
        var path = decodeResourceUrlPath(source)
          .replace(/^file:\/\/\/game\//, '')
          .replace(/^\.\//, '');
        var prefix = 'generated-assets:/';
        var generated = path.indexOf(prefix) === 0;
        var loader = generated ? NativeHost.assets : NativeHost.images;
        return (generated ? loader.loadImageAsync : loader.loadAsync).call(loader,
          generated ? path.slice(prefix.length) : path,
          PMJS.images.shouldRetainPixels(path), preparedTileSet);
      });
      function deliver(result, error) {
        var loaded = result ? trackNativeResource(result, 'image') : null;
        function discardLoaded() {
          try { releaseNativeResource(loaded, 'image'); }
          finally { pendingNativeImageLoads--; }
        }
        PMJS.tasks.enqueue(function() {
          if (!current()) {
            discardLoaded();
            return;
          }
          try {
            releaseNativeResource(image._nativeImage, 'image');
            image._nativeImage = loaded;
            image.width = image.naturalWidth = loaded ? loaded.width : 0;
            image.height = image.naturalHeight = loaded ? loaded.height : 0;
            image.complete = true;
            image._pmjsLoadFailed = !loaded;
            image._pmjsLoadError = error || null;
            if (!loaded && !objectUrl && typeof NativeHost.images.fallbackImage === 'function') {
              image._nativeImage = trackNativeResource(NativeHost.images.fallbackImage(), 'image');
            }
            return pmjsDispatchHostEvent(image, { type: loaded ? 'load' : 'error', target: image }, current)
              .then(function(valid) {
                if (valid && loaded) PMJS.images.loadCompleted(image);
              }).finally(function() { pendingNativeImageLoads--; }).catch(pmjsReportEventError);
          } catch (failure) {
            pendingNativeImageLoads--;
            throw failure;
          }
        }, { errorMode: 'event', discard: discardLoaded });
      }
      loading.then(function(result) { deliver(result, null); }, function(error) { deliver(null, error); });
    }, { errorMode: 'event' });
  }
});

return NativeImage;
})();

function nativeImageFromResource(resource) {
  if (!resource) return null;
  var image = new NativeImage();
  image._nativeImage = trackNativeResource(resource, 'image');
  image._pmjsOwnedTextureSource = true;
  image.width = image.naturalWidth = Number(resource.width) || 0;
  image.height = image.naturalHeight = Number(resource.height) || 0;
  image.complete = true;
  return image;
}
// END js/pmjs-web/image-element.js

// BEGIN js/pmjs-web/document.js
var documentTarget = new Node();
documentTarget.nodeType = 9;
globalThis.document = documentTarget;
documentTarget.readyState = 'complete';
Object.defineProperty(documentTarget, 'title', {
  configurable: true,
  enumerable: true,
  get: function() {
    return (globalThis.__pmjsGameInfo && globalThis.__pmjsGameInfo.title) ||
      PMJS.config.title || 'PMJS';
  },
  set: function(value) {
    globalThis.__pmjsSetWindowTitle(value);
  }
});
documentTarget.hasFocus = function() { return nativeWindowState.focused; };
Object.defineProperty(documentTarget, 'hidden', {
  configurable: true,
  enumerable: true,
  get: function() { return !nativeWindowState.visible; }
});
Object.defineProperty(documentTarget, 'visibilityState', {
  configurable: true,
  enumerable: true,
  get: function() { return nativeWindowState.visible ? 'visible' : 'hidden'; }
});
documentTarget.documentElement = new GenericElement('html');
documentTarget.body = new GenericElement('body');
documentTarget.head = new GenericElement('head');
documentTarget.documentElement.parentNode = documentTarget;
documentTarget.children = [documentTarget.documentElement];
documentTarget.documentElement.appendChild(documentTarget.head);
documentTarget.documentElement.appendChild(documentTarget.body);
documentTarget.createElement = function(tagName) {
  var name = String(tagName).toLowerCase();
  if (name === 'canvas') return new CanvasElement();
  if (name === 'audio') return new AudioElement();
  if (name === 'video') return new VideoElement();
  if (name === 'script') return new ScriptElement();
  if (name === 'input') return new InputElement();
  var element = new GenericElement(tagName);
  if (name === 'style') element.sheet = new CSSStyleSheet(null);
  return element;
};
documentTarget.createTextNode = function(text) {
  return new TextNode(text);
};
documentTarget.getElementById = function(id) {
  id = String(id);
  if (!id) return null;
  function find(node) {
    if (node.id === id) return node;
    var children = node.children || [];
    for (var child of children) {
      var match = find(child);
      if (match) return match;
    }
    return null;
  }
  return find(this.body) || find(this.head);
};
documentTarget.getElementsByTagName = function(tagName) {
  var results = this.documentElement.getElementsByTagName(tagName);
  if (String(tagName).toLowerCase() === 'html' || tagName === '*') results.unshift(this.documentElement);
  return results;
};

function CSSFontFaceRule(text) {
  this.cssText = text;
  this.type = 5;
  this.style = new CSSStyleDeclaration();
  this.style.cssText = text.slice(text.indexOf('{') + 1, text.lastIndexOf('}'));
}
function CSSStyleSheet(href) {
  this.href = href;
  this.cssRules = [];
  this.cssRules.item = function(index) { return this[index] || null; };
}
CSSStyleSheet.prototype.insertRule = function(text, index) {
  index = index === undefined ? 0 : Number(index);
  if (index < 0 || index > this.cssRules.length) throw new RangeError('invalid CSS rule index');
  var rule = /@font-face/i.test(text) ? new CSSFontFaceRule(String(text)) : { cssText: String(text), type: 1 };
  rule.parentStyleSheet = this;
  this.cssRules.splice(index, 0, rule);
  if (globalThis.PMJS && PMJS.fonts) PMJS.fonts.registerFontFaceRule(String(text), this.href);
  return index;
};
CSSStyleSheet.prototype.deleteRule = function(index) {
  if (index < 0 || index >= this.cssRules.length) throw new RangeError('invalid CSS rule index');
  this.cssRules.splice(index, 1);
};
globalThis.CSSFontFaceRule = CSSFontFaceRule;
globalThis.CSSStyleSheet = CSSStyleSheet;
var registeredStyleSheets = [];
Object.defineProperty(documentTarget, 'styleSheets', { get: function() {
  var sheets = registeredStyleSheets.slice();
  this.documentElement.getElementsByTagName('style').forEach(function(element) {
    if (sheets.indexOf(element.sheet) < 0) sheets.push(element.sheet);
  });
  sheets.item = function(index) { return this[index] || null; };
  return sheets;
} });
PMJS.web.registerStylesheet = function(text, href) {
  var sheet = registeredStyleSheets.find(function(item) { return item.href === href; });
  if (!sheet) { sheet = new CSSStyleSheet(href); registeredStyleSheets.push(sheet); }
  sheet.cssRules.length = 0;
  var rules = String(text).match(/@font-face\s*\{[^}]+\}/gi) || [];
  rules.forEach(function(rule) { sheet.insertRule(rule, sheet.cssRules.length); });
};
globalThis.getComputedStyle = function(element) {
  if (!(element instanceof Element)) throw new TypeError('getComputedStyle requires an Element');
  var computed = new CSSStyleDeclaration();
  computed.display = 'block'; computed.position = 'static';
  computed.transform = 'none'; computed.transformOrigin = '0px 0px'; computed.opacity = '1';
  ['color', 'fontFamily', 'fontSize', 'fontWeight', 'fontStyle'].forEach(function(name) {
    for (var node = element; node && node.style; node = node.parentNode) {
      if (node.style[name]) { computed[name] = node.style[name]; break; }
    }
  });
  Object.assign(computed, element.style);
  if (computed.color) {
    var color = parseCanvasColor(computed.color);
    if (color !== null) {
      var rgba = colorToRgba(computed.color);
      var bytes = [rgba >>> 24, rgba >>> 16 & 255, rgba >>> 8 & 255, rgba & 255];
      computed.color = bytes[3] === 255 ? 'rgb(' + bytes.slice(0, 3).join(', ') + ')' :
        'rgba(' + bytes.slice(0, 3).join(', ') + ', ' + bytes[3] / 255 + ')';
    }
  }
  return computed;
};

globalThis.HTMLCanvasElement = CanvasElement;
globalThis.HTMLImageElement = NativeImage;
globalThis.HTMLVideoElement = VideoElement;
globalThis.Image = NativeImage;
globalThis.CanvasRenderingContext2D = CanvasContext2D;
globalThis.addEventListener = EventTarget.prototype.addEventListener.bind(documentTarget);
globalThis.removeEventListener = EventTarget.prototype.removeEventListener.bind(documentTarget);
globalThis.dispatchEvent = EventTarget.prototype.dispatchEvent.bind(documentTarget);
['gamepadconnected', 'gamepaddisconnected'].forEach(function(type) {
  Object.defineProperty(globalThis, 'on' + type, {
    configurable: true,
    get: function() { return documentTarget['on' + type]; },
    set: function(listener) { documentTarget['on' + type] = listener; }
  });
  EventTarget.defineEventHandlerProperty(documentTarget, type);
});

function setNativeFullscreen(enabled, element) {
  NativeHost.runtime.setFullscreen(enabled);
  documentTarget.fullscreenElement = enabled ? (element || documentTarget.body) : null;
  documentTarget.mozFullScreen = enabled;
  documentTarget.webkitIsFullScreen = enabled;
  documentTarget.webkitFullscreenElement = documentTarget.fullscreenElement;
  documentTarget.mozFullScreenElement = documentTarget.fullscreenElement;
  documentTarget.msFullscreenElement = documentTarget.fullscreenElement;
  documentTarget.dispatchEvent({ type: 'fullscreenchange', target: documentTarget });
}

GenericElement.prototype.requestFullscreen = function() {
  try {
    setNativeFullscreen(true, this);
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
};
GenericElement.prototype.requestFullScreen = function() { setNativeFullscreen(true, this); };
GenericElement.prototype.webkitRequestFullscreen = GenericElement.prototype.requestFullScreen;
GenericElement.prototype.webkitRequestFullScreen = GenericElement.prototype.requestFullScreen;
GenericElement.prototype.mozRequestFullScreen = GenericElement.prototype.requestFullScreen;
GenericElement.prototype.msRequestFullscreen = GenericElement.prototype.requestFullScreen;
documentTarget.fullscreenElement = null;
documentTarget.webkitFullscreenElement = null;
documentTarget.mozFullScreenElement = null;
documentTarget.msFullscreenElement = null;
documentTarget.mozFullScreen = false;
documentTarget.webkitIsFullScreen = false;
documentTarget.exitFullscreen = function() {
  try {
    setNativeFullscreen(false);
    return Promise.resolve();
  } catch (error) {
    return Promise.reject(error);
  }
};
documentTarget.cancelFullScreen = function() { setNativeFullscreen(false); };
documentTarget.webkitCancelFullScreen = documentTarget.cancelFullScreen;
documentTarget.mozCancelFullScreen = documentTarget.cancelFullScreen;
documentTarget.msExitFullscreen = documentTarget.cancelFullScreen;

GenericElement.prototype.focus = function() {
  if (documentTarget.activeElement === this) return;
  var previous = documentTarget.activeElement;
  documentTarget.activeElement = this;
  if (previous) previous.dispatchEvent({ type: 'blur', target: previous });
  if (NativeHost.input && NativeHost.input.setTextInput) NativeHost.input.setTextInput(this instanceof InputElement && this.type === 'text');
  this.dispatchEvent({ type: 'focus', target: this });
};
GenericElement.prototype.blur = function() {
  if (documentTarget.activeElement !== this) return;
  documentTarget.activeElement = documentTarget.body;
  if (NativeHost.input && NativeHost.input.setTextInput) NativeHost.input.setTextInput(false);
  this.dispatchEvent({ type: 'blur', target: this });
};
documentTarget.activeElement = documentTarget.body;

['requestFullscreen', 'requestFullScreen', 'webkitRequestFullscreen',
  'webkitRequestFullScreen', 'mozRequestFullScreen', 'msRequestFullscreen',
  'focus', 'blur'].forEach(function(name) {
  CanvasElement.prototype[name] = GenericElement.prototype[name];
});
// END js/pmjs-web/document.js

// BEGIN js/pmjs-web/script-loader.js
'use strict';

(function() {
  var currentScriptStack = [];

  function currentExecutingScript() {
    return currentScriptStack.length > 0
      ? currentScriptStack[currentScriptStack.length - 1]
      : null;
  }

  if (globalThis.document) {
    Object.defineProperty(globalThis.document, 'currentScript', {
      configurable: true,
      enumerable: true,
      get: currentExecutingScript
    });
  }

  function resolveScriptVirtualSrc(path) {
    var normalized = typeof normalizePath === 'function' ? normalizePath(path) : String(path).replace(/\\/g, '/');
    if (normalized.charAt(0) === '/') normalized = normalized.slice(1);
    if (normalized.indexOf('game/') === 0) normalized = normalized.slice(5);
    return 'file:///game/' + normalized;
  }

  if (typeof NativeHost !== 'undefined' && NativeHost.runtime &&
      typeof NativeHost.runtime.loadScript === 'function') {
    var rawLoadScript = NativeHost.runtime.loadScript;
    globalThis.pmjsExecuteScriptElement = function(script) {
      currentScriptStack.push(script);
      try {
        NativeHost.runtime.runScript(script.textContent);
      } finally {
        currentScriptStack.pop();
      }
    };
    NativeHost.runtime.loadScript = function(path) {
      var script = {
        src: resolveScriptVirtualSrc(path)
      };
      currentScriptStack.push(script);
      try {
        return rawLoadScript.call(NativeHost.runtime, path);
      } finally {
        currentScriptStack.pop();
      }
    };
  }
})();
// END js/pmjs-web/script-loader.js

// BEGIN js/pmjs-web/requests.js
function requestArrayBuffer(bytes) {
  var view = ArrayBuffer.isView(bytes)
    ? new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new Uint8Array(bytes);
  return view.slice().buffer;
}

globalThis.fetch = function(url) {
  if (url === '') return Promise.resolve({ ok: true });
  return new Promise(function(resolve, reject) {
    var target = String(url);
    if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target) && !/^file:/i.test(target)) {
      reject(new TypeError('network fetch is unavailable: ' + target));
      return;
    }
    var encoded = target.replace(/^file:\/\/\/game\//, '').replace(/^\.\//, '');
    var path = gameReadPath(decodeResourceUrlPath(encoded));
    function deliver(bytes, error) {
      PMJS.tasks.enqueue(function() {
        if (error) { reject(error); return; }
        try {
          var status = bytes === null ? 404 : 200;
          var body = bytes === null ? new ArrayBuffer(0) : requestArrayBuffer(bytes);
          var text = function() { return new TextDecoder().decode(body); };
          resolve({
            ok: status >= 200 && status < 300, status: status,
            statusText: status === 200 ? 'OK' : 'Not Found', url: target,
            headers: { get: function() { return null; } },
            text: function() { return Promise.resolve(text()); },
            json: function() { return Promise.resolve().then(function() { return JSON.parse(text()); }); },
            arrayBuffer: function() { return Promise.resolve(body.slice(0)); }
          });
        } catch (failure) { reject(failure); }
      }, { errorMode: 'event' });
    }
    PMJS.tasks.enqueue(function() {
      Promise.resolve().then(function() { return NativeHost.fs.readBytesAsync(path); }).then(
        function(bytes) { deliver(bytes, null); }, function(error) { deliver(null, error); });
    });
  });
};

function XMLHttpRequest() {
  EventTarget.call(this);
  this.status = 0;
  this.readyState = 0;
  this.responseText = '';
  this.response = null;
  this.responseType = '';
  this.onload = null;
  this.onerror = null;
  this.onreadystatechange = null;
  this._requestGeneration = 0;
  this._sent = false;
  this._async = true;
}

XMLHttpRequest.prototype = Object.create(EventTarget.prototype);
XMLHttpRequest.prototype.constructor = XMLHttpRequest;
XMLHttpRequest.prototype.open = function(method, url, async) {
  this._async = async !== false;
  this._sent = false;
  this._method = String(method).toUpperCase();
  this._url = String(url).replace(/^\.\//, '');
  this._requestGeneration++;
  this.status = 0;
  this.responseText = '';
  this.response = null;
  this.readyState = 1;
  this.dispatchEvent({ type: 'readystatechange', target: this });
};
XMLHttpRequest.prototype.overrideMimeType = function() {};
['UNSENT', 'OPENED', 'HEADERS_RECEIVED', 'LOADING', 'DONE'].forEach(function(name, value) {
  Object.defineProperty(XMLHttpRequest, name, { value: value, enumerable: true });
  Object.defineProperty(XMLHttpRequest.prototype, name, { value: value, enumerable: true });
});

XMLHttpRequest.prototype._emit = function(type, generation) {
  var event = { type: type, target: this };
  pmjsInvokeEventHandler(this, this['on' + type], event);
  event._pmjsHandlerInvoked = true;
  if (this._requestGeneration !== generation) return false;
  this.dispatchEvent(event);
  return this._requestGeneration === generation;
};

XMLHttpRequest.prototype.abort = function() {
  var active = this._sent;
  var generation = active ? ++this._requestGeneration : this._requestGeneration;
  this._sent = false;
  this.status = 0;
  this.response = null;
  this.responseText = '';
  if (active) {
    this.readyState = this.DONE;
    if (!this._emit('readystatechange', generation)) return;
    if (!this._emit('abort', generation)) return;
    if (!this._emit('loadend', generation)) return;
  }
  if (active || this.readyState === this.DONE) this.readyState = this.UNSENT;
};

XMLHttpRequest.prototype.send = function() {
  if (this.readyState !== this.OPENED || this._sent) {
    var invalidState = new Error('XMLHttpRequest is not open or has already been sent');
    invalidState.name = 'InvalidStateError';
    throw invalidState;
  }
  if (this._method !== 'GET') throw new Error('XMLHttpRequest only supports GET');
  var request = this, generation = this._requestGeneration;
  var binary = this.responseType === 'arraybuffer';
  var url = this._url;
  this._sent = true;
  function current() { return request._requestGeneration === generation; }
  function install(contents) {
    request.response = contents;
    if (!binary) request.responseText = contents;
  }
  function requestPath() {
    return gamePath(decodeResourceUrlPath(url.replace(/^file:\/\/\/game\//, '')));
  }
  if (!this._async) {
    var contents = null;
    try {
      var path = requestPath();
      contents = binary ? NativeHost.fs.readBytes(path) : NativeHost.fs.readText(path);
      if (contents === null && /\/maps\/Map\d+\.json$/i.test(path)) {
        path = path.replace(/\/maps\/Map(\d+)\.json$/i, '/maps/map$1.json');
        contents = binary ? NativeHost.fs.readBytes(path) : NativeHost.fs.readText(path);
      }
      if (contents !== null && binary) contents = requestArrayBuffer(contents);
    } catch (_) { contents = null; }
    request._sent = false;
    request.status = contents === null ? 404 : 200;
    request.readyState = request.DONE;
    if (contents !== null) install(contents);
    if (!request._emit('readystatechange', generation)) return;
    if (!request._emit(contents === null ? 'error' : 'load', generation)) return;
    request._emit('loadend', generation);
    return;
  }
  if (!this._emit('loadstart', generation)) return;
  function notify(type, bytes) {
    return pmjsDispatchHostEvent(request, {
      type: type, target: request, lengthComputable: bytes !== undefined,
      loaded: bytes || 0, total: bytes || 0
    }, current);
  }
  function finish(bytes) {
    var contents = bytes === null ? null : binary ? requestArrayBuffer(bytes) : new TextDecoder().decode(bytes);
    var length = bytes === null ? 0 : bytes.byteLength;
    var chain = Promise.resolve();
    if (contents !== null) {
      [request.HEADERS_RECEIVED, request.LOADING].forEach(function(state) {
        chain = chain.then(function() {
          return PMJS.tasks.invoke(function() {
            if (!current()) return false;
            request.status = 200;
            request.readyState = state;
            if (state === request.LOADING && !binary) request.responseText = contents;
            return notify('readystatechange');
          }, 'event');
        });
      });
      chain = chain.then(function() { if (current()) return notify('progress', length); });
    }
    chain.then(function() {
      return PMJS.tasks.invoke(function() {
        if (!current()) return false;
        request._sent = false;
        request.status = contents === null ? 404 : 200;
        request.readyState = request.DONE;
        if (contents !== null) install(contents);
        return notify('readystatechange');
      }, 'event');
    }).then(function(valid) {
      if (valid) return notify(contents === null ? 'error' : 'load', length);
      return false;
    }).then(function(valid) {
      if (valid) return notify('loadend', length);
    }).catch(pmjsReportEventError);
  }
  PMJS.tasks.enqueue(function() {
    if (!current()) return;
    Promise.resolve().then(function() {
      var path = requestPath();
      return NativeHost.fs.readBytesAsync(path).then(function(bytes) {
        if (current() && bytes === null && /\/maps\/Map\d+\.json$/i.test(path)) {
          return NativeHost.fs.readBytesAsync(path.replace(/\/maps\/Map(\d+)\.json$/i, '/maps/map$1.json'));
        }
        return bytes;
      });
    }).then(finish, function() { finish(null); }).catch(pmjsReportEventError);
  }, { errorMode: 'event' });
};
globalThis.XMLHttpRequest = XMLHttpRequest;
// END js/pmjs-web/requests.js

// BEGIN js/pmjs-pixi4/setup.js
nativeBootPhase('adapter-ready');
var pmjsMvRuntimeGame = globalThis.PMJS_RUNTIME_GAME;
NativeHost.runtime.loadScript(pmjsMvRuntimeGame ?
  pmjsMvRuntimeGame.pixiPath : 'js/libs/pixi.js');
if (!globalThis.PIXI || typeof PIXI.Container !== 'function') {
  throw new Error('Pixi object model did not initialize');
}
if (pmjsMvRuntimeGame && PIXI.VERSION !== pmjsMvRuntimeGame.pixiVersion) {
  throw new Error('inspected Pixi ' + pmjsMvRuntimeGame.pixiVersion +
    ' but loaded ' + PIXI.VERSION);
}
NativeHost.runtime.loadScript(pmjsMvRuntimeGame ?
  pmjsMvRuntimeGame.pixiTilemapPath : 'js/libs/pixi-tilemap.js');
// Retain compiled tile layers to avoid per-tile JS/native calls every frame.
if (PIXI.tilemap && PIXI.tilemap.RectTileLayer) {
  (function() {
    var proto = PIXI.tilemap.RectTileLayer.prototype;
    var clear = proto.clear;
    proto.clear = function() {
      this._pmjsNativeGeneration = (this._pmjsNativeGeneration || 0) + 1;
      return clear.apply(this, arguments);
    };
    var destroy = proto.destroy;
    proto.destroy = function() {
      if (this._pmjsNativeLayer) {
        if (typeof pmjsReleaseNativeGeometry === 'function')
          pmjsReleaseNativeGeometry(this, 'tile');
        else {
          NativeHost.render.releaseTileLayer(this._pmjsNativeLayer);
          this._pmjsNativeLayer = 0;
        }
      }
      return destroy && destroy.apply(this, arguments);
    };
  })();
}
if (PIXI.mesh && PIXI.mesh.Mesh) {
  (function() {
    var proto = PIXI.mesh.Mesh.prototype;
    var destroy = proto.destroy;
    proto.destroy = function() {
      if (this.__pmjsNativeMesh) {
        if (typeof pmjsReleaseNativeGeometry === 'function')
          pmjsReleaseNativeGeometry(this, 'mesh');
        else {
          NativeHost.render.releaseMesh(this.__pmjsNativeMesh);
          this.__pmjsNativeMesh = 0;
        }
      }
      return destroy && destroy.apply(this, arguments);
    };
  })();
}
if (PIXI.particles && PIXI.particles.ParticleContainer) {
  (function() {
    var proto = PIXI.particles.ParticleContainer.prototype;
    var destroy = proto.destroy;
    proto.destroy = function() {
      var result = destroy && destroy.apply(this, arguments);
      this.__pmjsParticleValues = null;
      this.__pmjsParticleBufferRevisions = null;
      this.__pmjsParticleProperties = null;
      return result;
    };
  })();
}
if (PIXI.Graphics) {
  (function() {
    var destroy = PIXI.Graphics.prototype.destroy;
    PIXI.Graphics.prototype.destroy = function() {
      var canvas = this.__pmjsGraphicsCanvas;
      var maskCanvas = this.__pmjsGraphicsMaskCanvas;
      if (canvas) canvas._releaseNativeCanvas();
      if (maskCanvas && maskCanvas !== canvas) maskCanvas._releaseNativeCanvas();
      this.__pmjsGraphicsCanvas = null;
      this.__pmjsGraphicsMaskCanvas = null;
      return destroy && destroy.apply(this, arguments);
    };
  })();
}
if (PIXI.Texture) {
  (function() {
    var destroy = PIXI.Texture.prototype.destroy;
    PIXI.Texture.prototype.destroy = function() {
      if (this.__pmjsTilingCanvas) {
        this.__pmjsTilingCanvas._releaseNativeCanvas();
        this.__pmjsTilingCanvas = null;
      }
      return destroy && destroy.apply(this, arguments);
    };
  })();
}
function installNativePictureTilingSprite() {
  var Original = PIXI.extras && PIXI.extras.PictureTilingSprite;
  if (!Original || Original.__pmjsNativeTilingSprite) return;
  function PictureTilingSprite(texture) {
    Original.call(this, texture);
    // pixi-picture labels both sprite classes as "picture". Preserve the
    // tiling leaf identity so PictureTilingSprite reaches tiled rendering.
    this.pluginName = 'tilingsprite';
  }
  PictureTilingSprite.prototype = Object.create(Original.prototype);
  PictureTilingSprite.prototype.constructor = PictureTilingSprite;
  PictureTilingSprite.__pmjsNativeTilingSprite = true;
  PIXI.extras.PictureTilingSprite = PictureTilingSprite;
}
function releaseNativeRenderCanvas(baseTexture) {
  var renderTargets = baseTexture && baseTexture._glRenderTargets;
  if (renderTargets) {
    Object.keys(renderTargets).forEach(function(key) {
      var target = renderTargets[key];
      if (target && typeof target.destroy === 'function') target.destroy();
      delete renderTargets[key];
    });
  }
  var source = baseTexture && baseTexture.__pmjsRenderCanvas;
  if (!source) return;
  source._releaseNativeCanvas();
  baseTexture.__pmjsRenderCanvas = null;
  if (baseTexture.source === source) baseTexture.source = null;
}
if (PIXI.BaseTexture) {
  (function() {
    var destroy = PIXI.BaseTexture.prototype.destroy;
    PIXI.BaseTexture.prototype.destroy = function() {
      var source = this.source;
      var result = destroy && destroy.apply(this, arguments);
      if (source && source._pmjsOwnedTextureSource &&
          source instanceof NativeImage) source.src = '';
      return result;
    };
  })();
}
if (PIXI.BaseRenderTexture) {
  (function() {
    var destroy = PIXI.BaseRenderTexture.prototype.destroy;
    PIXI.BaseRenderTexture.prototype.destroy = function() {
      releaseNativeRenderCanvas(this);
      return destroy && destroy.apply(this, arguments);
    };
  })();
}
NativeHost.runtime.loadScript('js/libs/pixi-picture.js');
installNativePictureTilingSprite();
NativeHost.runtime.loadScript('js/libs/lz-string.js');
NativeHost.runtime.loadScript('js/libs/iphone-inline-video.browser.js');
// END js/pmjs-pixi4/setup.js

// BEGIN js/pmjs-mv/bitmap.js
PMJS.mv = PMJS.mv || {};
PMJS.mv.bitmap = PMJS.mv.bitmap || {};
NativeHost.runtime.loadScript('js/rpg_core.js');
if (globalThis.PMJS_RUNTIME_GAME && PMJS_RUNTIME_GAME.engineVersion &&
    Utils.RPGMAKER_VERSION !== PMJS_RUNTIME_GAME.engineVersion) {
  throw new Error('inspected MV ' + PMJS_RUNTIME_GAME.engineVersion +
    ' but loaded ' + Utils.RPGMAKER_VERSION);
}

if (typeof Bitmap !== 'function' || typeof Sprite !== 'function' ||
    typeof Graphics !== 'function' || typeof Input !== 'function') {
  throw new Error('RPG Maker core did not initialize');
}
nativeBootPhase('rpg-core-loaded');

function pmjsBitmapCanvasChanged(bitmap) {
  var canvas = bitmap && bitmap._canvas;
  if (canvas && typeof canvas._pmjsContentChanged === 'function') {
    canvas._pmjsContentChanged();
  }
}

// Render the supplied stage synchronously into an independently owned bitmap.
// Copying the previously presented framebuffer is observably wrong
// when snapForBackground runs after the scene update but before presentation.
Bitmap.snap = function(stage) {
  var bitmap = new Bitmap(Graphics.width, Graphics.height);
  if (!stage) return bitmap;
  var renderer = Graphics._renderer;
  PMJS.pixi4.renderStageToCanvas(stage, bitmap._canvas,
    renderer && renderer.roundPixels, renderer);
  pmjsBitmapCanvasChanged(bitmap);
  if (stage.worldTransform && typeof stage.worldTransform.identity === 'function') {
    stage.worldTransform.identity();
  }
  if (Bitmap.useBlur) PMJS.web.canvas.blur(bitmap._canvas);
  bitmap._setDirty();
  return bitmap;
};

(function installNativeBlur() {
  var reviewedBlur = function() {
      for (var i = 0; i < 2; i++) {
          var w = this.width;
          var h = this.height;
          var canvas = this._canvas;
          var context = this._context;
          var tempCanvas = document.createElement('canvas');
          var tempContext = tempCanvas.getContext('2d');
          tempCanvas.width = w + 2;
          tempCanvas.height = h + 2;
          tempContext.drawImage(canvas, 0, 0, w, h, 1, 1, w, h);
          tempContext.drawImage(canvas, 0, 0, w, 1, 1, 0, w, 1);
          tempContext.drawImage(canvas, 0, 0, 1, h, 0, 1, 1, h);
          tempContext.drawImage(canvas, 0, h - 1, w, 1, 1, h + 1, w, 1);
          tempContext.drawImage(canvas, w - 1, 0, 1, h, w + 1, 1, 1, h);
          context.save();
          context.fillStyle = 'black';
          context.fillRect(0, 0, w, h);
          context.globalCompositeOperation = 'lighter';
          context.globalAlpha = 1 / 9;
          for (var y = 0; y < 3; y++) {
              for (var x = 0; x < 3; x++) {
                  context.drawImage(tempCanvas, x, y, w, h, 0, 0, w, h);
              }
          }
          context.restore();
      }
      this._setDirty();
  };
  function reviewedSource(fn) {
    return Function.prototype.toString.call(fn).replace(/\r\n/g, "\n")
      .split("\n").map(function(line) { return line.trim(); }).join("\n");
  }
  var stockBlur = Bitmap.prototype.blur;
  if (typeof stockBlur !== 'function') return;
  PMJS.optimizations.register({ id: 'bitmap.native-blur', owner: 'pmjs-mv',
    fallback: 'stock MV Canvas additive blur' });
  function activateNativeBlur() {
    if (!PMJS.optimizations.isEnabled('bitmap.native-blur')) return;
    if (reviewedSource(stockBlur) !== reviewedSource(reviewedBlur) || Bitmap.prototype.blur !== stockBlur) {
      PMJS.optimizations.refuse('bitmap.native-blur', 'modified Bitmap blur method');
      return;
    }
    Bitmap.prototype.blur = function() {
      var canvas = this._canvas;
      if (canvas.width !== this.width || canvas.height !== this.height) {
        PMJS.optimizations.reportFallback('bitmap.native-blur', 'bitmap and Canvas dimensions differ');
        return stockBlur.apply(this, arguments);
      }
      if (typeof PMJS.web.canvas.blurMv !== 'function' ||
          !PMJS.web.canvas.blurMv(this._context)) {
        PMJS.optimizations.reportFallback('bitmap.native-blur',
          'native MV blur unavailable or Canvas drawing state unsupported');
        return stockBlur.apply(this, arguments);
      }
      this._setDirty();
    };
  }
  if (PMJS.phases && typeof PMJS.phases.on === 'function') {
    PMJS.phases.on('afterGuestPlugins', 'pmjs.mv.native-blur', activateNativeBlur);
  } else {
    activateNativeBlur();
  }
})();

// Register pristine blt fast path with PMJS optimizations registry.
if (typeof PMJS !== 'undefined' && PMJS.optimizations &&
    typeof PMJS.optimizations.register === 'function') {
  PMJS.optimizations.register({
    id: 'bitmap.pristine-image-blt',
    owner: 'pmjs-mv',
    fallback: 'Draw via source._canvas materialization in stock Bitmap.prototype.blt'
  });
}

var _Bitmap_fillRect = Bitmap.prototype.fillRect;
if (typeof _Bitmap_fillRect === 'function') {
  Bitmap.prototype.fillRect = function(x, y, width, height, color) {
    var bitmap = this;
    var args = arguments;
    var draw = function() { return _Bitmap_fillRect.apply(bitmap, args); };
    if (Number(x) !== 0 || Number(y) !== 0 || Number(width) !== this.width ||
        Number(height) !== this.height) return draw();
    return PMJS.web.canvas.trackMaskFill(this._context, x, y, width, height,
      color, draw);
  };
}

// Blt avoids forcing source canvas realization when the source bitmap is a pristine image.
var _Bitmap_blt = Bitmap.prototype.blt;
var _Bitmap_canvasDescriptor = Object.getOwnPropertyDescriptor(Bitmap.prototype, '_canvas');
var _Bitmap_createCanvasForBlt = Bitmap.prototype._createCanvas;
function pmjsBitmapHasStockImagePixels(source) {
  var descriptor = Object.getOwnPropertyDescriptor(Bitmap.prototype, '_canvas');
  return Object.getPrototypeOf(source) === Bitmap.prototype &&
    !Object.prototype.hasOwnProperty.call(source, '_canvas') &&
    descriptor && _Bitmap_canvasDescriptor &&
    descriptor.get === _Bitmap_canvasDescriptor.get &&
    source._createCanvas === _Bitmap_createCanvasForBlt;
}
if (typeof _Bitmap_blt === 'function') {
  Bitmap.prototype.blt = function(source, sx, sy, sw, sh, dx, dy, dw, dh) {
    dw = dw || sw;
    dh = dh || sh;
    if (source &&
        PMJS.optimizations.isEnabled('bitmap.pristine-image-blt') &&
        source._image &&
        pmjsBitmapHasStockImagePixels(source) &&
        !source.__canvas &&
        !source.hue &&
        !source._hue &&
        sx >= 0 && sy >= 0 &&
        sw > 0 && sh > 0 &&
        dw > 0 && dh > 0 &&
        sx + sw <= source.width &&
        sy + sh <= source.height) {
      this._context.globalCompositeOperation = 'source-over';
      this._context.drawImage(source._image, sx, sy, sw, sh, dx, dy, dw, dh);
      this._setDirty();
      return;
    }
    return _Bitmap_blt.apply(this, arguments);
  };
}

// MV text uses native draw only when the stock MV text pipeline is recognized
// at installation time and outline/body methods are untouched; falls back to the
// JavaScript implementation when overridden by plugins (e.g. Bitmap Fonts).
(function installNativeDrawText() {
  if (typeof Bitmap === 'undefined' || !Bitmap.prototype) return;
  PMJS.optimizations.register({ id: 'bitmap.native-draw-text', owner: 'pmjs-mv',
    fallback: 'stock MV Canvas fillText and strokeText' });
  var stockDrawText = Bitmap.prototype.drawText;
  var stockOutline = Bitmap.prototype._drawTextOutline;
  var stockBody = Bitmap.prototype._drawTextBody;
  var stockFontName = Bitmap.prototype._makeFontNameText;
  // Adapters may replace a captured stock leaf while keeping outer plugin wrappers.
  PMJS.mv.bitmap.createNativeDrawText = function(originalDrawText, expectedFont, fontStillValid, optimizationId) {
    if (typeof stockDrawText !== 'function' || typeof stockOutline !== 'function' ||
        typeof stockBody !== 'function' || typeof expectedFont !== 'function' ||
        originalDrawText !== stockDrawText || Bitmap.prototype._drawTextOutline !== stockOutline ||
        Bitmap.prototype._drawTextBody !== stockBody) return null;

    optimizationId = optimizationId || 'bitmap.native-draw-text';
    return function(text, x, y, maxWidth, lineHeight, align) {
      var textType = typeof text;
      if (text !== null && textType !== 'string' && textType !== 'number' && textType !== 'boolean') {
        if (text !== undefined) PMJS.optimizations.reportFallback(optimizationId, 'text value unsupported');
        return originalDrawText.apply(this, arguments);
      }
      if (this._drawTextOutline !== stockOutline || this._drawTextBody !== stockBody ||
          this._makeFontNameText !== expectedFont || (fontStillValid && !fontStillValid())) {
        PMJS.optimizations.reportFallback(optimizationId, 'Bitmap text methods changed after installation');
        return originalDrawText.apply(this, arguments);
      }
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(lineHeight) ||
          !Number.isFinite(this.fontSize) || this.fontSize <= 0 ||
          (maxWidth && !Number.isFinite(maxWidth)) ||
          (align && align !== 'left' && align !== 'center' && align !== 'right')) {
        PMJS.optimizations.reportFallback(optimizationId, 'text dimensions, font size or alignment unsupported');
        return originalDrawText.apply(this, arguments);
      }
      var context = this._context;
      if ((!align && context.textAlign && context.textAlign !== 'left' && context.textAlign !== 'start') ||
          !PMJS.web.canvas.supportsNativeText(context, maxWidth, align,
            { outlineColor: this.outlineColor, color: this.textColor })) {
        PMJS.optimizations.reportFallback(optimizationId, 'Canvas text drawing state unsupported');
        return originalDrawText.apply(this, arguments);
      }

      text = String(text);
      var descriptor = this._makeFontNameText();
      var baseline = y + lineHeight - (lineHeight - this.fontSize * 0.7) / 2;
      var width = maxWidth || 0xffffffff;
      if (align === 'center') x += width / 2;
      else if (align === 'right') x += width;
      PMJS.web.canvas.drawNativeText(context, text, x, baseline, {
        font: descriptor, outlineColor: this.outlineColor,
        outlineWidth: this.outlineWidth, color: this.textColor, maxWidth: width, align: align
      });
      this._setDirty();
    };
  };

  function activateNativeDrawText() {
    if (!PMJS.optimizations.isEnabled('bitmap.native-draw-text')) return;
    var draw = Bitmap.prototype.drawText === stockDrawText &&
      Bitmap.prototype._makeFontNameText === stockFontName &&
      PMJS.mv.bitmap.createNativeDrawText(stockDrawText, stockFontName);
    if (typeof draw !== 'function') {
      PMJS.optimizations.refuse('bitmap.native-draw-text',
        'modified Bitmap text method composition');
      return;
    }
    Bitmap.prototype.drawText = draw;
  }
  if (PMJS.phases && typeof PMJS.phases.on === 'function') {
    PMJS.phases.on('afterGuestPlugins', 'pmjs.mv.native-draw-text',
      activateNativeDrawText);
  } else {
    activateNativeDrawText();
  }
})();


// Pixel queries support canvas-backed bitmaps without forcing image readback.
Bitmap.prototype.getPixel = function(x, y) {
  var data = PMJS.web.canvas.readPixel(this._canvas, this._context, x, y);
  if (data) {
    return '#' + ('000000' + ((data[0] << 16 | data[1] << 8 | data[2]) >>> 0).toString(16)).slice(-6);
  }
  PMJS.compat.hit('bitmap.getPixel',
    'x=' + x + ' y=' + y + ' w=' + this.width + ' h=' + this.height);
  return '#000000';
};

Bitmap.prototype.getAlphaPixel = function(x, y) {
  var data = PMJS.web.canvas.readPixel(this._canvas, this._context, x, y);
  if (data) return data[3];
  PMJS.compat.hit('bitmap.getAlphaPixel',
    'x=' + x + ' y=' + y + ' w=' + this.width + ' h=' + this.height);
  return 0;
};

// Preserve the engine's paintOpacity descriptor, including fractional values.
// END js/pmjs-mv/bitmap.js

// BEGIN js/pmjs-pixi4/bitmap-presentation.js
'use strict';

PMJS.pixi4 = PMJS.pixi4 || {};
PMJS.pixi4.bitmapPresentation = (function() {
  var records = new WeakMap();
  function clear(sprite) {
    var record = records.get(sprite);
    if (!record) return;
    records.delete(sprite);
    if (record.image && record.image.removeEventListener) {
      record.image.removeEventListener('error', record.onError);
    }
    releaseNativeResource(record.resource, 'image');
  }
  function retain(previous, replacement) {
    if (PMJS.config && PMJS.config.preserveBitmapReloadPixels === false ||
        !previous || !replacement || previous.__canvas || replacement.__canvas ||
        !previous.isReady() || replacement.isReady() || !replacement._url ||
        previous._url !== replacement._url || !previous._image ||
        !replacement._image || previous._image._pmjsPreparedTileSet !== replacement._image._pmjsPreparedTileSet ||
        !previous._image._nativeImage || !NativeHost.images.acquireCached) return null;
    var url = replacement._url;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url) && !/^file:\/\/\/game\//.test(url)) return null;
    var path;
    try { path = decodeResourceUrlPath(url); }
    catch (_) { return null; }
    path = path.replace(/^file:\/\/\/game\//, '').replace(/^\.\//, '');
    if (/^\/|(?:^|\/)\.\.(?:\/|$)/.test(path)) return null;
    var resource;
    try {
      resource = NativeHost.images.acquireCached(path,
        previous._image._pmjsPreparedTileSet || '');
    } catch (error) {
      PMJS.compat.observed('render.bitmap-presentation-miss', String(error.message || error));
      return null;
    }
    if (!resource) return null;
    if (resource.handle !== previous._image._nativeImage.handle) {
      NativeHost.images.release(resource.handle);
      return null;
    }
    return trackNativeResource(resource, 'image');
  }
  var descriptor = Object.getOwnPropertyDescriptor(Sprite.prototype, 'bitmap');
  if (descriptor && descriptor.configurable && descriptor.get && descriptor.set) {
    Object.defineProperty(Sprite.prototype, 'bitmap', {
      configurable: true, enumerable: descriptor.enumerable, get: descriptor.get,
      set: function(value) {
        var previous = descriptor.get.call(this);
        if (previous === value) return descriptor.set.call(this, value);
        clear(this);
        var base = this.texture && this.texture.baseTexture || {};
        descriptor.set.call(this, value);
        var resource = retain(previous, value);
        if (!resource) return;
        var sprite = this;
        var record = { bitmap: value, resource: resource, image: value._image,
          width: previous.width, height: previous.height,
          base: { source: { _nativeImage: resource }, resolution: base.resolution || 1,
            scaleMode: base.scaleMode, mipmap: base.mipmap,
            __pmjsPremultiplied: base.__pmjsPremultiplied } };
        record.onError = function() { if (records.get(sprite) === record) clear(sprite); };
        records.set(sprite, record);
        if (record.image && record.image.addEventListener) record.image.addEventListener('error', record.onError);
        value.addLoadListener(function() { if (records.get(sprite) === record) clear(sprite); });
      }
    });
  }
  var destroy = Sprite.prototype.destroy;
  Sprite.prototype.destroy = function() {
    clear(this);
    if (destroy) return destroy.apply(this, arguments);
  };
  var setFrame = Sprite.prototype.setFrame;
  Sprite.prototype.setFrame = function() {
    var record = records.get(this);
    if (record) record.characterFrame = null;
    return setFrame.apply(this, arguments);
  };
  var refresh = Sprite.prototype._refresh;
  Sprite.prototype._refresh = function() {
    var result = refresh.apply(this, arguments);
    var record = records.get(this);
    if (record && this.bitmap === record.bitmap) {
      var x = Math.floor(this._frame.x), y = Math.floor(this._frame.y);
      record.clippingPivotX = x - Math.max(0, Math.min(this.bitmap.width, x));
      record.clippingPivotY = y - Math.max(0, Math.min(this.bitmap.height, y));
    }
    return result;
  };
  function get(sprite) {
    var record = records.get(sprite);
    if (!record) return null;
    var bitmap = sprite.bitmap;
    if (bitmap !== record.bitmap || bitmap.__canvas || bitmap.isReady() ||
        bitmap.isError && bitmap.isError() ||
        PMJS.config && PMJS.config.preserveBitmapReloadPixels === false) {
      clear(sprite);
      return null;
    }
    var guestFrame = sprite._frame;
    if (guestFrame.x !== 0 || guestFrame.y !== 0 || guestFrame.width !== 0 || guestFrame.height !== 0) {
      record.characterFrame = null;
    }
    var requested = record.characterFrame || guestFrame;
    var x = Math.floor(requested.x), y = Math.floor(requested.y);
    var left = Math.max(0, Math.min(record.width, x));
    var top = Math.max(0, Math.min(record.height, y));
    var width = Math.max(0, Math.min(record.width - left, Math.floor(requested.width) - left + x));
    var height = Math.max(0, Math.min(record.height - top, Math.floor(requested.height) - top + y));
    var frame = { x: left, y: top, width: width, height: height };
    // Correct MV's unloaded-Bitmap clipping pivot; keep the authored pivot.
    return { texture: { baseTexture: record.base, frame: frame, orig: frame, rotate: 0 },
      offsetX: sprite.pivot && sprite.pivot.x === record.clippingPivotX ? record.clippingPivotX - (x - left) : 0,
      offsetY: sprite.pivot && sprite.pivot.y === record.clippingPivotY ? record.clippingPivotY - (y - top) : 0 };
  }
  return { get: get, has: function(sprite) { return records.has(sprite); },
    dimensions: function(sprite) {
      var record = records.get(sprite);
      return record ? { width: record.width, height: record.height } : null;
    },
    setCharacterFrame: function(sprite, bitmap, frame) {
      var record = records.get(sprite);
      if (record && record.bitmap === bitmap) record.characterFrame = frame;
    } };
})();
// END js/pmjs-pixi4/bitmap-presentation.js

// BEGIN js/pmjs-mv/bitmap-mesh.js
PMJS.mv = PMJS.mv || {};
PMJS.mv.hasBitmapMesh = function(mesh) { return PMJS.pixi4.meshNativeMaterialOwner(mesh) === 'mv-bitmap'; };
PMJS.mv.bitmapMeshColor = function(mesh) { return PMJS.mv.hasBitmapMesh(mesh) ? mesh._pmjsMvBitmapBlendColor : null; };
PMJS.mv.setBitmapMeshBlend = function(mesh, color, bounds) {
  if (!bounds && !PMJS.mv.hasBitmapMesh(mesh)) throw new TypeError('MV bitmap blend requires retained texel bounds');
  if (bounds && (bounds.length !== 4 || !Array.prototype.every.call(bounds, Number.isFinite))) {
    throw new TypeError('MV bitmap blend requires four finite texel bounds');
  }
  if (bounds) {
    var retainedBounds = Array.from(bounds);
    PMJS.pixi4.setMeshNativeMaterial(mesh, 'mv-bitmap', { texelBounds: retainedBounds });
    mesh._pmjsMvBitmapBounds = retainedBounds;
  }
  mesh._pmjsMvBitmapBlendColor = color;
};
// END js/pmjs-mv/bitmap-mesh.js

// BEGIN js/pmjs-mv/fonts.js
'use strict';

(function() {
  function loadStandardStylesheet() {
    if (typeof NativeHost === 'undefined' || !NativeHost.fs ||
        typeof NativeHost.fs.readText !== 'function') {
      return;
    }
    if (!globalThis.PMJS || !PMJS.fonts ||
        typeof PMJS.fonts.registerStylesheet !== 'function') {
      return;
    }

    try {
      var css = NativeHost.fs.readText('fonts/gamefont.css');
      if (css) {
        PMJS.fonts.registerStylesheet(css, 'fonts/gamefont.css');
      }
    } catch (_) {}
  }

  function graphicsTarget() {
    return (typeof Graphics !== 'undefined') ? Graphics : null;
  }

  PMJS.methods.wrap({
    key: 'Graphics.loadFont',
    getTarget: graphicsTarget,
    method: 'loadFont',
    id: 'pmjs.mv.font-registry',
    wrap: function(originalLoadFont) {
      return function(name, url) {
        if (globalThis.PMJS && PMJS.fonts &&
            typeof PMJS.fonts.registerFace === 'function') {
          PMJS.fonts.registerFace(name, url, { fromGame: true });
        }
        return originalLoadFont.apply(this, arguments);
      };
    }
  });

  PMJS.methods.wrap({
    key: 'Graphics.isFontLoaded',
    getTarget: graphicsTarget,
    method: 'isFontLoaded',
    id: 'pmjs.mv.font-query',
    wrap: function(originalIsFontLoaded) {
      return function(name) {
        if (globalThis.PMJS && PMJS.fonts &&
            typeof PMJS.fonts.hasFamily === 'function' &&
            typeof PMJS.fonts.isFamilyLoaded === 'function') {
          if (PMJS.fonts.hasFamily(name)) return PMJS.fonts.isFamilyLoaded(name);
        }
        return originalIsFontLoaded.apply(this, arguments);
      };
    }
  });

  loadStandardStylesheet();
})();
// END js/pmjs-mv/fonts.js

// BEGIN js/pmjs-mv/fpsmeter.js
'use strict';

(function() {
  if (typeof globalThis.FPSMeter === 'function') return;

  var fpsMeterPath = 'js/libs/fpsmeter.js';
  var fullPath = typeof gamePath === 'function' ? gamePath(fpsMeterPath) : fpsMeterPath;

  if (typeof NativeHost !== 'undefined' && NativeHost.fs && NativeHost.runtime &&
      typeof NativeHost.fs.exists === 'function' && NativeHost.fs.exists(fullPath)) {
    NativeHost.runtime.loadScript(fpsMeterPath);
    if (typeof globalThis.FPSMeter !== 'function') {
      throw new Error("Game library '" + fpsMeterPath + "' executed but did not define globalThis.FPSMeter");
    }
    return;
  }

  function FPSMeterStub(options) {
    this.options = options || {};
  }
  FPSMeterStub.prototype.tickStart = function() { return this; };
  FPSMeterStub.prototype.tick = function() { return this; };
  FPSMeterStub.prototype.show = function() { return this; };
  FPSMeterStub.prototype.hide = function() { return this; };
  FPSMeterStub.prototype.toggle = function() { return this; };
  FPSMeterStub.prototype.pause = function() { return this; };
  FPSMeterStub.prototype.resume = function() { return this; };
  FPSMeterStub.prototype.destroy = function() { return this; };

  globalThis.FPSMeter = FPSMeterStub;
  if (typeof window !== 'undefined') window.FPSMeter = FPSMeterStub;
})();
// END js/pmjs-mv/fpsmeter.js

// BEGIN js/pmjs-rpgmaker/input.js
'use strict';

(function() {
  function installInputBridge() {
    if (typeof Input === 'undefined' || typeof Input.update !== 'function') return false;
    if (Input.update._pmjsNativeBridge) return true;
    var originalUpdate = Input.update;
    var previousKeys = null;
    var previousButtons = null;
    function copyMapper(mapper) {
      var copy = {};
      for (var code in mapper) copy[code] = mapper[code];
      return copy;
    }
    function mapperChanged(previous, current) {
      for (var code in previous) {
        if (previous[code] !== current[code]) return true;
      }
      for (var code in current) {
        if (previous[code] !== current[code]) return true;
      }
      return false;
    }
    function actionHeld(input, action, keys) {
      if (keys.some(function(key) { return input.keyMapper[key] === action; })) return true;
      return (input._gamepadStates || []).some(function(buttons) {
        return buttons && buttons.some(function(pressed, button) {
          return pressed && input.gamepadMapper[button] === action;
        });
      });
    }
    var originalPoll = Input._pollGamepads;
    if (typeof originalPoll === 'function') {
      Input._pollGamepads = function() {
        var removals = PMJS.web && PMJS.web.consumeGamepadRemovals
          ? PMJS.web.consumeGamepadRemovals() : [];
        var affected = Object.create(null);
        for (var index = 0; index < removals.length; index++) {
          var padIndex = removals[index];
          var buttons = this._gamepadStates[padIndex] || [];
          for (var button = 0; button < buttons.length; button++) {
            if (buttons[button] && this.gamepadMapper[button]) {
              affected[this.gamepadMapper[button]] = true;
            }
          }
          delete this._gamepadStates[padIndex];
        }
        var result = originalPoll.apply(this, arguments);
        var snapshot = globalThis.__pmjsInputSnapshot || {};
        var keys = (snapshot.keysDown || []).concat(snapshot.keysPressed || []);
        for (var action in affected) this._currentState[action] = actionHeld(this, action, keys);
        return result;
      };
    }
    function nativeInputUpdate() {
      // Reconcile changes in the existing order; stable maps reuse their snapshots.
      if (globalThis.__pmjsInputSnapshot && this.keyMapper && this.gamepadMapper &&
          (!previousKeys || !previousButtons ||
           mapperChanged(previousKeys, this.keyMapper) ||
           mapperChanged(previousButtons, this.gamepadMapper))) {
        var keys = (globalThis.__pmjsInputSnapshot.keysDown || []).concat(
          globalThis.__pmjsInputSnapshot.keysPressed || []);
        if (previousKeys) {
          var keyCodes = Object.assign({}, previousKeys, this.keyMapper);
          var affected = Object.create(null);
          for (var code in keyCodes) {
            if (previousKeys[code] === this.keyMapper[code]) continue;
            if (previousKeys[code]) affected[previousKeys[code]] = true;
            if (this.keyMapper[code]) affected[this.keyMapper[code]] = true;
          }
          for (var action in affected) {
            this._currentState[action] = actionHeld(this, action, keys);
          }
        }
        if (previousButtons) {
          var changed = false;
          var buttonCodes = Object.assign({}, previousButtons, this.gamepadMapper);
          var affectedButtons = Object.create(null);
          for (var button in buttonCodes) {
            if (previousButtons[button] === this.gamepadMapper[button]) continue;
            changed = true;
            if (previousButtons[button]) affectedButtons[previousButtons[button]] = true;
            if (this.gamepadMapper[button]) affectedButtons[this.gamepadMapper[button]] = true;
          }
          for (var buttonAction in affectedButtons) {
            this._currentState[buttonAction] = actionHeld(this, buttonAction, keys);
          }
          if (changed) this._gamepadStates = [];
        }
        previousKeys = copyMapper(this.keyMapper);
        previousButtons = copyMapper(this.gamepadMapper);
      }
      try { return originalUpdate.apply(this, arguments); }
      finally {
        if (typeof globalThis.__pmjsFinishInputStep === 'function') {
          globalThis.__pmjsFinishInputStep();
        }
        if (NativeHost.input.consumePressed) NativeHost.input.consumePressed();
      }
    }
    nativeInputUpdate._pmjsNativeBridge = true;
    Input.update = nativeInputUpdate;
    Input._pmjsNativeBridgeInstalled = true;
    return true;
  }

  PMJS.phases.on('afterGuestPlugins', 'pmjs-rpgmaker.input', function() {
    if (!installInputBridge()) throw new Error('RPG Maker Input did not initialize');
  });
})();
// END js/pmjs-rpgmaker/input.js

// BEGIN js/pmjs-mv/engine.js
'use strict';

// Graphics capability shims: native host always has a GL surface.
if (typeof Graphics !== 'undefined') {
  Graphics.hasWebGL = function() { return true; };
  Graphics.canUseSaturationBlend = function() { return true; };
  Graphics.canUseDifferenceBlend = function() { return true; };
  if (typeof Graphics._isVideoVisible !== 'function') {
    Graphics._isVideoVisible = function() { return false; };
  }
  if (typeof Graphics.printError !== 'function') {
    Graphics.printError = function(name, message) {
      console.error('[pmjs] Graphics.printError ' + name + ': ' + message);
    };
  }
}

NativeHost.runtime.loadScript('js/rpg_managers.js');
NativeHost.runtime.loadScript('js/rpg_objects.js');
NativeHost.runtime.loadScript('js/rpg_scenes.js');
NativeHost.runtime.loadScript('js/rpg_sprites.js');
NativeHost.runtime.loadScript('js/rpg_windows.js');
// END js/pmjs-mv/engine.js

// BEGIN js/pmjs-mv/character-presentation.js
'use strict';

(function() {
  var presentation = PMJS.pixi4.bitmapPresentation;
  if (!presentation || typeof Sprite_Character !== 'function' ||
      typeof Game_CharacterBase !== 'function') return;
  // Reviewed MV 1.6.1 character methods; LF and CRLF sources are pinned separately.
  var spriteHashes = {
    updateCharacterFrame: ['2ccc735d0d8541e3f0a420b675813ed1629321d7f4c03ea849552925e650c603',
      '719880bcf767f19364aec2737025ca9cd316c19a955c4e314f4c8542b7019e8d'],
    updateHalfBodySprites: ['95c92ec4fa2605e8bc399ce9f0fa0a200439ca359a78519c51005765085e1d0e',
      '47092631641a26aa9d3d7e9f80e1840b8f0fb9e12e6b2a3a454cb3788a16ff78'],
    patternWidth: ['5f3cb794865aac364d7cee5fbac4863a697d25726bf6a206e64617cf9cd5117f',
      '46d44179ca8be450446e5486f0833d96341cccf2818bc772256de52f0ab5e3f6'],
    patternHeight: ['a94b05d2ed243b5d3c9b43a943189031b9d8e44c213387763ca2c6c1a4b666aa',
      '6bcbe7b8a62bed13e40f7f299222c571593ee561cc9d1b6e484d0a006318d7d3'],
    characterBlockX: ['158ac695da20083005640302b05993da70a2944c300e75dd4a97b1928c3279d3',
      '76d7c5af3b172bb03cb15aedf693673a32e4760c0c7a95a79bc420a5983317d1'],
    characterBlockY: ['5bed082d897d3a62d240bd69feec4ad07fc646f34b3bae293f052dc2ae4a22ea',
      '20953a88f0212e8821f2ed3cc0e3557ecf2988c1082a7c3dbc6444f89cea6de6'],
    characterPatternX: ['6ee10e0e7092d5ff94aee9fc48547e4db540d203b77323ac0b72e05c663bcd85',
      'd8367f4faa2dd88f43d512d35c9c2af9873798f219bac91f4589c9d88f1c6b95'],
    characterPatternY: ['a7ed9a0d788a33e97d393a3bd27063161dee09b47903562fe7a6c28d1d4a6919',
      'd82f8f1ef9c986740a1d6e0aed4c655f17a2847ddfe3305a5737859694d8c59d']
  };
  var characterHashes = {
    pattern: ['7df74689d1722e740b2736021d482d071698fc62564bc3af7a38551425262a80',
      'f448c2f4006cf1441205392c63fe405784c375bd947ae83f444e78c285f87910'],
    direction: ['3383eebbc27e6f811e2e816e9db1a3e2dc79f048008913f0df4b48473948e2b2',
      'ff6d019794c6df7de9b2ac7d43dc5cfa37bbcbb9c61d8ff3cb4d5ec8e5364761'],
    characterIndex: ['c4e0e5d020900cd81cda0b58155a704eb17c6877c43fc3329f6a3e0c533c82c6',
      '59542fc4ef3e8f9c26e2fd4f04fc80754eb47ceafd6a77c604618db069d4f915']
  };
  function capture(prototype, hashes) {
    var methods = {};
    for (var name of Object.keys(hashes)) {
      var method = prototype[name];
      if (typeof method !== 'function') return null;
      if (!PMJS.methods.matchesSource(method, hashes[name])) return null;
      methods[name] = method;
    }
    return methods;
  }
  var spriteMethods = capture(Sprite_Character.prototype, spriteHashes);
  var characterMethods = capture(Game_CharacterBase.prototype, characterHashes);
  if (!spriteMethods || !characterMethods) return;
  var frameSetter = Sprite.prototype.setFrame;
  var frameRefresh = Sprite.prototype._refresh;
  var halfBodyMethods = new Map([[spriteMethods.updateHalfBodySprites, function() { return true; }]]);
  var refreshMethods = new Map([[frameRefresh, function() { return true; }]]);
  function register(methods, method, predecessor, verify) {
    if (typeof method !== 'function' || typeof verify !== 'function' ||
        methods.has(method) || !methods.has(predecessor)) return false;
    var predecessorCheck = methods.get(predecessor);
    methods.set(method, function() { return predecessorCheck() && verify(); });
    return true;
  }
  PMJS.mv = PMJS.mv || {};
  PMJS.mv.characterPresentation = {
    registerHalfBodyEquivalent: function(method, predecessor, verify) {
      return register(halfBodyMethods, method, predecessor, verify);
    },
    registerRefreshEquivalent: function(method, predecessor, verify) {
      return register(refreshMethods, method, predecessor, verify);
    }
  };
  function unchanged(object, methods, exclude) {
    return Object.keys(methods).every(function(name) {
      return exclude.includes(name) || object[name] === methods[name];
    });
  }
  function field(object, name) {
    var descriptor = Object.getOwnPropertyDescriptor(object, name);
    return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
  }
  Sprite_Character.prototype.updateCharacterFrame = function() {
    var dimensions = presentation.dimensions(this);
    var character = this._character, bitmap = this.bitmap, frame = null;
    if (dimensions && bitmap && bitmap.width === 0 && bitmap.height === 0 &&
        field(this, '_tileId') === 0 && field(this, '_bushDepth') === 0 &&
        typeof field(this, '_isBigCharacter') === 'boolean' && this.setFrame === frameSetter &&
        refreshMethods.has(this._refresh) && refreshMethods.get(this._refresh)() &&
        character && unchanged(this, spriteMethods, ['updateCharacterFrame', 'updateHalfBodySprites']) &&
        halfBodyMethods.has(this.updateHalfBodySprites) && halfBodyMethods.get(this.updateHalfBodySprites)() &&
        unchanged(character, characterMethods, [])) {
      var pattern = field(character, '_pattern'), direction = field(character, '_direction');
      var index = field(character, '_characterIndex');
      if (Number.isInteger(pattern) && Number.isInteger(index) && index >= 0 &&
          [2, 4, 6, 8].includes(direction)) {
        var big = this._isBigCharacter;
        var width = dimensions.width / (big ? 3 : 12);
        var height = dimensions.height / (big ? 4 : 8);
        frame = { x: ((big ? 0 : index % 4 * 3) + (pattern < 3 ? pattern : 1)) * width,
          y: ((big ? 0 : Math.floor(index / 4) * 4) + (direction - 2) / 2) * height,
          width: width, height: height };
      }
    }
    spriteMethods.updateCharacterFrame.apply(this, arguments);
    // Keep the original frame unchanged; this only affects native drawing.
    var requested = this._frame;
    if (frame && requested.x === 0 && requested.y === 0 &&
        requested.width === 0 && requested.height === 0) {
      presentation.setCharacterFrame(this, bitmap, frame);
    }
  };
})();
// END js/pmjs-mv/character-presentation.js

// BEGIN js/pmjs-mv/timing.js
'use strict';

// MV logic stays at its authored 60 Hz while presentation is paced separately.

(function() {
  var timingOptimizationId = 'mv.logic-timing-contract';
  PMJS.optimizations.register({
    id: timingOptimizationId,
    owner: 'pmjs-mv/timing',
    fallback: 'leave final guest SceneManager.updateMain unchanged'
  });
  var PMJS_MV_LOGIC_HZ = 60;
  var STEP_MS = 1000 / PMJS_MV_LOGIC_HZ;
  var MAX_DEBT_MS = 250;
  // Baseline catch-up bound per frame for uncapped execution and nominal ratio floors.
  var BASE_MAX_STEPS_PER_FRAME = 2;

  function pmjsMvCreateStepGate(options) {
    var globalOpts = globalThis.__pmjsTimingConfig || {};
    var opts = options || {};
    var renderHz = typeof opts.renderHz === 'number' ? opts.renderHz
      : typeof globalOpts.renderHz === 'number' ? globalOpts.renderHz
      : 0;
    var catchupMode = opts.catchupMode || globalOpts.catchupMode || 'burst';

    if (typeof renderHz !== 'number' || !isFinite(renderHz) || renderHz < 0) {
      throw new TypeError('pmjsMvCreateStepGate: renderHz must be a non-negative finite number, got ' + renderHz);
    }
    if (catchupMode !== 'smooth' && catchupMode !== 'burst') {
      throw new TypeError('pmjsMvCreateStepGate: catchupMode must be "smooth" or "burst", got ' + catchupMode);
    }

    var slotMs = renderHz > 0 ? (1000 / renderHz) : 0;
    return {
      renderHz: renderHz,
      catchupMode: catchupMode,
      slotMs: slotMs,
      accMs: 0,
      clockMs: null
    };
  }

  function pmjsMvResetStepGate(state, nowMs) {
    state.clockMs = nowMs;
    state.accMs = 0;
  }

  // Retain ordinary debt; bound progress and discard excess during overload.
  function pmjsMvGateSteps(state, nowMs) {
    if (!state || typeof nowMs !== 'number' || !(nowMs >= 0) ||
        typeof state.accMs !== 'number' || !(state.accMs >= 0)) {
      return { steps: 0, feedMs: 0, overload: false, droppedMs: 0 };
    }
    if (state.clockMs === null || state.clockMs === undefined ||
        !(nowMs >= state.clockMs)) {
      state.clockMs = nowMs;
      state.accMs = 0;
      return { steps: 0, feedMs: 0, overload: false, droppedMs: 0 };
    }
    var elapsed = nowMs - state.clockMs;

    var total = state.accMs + elapsed;
    var slotMs = state.slotMs || 0;
    var nominalSteps = slotMs > 0 ? Math.ceil(slotMs / STEP_MS) : 1;
    var maxSteps = Math.max(BASE_MAX_STEPS_PER_FRAME, nominalSteps + 1);
    var overload = elapsed >= MAX_DEBT_MS || total >= MAX_DEBT_MS;
    var droppedMs = 0;
    if (overload) {
      var boundedTotal = Math.min(total, maxSteps * STEP_MS);
      droppedMs = total - boundedTotal;
      total = boundedTotal;
    }
    var full = Math.floor((total + 1e-4) / STEP_MS);
    var steps = full > maxSteps ? maxSteps : full;
    var frac = Math.max(0, total - full * STEP_MS);
    state.clockMs = nowMs;
    state.accMs = Math.max(0, total - steps * STEP_MS);
    if (state.catchupMode === 'smooth' && full > steps) {
      droppedMs += (full - steps) * STEP_MS;
      state.accMs = frac;
    }
    return { steps: steps, feedMs: steps > 0 ? steps * STEP_MS + frac : 0,
      overload: overload, droppedMs: droppedMs };
  }

  function pmjsMvReportOverload(droppedMs) {
    try {
      console.log('[pmjs] overload-debt-clamp dropped_ms=' +
        Number(droppedMs).toFixed(1));
    } catch (_) {}
    try {
      if (typeof globalThis.__pmjsOverloadDiscontinuities === 'number') {
        globalThis.__pmjsOverloadDiscontinuities += 1;
      } else {
        globalThis.__pmjsOverloadDiscontinuities = 1;
      }
    } catch (_) {}
  }

  // Reviewed MV 1.6.1 implementation; retain exact LF and CRLF forms.
  var reviewedUpdateSource = `function() {
    if (Utils.isMobileSafari()) {
        this.changeScene();
        this.updateScene();
    } else {
        var newTime = this._getTimeInMsWithoutMobileSafari();
        var fTime = (newTime - this._currentTime) / 1000;
        if (fTime > 0.25) fTime = 0.25;
        this._currentTime = newTime;
        this._accumulator += fTime;
        while (this._accumulator >= this._deltaTime) {
            this.updateInputData();
            this.changeScene();
            this.updateScene();
            this._accumulator -= this._deltaTime;
        }
    }
    this.renderScene();
    this.requestUpdate();
}`;

  var reviewedUpdateSources = [reviewedUpdateSource, reviewedUpdateSource.replace(/\n/g, '\r\n')];

  function pmjsMvRecognizesUpdateMain(fn) {
    return PMJS.methods.matchesSource(fn, reviewedUpdateSources);
  }

  function pmjsMvRefuseTimingContract(reason) {
    try {
      var current = SceneManager.updateMain;
      if (current && !current._pmjsTimingRefused) {
        current._pmjsTimingRefused = true;
        console.log('[pmjs] timing-contract refused: ' + reason +
          ' (updateMain left untouched; logic runs per presentation)');
      }
    } catch (_) {}
    try {
      globalThis.__pmjsTimingFallback = reason;
    } catch (_) {}
  }

  function pmjsMvInstallTimingContract(options) {
    if (!PMJS.optimizations.isEnabled(timingOptimizationId)) return false;
    if (typeof SceneManager === 'undefined' || !SceneManager) {
      PMJS.optimizations.reportFallback(timingOptimizationId, 'SceneManager unavailable');
      return false;
    }
    if (typeof SceneManager.updateMain !== 'function') {
      PMJS.optimizations.reportFallback(timingOptimizationId, 'SceneManager.updateMain unavailable');
      return false;
    }
    if (SceneManager.updateMain._pmjsTimingWrapped) return true;
    if (SceneManager.updateMain._pmjsTimingRefused) return false;
    if (!pmjsMvRecognizesUpdateMain(SceneManager.updateMain)) {
      pmjsMvRefuseTimingContract('unrecognized-updateMain');
      PMJS.optimizations.refuse(timingOptimizationId,
        'unrecognized SceneManager.updateMain composition');
      return false;
    }
    if (typeof SceneManager.resume !== 'function') {
      pmjsMvRefuseTimingContract('missing-resume');
      PMJS.optimizations.refuse(timingOptimizationId, 'missing SceneManager.resume');
      return false;
    }
    if (SceneManager._deltaTime !== 1 / PMJS_MV_LOGIC_HZ) {
      pmjsMvRefuseTimingContract('modified-deltaTime');
      PMJS.optimizations.refuse(timingOptimizationId, 'modified SceneManager._deltaTime');
      return false;
    }
    var original = SceneManager.updateMain;
    var gate = pmjsMvCreateStepGate(options);
    var clockGetter = '_getTimeInMsWithoutMobileSafari';
    function wrappedUpdateMain() {
      var scene = this;
      var configuredHz = globalThis.__pmjsTimingConfig && globalThis.__pmjsTimingConfig.renderHz;
      if ((!options || options.renderHz === undefined) && typeof configuredHz === 'number' &&
          configuredHz >= 0 && configuredHz !== gate.renderHz) {
        gate.renderHz = configuredHz;
        gate.slotMs = configuredHz > 0 ? 1000 / configuredHz : 0;
      }
      if (scene._deltaTime !== 1 / PMJS_MV_LOGIC_HZ) {
        gate.clockMs = null;
        gate.accMs = 0;
        PMJS.optimizations.reportFallback(timingOptimizationId, 'modified SceneManager._deltaTime');
        return original.apply(scene, arguments);
      }
      var nowMs = performance.now();
      var savedGetter = scene[clockGetter];
      var fed = false;
      try {
        // Stock calls this clock only in its accumulator branch. Leave the
        // Mobile Safari branch and its platform-detection calls untouched.
        scene[clockGetter] = function() {
          var gated = pmjsMvGateSteps(gate, nowMs);
          scene._currentTime = nowMs;
          scene._accumulator = gated.feedMs / 1000;
          if (gated.overload || gated.droppedMs > 0) pmjsMvReportOverload(gated.droppedMs);
          fed = true;
          return nowMs;
        };
        return original.apply(scene, arguments);
      } finally {
        scene[clockGetter] = savedGetter;
        if (!fed) {
          gate.clockMs = null;
          gate.accMs = 0;
          PMJS.optimizations.reportFallback(timingOptimizationId, 'Mobile Safari timing branch');
        }
      }
    }
    wrappedUpdateMain._pmjsTimingWrapped = true;
    SceneManager.updateMain = wrappedUpdateMain;
    if (SceneManager.resume._pmjsTimingResumeWrapped) {
      SceneManager.resume._pmjsTimingGate = gate;
    } else {
      var originalResume = SceneManager.resume;
      function wrappedResume() {
        var result = originalResume.apply(this, arguments);
        pmjsMvResetStepGate(wrappedResume._pmjsTimingGate, performance.now());
        return result;
      }
      wrappedResume._pmjsTimingResumeWrapped = true;
      wrappedResume._pmjsTimingGate = gate;
      SceneManager.resume = wrappedResume;
    }
    return true;
  }

  globalThis.pmjsMvInstallTimingContract = pmjsMvInstallTimingContract;
})();
// END js/pmjs-mv/timing.js

// BEGIN js/pmjs-mv/render-prepare.js
function prepareNativeMvWindowTransforms(node) {
  if (!node || !node.visible) return;
  if (typeof Window === 'function' && node instanceof Window) {
    node._updateCursor();
    node._updateArrows();
    node._updatePauseSign();
    node._updateContents();
  }
  var children = node.children || [];
  for (var index = 0; index < children.length; index++) {
    prepareNativeMvWindowTransforms(children[index]);
  }
}

function prepareNativeMvSceneNode(node, transformsPrepared, transformKind) {
  if (typeof WindowLayer === 'function' && node instanceof WindowLayer &&
      node.filterArea && typeof node.filterArea.copy === 'function') {
    node.filterArea.copy(node);
  }
  if (!transformsPrepared && typeof Tilemap === 'function' && node instanceof Tilemap) {
    if (!transformKind && typeof node._pmjsPrepareTiles === 'function' && node._pmjsPrepareTiles()) return;
    var rounded = transformKind === 'Tilemap' || node.roundPixels;
    var ox = rounded ? Math.floor(node.origin.x) : node.origin.x;
    var oy = rounded ? Math.floor(node.origin.y) : node.origin.y;
    var startX = Math.floor((ox - node._margin) / node._tileWidth);
    var startY = Math.floor((oy - node._margin) / node._tileHeight);
    node._updateLayerPositions(startX, startY);
    var animationChanged = transformKind !== 'ShaderTilemap' &&
      (transformKind === 'Tilemap' || node._lastAnimationFrame !== undefined) &&
      node._lastAnimationFrame !== node.animationFrame;
    var indexedAnimation = node._pmjsIndexedAnimation === true &&
      typeof node._paintAnimTiles === 'function';
    var fullRepaint = node._needsRepaint ||
      node._lastStartX !== startX || node._lastStartY !== startY;
    if (fullRepaint || (!indexedAnimation && animationChanged)) {
      if (transformKind !== 'ShaderTilemap' &&
          (transformKind === 'Tilemap' || node._lastAnimationFrame !== undefined)) {
        node._frameUpdated = animationChanged;
        node._lastAnimationFrame = node.animationFrame;
      }
      node._lastStartX = startX;
      node._lastStartY = startY;
      node._paintAllTiles(startX, startY);
      node._needsRepaint = false;
      nativeTileRebuilds++;
    } else if (indexedAnimation) {
      if (node._lastAnimationFrame !== undefined) {
        node._frameUpdated = animationChanged;
        node._lastAnimationFrame = node.animationFrame;
      }
      if (node._needsAnimRepaint && node._pmjsChangedAnimKeys) {
        var pending = node._pmjsChangedAnimKeys;
        node._pmjsChangedAnimKeys = null;
        node._needsAnimRepaint = false;
        node._paintAnimTiles(pending);
      }
    }
    node._sortChildren();
  }
}
// END js/pmjs-mv/render-prepare.js

// BEGIN js/pmjs-mv/images.js
function pmjsBitmapRequestImageWrap() {  return function(guestRequestImage) {
    var wrapped = function() {
      var previousImage = this._image;
      var result = guestRequestImage.apply(this, arguments);
      if (typeof NativeImage !== 'undefined' && previousImage &&
          previousImage !== this._image &&
          previousImage instanceof NativeImage) {
        try { previousImage.src = ''; } catch (_) {}
      }
      return result;
    };
    wrapped._pmjsNativeImageRelease = true;
    return wrapped;
  };
}

function pmjsBitmapClearImgInstanceWrap() {
  return function(guestClearImgInstance) {
    var wrapped = function() {
      try {
        if (this._image && this._image instanceof NativeImage) {
          try { this._image.src = ''; } catch (_) {}
        }
      } catch (_) {}
      return guestClearImgInstance.apply(this, arguments);
    };
    wrapped._pmjsNativeImageRelease = true;
    return wrapped;
  };
}

if (typeof ImageCache !== 'undefined') {
  var gameRequestedImageCachePixels = Number(ImageCache.limit);
  if (!Number.isFinite(gameRequestedImageCachePixels) ||
      gameRequestedImageCachePixels < 0) gameRequestedImageCachePixels = 0;
  var configuredImageCacheMaxPixels = Number(PMJS.config.imageCacheMaxPixels || 0);
  try {
    var environmentImageCacheMaxPixels = Number(
      NativeHost.runtime.env('PMJS_IMAGE_CACHE_MAX_PIXELS') || 0);
    if (Number.isSafeInteger(environmentImageCacheMaxPixels) &&
        environmentImageCacheMaxPixels > 0) {
      configuredImageCacheMaxPixels = environmentImageCacheMaxPixels;
    }
  } catch (_) {}
  if (!Number.isSafeInteger(configuredImageCacheMaxPixels) ||
      configuredImageCacheMaxPixels <= 0) configuredImageCacheMaxPixels = 0;
  var effectiveImageCachePixels = function() {
    if (!configuredImageCacheMaxPixels) return gameRequestedImageCachePixels;
    return Math.min(gameRequestedImageCachePixels, configuredImageCacheMaxPixels);
  };
  Object.defineProperty(ImageCache, 'limit', {
    configurable: true,
    enumerable: true,
    get: effectiveImageCachePixels,
    set: function(value) {
      value = Number(value);
      if (Number.isFinite(value) && value >= 0) gameRequestedImageCachePixels = value;
    }
  });
}

// Pending images must be held by MV's ImageCache. Once a Bitmap becomes ready,
// coalesce cache reconsideration so a burst of async decodes causes one scan.
var pmjsImageCacheTrimPending = false;
function pmjsScheduleImageCacheTrim() {
  if (pmjsImageCacheTrimPending) return;
  pmjsImageCacheTrimPending = true;
  Promise.resolve().then(function() {
    pmjsImageCacheTrimPending = false;
    try {
      if (typeof ImageManager !== 'undefined' && ImageManager._imageCache &&
          typeof ImageManager._imageCache._truncateCache === 'function') {
        ImageManager._imageCache._truncateCache();
      }
    } catch (error) {
      PMJS.compat.hit('imageCache.completionTrimError', error && error.message || '');
    }
  });
}
PMJS.images.onLoadComplete(pmjsScheduleImageCacheTrim);

PMJS.mv = PMJS.mv || {};
PMJS.mv.bitmap = PMJS.mv.bitmap || {};
// Preserve the stock request and native ownership for file-backed plugin adapters.
PMJS.mv.bitmap.requestImageFile = pmjsBitmapRequestImageWrap()(Bitmap.prototype._requestImage);

(function pmjsRegisterBitmapImageHooks() {
  var methods = globalThis.PMJS && globalThis.PMJS.methods;
  if (!methods || typeof methods.wrap !== 'function') return;
  methods.wrap({
    key: 'Decrypter.decryptImg',
    id: 'pmjs.mv.prepared-decryption',
    getTarget: function() { return typeof Decrypter !== 'undefined' && Decrypter || null; },
    method: 'decryptImg',
    wrap: function(guestDecrypt) {
      // Reviewed MV 1.6.1 decryptor; only its exact LF/CRLF forms qualify.
      var reviewed = `function(url, bitmap) {
    url = this.extToEncryptExt(url);

    var requestFile = new XMLHttpRequest();
    requestFile.open("GET", url);
    requestFile.responseType = "arraybuffer";
    requestFile.send();

    requestFile.onload = function () {
        if(this.status < Decrypter._xhrOk) {
            var arrayBuffer = Decrypter.decryptArrayBuffer(requestFile.response);
            bitmap._image.src = Decrypter.createBlobUrl(arrayBuffer);
            bitmap._image.addEventListener('load', bitmap._loadListener = Bitmap.prototype._onLoad.bind(bitmap));
            bitmap._image.addEventListener('error', bitmap._errorListener = bitmap._loader || Bitmap.prototype._onError.bind(bitmap));
        }
    };

    requestFile.onerror = function () {
        if (bitmap._loader) {
            bitmap._loader();
        } else {
            bitmap._onError();
        }
    };
}`;
      if (!methods.matchesSource(guestDecrypt, [reviewed, reviewed.replace(/\n/g, '\r\n')])) return guestDecrypt;
      return function(url, bitmap) {
        var path = decodeResourceUrlPath(url)
          .replace(/^file:\/\/\/game\//, '').replace(/^\.\//, '');
        if (!NativeHost.assets || typeof NativeHost.assets.hasDecrypted !== 'function' ||
            !NativeHost.assets.hasDecrypted(path)) return guestDecrypt.apply(this, arguments);
        var decrypter = this;
        var args = arguments;
        var image = bitmap._image;
        var guestOnLoad = Bitmap.prototype._onLoad;
        function detach() {
          image.removeEventListener('load', onLoad);
          image.removeEventListener('error', onError);
        }
        function onLoad() {
          detach();
          if (bitmap._image === image) return guestOnLoad.apply(bitmap, arguments);
        }
        function onError() {
          detach();
          if (bitmap._image === image) return guestDecrypt.apply(decrypter, args);
        }
        image.addEventListener('load', bitmap._loadListener = onLoad);
        image.addEventListener('error', bitmap._errorListener = onError);
        image.src = url;
      };
    }
  });
  methods.wrap({
    key: 'Bitmap._requestImage',
    id: 'pmjs.mv.native-image-release',
    getTarget: function() {
      return (typeof Bitmap !== 'undefined' && Bitmap.prototype) || null;
    },
    method: '_requestImage',
    wrap: pmjsBitmapRequestImageWrap()
  });
  methods.wrap({
    key: 'Bitmap._clearImgInstance',
    id: 'pmjs.mv.native-image-release',
    getTarget: function() {
      return (typeof Bitmap !== 'undefined' && Bitmap.prototype) || null;
    },
    method: '_clearImgInstance',
    wrap: pmjsBitmapClearImgInstanceWrap()
  });
  methods.wrap({
    key: 'Bitmap._onLoad',
    id: 'pmjs.mv.image-cache-trim',
    getTarget: function() {
      return (typeof Bitmap !== 'undefined' && Bitmap.prototype) || null;
    },
    method: '_onLoad',
    wrap: function(guestOnLoad) {
      var wrapped = function() {
        var result = guestOnLoad.apply(this, arguments);
        pmjsScheduleImageCacheTrim();
        return result;
      };
      wrapped._pmjsImageCacheTrim = true;
      return wrapped;
    }
  });
})();

PMJS.methods.wrap({
  key: 'Scene_Map.terminate',
  id: 'pmjs.mv.native-scene-resources',
  getTarget: function() {
    return typeof Scene_Map !== 'undefined' && Scene_Map.prototype || null;
  },
  method: 'terminate',
  wrap: function(guestTerminate) {
    return function() {
      var result = guestTerminate.apply(this, arguments);
      PMJS.pixi4.releaseSceneResources(this._spriteset);
      return result;
    };
  }
});
if (typeof SceneManager !== 'function' || typeof DataManager !== 'function' ||
    typeof Game_Map !== 'function' || typeof Scene_Boot !== 'function' ||
    typeof Spriteset_Map !== 'function' || typeof Window_Base !== 'function') {
  throw new Error('RPG Maker launch units did not initialize');
}
nativeBootPhase('rpg-launch-units-loaded');
// END js/pmjs-mv/images.js

// BEGIN js/pmjs-rpgmaker/map-images.js
'use strict';

(function() {
  var methods = PMJS.methods;
  var reviewedBitmapLoad = ImageManager.loadBitmapFromUrl;
  var crypto = globalThis.__pmjsBuiltinRequire('crypto');
  var mz = typeof ShaderTilemap === 'undefined';
  var producers = mz ? ['_addNormalTile', '_addAutotile', '_addTableEdge', '_isTableTile'] :
    ['_drawNormalTile', '_drawAutotile', '_drawTableEdge', '_isTableTile'];
  var reviewed = producers.map(function(name) { return [Tilemap.prototype, name, Tilemap.prototype[name]]; });
  var producerContract = crypto.createHash('sha256').update(JSON.stringify(producers.map(function(name) {
    return typeof Tilemap.prototype[name] === 'function' ? methods.sourceOf(Tilemap.prototype[name]) : null;
  }))).digest('hex');
  var reviewedProducerContract = mz ? producerContract === '68c2143a9a120a448e3cb88e95aeb981ee3d1afca128a9eef04f30d36412115b' :
    producerContract === '7b711e244ab4120a34c90994cc9752f36d72b8fc94a0d428f3bd33936a817fff';
  if (!mz) {
    var shaderProducers = ['_drawNormalTile', '_drawAutotile', '_drawTableEdge'];
    var shaderContract = crypto.createHash('sha256').update(JSON.stringify(shaderProducers.map(function(name) {
      return typeof ShaderTilemap.prototype[name] === 'function' ? methods.sourceOf(ShaderTilemap.prototype[name]) : null;
    }))).digest('hex');
    reviewedProducerContract = reviewedProducerContract && shaderContract === '2829c68a0d2b1dff64ac1afca9b47ab01c8a0f13ef9aed1276435daf4c00b02f';
    shaderProducers.forEach(function(name) { reviewed.push([ShaderTilemap.prototype, name, ShaderTilemap.prototype[name]]); });
  }
  var stats = { selected: 0, refused: 0, unscoped: 0, reasons: Object.create(null) };
  function refuse(reason) { stats.refused++; stats.reasons[reason] = (stats.reasons[reason] || 0)+1; return ''; }
  function stale(reason) {
    if (typeof NativeHost.assets.invalidateMapCatalog === 'function') NativeHost.assets.invalidateMapCatalog($gameMap.mapId());
    return refuse(reason);
  }
  function hash(value) { return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex'); }
  function selected() {
    if (!NativeHost.assets.mapPreparationEnabled || typeof $gameMap === 'undefined' || !$gameMap ||
        typeof $dataMap === 'undefined' || !$dataMap) return '';
    var entry = (NativeHost.assets.preparedMapIndex || {})[$gameMap.mapId()];
    if (!entry) return '';
    var currentTiled = typeof $gameMap.isTiledMap === 'function' && $gameMap.isTiledMap();
    if (Boolean(currentTiled) !== (entry.renderer === 'tiled')) return stale('map-renderer-changed');
    if (entry.renderer === 'tiled') {
      var data = $gameMap.tiledData;
      var contract = PMJS.maps.tiledContract && PMJS.maps.tiledContract(data);
      if (contract !== true) return refuse(typeof contract === 'string' ? contract : 'unreviewed-tiled-methods');
      return hash(data) === entry.contractHash ? entry.identity : stale('tiled-content-changed');
    }
    if (!reviewedProducerContract) return refuse('unreviewed-tile-producers');
    for (var method of reviewed) if (method[0][method[1]] !== method[2]) return refuse('tile-producer-changed:'+method[1]);
    var tileset = $gameMap.tileset(), width = $gameMap.tileWidth(), height = $gameMap.tileHeight();
      var contract = { width: $dataMap.width, height: $dataMap.height, data: $dataMap.data, tilesetId: $dataMap.tilesetId, scrollType: $dataMap.scrollType,
        events: ($dataMap.events || []).map(function(event) { return event && (event.pages || []).map(function(page) {
          return page.image && page.image.tileId || 0;
        }); }), tilesetNames: tileset.tilesetNames, flags: tileset.flags, tileWidth: width, tileHeight: height };
    return hash(contract) === entry.contractHash ? entry.identity : stale('map-contract-changed');
  }
  // Maps load every tileset they name, including ones no tile uses (Tiled maps commonly list
  // shared sheets). Those images are not in the prepared set, so loading them in its scope only
  // reached the native "source changed" check and discarded the catalog. Load them unscoped.
  function selectedFor(source) {
    var identity = selected();
    if (!identity) return '';
    var entry = NativeHost.assets.preparedMapIndex[$gameMap.mapId()];
    if (source && Array.isArray(entry.sources) && entry.sources.indexOf(source) < 0) {
      stats.unscoped++;
      return '';
    }
    return identity;
  }
  function scope(identity, callback) {
    var previous = PMJS.images.preparedTileSet;
    PMJS.images.preparedTileSet = identity;
    try { return callback(); } finally { PMJS.images.preparedTileSet = previous; }
  }
  PMJS.maps = { selected: selected, scope: scope, stats: stats };
  methods.wrap({ key: 'ImageManager.loadTileset', id: 'pmjs.map-image-context',
    getTarget: function() { return ImageManager; }, method: 'loadTileset',
    wrap: function(original) {
      return function(filename, hue) {
        var self = this, args = arguments;
        var identity = hue ? '' : selectedFor(filename ? 'img/tilesets/'+filename+'.png' : '');
        if (identity) stats.selected++;
        return scope(identity, function() {
          var bitmap = original.apply(self, args);
          if (bitmap && identity) bitmap._pmjsPreparedTileSet = identity;
          return bitmap;
        });
      };
    }
  });
  methods.wrap({ key: 'ImageManager.loadParserTileset', id: 'pmjs.map-tiled-image-context',
    getTarget: function() { return ImageManager; }, method: 'loadParserTileset',
    wrap: function(original) {
      return function(filename, hue) {
        // YED_Tiled loads 'img/tilesets/' plus the last path segment; the compiler names sources alike.
        var self = this, args = arguments;
        var identity = hue ? '' : selectedFor(filename ? 'img/tilesets/'+String(filename).split('/').pop() : '');
        if (identity) stats.selected++;
        return scope(identity, function() {
          var bitmap = original.apply(self, args);
          if (bitmap && identity) bitmap._pmjsPreparedTileSet = identity;
          return bitmap;
        });
      };
    }
  });
  if (!mz) methods.wrap({ key: 'ImageManager._generateCacheKey', id: 'pmjs.map-image-cache-key',
    getTarget: function() { return ImageManager; }, method: '_generateCacheKey',
    wrap: function(original) {
      return function() {
        return original.apply(this, arguments)+(PMJS.images.preparedTileSet ? '#pmjs-tile-set='+PMJS.images.preparedTileSet : '');
      };
    }
  });
  else methods.wrap({ key: 'ImageManager.loadBitmapFromUrl', id: 'pmjs.map-image-cache-key',
    getTarget: function() { return ImageManager; }, method: 'loadBitmapFromUrl',
    wrap: function(original) {
      var reviewedLoad = reviewedBitmapLoad;
      return function(url) {
        var identity = PMJS.images.preparedTileSet;
        if (!identity || original !== reviewedLoad || !url.startsWith('img/tilesets/')) {
          var self = this, args = arguments;
          return scope('', function() { return original.apply(self, args); });
        }
        var key = url+'#pmjs-tile-set='+identity;
        if (!this._cache[key]) this._cache[key] = Bitmap.load(url);
        return this._cache[key];
      };
    }
  });
  var requestMethod = mz ? '_startLoading' : '_requestImage';
  methods.wrap({ key: 'Bitmap.'+requestMethod+'.tile-context', id: 'pmjs.map-image-retry',
    getTarget: function() { return Bitmap.prototype; }, method: requestMethod,
    wrap: function(original) {
      return function() {
        var self = this, args = arguments, identity = this._pmjsPreparedTileSet || PMJS.images.preparedTileSet || '';
        return scope(identity, function() { return original.apply(self, args); });
      };
    }
  });
})();
// END js/pmjs-rpgmaker/map-images.js

// BEGIN js/pmjs-mv/storage.js
function installNativeStorageManager() {
  if (!NativeHost.storage || !globalThis.StorageManager) return;
  if (StorageManager._pmjsLoadPatched && StorageManager._pmjsExistsPatched) return;
  StorageManager.isLocalMode = function() { return true; };
  // Filename selection remains guest-owned; stock and plugins resolve it through
  // the relocated directory.
  StorageManager.localFileDirectoryPath = function() { return '/save/'; };
  if (typeof StorageManager.webStorageKey !== 'function') {
    StorageManager.webStorageKey = function(savefileId) {
      return 'RPG File' + savefileId;
    };
  }

  if (typeof PMJS !== 'undefined' && PMJS.optimizations &&
      typeof PMJS.optimizations.register === 'function') {
    PMJS.optimizations.register({
      id: 'storage.read-burst-coalesce',
      owner: 'pmjs-mv',
      fallback: 'Direct disk reads and decompressions for every StorageManager query'
    });
  }

  // Coalesces immutable reads within a synchronous turn, until the next
  // microtask checkpoint. Lives underneath the plugin-observable surface, so
  // plugin wrappers always run; only physical reads underneath coalesce.
  var readBurst = null;
  var clearScheduled = false;

  function currentReadBurst() {
    if (!PMJS.optimizations.isEnabled('storage.read-burst-coalesce')) {
      return null;
    }
    var storageGeneration = NativeHost.storage.generation();
    if (!readBurst || readBurst.generation !== storageGeneration) {
      readBurst = {
        generation: storageGeneration,
        loads: Object.create(null),
        exists: Object.create(null)
      };
    }
    if (!clearScheduled) {
      clearScheduled = true;
      var schedule = typeof queueMicrotask === 'function'
        ? queueMicrotask
        : (typeof Promise === 'function'
            ? function(fn) { Promise.resolve().then(fn); }
            : function(fn) { setTimeout(fn, 0); });
      schedule(function() {
        readBurst = null;
        clearScheduled = false;
      });
    }
    return readBurst;
  }

  function normalizeStoragePath(filePath) {
    if (!filePath) return '';
    filePath = String(filePath).replace(/\\/g, '/');
    return filePath.indexOf('/save/') === 0 ? filePath.slice(6) : filePath;
  }

  function hasBurstEntry(cache, key) {
    return Object.prototype.hasOwnProperty.call(cache, key);
  }

  // Keyed by storage path, not savefileId. Decoding remains guest-observable.
  function pmjsReadDecompressed(storagePath) {
    var burst = currentReadBurst();
    var raw;
    if (burst && storagePath && hasBurstEntry(burst.loads, storagePath)) {
      raw = burst.loads[storagePath];
    } else {
      raw = NativeHost.storage.readText(storagePath);
      if (burst && storagePath) burst.loads[storagePath] = raw;
    }
    return raw === null ? null : LZString.decompressFromBase64(raw);
  }

  // Null content may recover from a backup; read/decompression errors propagate.
  function pmjsReadLocalSave(savefileId) {
    var storagePath = normalizeStoragePath(this.localFilePath(savefileId));
    var primary = pmjsReadDecompressed(storagePath);
    if (primary !== null) return primary;
    if (pmjsCachedStorageExists(storagePath + '.bak') &&
        !pmjsCachedStorageExists(storagePath + '.deleted')) {
      return pmjsReadDecompressed(storagePath + '.bak');
    }
    return null;
  }

  function pmjsCachedStorageExists(storagePath) {
    var burst = currentReadBurst();
    if (burst && storagePath && hasBurstEntry(burst.exists, storagePath)) {
      return burst.exists[storagePath];
    }
    var result = NativeHost.storage.exists(storagePath);
    if (burst && storagePath) {
      burst.exists[storagePath] = result;
    }
    return result;
  }

  function pmjsLocalSaveExists(savefileId) {
    var storagePath = normalizeStoragePath(this.localFilePath(savefileId));
    return pmjsCachedStorageExists(storagePath) ||
      (pmjsCachedStorageExists(storagePath + '.bak') &&
        !pmjsCachedStorageExists(storagePath + '.deleted'));
  }

  // Keep rollback backups, but distinguish deliberate deletion from interrupted
  // writes across restarts. A successful save or restore revives the slot.
  if (typeof StorageManager.removeLocalFile === 'function') {
    var removeLocalFile = StorageManager.removeLocalFile;
    StorageManager.removeLocalFile = function(savefileId) {
      var storagePath = normalizeStoragePath(this.localFilePath(savefileId));
      NativeHost.storage.writeText(storagePath + '.deleted', '');
      return removeLocalFile.apply(this, arguments);
    };
  }
  ['saveToLocalFile', 'restoreBackup'].forEach(function(method) {
    if (typeof StorageManager[method] !== 'function') return;
    var original = StorageManager[method];
    StorageManager[method] = function(savefileId) {
      var result = original.apply(this, arguments);
      var storagePath = normalizeStoragePath(this.localFilePath(savefileId));
      if (NativeHost.storage.exists(storagePath)) {
        NativeHost.storage.remove(storagePath + '.deleted');
      }
      return result;
    };
  });

  if (typeof StorageManager.loadFromLocalFile === 'function' &&
      !StorageManager._pmjsLoadPatched) {
    StorageManager.loadFromLocalFile = function(savefileId) {
      return pmjsReadLocalSave.call(this, savefileId);
    };
    StorageManager._pmjsLoadPatched = true;
  }
  if (typeof StorageManager.localFileExists === 'function' &&
      !StorageManager._pmjsExistsPatched) {
    StorageManager.localFileExists = function(savefileId) {
      return pmjsLocalSaveExists.call(this, savefileId);
    };
    StorageManager._pmjsExistsPatched = true;
  }
}
// END js/pmjs-mv/storage.js

// BEGIN js/pmjs-mv/jsonex.js
// Stock MV JsonEx deletes temporary metadata, leaving V8 objects in dictionary
// mode. Serialize data-only copies and rebuild parsed objects to keep them fast;
// graphs with serialization hooks use stock behavior on the original objects.
var PMJS_JSONEX_STOCK = {
  stringify: ['f828473f50eb89841799e5931d5afb03a48be61ecce223823b432ed4ddf8d8a0',
    '676cc734383dfcfd9f888bd6f9333a51a616fd5d923cc82d02b83a3d44a17e6c'],
  parse: ['73b2d0010667280feea4478bee3525547e336af3be36433872315e100c95204f',
    '2db7c10add1f3d23f6a2a5875998fc555a68cea248e9c1fb548210b108a174f3'],
  _encode: ['250424483d8681b975cd188c4f6636664db6101c532d9058b240ce623c151255',
    'd376d63eca747a22f6dfca40f010c05dea595b46ee800766fb8b396d4f9e6542'],
  _decode: ['a72730ac0df340c3bc74223ab1ac52461dc14bb04fb67d038a13c88b2161cdc5',
    '45cffbf6be498b80c40d41fad6f1c04e7138ceecc8dd03b3624360d3f120f6b6'],
  _cleanMetadata: ['8f5fa23992a701049c8f7309049c70e12480df3e616b452c4da89f51cb6266d2',
    '57729a719060c2913b865615d3addf627573478f50f9e9fce168323ecad040c0'],
  _generateId: ['4c9a57207fe56570b60f49dac5c8f88abd883596e18a4fa5b1c778d8fdb44ea2',
    '6da6d3cc080b9777c45a24cc01f63b3c22f3baaa5f192aa2f44e7ef7212cc28e'],
  _restoreCircularReference: ['ed4778a641450f2ea7cfa4a163019ff7c3ef43bec7caa8311b93760dcef24063',
    '7304f7df5809da8c465fc2f5a2bef57d65be6cfc9148193365409b7f72721aec'],
  _linkCircularReference: ['c38de3cdcdeab65a3df36b7b71a6a62c1759471c29677582fe691bbab8dd55be',
    '92b713f2b1d0ca4fc04dee74575d351d36afe06baf9b334f810f658b063d40f5'],
  _getConstructorName: ['99e080a5df92817913e65bcfc037249b66c80a6dade7fe52058966ae3b5be888',
    '923d1aec5ae3259b69b649f24b6bdeaef1ed2a99dcdd7299da5bcc9a6119e2bf'],
  _resetPrototype: ['21188628e16c1de249324501336e80828670528e7c72944020ea81919321dcd3',
    '57508b7f76ad66758448b83656dd677cfbbc111b3c457e797d13afacf1a75e46']
};

// Capture these before game scripts can replace serialization hooks.
var PMJS_JSONEX_INTRINSICS = {
  parse: JSON.parse, stringify: JSON.stringify,
  dateJSON: Date.prototype.toJSON, dateValue: Date.prototype.valueOf,
  dateISO: Date.prototype.toISOString, datePrimitive: Date.prototype[Symbol.toPrimitive],
  hasOwn: Object.prototype.hasOwnProperty, setPrototypeOf: Object.setPrototypeOf
};

function installNativeJsonEx() {
  var JsonEx = globalThis.JsonEx;
  if (!JsonEx || typeof JsonEx.stringify !== 'function' || JsonEx._pmjsFastObjects) return;
  var id = 'storage.jsonex-fast-objects';
  PMJS.optimizations.register({ id: id, owner: 'pmjs-mv',
    fallback: 'Stock JsonEx serializes and decodes game objects in place' });
  for (var name in PMJS_JSONEX_STOCK) {
    if (!PMJS.methods.matchesSource(JsonEx[name], PMJS_JSONEX_STOCK[name])) {
      PMJS.optimizations.refuse(id, 'JsonEx.' + name + ' is not the stock MV 1.6 source');
      return;
    }
  }
  if (!PMJS.optimizations.isEnabled(id)) return;

  var methods = {};
  for (var name in PMJS_JSONEX_STOCK) methods[name] = JsonEx[name];
  var native = PMJS_JSONEX_INTRINSICS;
  var objectTag = Object.prototype.toString;
  var isProxy = __pmjsBuiltinRequire('util').types.isProxy;
  var unsupported = {};
  var hookNames = ['toJSON', 'constructor', 'hasOwnProperty', '@', '@c', 'valueOf', 'toISOString', Symbol.toPrimitive, Symbol.toStringTag];

  function copyGraph(value, copies, checkedPrototypes, depth) {
    if (depth >= JsonEx.maxDepth) return unsupported;
    if (typeof value === 'function') return unsupported;
    if (!value || typeof value !== 'object') return value;
    if (copies.has(value)) return copies.get(value);
    if (isProxy(value) || !Object.isExtensible(value)) return unsupported;
    for (var proto = Object.getPrototypeOf(value); proto; proto = Object.getPrototypeOf(proto)) {
      if (checkedPrototypes.has(proto)) break;
      if (isProxy(proto)) return unsupported;
      for (var index = 0; index < hookNames.length; index++) {
        var descriptor = Object.getOwnPropertyDescriptor(proto, hookNames[index]);
        if (descriptor && !('value' in descriptor)) return unsupported;
        if (descriptor && hookNames[index] === 'constructor') {
          var constructor = descriptor.value;
          var nameDescriptor = typeof constructor === 'function' && !isProxy(constructor) &&
            Object.getOwnPropertyDescriptor(constructor, 'name');
          if (!nameDescriptor || !('value' in nameDescriptor) ||
              typeof nameDescriptor.value !== 'string') return unsupported;
        }
      }
      checkedPrototypes.add(proto);
    }
    if (native.hasOwn.call(value, '@') || native.hasOwn.call(value, '@c')) return unsupported;
    var keys = Reflect.ownKeys(value);
    var fields = new Array(keys.length);
    for (var index = 0; index < keys.length; index++) {
      var field = Object.getOwnPropertyDescriptor(value, keys[index]);
      if (!('value' in field)) return unsupported;
      fields[index] = field;
    }
    var tag = objectTag.call(value);
    if (typeof value.toJSON === 'function' && !(tag === '[object Date]' &&
        value.toJSON === native.dateJSON && value.valueOf === native.dateValue &&
        value.toISOString === native.dateISO &&
        value[Symbol.toPrimitive] === native.datePrimitive)) return unsupported;
    if (tag !== '[object Object]' && tag !== '[object Array]') {
      return keys.length ? unsupported : value;
    }
    if (Symbol.toStringTag in value) return unsupported;
    if (value.hasOwnProperty !== Object.prototype.hasOwnProperty) return unsupported;
    var copy = tag === '[object Array]' ?
      Object.setPrototypeOf(new Array(value.length), null) : { ...value };
    copies.set(value, copy);
    for (var index = 0; index < keys.length; index++) {
      var field = fields[index];
      // Stock traversal ignores nonenumerable and symbol properties. Keep their
      // descriptors without walking arbitrary caches or other unsaved state.
      if (field.enumerable && typeof keys[index] === 'string') {
        field.value = copyGraph(field.value, copies, checkedPrototypes, depth + 2);
      }
      if (field.value === unsupported) return unsupported;
      if (field.enumerable && field.writable && field.configurable) {
        copy[keys[index]] = field.value;
      } else {
        Object.defineProperty(copy, keys[index], field);
      }
    }
    Object.setPrototypeOf(copy, Object.getPrototypeOf(value));
    return copy;
  }

  function copyParsedGraph(value, copies) {
    if (!value || typeof value !== 'object') return value;
    if (copies.has(value)) return copies.get(value);
    var copy = Array.isArray(value) ?
      Object.setPrototypeOf(new Array(value.length), null) :
      { ...value };
    copies.set(value, copy);
    var keys = Object.keys(value);
    for (var key of keys) copy[key] = copyParsedGraph(value[key], copies);
    Object.setPrototypeOf(copy, Object.getPrototypeOf(value));
    return copy;
  }

  function unchanged(receiver) {
    var hasOwn = Object.getOwnPropertyDescriptor(Object.prototype, 'hasOwnProperty');
    if (receiver !== JsonEx || JSON.parse !== native.parse || JSON.stringify !== native.stringify ||
        !hasOwn || !('value' in hasOwn) || hasOwn.value !== native.hasOwn ||
        Object.setPrototypeOf !== native.setPrototypeOf) return false;
    for (var name in methods) {
      if (name === 'parse' || name === 'stringify') continue;
      var descriptor = Object.getOwnPropertyDescriptor(JsonEx, name);
      if (!descriptor || descriptor.value !== methods[name]) return false;
    }
    return true;
  }

  function canDecodePrototype(proto, checked) {
    for (; proto; proto = Object.getPrototypeOf(proto)) {
      if (checked.has(proto)) break;
      if (isProxy(proto)) return false;
      for (var key of ['hasOwnProperty', '@', '@c', '@a', '@r', Symbol.toStringTag]) {
        var descriptor = Object.getOwnPropertyDescriptor(proto, key);
        if (!descriptor) continue;
        if (!('value' in descriptor) ||
            (key === 'hasOwnProperty' && descriptor.value !== native.hasOwn) ||
            key === '@a' || key === '@r') return false;
      }
      checked.add(proto);
    }
    return true;
  }

  // Inspect undecoded JSON before any restored prototype can run game code.
  // If a hook could retain a decoded object, return stock's original identities.
  function canRebuild(raw) {
    var pending = Object.setPrototypeOf([raw], null);
    var checked = new Set();
    while (pending.length) {
      var value = pending[pending.length - 1];
      pending.length--;
      if (!value || typeof value !== 'object') continue;
      // Check the original chain before reading inherited metadata.
      if (!canDecodePrototype(Object.getPrototypeOf(value), checked)) return false;
      for (var metadata of ['@c', '@r']) {
        if (Object.prototype.hasOwnProperty.call(value, metadata) &&
            (!Number.isSafeInteger(value[metadata]) || value[metadata] < 1)) return false;
      }
      var proto = Array.isArray(value) ? Array.prototype : Object.prototype;
      if (value['@']) {
        if (typeof value['@'] !== 'string') return false;
        var ctor = Object.getOwnPropertyDescriptor(globalThis, value['@']);
        if (!ctor || !('value' in ctor) || isProxy(ctor.value)) return false;
        var prototype = ctor.value && Object.getOwnPropertyDescriptor(ctor.value, 'prototype');
        if (!prototype || !('value' in prototype)) return false;
        proto = prototype.value;
      }
      if (!canDecodePrototype(proto, checked)) return false;
      if (Object.prototype.hasOwnProperty.call(value, 'hasOwnProperty')) return false;
      for (var key of Object.keys(value)) pending[pending.length] = value[key];
    }
    return true;
  }

  function fallback(operation, receiver, input, reason) {
    PMJS.optimizations.reportFallback(id, operation + ': ' + reason);
    return methods[operation].call(receiver, input);
  }

  JsonEx.stringify = function(object) {
    var depth = Object.getOwnPropertyDescriptor(JsonEx, 'maxDepth');
    var counter = Object.getOwnPropertyDescriptor(JsonEx, '_id');
    if (!unchanged(this) || !depth || typeof depth.value !== 'number' ||
        !counter || typeof counter.value !== 'number') {
      return fallback('stringify', this, object, 'modified serializer');
    }
    var copy = copyGraph(object, new Map(), new Set(), 1);
    if (copy === unsupported) return fallback('stringify', this, object, 'unsupported save graph');
    return methods.stringify.call(this, copy);
  };
  JsonEx.parse = function(json) {
    if (!unchanged(this) || typeof json !== 'string') {
      return fallback('parse', this, json, 'modified serializer or non-string input');
    }
    var raw = native.parse(json);
    if (!canRebuild(raw)) return fallback('parse', this, json, 'unsupported decoded graph');
    // The qualified stock parse sequence, reusing the graph inspected above.
    var circular = [], registry = {};
    var decoded = this._decode(raw, circular, registry);
    this._cleanMetadata(decoded);
    this._linkCircularReference(decoded, circular, registry);
    return copyParsedGraph(decoded, new Map());
  };
  JsonEx._pmjsFastObjects = true;
}
// END js/pmjs-mv/jsonex.js

// BEGIN js/pmjs-rpgmaker/platform.js
if (typeof SceneManager !== 'undefined') {
  if (PMJS.config.developmentMode) {
    SceneManager.catchException = function(error) { throw error; };
  }
}
// END js/pmjs-rpgmaker/platform.js

// BEGIN js/pmjs-mv/platform.js
Utils.canReadGameFiles = function() { return true; };

PMJS.methods.wrap({
  key: 'Graphics._onTouchEnd',
  id: 'pmjs.mv.video-input-unlock',
  getTarget: function() { return typeof Graphics !== 'undefined' ? Graphics : null; },
  method: '_onTouchEnd',
  wrap: function(guestTouchEnd) {
    return function() {
      // Native playback has no browser autoplay lock to release on first input.
      this._videoUnlocked = true;
      return guestTouchEnd.apply(this, arguments);
    };
  }
});
// END js/pmjs-mv/platform.js

// BEGIN js/pmjs-mv/diagnostics.js
function inspectPluginCompatibility() {
  if (!PMJS.compat.audit) return;
  var expected = {
    Bitmap: ['getPixel', 'getAlphaPixel', 'adjustTone', 'rotateHue', 'blur', 'snap'],
    Graphics: ['isWebGL', 'canUseSaturationBlend', 'isFontLoaded'],
    Input: ['update', 'isPressed', 'isTriggered', 'isRepeated', 'isLongPressed'],
    TouchInput: ['update', 'isPressed', 'isTriggered', 'isCancelled'],
    ImageCache: ['releaseItem', '_truncateCache'],
    Tilemap: ['_compareChildOrder', '_sortChildren', 'update'],
    Sprite_Character: ['update', 'updatePosition', 'updateBitmap', 'updateFrame'],
    Window_Base: ['update', 'convertEscapeCharacters', 'drawTextEx'],
    SceneManager: ['update', 'renderScene', 'isCurrentSceneStarted']
  };
  var expectedProperties = { Bitmap: ['paintOpacity'] };
  Object.keys(expected).forEach(function(className) {
    var constructor = globalThis[className];
    if (!constructor) {
      PMJS.compat.hit('compat.missingClass', className);
      return;
    }
    var prototype = constructor.prototype || constructor;
    expected[className].forEach(function(method) {
      if (typeof prototype[method] !== 'function' &&
          typeof constructor[method] !== 'function') {
        PMJS.compat.hit('compat.missingMethod', className + '.' + method);
      }
    });
    (expectedProperties[className] || []).forEach(function(property) {
      var owner = prototype;
      var descriptor = null;
      while (owner && !descriptor) {
        descriptor = Object.getOwnPropertyDescriptor(owner, property);
        owner = Object.getPrototypeOf(owner);
      }
      if (!descriptor && !(property in prototype) && !(property in constructor)) {
        PMJS.compat.hit('compat.missingProperty', className + '.' + property);
      }
    });
  });
}
PMJS.phases.on('afterPlugins', 'pmjs-mv.diagnostics', inspectPluginCompatibility);

(function() {
  if (NativeHost.runtime.env('PMJS_EVENT_DIAGNOSTICS') !== '1') return;
  var thresholdMs = 100;
  var repeatIntervalMs = 5000;
  var active = null;
  var mapBatch = null;
  var lastWarning = new WeakMap();

  function ownValue(object, name) {
    var descriptor = object && Object.getOwnPropertyDescriptor(object, name);
    return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined;
  }
  function commonEventId(list) {
    var events = globalThis.$dataCommonEvents;
    if (!Array.isArray(events)) return 0;
    for (var index = 1; index < events.length; index++) {
      var event = ownValue(events, String(index));
      if (ownValue(event, 'list') === list) return index;
    }
    return 0;
  }
  function report(stall, endedAt) {
    var hot = stall.hot;
    if (!hot) return;
    var previous = lastWarning.get(hot.interpreter);
    if (previous && previous.list === hot.list && endedAt - previous.at < repeatIntervalMs) return;
    lastWarning.set(hot.interpreter, { list: hot.list, at: endedAt });
    console.warn('[pmjs-mv] event-stall ' + JSON.stringify({
      map: ownValue(globalThis.$gameMap, '_mapId') || hot.map,
      event: hot.event, common: commonEventId(hot.list),
      index: hot.index, nextIndex: ownValue(hot.interpreter, '_index'),
      command: ownValue(ownValue(hot.list, String(hot.index)), 'code'),
      freezeChecks: stall.freezeChecks,
      elapsedMs: stall.eventMs, wallMs: endedAt - stall.startedAt, ownMs: hot.ownMs, depth: hot.depth
    }));
  }

  PMJS.methods.wrap({
    key: 'Game_Map.update',
    id: 'pmjs.mv.map-event-stall-diagnostics',
    getTarget: function() { return typeof Game_Map === 'function' ? Game_Map.prototype : null; },
    method: 'update',
    wrap: function(guestUpdate) {
      return function() {
        if (mapBatch) return guestUpdate.apply(this, arguments);
        var batch = { startedAt: performance.now(), eventMs: 0, freezeChecks: 0, hot: null };
        mapBatch = batch;
        try { return guestUpdate.apply(this, arguments); }
        finally {
          mapBatch = null;
          try { if (batch.eventMs >= thresholdMs) report(batch, performance.now()); } catch (_) {}
        }
      };
    }
  });

  PMJS.methods.wrap({
    key: 'Game_Interpreter.update',
    id: 'pmjs.mv.event-stall-diagnostics',
    getTarget: function() { return Game_Interpreter.prototype; },
    method: 'update',
    wrap: function(guestUpdate) {
      return function() {
        var parent = active;
        var startedAt = performance.now();
        var span = { interpreter: this, list: ownValue(this, '_list'),
          map: ownValue(this, '_mapId'), event: ownValue(this, '_eventId'),
          index: ownValue(this, '_index'), startedAt: startedAt, childMs: 0,
          depth: parent ? parent.depth + 1 : 0,
          stall: parent ? parent.stall : mapBatch || { startedAt: startedAt, eventMs: 0, freezeChecks: 0, hot: null } };
        var beforeChecks = ownValue(this, '_frameCount') === Graphics.frameCount
          ? ownValue(this, '_freezeChecker') || 0 : 0;
        active = span;
        try {
          return guestUpdate.apply(this, arguments);
        } finally {
          active = parent;
          // Reporting never supplies a yield or replaces a guest return/exception.
          try {
            var endedAt = performance.now();
            var elapsedMs = endedAt - startedAt;
            span.ownMs = Math.max(0, elapsedMs - span.childMs);
            span.stall.freezeChecks += Math.max(0, (ownValue(this, '_freezeChecker') || 0) - beforeChecks);
            if (!span.stall.hot || span.ownMs > span.stall.hot.ownMs) span.stall.hot = span;
            if (parent) parent.childMs += elapsedMs;
            else {
              span.stall.eventMs += elapsedMs;
              if (!mapBatch && span.stall.eventMs >= thresholdMs) report(span.stall, endedAt);
            }
          } catch (_) {}
        }
      };
    }
  });
})();
// END js/pmjs-mv/diagnostics.js

// BEGIN js/pmjs-mv/plugin-loader.js
'use strict';

(function() {
  function pmjsMvInstallPluginManagerHooks() {
    if (typeof PluginManager === 'undefined') return false;
    if (PluginManager._pmjsLifecycleInstalled) return true;

    PluginManager.loadScript = function(name) {
      NativeHost.runtime.loadScript(this._path + name);
    };

    PluginManager.setup = function(plugins) {
      var pending = [];
      var isAlreadyLoaded = function(scripts, name) {
        if (typeof scripts.contains === 'function') return scripts.contains(name);
        return scripts.indexOf(name) !== -1;
      };
      plugins.forEach(function(plugin) {
        if (plugin.status &&
            !isAlreadyLoaded(this._scripts, plugin.name) &&
            !pending.some(function(p) { return p.name === plugin.name; })) {
          pending.push(plugin);
        }
      }, this);

      pending.forEach(function(plugin) {
        this.setParameters(plugin.name, plugin.parameters);
      }, this);

      pending.forEach(function(plugin) {
        this._scripts.push(plugin.name);
        var loadedName = String(plugin.name).replace(/\.js$/i, '');
        var self = this;
        var file = plugin.name + '.js';
        try {
          PMJS.plugins.execute(loadedName, function() {
            self.loadScript(file);
          });
        } catch (error) {
          var failed = PMJS.plugins.dump().guest.some(function(entry) {
            return entry.key === loadedName.toLowerCase() && entry.state === 'failed';
          });
          if (!failed) throw error;
          if (!NativeHost.fs.exists(this._path + file)) {
            this.onError({ target: { _url: this._path + file } });
          } else {
            pmjsReportEventError(error);
          }
        }
      }, this);
    };
    PluginManager._pmjsLifecycleInstalled = true;
    return true;
  }

  function pmjsMvLoadPluginManifest() {
    globalThis.pmjsLoadRpgMakerPluginManifest();
  }

  function afterPlugins() {
    if (globalThis.pmjsPixiRenderPreflight) globalThis.pmjsPixiRenderPreflight.scan();

    if (typeof installNativeStorageManager === 'function') {
      installNativeStorageManager();
    }

    if (typeof installNativeJsonEx === 'function') {
      installNativeJsonEx();
    }

    if (typeof pmjsMvInstallTimingContract === 'function') {
      pmjsMvInstallTimingContract();
    }
  }

  function pmjsMvInitializePlugins() {
    globalThis.pmjsInitializeRpgMakerPlugins(
      pmjsMvInstallPluginManagerHooks, afterPlugins);
  }

  globalThis.pmjsMvLoadPluginManifest = pmjsMvLoadPluginManifest;
  globalThis.pmjsMvInitializePlugins = pmjsMvInitializePlugins;
})();
// END js/pmjs-mv/plugin-loader.js

// BEGIN js/pmjs-pixi4/render-preflight.js
(function() {
  var rendererPlugins = PIXI.WebGLRenderer &&
    PIXI.WebGLRenderer.__plugins || {};
  var baselinePlugins = Object.assign({}, rendererPlugins);
  var knownClasses = {
    ShaderTilemap: globalThis.ShaderTilemap,
    WindowLayer: globalThis.WindowLayer,
    ToneSprite: globalThis.ToneSprite,
    ScreenSprite: globalThis.ScreenSprite,
    MVTilingSprite: globalThis.TilingSprite,
    MVSprite: globalThis.Sprite,
    Window: globalThis.Window,
    Tilemap: globalThis.Tilemap,
    Weather: globalThis.Weather,
    Stage: globalThis.Stage,
    PictureTilingSprite: PIXI.extras && PIXI.extras.PictureTilingSprite,
    TilingSprite: PIXI.extras && PIXI.extras.TilingSprite,
    BitmapText: PIXI.extras && PIXI.extras.BitmapText,
    Text: PIXI.Text,
    RectTileLayer: PIXI.tilemap && PIXI.tilemap.RectTileLayer,
    CompositeRectTileLayer: PIXI.tilemap && PIXI.tilemap.CompositeRectTileLayer,
    ParticleContainer: PIXI.particles && PIXI.particles.ParticleContainer,
    Mesh: PIXI.mesh && PIXI.mesh.Mesh,
    Graphics: PIXI.Graphics,
    Sprite: PIXI.Sprite,
    Container: PIXI.Container,
    DisplayObject: PIXI.DisplayObject
  };
  var renderMethods = ['renderWebGL', 'renderAdvancedWebGL', '_renderWebGL',
    'renderCanvas', '_renderCanvas'];
  var classNames = Object.keys(knownClasses);

  var baselineMethods = {};
  // Reviewed Pixi 4.8.9 / MV 1.6.1 transforms; LF and CRLF are pinned separately.
  var reviewedTransforms = {
    '1a091756d85883232da57aa53141f43968c21abfc58b6b231a46c0faa9014861': 'container',
    'c44d52cfc99a419e1167eab4728e62535865ba7b08fbf7007256347c54279a05': 'container',
    'f611889101e9659a0c13ef6cdfa1b6a0be5edb374a52ad864169ddf6976d9a8e': 'leaf',
    '43d25c2c3496afbacdd20beb43bf22665df1c53ee92c01ffcc5e01a9417bb06d': 'leaf',
    '82e01e278fa992ea039746f47f6a00d322d7d4eb4de96042ab43a243f90abfb5': 'Window',
    'cfcbeacef1f4ca9ed869519fdba23e734e6e70e75bce5b05bb75718e6fea548a': 'Window',
    '157efc2a1a0d853d5b1a73253fb03d8e341262a186b777058e2477f94d38699e': 'Tilemap',
    '2169c8e4be4708d97d9be182006b653aa0fcdb74dd7c1cf1270b1dd4f3963e48': 'Tilemap',
    'b7a7a370946ce0ae21b0627c85c55abd0efd8db9eef430a0afcb92f37637f236': 'ShaderTilemap',
    '0b7ff0daca0957e3b83d04114304eb6263ab76da0275136f9361ad02b06bbde6': 'ShaderTilemap',
    '4f9a4db6586f0c4e6ea136575dfbfee6777ab55ee74cc963ee45a2d6f33274b0': 'MVTilingSprite',
    '387766129c695c855bf5a624b0dd29893b5188d97f812d310ff6a7aa41979f8a': 'MVTilingSprite',
    'abd83186c0164ab387381fbfd697391e57686aa3c68696fa1256d6cc0cd64b55': 'tileLeaf',
    '0938d1a3fcf18a6628689547f09640615c0b7a096e445b869559d2e3a6ecaa4f': 'tileLeaf'
  };
  var containerClass = PIXI.Container;
  var displayObjectTransform = PIXI.DisplayObject && PIXI.DisplayObject.prototype.updateTransform;
  var containerTransform = PIXI.Container && PIXI.Container.prototype.updateTransform;
  var tilingTransform = globalThis.TilingSprite && TilingSprite.prototype.updateTransformTS;
  function reviewedTransform(method) {
    var digest = Object.keys(reviewedTransforms).find(function(expected) {
      return PMJS.methods.matchesSource(method, expected);
    });
    return reviewedTransforms[digest];
  }
  var transformEquivalents = new Map();
  var renderTransformChecks = [];
  var cachedTransformEntries = new WeakMap();
  var baselineWebGLMethods = new WeakMap();
  var cachedWebGL = PIXI.DisplayObject &&
    PIXI.DisplayObject.prototype._renderCachedWebGL;
  var emptyMethods = { filterAccess: 'backing' };
  classNames.forEach(function(name) {
    var proto = knownClasses[name] && knownClasses[name].prototype;
    if (!proto) return;
    var direct = name === 'ParticleContainer' || name === 'RectTileLayer' ||
      name === 'CompositeRectTileLayer' || name === 'DisplayObject';
    var delegate = name === 'Text' && PIXI.Sprite ? PIXI.Sprite.prototype :
      name === 'ShaderTilemap' && PIXI.Container ? PIXI.Container.prototype : null;
    if (!baselineWebGLMethods.has(proto)) baselineWebGLMethods.set(proto, {
      renderWebGL: proto.renderWebGL,
      renderAdvancedWebGL: proto.renderAdvancedWebGL,
      _renderWebGL: proto._renderWebGL,
      filterAccess: name === 'WindowLayer' ? 'public' : direct ? 'none' : 'backing',
      prepareBeforeFilters: name === 'Text' || name === 'BitmapText' ||
        name === 'WindowLayer' || name === 'ShaderTilemap',
      delegate: delegate,
      delegateWebGL: delegate && delegate.renderWebGL,
      // These stock entry points draw directly without dispatching the leaf hook.
      callsLeaf: name !== 'WindowLayer' && !direct
    });
    baselineMethods[name] = {};
    var transformMethod = proto.updateTransform;
    var transformKind = reviewedTransform(transformMethod);
    if (transformKind && !transformEquivalents.has(transformMethod)) {
      transformEquivalents.set(transformMethod, { kind: transformKind === 'tileLeaf' ? 'leaf' : transformKind,
        verify: transformKind === 'container' || transformKind === 'leaf' ? null : function(node) {
          return PIXI.Container.prototype.updateTransform === containerTransform &&
            (transformKind !== 'MVTilingSprite' || node.updateTransformTS === tilingTransform &&
              transformEquivalents.has(tilingTransform)) &&
            (transformKind !== 'tileLeaf' ||
              containerClass.prototype.displayObjectUpdateTransform === displayObjectTransform);
        } });
    }
    renderMethods.forEach(function(method) {
      baselineMethods[name][method] =
        Object.prototype.hasOwnProperty.call(proto, method) ? proto[method] :
          undefined;
    });
  });

  function producer(node) {
    var proto = Object.getPrototypeOf(node);
    var baseline;
    while (proto && !(baseline = baselineWebGLMethods.get(proto))) {
      proto = Object.getPrototypeOf(proto);
    }
    return baseline || emptyMethods;
  }

  function unsupportedMethod(node, baseline, entryOnly) {
    baseline = baseline || producer(node);
    var renderWebGL = node.renderWebGL;
    if (cachedWebGL && node._cacheAsBitmap && renderWebGL === cachedWebGL) {
      // A realized cache draws its snapshot, not the original node's hooks.
      if (!node.__pmjsBuildingBitmapCache && node._cacheData &&
          node._cacheData.sprite) return null;
      renderWebGL = node._cacheData && node._cacheData.originalRenderWebGL;
    }
    if (renderWebGL !== baseline.renderWebGL) return 'renderWebGL';
    if (entryOnly) return null;
    if (baseline.filterAccess === 'backing' && (node._mask || node._filters) &&
        node.renderAdvancedWebGL !== baseline.renderAdvancedWebGL) return 'renderAdvancedWebGL';
    if (baseline.callsLeaf !== false &&
        node._renderWebGL !== baseline._renderWebGL) return '_renderWebGL';
    return null;
  }

  function reject(node, method) {
    var detail = (node.constructor && node.constructor.name || 'node') + '.' + method;
    PMJS.compat.hit('render.render-method', detail);
    throw new Error('unsupported native capability: render.render-method: ' + detail);
  }

  function check(node, entryOnly) {
    var baseline = producer(node);
    var method = unsupportedMethod(node, baseline, entryOnly);
    if (method) reject(node, method);
    return baseline;
  }

  function filters(node, baseline) {
    if (baseline.delegate && baseline.delegate.renderWebGL !== baseline.delegateWebGL) {
      reject(node, 'renderWebGL');
    }
    if (baseline.filterAccess === 'none') return null;
    if (baseline.filterAccess === 'public') return node.filters;
    // Container dispatches the advanced helper even for an empty filter array.
    if ((node._mask || node._filters) &&
        node.renderAdvancedWebGL !== baseline.renderAdvancedWebGL) reject(node, 'renderAdvancedWebGL');
    return node._filters;
  }

  function checkLeaf(node, baseline) {
    if (baseline.callsLeaf !== false && node._renderWebGL !== baseline._renderWebGL) {
      reject(node, '_renderWebGL');
    }
  }

  function transformPlan(stage) {
    var entries = new WeakMap();
    function visit(node) {
      if (!node) return 0;
      var method = node.updateTransform;
      var equivalent = transformEquivalents.get(method);
      if (!equivalent || equivalent.verify && !equivalent.verify(node) ||
          !node.transform || typeof node.transform.updateTransform !== 'function') return -1;
      var nativePreparation = !!equivalent.prepare || equivalent.kind === 'Tilemap' || equivalent.kind === 'ShaderTilemap';
      if (equivalent.kind === 'leaf') return 0;
      var children = node.children || [];
      for (var index = 0; index < children.length; index++) {
        if (!children[index].visible) continue;
        var childPreparation = visit(children[index]);
        if (childPreparation < 0) return -1;
        if (childPreparation) nativePreparation = true;
      }
      if (nativePreparation) {
        var entry = cachedTransformEntries.get(node);
        if (!entry || entry.method !== method || entry.equivalent !== equivalent) {
          entry = { method: method, equivalent: equivalent, nativePreparation: true };
          cachedTransformEntries.set(node, entry);
        }
        entries.set(node, entry);
      }
      return nativePreparation ? 1 : 0;
    }
    if (visit(stage) < 0) return null;
    for (var checkIndex = 0; checkIndex < renderTransformChecks.length; checkIndex++) {
      if (!renderTransformChecks[checkIndex]()) return null;
    }
    return entries;
  }
  function registerTransformEquivalent(method, predecessor, afterChildren, verify, perRender) {
    var equivalent = transformEquivalents.get(predecessor);
    if (!equivalent || typeof method !== 'function' || typeof verify !== 'function') return false;
    // Check global guards once per render and instance guards on each object.
    if (perRender && equivalent.verify) return false;
    if (perRender) renderTransformChecks.push(verify);
    transformEquivalents.set(method, { kind: equivalent.kind, prepare: equivalent.prepare,
      afterChildren: function(node) {
        if (equivalent.afterChildren) equivalent.afterChildren(node);
        if (afterChildren) afterChildren(node);
      }, verifyRender: perRender ? function() {
        return (!equivalent.verifyRender || equivalent.verifyRender()) && verify();
      } : equivalent.verifyRender, verify: perRender ? null : function(node) {
        return (!equivalent.verify || equivalent.verify(node)) && verify(node);
      } });
    return true;
  }

  function registerTransformPreparation(method, prepare, verify) {
    if (typeof method !== 'function' || typeof prepare !== 'function' || typeof verify !== 'function') return false;
    transformEquivalents.set(method, { kind: 'container', prepare: prepare, verify: verify });
    return true;
  }

  var report = { rendererPlugins: [], renderMethodOverrides: [] };
  function scan() {
    var currentPlugins = PIXI.WebGLRenderer &&
      PIXI.WebGLRenderer.__plugins || {};
    report.rendererPlugins = Object.keys(currentPlugins).filter(function(name) {
      return currentPlugins[name] !== baselinePlugins[name];
    }).sort();
    report.renderMethodOverrides = [];
    Object.keys(baselineMethods).forEach(function(name) {
      var proto = knownClasses[name] && knownClasses[name].prototype;
      renderMethods.forEach(function(method) {
        var current = Object.prototype.hasOwnProperty.call(proto, method) ?
          proto[method] : undefined;
        if (current !== baselineMethods[name][method]) {
          report.renderMethodOverrides.push(name + '.' + method);
        }
      });
    });
    report.rendererPlugins.forEach(function(name) {
      PMJS.compat.observed('render.rendererPluginRegistration', name);
    });
    report.renderMethodOverrides.forEach(function(name) {
      PMJS.compat.observed('render.renderMethodOverride', name);
    });
    return report;
  }

  globalThis.pmjsPixiRenderPreflight = { scan: scan, report: report,
    unsupportedMethod: unsupportedMethod, producer: producer, check: check,
    filters: filters, checkLeaf: checkLeaf,
    transformPlan: transformPlan, registerTransformEquivalent: registerTransformEquivalent,
    registerTransformPreparation: registerTransformPreparation };
})();
// END js/pmjs-pixi4/render-preflight.js

// BEGIN js/pmjs-pixi4/scene-primitives.js
if (typeof PMJS !== 'undefined' && PMJS.optimizations &&
    typeof PMJS.optimizations.register === 'function') {
  PMJS.optimizations.register({ id: 'tilemap.persistent-layer-cache',
    owner: 'pmjs-pixi4',
    fallback: 'recompile the native tile layer every frame from live pointsBuf' });
  PMJS.optimizations.register({ id: 'tilemap.bulk-layer-transfer',
    owner: 'pmjs-pixi4',
    fallback: 'transfer tile records through ordinary JavaScript arrays' });
  PMJS.optimizations.register({ id: 'scene.record-bulk-clear',
    owner: 'pmjs-pixi4',
    fallback: 'explicit zero loop over record tail slots' });
  PMJS.optimizations.register({ id: 'scene.tiling-texture-cache',
    owner: 'pmjs-pixi4',
    fallback: 're-rasterize the tiling source canvas on every use' });
  PMJS.optimizations.register({ id: 'scene.filter-intermediate-cache', owner: 'pmjs-pixi4',
    fallback: 'execute every authored filter pass each frame' });
  PMJS.optimizations.register({ id: 'scene.constant-black-group', owner: 'pmjs-pixi4',
    fallback: 'draw every source primitive of the black color-matrix group' });
  PMJS.optimizations.register({ id: 'scene.graphics-cache', owner: 'pmjs-pixi4',
    fallback: 're-rasterize vector graphics on every use' });
  PMJS.optimizations.register({ id: 'scene.retained-mesh-geometry', owner: 'pmjs-pixi4',
    fallback: 'upload mesh geometry on every draw' });
  PMJS.optimizations.register({ id: 'scene.plain-sprite-segment',
    owner: 'pmjs-pixi4',
    fallback: 'encode each sprite through the generic recursive scene writer' });
  PMJS.optimizations.register({ id: 'scene.solid-sprite-mask-clip',
    owner: 'pmjs-pixi4',
    fallback: 'encode Sprite masks through the alpha-mask filter group' });
}

var nativeTransformParent = new PIXI.Container();
nativeTransformParent.worldAlpha = 1;
nativeTransformParent.transform.worldTransform.identity();
var nativeScreenOverlays = [];
var nativeTileRects = 0;
var nativeTileRebuilds = 0;
var nativeBlankTileCanvas = null;
var nativeRetainedMeshes = new WeakMap();
var nativeMeshMaterials = new WeakMap();
var nativeStageRenderOptions = new WeakMap();
var nativeStageRenderStates = new WeakMap();
var nativeStageBitmapCacheAdmissions = new WeakMap();
function nativeStageRenderState(stage) {
  var state = nativeStageRenderStates.get(stage);
  if (!state) {
    state = { renders: 0, worldState: null, skipUpdateTransform: false,
      bitmapCacheMode: 'full', bitmapCacheAdmission: 'unconfigured' };
    nativeStageRenderStates.set(stage, state);
  }
  return state;
}
PMJS.pixi4 = PMJS.pixi4 || {};
Object.assign(PMJS.pixi4, {
  setStageRenderOptions: function(stage, options) {
    var previous = nativeStageRenderOptions.get(stage);
    // Local mode composes local transforms in the native hierarchy without
    // calling authored world-transform hooks. Node preparation still runs;
    // skipUpdateTransform overrides this mode and consumes supplied world state.
    if (options && options.worldState !== 'pixi' && options.worldState !== 'native' &&
        options.worldState !== 'local') throw new TypeError('worldState must be pixi, native or local');
    if (options && options.plainSpriteSegments !== undefined && typeof options.plainSpriteSegments !== 'boolean') throw new TypeError('plainSpriteSegments must be a boolean');
    var producers = options ? options.bitmapCacheProducers : undefined;
    if (producers !== undefined && (!producers || !Array.isArray(producers.nodes) ||
        typeof producers.valid !== 'function' || producers.nodes.some(function(node) {
          return !node || typeof node !== 'object';
        }) || new Set(producers.nodes).size !== producers.nodes.length)) {
      throw new TypeError('bitmapCacheProducers requires distinct nodes and a valid callback');
    }
    if (options) {
      var selected = Object.assign({}, options);
      if (producers && (!previous || producers !== previous.bitmapCacheProducers)) {
        selected.bitmapCacheProducers = Object.freeze({
          nodes: Object.freeze(producers.nodes.slice()), valid: producers.valid });
      }
      nativeStageRenderOptions.set(stage, selected);
    }
    else nativeStageRenderOptions.delete(stage);
    if (!options || !previous || previous.bitmapCacheProducers !== selected.bitmapCacheProducers) {
      nativeStageBitmapCacheAdmissions.delete(stage);
    }
    return previous;
  },
  getStageRenderOptions: function(stage) { return nativeStageRenderOptions.get(stage); },
  getStageRenderState: function(stage) {
    var state = nativeStageRenderStates.get(stage);
    return state && Object.assign({}, state);
  },
  supportsGpuSpriteTextures: !!(NativeHost.scene && NativeHost.scene.schema && NativeHost.scene.schema.gpuSpriteTextures),
  clearBackgroundTriangles: function(texture, points, rectangles, normals, sizes) {
    var base = texture && texture.baseTexture;
    if (!base || !base.__pmjsGpuGenerated || !base.__pmjsPremultiplied) {
      throw new TypeError('Triangle clear requires a premultiplied GPU-generated texture');
    }
    var image = nativeTextureSource(base.source);
    if (!image) throw new TypeError('Triangle clear requires a live native texture source');
    NativeHost.plugins.mpp.clearBackgroundTriangles(image.handle, points, rectangles, normals, sizes || []);
  },
  releaseSceneResources: function(root) { return pmjsReleaseSceneResources(root); },
  // Producers must call invalidateMeshGeometry after changing retained vertices or UVs.
  retainMeshGeometry: function(mesh) {
    if (!nativeRetainedMeshes.has(mesh)) {
      nativeRetainedMeshes.set(mesh, { handle: 0, signature: null });
    }
  },
  invalidateMeshGeometry: function(mesh) {
    var retained = nativeRetainedMeshes.get(mesh);
    if (retained) retained.handle = 0;
  },
  createGpuStandaloneBitmapRegion: function(texture, rectangle) {
    if (!texture.baseTexture.__pmjsGpuGenerated || !texture.baseTexture.__pmjsPremultiplied) {
      throw new TypeError('GPU bitmap regions require a premultiplied GPU texture');
    }
    // A logical Bitmap view keeps its sampling precision independent of atlas size.
    var region = new PIXI.Texture(texture.baseTexture, rectangle);
    region.__pmjsStandaloneBitmapRegion = true;
    return region;
  },
  setMeshNativeMaterial: function(mesh, owner, descriptor) {
    if (owner !== 'mpp-triangle-bitmap' && owner !== 'mv-bitmap') {
      throw new TypeError('Unknown mesh material owner');
    }
    var current = nativeMeshMaterials.get(mesh);
    if (descriptor === null) {
      if (current && current.owner !== owner) throw new TypeError('Mesh material is owned by ' + current.owner);
      if (current) {
        nativeMeshMaterials.delete(mesh);
        PMJS.pixi4.invalidateMeshGeometry(mesh);
      }
      return;
    }
    if (!descriptor || typeof descriptor !== 'object') throw new TypeError('Mesh material descriptor required');
    if (current && current.owner !== owner) throw new TypeError('Mesh material is owned by ' + current.owner);
    if (mesh._pmjsMeshPostTintOverlay && owner === 'mv-bitmap') {
      throw new TypeError('MV bitmap material conflicts with generic post-tint overlay');
    }
    nativeMeshMaterials.set(mesh, { owner: owner, descriptor: descriptor });
    PMJS.pixi4.invalidateMeshGeometry(mesh);
  },
  meshNativeMaterialOwner: function(mesh) {
    var material = nativeMeshMaterials.get(mesh);
    return material ? material.owner : null;
  },
  setMeshPostTintOverlay: function(mesh, color) {
    if (color && PMJS.pixi4.meshNativeMaterialOwner(mesh) === 'mv-bitmap') {
      throw new TypeError('MV bitmap material requires the MV blend operation');
    }
    mesh._pmjsMeshPostTintOverlay = color;
  }
});

var nativeGeometryFinalizer = typeof FinalizationRegistry === 'function'
  ? new FinalizationRegistry(function(resource) {
      try {
        if (resource.kind === 'mesh') NativeHost.render.releaseMesh(resource.handle);
        else NativeHost.render.releaseTileLayer(resource.handle);
      } catch (_) {}
    }) : null;

function pmjsReleaseNativeGeometry(owner, kind) {
  var mesh = kind === 'mesh';
  var ownerKey = mesh ? '__pmjsNativeMeshOwner' : '_pmjsNativeLayerOwner';
  var handleKey = mesh ? '__pmjsNativeMesh' : '_pmjsNativeLayer';
  var resource = owner[ownerKey];
  var handle = resource ? resource.handle : owner[handleKey];
  if (resource && nativeGeometryFinalizer) nativeGeometryFinalizer.unregister(resource);
  owner[ownerKey] = null;
  owner[handleKey] = 0;
  if (!mesh) {
    owner._pmjsNativeTextureSignature = '';
    owner._pmjsNativePointSnapshot = null;
    owner._pmjsNativeCompiledGeneration = null;
  }
  if (handle) {
    if (mesh) NativeHost.render.releaseMesh(handle);
    else NativeHost.render.releaseTileLayer(handle);
  }
}

// MV removes an outgoing map spriteset without destroying its Pixi tree.
// Release host-owned retained geometry deterministically; JavaScript display
// objects and shared textures remain intact for the engine's normal teardown.
function pmjsReleaseSceneResources(root, seen) {
  if (!root) return 0;
  seen = seen || new WeakSet();
  if (seen.has(root)) return 0;
  seen.add(root);
  var released = 0;
  if (root._pmjsNativeLayer) {
    pmjsReleaseNativeGeometry(root, 'tile');
    released++;
  }
  if (root.__pmjsNativeMesh) {
    pmjsReleaseNativeGeometry(root, 'mesh');
    released++;
  }
  var children = root.children;
  if (children && typeof children.length === 'number') {
    for (var index = 0; index < children.length; index++) {
      released += pmjsReleaseSceneResources(children[index], seen);
    }
  }
  return released;
}

function pmjsAdoptNativeGeometry(owner, kind, handle) {
  var resource = { kind: kind, handle: handle };
  if (nativeGeometryFinalizer) nativeGeometryFinalizer.register(owner, resource, resource);
  pmjsReleaseNativeGeometry(owner, kind);
  if (kind === 'mesh') {
    owner.__pmjsNativeMeshOwner = resource;
    owner.__pmjsNativeMesh = handle;
  } else {
    owner._pmjsNativeLayerOwner = resource;
    owner._pmjsNativeLayer = handle;
  }
}
var nativeMaterializationStats = {
  tilingDirect: 0, tilingHits: 0, tilingMisses: 0,
  meshHits: 0, meshMisses: 0,
  cpuTintedSprites: 0, shaderToneSprites: 0
};

function nativeTextureSource(source) {
  if (!source) return null;
  if (typeof source._pmjsNativeTextureSource === 'function') {
    return source._pmjsNativeTextureSource();
  }
  if (source._nativeImage) return source._nativeImage;
  if (source._nativeCanvas) return source._nativeCanvas;
  if (typeof source._ensureNativeCanvas === 'function') {
    return source._ensureNativeCanvas();
  }
  return null;
}

function nativeBlankTile() {
  if (nativeBlankTileCanvas) {
    return nativeBlankTileCanvas._ensureNativeCanvas().handle;
  }
  var canvas = new CanvasElement();
  canvas.width = 1;
  canvas.height = 1;
  canvas.getContext('2d').clearRect(0, 0, 1, 1);
  var native = canvas._ensureNativeCanvas();
  if (!native) return 0;
  nativeBlankTileCanvas = canvas;
  return native.handle;
}

function nativeRotatedTexturePoint(rotation, x, y) {
  if (rotation === 1) return [1 - y, x];
  if (rotation === 2) return [1 - x, 1 - y];
  if (rotation === 3) return [y, 1 - x];
  if (rotation === 4) return [x, 1 - y];
  if (rotation === 5) return [y, x];
  if (rotation === 6) return [1 - x, y];
  if (rotation === 7) return [1 - y, 1 - x];
  return [x, y];
}

function nativeDirectTilingAtlas(texture) {
  var base = texture && texture.baseTexture;
  var frame = texture && (texture._frame || texture.frame);
  var original = texture && texture.orig;
  return base && frame && original && !texture.rotate && !texture.trim &&
    frame.width === original.width && frame.height === original.height &&
    (frame.x !== 0 || frame.y !== 0 || frame.width !== base.width || frame.height !== base.height);
}

function ensureNativeTilingTexture(texture, directAtlas) {
  var base = texture && texture.baseTexture;
  var source = base && base.source;
  var nativeImage = nativeTextureSource(source);
  var frame = texture && (texture._frame || texture.frame);
  if (!nativeImage || !frame || frame.width <= 0 || frame.height <= 0) return null;
  var rotation = ((Number(texture.rotate) || 0) % 16 + 16) % 16;
  if (rotation % 2) return null;
  var original = texture.orig || frame;
  var trim = texture.trim;
  var resolution = Math.max(0.000001, Number(base.resolution) || 1);
  var fullTexture = !rotation && !trim && frame.x === 0 && frame.y === 0 &&
    frame.width === base.width && frame.height === base.height;
  if (fullTexture || directAtlas) {
    if (typeof nativeMaterializationStats !== 'undefined') {
      nativeMaterializationStats.tilingDirect++;
    }
    return { handle: nativeImage.handle, resolution: resolution };
  }
  var sourceRevision = source && source.__pmjsContentRevision;
  var cacheable = !(source && typeof source._ensureNativeCanvas === 'function') ||
    typeof sourceRevision === 'number';
  var signature = [nativeImage.handle, sourceRevision, Number(texture._updateID) || 0,
    frame.x, frame.y, frame.width, frame.height, original.width, original.height,
    trim && trim.x, trim && trim.y, trim && trim.width, trim && trim.height,
    rotation, resolution].join(':');
  if (texture.__pmjsTilingCanvas &&
      texture.__pmjsTilingCanvasSignature === signature &&
      cacheable && PMJS.optimizations.isEnabled('scene.tiling-texture-cache')) {
    if (typeof nativeMaterializationStats !== 'undefined') {
      nativeMaterializationStats.tilingHits++;
    }
    return { handle: texture.__pmjsTilingCanvas._ensureNativeCanvas().handle,
      resolution: resolution };
  }
  if (typeof nativeMaterializationStats !== 'undefined') {
    nativeMaterializationStats.tilingMisses++;
  }
  var width = Math.max(1, Math.ceil(original.width * resolution));
  var height = Math.max(1, Math.ceil(original.height * resolution));
  var canvas = texture.__pmjsTilingCanvas || new CanvasElement();
  canvas.width = width;
  canvas.height = height;
  var crop = new CanvasElement();
  crop.width = Math.ceil(frame.width * resolution);
  crop.height = Math.ceil(frame.height * resolution);
  try {
    var cropContext = crop.getContext('2d');
    cropContext.drawImage(source, frame.x * resolution, frame.y * resolution,
      frame.width * resolution, frame.height * resolution,
      0, 0, crop.width, crop.height);
    var target = trim ||
      { x: 0, y: 0, width: original.width, height: original.height };
    var targetWidth = Math.max(0, Math.ceil(target.width * resolution));
    var targetHeight = Math.max(0, Math.ceil(target.height * resolution));
    var targetLeft = Math.floor((Number(target.x) || 0) * resolution);
    var targetTop = Math.floor((Number(target.y) || 0) * resolution);
    var nativeBounds = [targetLeft, targetTop, targetWidth, targetHeight].every(function(value) {
      return Number.isInteger(value) && value >= -2147483648 && value <= 2147483647;
    });
    if (nativeBounds && NativeHost.canvas && typeof NativeHost.canvas.copyTransformedPixels === 'function') {
      NativeHost.canvas.copyTransformedPixels(canvas._ensureNativeCanvas().handle,
        crop._ensureNativeCanvas().handle, targetLeft, targetTop, targetWidth, targetHeight, rotation / 2);
      canvas._pmjsContentChanged();
    } else {
      var packed = cropContext.getImageData(0, 0, crop.width, crop.height).data;
      var output = new Uint8ClampedArray(width * height * 4);
      for (var y = 0; y < targetHeight; y++) for (var x = 0; x < targetWidth; x++) {
        var point = nativeRotatedTexturePoint(rotation / 2,
          (x + 0.5) / targetWidth, (y + 0.5) / targetHeight);
        var sourceX = Math.max(0, Math.min(crop.width - 1,
          Math.floor(point[0] * crop.width)));
        var sourceY = Math.max(0, Math.min(crop.height - 1,
          Math.floor(point[1] * crop.height)));
        var targetX = Math.floor((Number(target.x) || 0) * resolution) + x;
        var targetY = Math.floor((Number(target.y) || 0) * resolution) + y;
        if (targetX < 0 || targetY < 0 || targetX >= width || targetY >= height) continue;
        var sourceOffset = (sourceY * crop.width + sourceX) * 4;
        var targetOffset = (targetY * width + targetX) * 4;
        output[targetOffset] = packed[sourceOffset];
        output[targetOffset + 1] = packed[sourceOffset + 1];
        output[targetOffset + 2] = packed[sourceOffset + 2];
        output[targetOffset + 3] = packed[sourceOffset + 3];
      }
      canvas.getContext('2d').putImageData(new ImageData(output, width, height), 0, 0);
    }
  } finally {
    crop._releaseNativeCanvas();
  }
  texture.__pmjsTilingCanvas = canvas;
  texture.__pmjsTilingCanvasSignature = signature;
  return { handle: canvas._ensureNativeCanvas().handle, resolution: resolution };
}

function nativeTilingSource(sprite, scaleX, scaleY) {
  if (scaleX === 0 || scaleY === 0 ||
      !['a', 'b', 'c', 'd', 'tx', 'ty'].every(function(key) { return Number.isFinite(sprite.tileTransform.localTransform[key]); })) {
    // Singular or nonfinite tile transforms collapse both texture coordinates to zero.
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  var matrix = sprite.tileTransform.localTransform;
  var PictureTilingSprite = PIXI.extras && PIXI.extras.PictureTilingSprite;
  // Picture tiling always includes anchor UVs; ordinary tiling opts in.
  var respectAnchor = sprite.uvRespectAnchor ||
    typeof PictureTilingSprite === 'function' && sprite instanceof PictureTilingSprite;
  var anchorX = respectAnchor ? -sprite.anchor.x * sprite.width : 0;
  var anchorY = respectAnchor ? -sprite.anchor.y * sprite.height : 0;
  return { x: (-matrix.tx + anchorX) / scaleX,
    y: (-matrix.ty + anchorY) / scaleY,
    width: sprite.width / scaleX, height: sprite.height / scaleY };
}

function nativeSimpleTilingTexture(texture, renderer) {
  var base = texture.baseTexture, frame = texture._frame || texture.frame;
  if (!base || !frame) return false;
  var resolution = Number(base.resolution) || 1;
  function powerOfTwo(value) {
    return value > 0 && Number.isInteger(value) && (value & (value - 1)) === 0;
  }
  var simple = frame.width === base.width && frame.height === base.height &&
    powerOfTwo(base.width * resolution) && powerOfTwo(base.height * resolution);
  if (simple && renderer && PIXI.WRAP_MODES) {
    if (!base._glTextures || !base._glTextures[renderer.CONTEXT_UID]) {
      if (base.wrapMode === PIXI.WRAP_MODES.CLAMP) base.wrapMode = PIXI.WRAP_MODES.REPEAT;
    } else {
      simple = base.wrapMode !== PIXI.WRAP_MODES.CLAMP;
    }
  }
  return simple;
}

function tileAnimationOffset(layer) {
  var node = layer;
  while (node && typeof node.animationFrame !== 'number') node = node.parent;
  var frame = node ? node.animationFrame : 0;
  var tileWidth = node && node._tileWidth ? node._tileWidth : 48;
  var tileHeight = node && node._tileHeight ? node._tileHeight : 48;
  var horizontalFrame = frame % 4;
  if (horizontalFrame === 3) horizontalFrame = 1;
  return [horizontalFrame * tileWidth, (frame % 3) * tileHeight];
}

function nativeTilePointsUnchanged(layer, points) {
  var snapshot = layer._pmjsNativePointSnapshot;
  if (!snapshot || snapshot.length !== points.length) return false;
  for (var index = 0; index < points.length; index++) {
    if (snapshot[index] !== points[index]) return false;
  }
  return true;
}

function ensureNativeRectTileLayer(layer) {
  var points = layer.pointsBuf;
  var textures = layer.textures;
  if (!points || !points.length || !textures || !textures.length) {
    if (layer._pmjsNativeLayer) pmjsReleaseNativeGeometry(layer, 'tile');
    layer._pmjsNativeTextureSignature = '';
    layer._pmjsNativePointSnapshot = null;
    return 0;
  }
  var generation = layer._pmjsNativeGeneration || 0;
  var handles = [];
  for (var textureIndex = 0; textureIndex < textures.length; textureIndex++) {
    var texture = textures[textureIndex];
    var textureSource = texture && texture.baseTexture && texture.baseTexture.source;
    var textureImage = nativeTextureSource(textureSource);
    var textureHandle = textureImage && textureImage.handle;
    if (!textureHandle) {
      if (texture && texture.width > 1 && texture.height > 1) return 0;
      textureHandle = nativeBlankTile();
      if (!textureHandle) return 0;
    }
    handles.push(textureHandle);
  }
  var textureSignature = handles.join(':');

  var usePersistentCache = PMJS.optimizations.isEnabled('tilemap.persistent-layer-cache');
  var pointsUnchanged = usePersistentCache && layer._pmjsNativeLayer &&
    nativeTilePointsUnchanged(layer, points);
  if (!usePersistentCache || !layer._pmjsNativeLayer ||
      layer._pmjsNativeCompiledGeneration !== generation ||
      layer._pmjsNativeTextureSignature !== textureSignature ||
      !pointsUnchanged) {
    if (usePersistentCache && layer._pmjsNativeLayer &&
        layer._pmjsNativeTextureSignature === textureSignature &&
        pointsUnchanged) {

      layer._pmjsNativeCompiledGeneration = generation;
    } else {
      var transferredPoints = points;
      if (PMJS.optimizations.isEnabled('tilemap.bulk-layer-transfer')) {
        var staging = layer._pmjsNativePointStaging;
        if (!staging || staging.length !== points.length) {
          staging = layer._pmjsNativePointStaging = new Float32Array(points.length);
        }
        for (var pointIndex = 0; pointIndex < points.length; pointIndex++) {
          staging[pointIndex] = points[pointIndex];
        }
        transferredPoints = staging;
      }
      var nativeLayer = NativeHost.render.createTileLayer(transferredPoints, handles);
      pmjsAdoptNativeGeometry(layer, 'tile', nativeLayer);
      layer._pmjsNativePointSnapshot = usePersistentCache ? points.slice() : null;
      layer._pmjsNativeCompiledGeneration = generation;
      layer._pmjsNativeTextureSignature = textureSignature;
    }
  }
  return layer._pmjsNativeLayer;
}

function nativeIsRectTileLayer(node) {
  if (!node) return false;
  if (PIXI.tilemap && PIXI.tilemap.RectTileLayer &&
      node instanceof PIXI.tilemap.RectTileLayer) return true;

  return Array.isArray(node.pointsBuf) && Array.isArray(node.textures);
}

var nativeSceneSchema = NativeHost.scene && NativeHost.scene.schema;
var nativeScenePacketVersion = NativeHost.scene && NativeHost.scene.packetVersion;
if (!nativeSceneSchema || nativeScenePacketVersion !== 30 || nativeSceneSchema.version !== 30 ||
    nativeSceneSchema.metadataStride !== 7 || nativeSceneSchema.valueStride !== 41 ||
    !nativeSceneSchema.transactionalSubmit || !nativeSceneSchema.preparedWorldState) {
  throw new Error('incompatible native scene add-on: expected protocol 30 with strides 7/41, ' +
    'transactional submission and prepared world state; install the matching native add-on');
}
['clampedTilingSampling', 'atlasTilingSampling', 'floatSpriteUv',
  'repeatSpriteSampling', 'filterCompositeBlend', 'isolatedClearRect'].forEach(function(capability) {
  if (nativeSceneSchema[capability] !== true) {
    throw new Error('incompatible native scene add-on: missing ' + capability +
      '; install the matching native add-on');
  }
});
var nativeSceneMetadataStride = nativeSceneSchema.metadataStride;
var nativeSceneValueStride = nativeSceneSchema.valueStride;
var nativeSceneCapacity = 512;
var nativeSceneMetadata = new Uint32Array(
  nativeSceneCapacity * nativeSceneMetadataStride);
var nativeSceneValues = new Float32Array(
  nativeSceneCapacity * nativeSceneValueStride);
var nativeSceneCount = 0;
var nativeSceneBulkClear = false;
var nativeSceneFilterDepth = 0;
function nativeRenderHitCount() {
  return PMJS.compat.count('render.');
}
var nativeSceneNoFilters = Object.freeze([]);
var nativeSceneNoFilterPlan = Object.freeze({ blur: 0,
  groups: nativeSceneNoFilters, unsupported: false });
var nativeSceneColorIdentity = Object.freeze([
  1, 0, 0, 0, 0,
  0, 1, 0, 0, 0,
  0, 0, 1, 0, 0,
  0, 0, 0, 1, 0
]);

function growNativeScene() {
  nativeSceneCapacity *= 2;
  var metadata = new Uint32Array(nativeSceneCapacity * nativeSceneMetadataStride);
  metadata.set(nativeSceneMetadata);
  nativeSceneMetadata = metadata;
  var values = new Float32Array(nativeSceneCapacity * nativeSceneValueStride);
  values.set(nativeSceneValues);
  nativeSceneValues = values;
}

function resetNativeSceneRecords() {
  nativeSceneBulkClear = PMJS.optimizations.isEnabled('scene.record-bulk-clear');

  if (nativeSceneBulkClear && nativeSceneCount !== 0) {
    nativeSceneValues.fill(0, 0,
      nativeSceneCount * nativeSceneValueStride);
  }
  nativeSceneCount = 0;
}

function nativeSceneRecord(parentIndex, kind, resource, tint, blendMode,
    local, alpha, clip, blur, mask) {
  if (nativeSceneCount >= nativeSceneCapacity) growNativeScene();
  var index = nativeSceneCount++;
  var metadataOffset = index * nativeSceneMetadataStride;
  var valueOffset = index * nativeSceneValueStride;
  nativeSceneMetadata[metadataOffset] = kind;
  nativeSceneMetadata[metadataOffset + 1] = parentIndex;
  nativeSceneMetadata[metadataOffset + 2] = resource;
  nativeSceneMetadata[metadataOffset + 3] = tint;
  nativeSceneMetadata[metadataOffset + 4] = blendMode;
  nativeSceneMetadata[metadataOffset + 5] = (clip ? 1 : 0) | (blur ? 2 : 0) |
    (mask ? 4 : 0);
  nativeSceneMetadata[metadataOffset + 6] = mask ? mask.handle : 0;
  nativeSceneValues[valueOffset] = local.a;
  nativeSceneValues[valueOffset + 1] = local.b;
  nativeSceneValues[valueOffset + 2] = local.c;
  nativeSceneValues[valueOffset + 3] = local.d;
  nativeSceneValues[valueOffset + 4] = local.tx;
  nativeSceneValues[valueOffset + 5] = local.ty;
  nativeSceneValues[valueOffset + 6] = alpha;
  if (!nativeSceneBulkClear) for (var offset = 7;
      offset < nativeSceneValueStride; offset++) {
    nativeSceneValues[valueOffset + offset] = 0;
  }
  if (clip) {
    nativeSceneValues[valueOffset + 17] = clip.left;
    nativeSceneValues[valueOffset + 18] = clip.top;
    nativeSceneValues[valueOffset + 19] = clip.right;
    nativeSceneValues[valueOffset + 20] = clip.bottom;
  }
  nativeSceneValues[valueOffset + 21] = blur || 0;
  if (mask) {
    nativeSceneValues.set(mask.transform, valueOffset + 22);
  }
  return index;
}

function nativeSceneFilterMarker(kind, filterKind, resource, parameters,
    parentIndex, clip) {
  var index = nativeSceneRecord(parentIndex, kind, resource || 0, 0xffffff,
    filterKind || 0, nativeIdentityTransform, 1, clip, 0, null);
  if (kind === 6 && parameters) {
    nativeSceneValues.set(parameters.slice(0, 10),
      index * nativeSceneValueStride + 7);
    nativeSceneValues.set(parameters.slice(10, 21),
      index * nativeSceneValueStride + 22);

    nativeSceneValues[index * nativeSceneValueStride + 33] =
      nativeSceneFilterResolution;
  }
}

function closeNativeSceneFilters(count, parentIndex, clip) {
  for (var index = count - 1; index >= 0; index--) {
    nativeSceneFilterMarker(7, 0, 0, null, parentIndex, clip);
  }
  nativeSceneFilterDepth -= count;
}

var nativeIdentityTransform = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };
var nativeSceneRootTransform = nativeIdentityTransform;
var nativeSceneRootUsesWorldTransform = false;
var nativeSceneUsePixiWorldState = false;
var nativeSceneTransformsPrepared = false;
var nativeSceneFilterResolution = 1;
var nativeSceneRoundPixels = false;
var nativeScenePlainSpriteSegments = true;
var nativeSceneRenderer = null;

function nativeComposeTransform(parent, local) {
  return {
    a: parent.a * local.a + parent.c * local.b,
    b: parent.b * local.a + parent.d * local.b,
    c: parent.a * local.c + parent.c * local.d,
    d: parent.b * local.c + parent.d * local.d,
    tx: parent.a * local.tx + parent.c * local.ty + parent.tx,
    ty: parent.b * local.tx + parent.d * local.ty + parent.ty
  };
}

function nativeMaskWorldTransform(mask) {
  if (nativeSceneUsePixiWorldState && mask.worldTransform) {
    return nativeComposeTransform(nativeSceneRootTransform, mask.worldTransform);
  }
  var chain = [];
  var current = mask;
  while (current && current !== nativeTransformParent) {
    chain.push(current);
    current = current.parent;
  }
  var hasSceneRoot = current === nativeTransformParent;
  var world = nativeSceneRootTransform;
  for (var index = chain.length - 1; index >= 0; index--) {
    var transform = chain[index].transform;
    if (!transform) continue;
    if (hasSceneRoot && nativeSceneRootUsesWorldTransform &&
        index === chain.length - 1) {
      world = nativeComposeTransform(world,
        transform.worldTransform || nativeIdentityTransform);
      continue;
    }
    if (typeof transform.updateLocalTransform === 'function') {
      transform.updateLocalTransform();
    }
    world = nativeComposeTransform(world,
      transform.localTransform || nativeIdentityTransform);
  }
  return world;
}

function nativeMaskWorldAlpha(mask) {
  if (nativeSceneUsePixiWorldState && Number.isFinite(mask.worldAlpha)) return mask.worldAlpha;
  var alpha = 1;
  var current = mask;
  while (current && current !== nativeTransformParent) {
    alpha *= current.alpha === undefined ? 1 : current.alpha;
    current = current.parent;
  }
  return alpha;
}

function nativeSpriteMaskGeometry(mask) {
  if (!mask || !(mask instanceof PIXI.Sprite)) return null;
  var texture = mask.texture;
  var baseTexture = texture && texture.baseTexture;
  var baseSource = baseTexture && baseTexture.source;
  var source = nativeTextureSource(baseSource);
  var rawFrame = texture && (texture._frame || texture.frame);
  var sourceWidth = baseSource && (baseSource.width || baseTexture.width);
  var sourceHeight = baseSource && (baseSource.height || baseTexture.height);
  var anchor = mask.anchor || { x: 0, y: 0 };
  var original = texture && (texture.orig || rawFrame);
  var trim = texture && texture.trim;
  if (!source || !rawFrame || !sourceWidth || !sourceHeight || !original ||
      !Number.isFinite(Number(anchor.x)) || !Number.isFinite(Number(anchor.y))) {
    return null;
  }
  var localX = trim ? trim.x - anchor.x * original.width :
    -anchor.x * original.width;
  var localY = trim ? trim.y - anchor.y * original.height :
    -anchor.y * original.height;
  var localWidth = trim ? trim.width : original.width;
  var localHeight = trim ? trim.height : original.height;
  var resolution = Math.max(0.000001, Number(baseTexture.resolution) || 1);
  if (![localX, localY, localWidth, localHeight, resolution].every(Number.isFinite) ||
      localWidth <= 0 || localHeight <= 0) return null;
  return { texture: texture, baseTexture: baseTexture, baseSource: baseSource,
    source: source, rawFrame: rawFrame, original: original, trim: trim,
    resolution: resolution, sourceWidth: sourceWidth, sourceHeight: sourceHeight,
    localX: localX, localY: localY, localWidth: localWidth,
    localHeight: localHeight, frame: { x: rawFrame.x * resolution,
      y: rawFrame.y * resolution, width: rawFrame.width * resolution,
      height: rawFrame.height * resolution } };
}

function nativeSpriteRectangleMask(mask) {
  if (!PMJS.optimizations.isEnabled('scene.solid-sprite-mask-clip')) return null;
  var geometry = nativeSpriteMaskGeometry(mask);
  if (!geometry || geometry.trim || Number(geometry.texture.rotate) !== 0) return null;
  var frame = geometry.rawFrame;
  var original = geometry.original;
  var baseTexture = geometry.baseTexture;
  if (Number(frame.x) !== 0 || Number(frame.y) !== 0 ||
      Number(frame.width) !== Number(baseTexture.width) ||
      Number(frame.height) !== Number(baseTexture.height) ||
      Number(original.width) !== Number(frame.width) ||
      Number(original.height) !== Number(frame.height)) return null;
  var canvasOwner = PMJS.web && PMJS.web.canvas;
  var proof = canvasOwner && canvasOwner.unitMaskRect(geometry.baseSource);
  if (!proof ||
      Number(proof.x) !== 0 || Number(proof.y) !== 0 ||
      Number(proof.width) !== geometry.frame.width ||
      Number(proof.height) !== geometry.frame.height) return null;
  if (Math.abs(nativeMaskWorldAlpha(mask) - 1) > 0.000001) return null;
  var world = nativeMaskWorldTransform(mask);
  if (!world || ![world.a, world.b, world.c, world.d, world.tx, world.ty]
      .every(Number.isFinite) || Math.abs(world.a) < 0.000001 ||
      Math.abs(world.d) < 0.000001 || Math.abs(world.b) > 0.000001 ||
      Math.abs(world.c) > 0.000001) return null;
  var left = world.a * geometry.localX + world.tx;
  var right = world.a * (geometry.localX + geometry.localWidth) + world.tx;
  var top = world.d * geometry.localY + world.ty;
  var bottom = world.d * (geometry.localY + geometry.localHeight) + world.ty;
  if (![left, right, top, bottom].every(Number.isFinite) ||
      [left, right, top, bottom].some(function(value) {
        return Math.abs(value - Math.round(value)) > 0.000001;
      })) return null;
  return { left: Math.min(left, right), top: Math.min(top, bottom),
    right: Math.max(left, right), bottom: Math.max(top, bottom) };
}

function nativeRectangleMask(mask) {
  if (!mask) return null;
  if (!PIXI.Graphics || !(mask instanceof PIXI.Graphics) ||
      typeof mask.getBounds !== 'function') {
    return typeof nativeSpriteRectangleMask === 'function' ?
      nativeSpriteRectangleMask(mask) : null;
  }
  var graphics = mask.graphicsData;
  var item = graphics && graphics.length === 1 ? graphics[0] : null;
  if (!item || !item.fill || item.lineWidth > 0 || item.holes && item.holes.length ||
      !item.shape || !(item.shape instanceof PIXI.Rectangle)) return null;
  var world = nativeMaskWorldTransform(mask);
  if (world && (Math.abs(world.b) > 0.000001 || Math.abs(world.c) > 0.000001)) {
    return null;
  }
  var shape = item.shape;
  var left = world.a * shape.x + world.tx;
  var right = world.a * (shape.x + shape.width) + world.tx;
  var top = world.d * shape.y + world.ty;
  var bottom = world.d * (shape.y + shape.height) + world.ty;
  if (![left, right, top, bottom].every(Number.isFinite)) return null;
  return { left: Math.min(left, right), top: Math.min(top, bottom),
    right: Math.max(left, right), bottom: Math.max(top, bottom) };
}

function appendNativeGraphicsShape(context, shape) {
  if (!shape) return false;
  if (shape.type === 0 && shape.points) {
    if (shape.points.length >= 2) context.moveTo(shape.points[0], shape.points[1]);
    for (var point = 2; point < shape.points.length; point += 2) {
      context.lineTo(shape.points[point], shape.points[point + 1]);
    }
    if (shape.closed !== false) context.closePath();
    return true;
  }
  if (shape.type === 1) {
    context.rect(shape.x, shape.y, shape.width, shape.height);
    return true;
  }
  if (shape.type === 2) {
    context.arc(shape.x, shape.y, shape.radius, 0, Math.PI * 2);
    context.closePath();
    return true;
  }
  if (shape.type === 3) {
    var segments = 32;
    for (var step = 0; step <= segments; step++) {
      var angle = step / segments * Math.PI * 2;
      var px = shape.x + Math.cos(angle) * shape.width;
      var py = shape.y + Math.sin(angle) * shape.height;
      if (!step) context.moveTo(px, py); else context.lineTo(px, py);
    }
    context.closePath();
    return true;
  }
  if (shape.type === 4) {
    var radius = Math.max(0, Math.min(shape.radius,
      Math.min(shape.width, shape.height) / 2));
    context.moveTo(shape.x + radius, shape.y);
    context.lineTo(shape.x + shape.width - radius, shape.y);
    context.arc(shape.x + shape.width - radius, shape.y + radius,
      radius, -Math.PI / 2, 0);
    context.lineTo(shape.x + shape.width, shape.y + shape.height - radius);
    context.arc(shape.x + shape.width - radius, shape.y + shape.height - radius,
      radius, 0, Math.PI / 2);
    context.lineTo(shape.x + radius, shape.y + shape.height);
    context.arc(shape.x + radius, shape.y + shape.height - radius,
      radius, Math.PI / 2, Math.PI);
    context.lineTo(shape.x, shape.y + radius);
    context.arc(shape.x + radius, shape.y + radius, radius, Math.PI, Math.PI * 1.5);
    context.closePath();
    return true;
  }
  return false;
}

function ensureNativeGraphics(graphics, maskOnly) {
  graphics.__pmjsGraphicsUnsupported = false;
  var revision = Number(graphics.dirty) || 0;
  var canvasProperty = maskOnly ? '__pmjsGraphicsMaskCanvas' : '__pmjsGraphicsCanvas';
  var revisionProperty = maskOnly ? '__pmjsGraphicsMaskRevision' :
    '__pmjsGraphicsRevision';
  if (graphics[canvasProperty] && graphics[revisionProperty] === revision &&
      PMJS.optimizations.isEnabled('scene.graphics-cache')) {
    return graphics[canvasProperty];
  }
  var bounds = graphics.getLocalBounds();
  if (!bounds || bounds.width <= 0 || bounds.height <= 0) return null;
  var padding = Math.max(2, Math.ceil(graphics.boundsPadding || 0));
  var canvas = graphics[canvasProperty] || new CanvasElement();
  canvas.width = Math.max(1, Math.ceil(bounds.width) + padding * 2);
  canvas.height = Math.max(1, Math.ceil(bounds.height) + padding * 2);
  var context = canvas.getContext('2d');
  context.resetTransform();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.globalAlpha = 1;
  context.translate(-bounds.x + padding, -bounds.y + padding);
  var data = graphics.graphicsData || [];
  for (var index = 0; index < data.length; index++) {
    var item = data[index], shape = item.shape;
    if (!shape) continue;
    context.beginPath();
    if (!appendNativeGraphicsShape(context, shape)) {
      PMJS.compat.hit('render.graphics', 'shape=' + shape.type);
      graphics.__pmjsGraphicsUnsupported = true;
      return null;
    }
    var holes = item.holes || [];
    for (var holeIndex = 0; holeIndex < holes.length; holeIndex++) {
      var holeShape = holes[holeIndex] && (holes[holeIndex].shape || holes[holeIndex]);
      if (!appendNativeGraphicsShape(context, holeShape)) {
        PMJS.compat.hit('render.graphics-hole',
          'shape=' + (holeShape && holeShape.type));
        graphics.__pmjsGraphicsUnsupported = true;
        return null;
      }
    }
    if (item.fill) {
      context.fillStyle = maskOnly ? '#ffffff' :
        '#' + ('000000' + (item.fillColor >>> 0).toString(16)).slice(-6);
      context.globalAlpha = maskOnly ? 1 :
        (item.fillAlpha === undefined ? 1 : item.fillAlpha);
      context.fill(holes.length ? 'evenodd' : 'nonzero');
    }
    if (item.lineWidth > 0) {
      context.strokeStyle = maskOnly ? '#ffffff' :
        '#' + ('000000' + (item.lineColor >>> 0).toString(16)).slice(-6);
      context.globalAlpha = maskOnly ? 1 :
        (item.lineAlpha === undefined ? 1 : item.lineAlpha);
      context.lineWidth = item.lineWidth;
      context.stroke();
    }
  }
  graphics[canvasProperty] = canvas;
  graphics[revisionProperty] = revision;
  canvas.__pmjsGraphicsOffsetX = bounds.x - padding;
  canvas.__pmjsGraphicsOffsetY = bounds.y - padding;
  return canvas;
}

function nativeAlphaMask(mask) {
  if (!mask || !mask.transform) return null;
  var world = nativeMaskWorldTransform(mask);
  var determinant = world.a * world.d - world.b * world.c;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 0.000001) return null;
  var inverse = [world.d / determinant, -world.b / determinant,
    -world.c / determinant, world.a / determinant, 0, 0];
  inverse[4] = -(inverse[0] * world.tx + inverse[2] * world.ty);
  inverse[5] = -(inverse[1] * world.tx + inverse[3] * world.ty);
  var source = null, frame = null;
  var localX = 0, localY = 0, localWidth = 0, localHeight = 0;
  if (PIXI.Graphics && mask instanceof PIXI.Graphics) {
    var canvas = ensureNativeGraphics(mask, true);
    if (canvas) {
      source = canvas._ensureNativeCanvas();
      localX = canvas.__pmjsGraphicsOffsetX;
      localY = canvas.__pmjsGraphicsOffsetY;
      localWidth = canvas.width;
      localHeight = canvas.height;
      frame = { x: 0, y: 0, width: canvas.width, height: canvas.height };
    }
  } else if (mask instanceof PIXI.Sprite) {
    var geometry = nativeSpriteMaskGeometry(mask);
    if (!geometry) return null;
    source = geometry.source;
    frame = geometry.frame;
    localX = geometry.localX;
    localY = geometry.localY;
    localWidth = geometry.localWidth;
    localHeight = geometry.localHeight;
  }
  if (!source || localWidth <= 0 || localHeight <= 0) return null;
  return { handle: source.handle, transform: [
    inverse[0], inverse[1], inverse[2], inverse[3],
    inverse[4] - localX, inverse[5] - localY
  ], frame: [frame.x, frame.y, frame.width, frame.height],
    alpha: mask instanceof PIXI.Sprite ? Math.max(0, Math.min(1,
      Number(nativeMaskWorldAlpha(mask)) || 0)) : 1,
    usesRed: mask instanceof PIXI.Sprite,
    rotation: mask instanceof PIXI.Sprite ? (Number(mask.texture.rotate) || 0) : 0,
    size: [localWidth, localHeight] };
}

function ensureNativeGpuMesh(mesh) {
  var texture = mesh.texture;
  var baseTexture = texture && texture.baseTexture;
  var source = baseTexture && baseTexture.source;
  var nativeSource = nativeTextureSource(source);
  var vertices = mesh.vertices, uvs = mesh.uvs, indices = mesh.indices;
  if (!nativeSource || !vertices || !uvs || !indices) return 0;
  var drawMode = mesh.drawMode === PIXI.mesh.Mesh.DRAW_MODES.TRIANGLES ? 1 : 0;
  var uvTransform = mesh.uploadUvTransform && mesh._uvTransform &&
    mesh._uvTransform.mapCoord;
  var retained = PMJS.optimizations.isEnabled('scene.retained-mesh-geometry') &&
    nativeRetainedMeshes.get(mesh);
  var signature = retained && [nativeSource.handle, drawMode, texture._updateID,
    uvTransform && [uvTransform.a, uvTransform.b, uvTransform.c,
      uvTransform.d, uvTransform.tx, uvTransform.ty].join(',')].join(':');
  if (retained && retained.handle && retained.handle === mesh.__pmjsNativeMesh &&
      retained.signature === signature) {
    nativeMaterializationStats.meshHits++;
    return retained.handle;
  }
  if (typeof nativeMaterializationStats !== 'undefined') {
    nativeMaterializationStats.meshMisses++;
  }
  var nativeUvs = Array.prototype.slice.call(uvs);
  if (uvTransform) {
    for (var uvIndex = 0; uvIndex < nativeUvs.length; uvIndex += 2) {
      var uvX = nativeUvs[uvIndex], uvY = nativeUvs[uvIndex + 1];
      nativeUvs[uvIndex] = uvTransform.a * uvX + uvTransform.c * uvY + uvTransform.tx;
      nativeUvs[uvIndex + 1] =
        uvTransform.b * uvX + uvTransform.d * uvY + uvTransform.ty;
    }
  }
  var geometry = { image: nativeSource.handle, positions: Array.prototype.slice.call(vertices),
    uvs: nativeUvs, indices: Array.prototype.slice.call(indices), drawMode: drawMode };
  var material = nativeMeshMaterials.get(mesh);
  var nativeMesh;
  if (!material) {
    nativeMesh = NativeHost.render.createMesh(geometry.image, geometry.positions,
      geometry.uvs, geometry.indices, geometry.drawMode);
  } else if (material.owner === 'mpp-triangle-bitmap') {
    nativeMesh = NativeHost.plugins.mpp.createBitmapMesh(geometry.image, geometry.positions,
      geometry.uvs, geometry.indices, geometry.drawMode, material.descriptor);
  } else if (material.owner === 'mv-bitmap') {
    nativeMesh = NativeHost.mv.createBitmapMesh(geometry.image, geometry.positions,
      geometry.uvs, geometry.indices, geometry.drawMode, {
        texelBounds: material.descriptor.texelBounds,
        alphaMode: mesh.texture.baseTexture.__pmjsPremultiplied ? 'premultiplied' : 'straight'
      });
  } else {
    throw new TypeError('Unknown retained mesh material');
  }
  pmjsAdoptNativeGeometry(mesh, 'mesh', nativeMesh);
  if (retained) {
    retained.handle = mesh.__pmjsNativeMesh;
    retained.signature = signature;
  }
  return mesh.__pmjsNativeMesh;
}

function nativeFilterMatches(filter, ctor, name) {
  return !!filter && typeof ctor === 'function' && filter.constructor === ctor;
}

function nativeColorMatrixIsIdentity(values) {
  if (!values || values.length !== nativeSceneColorIdentity.length) return false;
  for (var index = 0; index < nativeSceneColorIdentity.length; index++) {
    if (!Number.isFinite(values[index]) ||
        values[index] !== nativeSceneColorIdentity[index]) {
      return false;
    }
  }
  return true;
}
// END js/pmjs-pixi4/scene-primitives.js

// BEGIN js/pmjs-pixi4/scene-filters.js
var nativeCustomFilterPlans = [];
function disposeNativeCustomFilterPlans(plans) {
  if (!plans) return;
  for (var index = 0; index < plans.length; index++) {
    if (plans[index] && typeof plans[index].dispose === 'function') {
      plans[index].dispose();
    }
  }
}
var nativeCustomFilterDefaultVertex = 'attribute vec2 aVertexPosition;\n' +
  'attribute vec2 aTextureCoord;\nuniform mat3 projectionMatrix;\n' +
  'varying vec2 vTextureCoord;\nvoid main(){\n' +
  'gl_Position=vec4((projectionMatrix*vec3(aVertexPosition,1.0)).xy,0.0,1.0);\n' +
  'vTextureCoord=aTextureCoord;\n}';

var nativeCustomFilterShaderCache = Object.create(null);
function nativeResolveFilterProgram(filter) {
  var renderer = nativeSceneRenderer || globalThis.Graphics && Graphics._renderer;
  var context = renderer && renderer.CONTEXT_UID || 0;
  var cache = renderer && renderer.filterManager && renderer.filterManager.shaderCache ||
    nativeCustomFilterShaderCache;
  var shaders = filter.glShaders || (filter.glShaders = {});
  var shader = shaders[context];
  if (!shader && filter.glShaderKey) shader = cache[filter.glShaderKey];
  if (!shader) {
    var fragment = Array.isArray(filter.fragmentSrc) ? filter.fragmentSrc.join('\n') : String(filter.fragmentSrc);
    var vertex = filter.vertexSrc || nativeCustomFilterDefaultVertex;
    if (Array.isArray(vertex)) vertex = vertex.join('\n');
    var key = vertex + '\u0000' + fragment;
    var program = nativeCustomFilterPrograms.get(key);
    if (!program) {
      program = NativeHost.render.createFilterProgram(fragment, vertex);
      nativeCustomFilterPrograms.set(key, program);
    }
    shader = { _pmjsFilterProgram: program,
      uniforms: Object.create(null),
      bind: function() { PMJS.compat.hit('renderer.shader-bind', 'direct filter shader'); },
      destroy: function() { this._pmjsFilterProgram = null; } };
    if (filter.glShaderKey) cache[filter.glShaderKey] = shader;
  }
  shaders[context] = shader;
  if (!shader._pmjsFilterProgram) throw new Error('filter shader is destroyed or has no native program');
  return shader._pmjsFilterProgram;
}

function nativeRecordCustomFilter(filter, node, filters) {
  filters = filters || [filter];
  var resolution = filter.resolution === undefined ? 1 : Number(filter.resolution);
  var padding = filter.padding === undefined ? 4 : Number(filter.padding) | 0;
  if (!Number.isFinite(resolution) || resolution <= 0 || resolution > 16 || padding < 0) return null;
  // Encoding must not repeat transform callbacks while reading filter bounds.
  var bounds = node.filterArea || (node.getBounds && node.getBounds(
    typeof nativeSceneUsePixiWorldState !== 'undefined' && nativeSceneUsePixiWorldState));
  if (!bounds) return null;
  var frame = { x: (bounds.x * resolution | 0) / resolution,
    y: (bounds.y * resolution | 0) / resolution,
    width: (bounds.width * resolution | 0) / resolution,
    height: (bounds.height * resolution | 0) / resolution };
  var renderer = nativeSceneRenderer || globalThis.Graphics && Graphics._renderer;
  var screenWidth = Number(renderer && renderer.screen && renderer.screen.width ||
    globalThis.Graphics && (Graphics.width || Graphics._width)) || 816;
  var screenHeight = Number(renderer && renderer.screen && renderer.screen.height ||
    globalThis.Graphics && (Graphics.height || Graphics._height)) || 624;
  var activeTarget = renderer && renderer._activeRenderTarget;
  var targetFrame = activeTarget && activeTarget.size ||
    { x: 0, y: 0, width: screenWidth, height: screenHeight };
  var fullScreen = Number(String(PIXI.VERSION || '4.5').split('.')[1]) >= 8 &&
    node.filterArea && bounds.x === 0 && bounds.y === 0 &&
    bounds.width === screenWidth && bounds.height === screenHeight;
  if (!fullScreen && filter.autoFit !== false && !(activeTarget && activeTarget.transform)) {
    var right = Math.min(targetFrame.x + targetFrame.width, frame.x + frame.width);
    var bottom = Math.min(targetFrame.y + targetFrame.height, frame.y + frame.height);
    frame.x = Math.max(targetFrame.x, frame.x); frame.y = Math.max(targetFrame.y, frame.y);
    frame.width = Math.max(0, right - frame.x); frame.height = Math.max(0, bottom - frame.y);
  }
  if (!fullScreen) {
    frame.x -= padding; frame.y -= padding;
    frame.width += padding * 2; frame.height += padding * 2;
  }
  var plan = { frame: [frame.x, frame.y, frame.width, frame.height],
    resolutions: [resolution, 1], passes: [] };
  var targets = [], pool = [];
  function target(index, targetResolution) {
    function pot(value) { value = Math.max(1, value | 0); var size = 1; while (size < value) size *= 2; return size; }
    var result = { _nativeFilterTarget: index, resolution: targetResolution,
      size: { width: pot(frame.width * targetResolution) / targetResolution,
        height: pot(frame.height * targetResolution) / targetResolution },
      sourceFrame: frame, destinationFrame: { x: 0, y: 0, width: frame.width, height: frame.height },
      transform: null };
    targets.push(result);
    return result;
  }
  var input = target(0, resolution), output = target(1, 1);
  var state = { sourceFrame: frame, destinationFrame: input.destinationFrame,
    renderTarget: input, resolution: resolution, target: node, filters: [filter] };
  var manager = {
    filterData: { index: 1, stack: [null, state] },
    renderer: renderer ||
      { resolution: 1, width: screenWidth, height: screenHeight, screen: { x: 0, y: 0, width: screenWidth, height: screenHeight } },
    currentState: function() { return state; },
    getRenderTarget: function(clear, requestedResolution) {
      var requested = Number(requestedResolution) || resolution;
      for (var i = 0; i < pool.length; i++) {
        if (pool[i].resolution === requested) return pool.splice(i, 1)[0];
      }
      var index = plan.resolutions.length;
      plan.resolutions.push(requested);
      return target(index, requested);
    },
    returnRenderTarget: function(value) {
      if (targets.indexOf(value) < 0 || value === output || pool.indexOf(value) >= 0)
        throw new Error('invalid returned filter target');
      pool.push(value);
    },
    getPotRenderTarget: function(gl, width, height, requestedResolution) {
      if (width !== frame.width || height !== frame.height)
        throw new Error('filter target dimensions differ from source frame');
      return this.getRenderTarget(false, requestedResolution);
    },
    applyFilter: function(passFilter, passInput, passOutput, clear) {
      if (targets.indexOf(passInput) < 0 || targets.indexOf(passOutput) < 0 ||
          passInput === passOutput)
        throw new Error('invalid filter pass target or transform');
      var program = nativeResolveFilterProgram(passFilter);
      var pass = { program: program.handle, input: passInput._nativeFilterTarget,
        output: passOutput._nativeFilterTarget, clear: !!clear,
        blend: Number(passFilter.blendMode) || 0, uniforms: [], samplers: [] };
      var transform = passOutput.transform;
      if (transform) pass.transform = [transform.a, transform.b, transform.c, transform.d, transform.tx, transform.ty];
      for (var index = 0; index < program.uniforms.length; index++) {
        var uniform = program.uniforms[index];
        var value = passFilter.uniforms && passFilter.uniforms[uniform.name];
        if (uniform.sampler) {
          var values = uniform.size === 1 ? [value] : value;
          if (!values || values.length !== uniform.size) throw new Error('invalid filter sampler array');
          for (var samplerIndex = 0; samplerIndex < values.length; samplerIndex++) {
            var texture = values[samplerIndex];
            if (targets.indexOf(texture) >= 0) {
              pass.samplers.push({ image: 0, target: texture._nativeFilterTarget });
            } else if (texture === 0) {
              pass.samplers.push({ image: 0, target: pass.input });
            } else {
              var base = texture && texture.baseTexture;
              var image = base && nativeTextureSource(base.source);
              if (!image || !image.handle) throw new Error('filter sampler has no native image');
              pass.samplers.push({ image: image.handle, target: 0, nearest: base.scaleMode === PIXI.SCALE_MODES.NEAREST,
                mipmap: !!base.mipmap, wrap: base.wrapMode === 1 ? 10497 :
                  base.wrapMode === 2 ? 33648 : 33071 });
            }
          }
          continue;
        }
        if (typeof value === 'number' || typeof value === 'boolean' ||
            value === undefined && uniform.size === 1) value = [Number(value)];
        else if (value && uniform.size === 2 && value.x !== undefined) value = [value.x, value.y];
        else if (value && uniform.size === 9 && value.a !== undefined) value = value.toArray(true);
        if (!value || value.length !== uniform.size) throw new Error('invalid filter uniform: ' + uniform.name);
        for (var component = 0; component < uniform.size; component++) {
          var number = Number(value[component]);
          var classification = Number.isNaN(number) ? 1 : number === Infinity ? 2 : number === -Infinity ? 3 : 0;
          if (classification && !NativeHost.render.exceptionalUniforms)
            throw new Error('host lacks exceptional filter uniforms: ' + uniform.name);
          pass.uniforms.push(classification ? 0 : number);
          if (classification && !pass.uniformClasses) {
            pass.uniformClasses = pass.uniforms.map(function() { return 0; });
          } else if (pass.uniformClasses) pass.uniformClasses.push(0);
          if (classification) pass.uniformClasses[pass.uniforms.length - 1] = classification;
        }
      }
      plan.passes.push(pass);
    }
  };
  manager.freePotRenderTarget = manager.returnRenderTarget;
  if (typeof NativeFilterManager === 'function') {
    ['calculateScreenSpaceMatrix', 'calculateNormalizedScreenSpaceMatrix', 'calculateSpriteMatrix'].forEach(function(name) {
      manager[name] = NativeFilterManager.prototype[name];
    });
  }
  var flip = input;
  var flop = filters.length > 1 ? manager.getRenderTarget(true) : output;
  state.filters = filters;
  for (var filterIndex = 0; filterIndex < filters.length; filterIndex++) {
    var currentFilter = filters[filterIndex];
    var last = filterIndex === filters.length - 1;
    var destination = last ? output : flop;
    if (currentFilter.apply) currentFilter.apply(manager, flip, destination, !last, state);
    else manager.applyFilter(currentFilter, flip, destination, !last);
    if (!last) { flop = flip; flip = destination; }
  }
  var projection = nativeSceneRootTransform;
  if (projection !== nativeIdentityTransform && projection.b === 0 &&
      projection.c === 0 && projection.a > 0 && projection.a === projection.d &&
      filters.every(function(current) {
        return nativeFilterCopiesPixels(current) ||
          current.constructor === nativeSpriteMaskConstructor;
      })) {
    // Preserve the physical sampling grid when projecting logical filter frames.
    var scale = projection.a;
    plan.frame = [frame.x * scale + projection.tx, frame.y * scale + projection.ty,
      frame.width * scale, frame.height * scale];
    plan.resolutions = plan.resolutions.map(function(value, index) {
      return index === 1 ? value : value / scale;
    });
  }
  var resource = NativeHost.render.createFilterPlan(plan);
  nativeCustomFilterPlans.push(resource);
  return { kind: 31, resource: resource.handle, parameters: [padding,
    PMJS.optimizations.isEnabled('scene.filter-intermediate-cache') ? 1 : 0,
    PMJS.optimizations.isEnabled('scene.constant-black-group') ? 1 : 0], frame: frame };
}

var nativeCoreFilterContracts = [];
['ColorMatrixFilter', 'AlphaFilter', 'VoidFilter', 'BlurFilter', 'BlurXFilter', 'BlurYFilter',
  'FXAAFilter'].forEach(function(name) {
  var Constructor = PIXI.filters && PIXI.filters[name];
  if (typeof Constructor !== 'function') return;
  var instance = new Constructor();
  if (instance.fragmentSrc) nativeCoreFilterContracts.push({ Constructor: Constructor,
    vertex: instance.vertexSrc, fragment: instance.fragmentSrc, apply: instance.apply,
    resolution: instance.resolution, padding: instance.padding, autoFit: instance.autoFit,
    blendMode: instance.blendMode });
});

function nativeFilterCopiesPixels(filter) {
  if (filter.constructor !== PIXI.filters.VoidFilter &&
      filter.constructor !== PIXI.filters.AlphaFilter) return false;
  var alpha = filter.alpha === undefined && filter.uniforms ? filter.uniforms.uAlpha : filter.alpha;
  if (alpha !== undefined && Number(alpha) !== 1) return false;
  return nativeCoreFilterContracts.some(function(contract) {
    return filter.constructor === contract.Constructor && filter.vertexSrc === contract.vertex &&
      filter.fragmentSrc === contract.fragment && filter.apply === contract.apply;
  });
}

function nativeFilterNeedsAuthoredProgram(filter) {
  if (!filter || !filter.fragmentSrc) return false;
  for (var index = 0; index < nativeCoreFilterContracts.length; index++) {
    var contract = nativeCoreFilterContracts[index];
    if (filter.constructor === contract.Constructor) {
      return filter.vertexSrc !== contract.vertex || filter.fragmentSrc !== contract.fragment ||
        filter.apply !== contract.apply || filter.resolution !== contract.resolution ||
        filter.padding !== contract.padding || filter.autoFit !== contract.autoFit ||
        filter.blendMode !== contract.blendMode;
    }
  }
  return true;
}

var nativeCustomFilterPrograms = new Map();
function nativeCustomFilterGroup(filter, node) {
  if (!filter || !filter.fragmentSrc ||
      typeof NativeHost.render.createFilterProgram !== 'function' ||
      typeof NativeHost.render.createFilterPlan !== 'function') return null;
  try { return nativeRecordCustomFilter(filter, node); }
  catch (error) {
    PMJS.compat.hit('render.filter-program', String(error.message || error));
    return null;
  }
}

function nativeWindowLayerHasContent(node) {
  var children = node.children || [];
  for (var index = 0; index < children.length; index++) {
    var child = children[index];
    if (child._isWindow && child.visible && child.openness > 0) return true;
  }
  return false;
}

function nativeSceneFilter(node, activeFilters) {
  if (!activeFilters.length) {
    return { blur: 0, groups: [], unsupported: false };
  }
  var windowFilter = activeFilters.length === 1 && activeFilters[0];
  if (typeof WindowLayer === 'function' && node instanceof WindowLayer &&
      windowFilter === WindowLayer.voidFilter && windowFilter.fragmentSrc && !nativeWindowLayerHasContent(node) &&
      !nativeFilterNeedsAuthoredProgram(windowFilter)) {
    var emptyWindowAlpha = windowFilter.alpha === undefined && windowFilter.uniforms ?
      windowFilter.uniforms.uAlpha : windowFilter.alpha;
    if (emptyWindowAlpha === undefined || Number(emptyWindowAlpha) === 1) {
      return { blur: 0, groups: [], unsupported: false };
    }
  }
  if (typeof NativeHost.render.createFilterPlan === 'function' &&
      activeFilters.some(function(filter) {
        return filter && filter.enabled !== false && filter.fragmentSrc &&
          (node.filterArea || nativeFilterNeedsAuthoredProgram(filter));
      })) {
    var actualFilters = activeFilters.filter(function(filter) { return filter && filter.enabled !== false; });
    if (actualFilters.length) {
      try {
        var actualGroup = nativeRecordCustomFilter(actualFilters[0], node, actualFilters);
        if (actualGroup) return { blur: 0, groups: [actualGroup], unsupported: false };
      } catch (error) {
        PMJS.compat.hit('render.filter-program', String(error.message || error));
        return { blur: 0, groups: [], unsupported: true, filters: actualFilters };
      }
    }
  }
  if (typeof NativeHost.render.createFilterPlan === 'function') {
    try {
      activeFilters.forEach(function(filter) {
        if (filter && filter.enabled !== false && filter.fragmentSrc) nativeResolveFilterProgram(filter);
      });
    } catch (error) {
      PMJS.compat.hit('render.filter-program', String(error.message || error));
      return { blur: 0, groups: [], unsupported: true, filters: activeFilters };
    }
  }
  var MvToneFilter = typeof ToneFilter === 'function' ? ToneFilter : null;
  var DisplacementFilter = PIXI.filters && PIXI.filters.DisplacementFilter;
  var NoiseFilter = PIXI.filters && PIXI.filters.NoiseFilter;
  var GlitchFilter = PIXI.filters && PIXI.filters.GlitchFilter;
  var ZoomBlurFilter = PIXI.filters && PIXI.filters.ZoomBlurFilter;
  var ShockwaveFilter = PIXI.filters && PIXI.filters.ShockwaveFilter;
  var AdvancedBloomFilter = PIXI.filters && PIXI.filters.AdvancedBloomFilter;
  var CRTFilter = PIXI.filters && PIXI.filters.CRTFilter;
  var AdjustmentFilter = PIXI.filters && PIXI.filters.AdjustmentFilter;
  var PixelateFilter = PIXI.filters && PIXI.filters.PixelateFilter;
  var RGBSplitFilter = PIXI.filters && PIXI.filters.RGBSplitFilter;
  var BulgePinchFilter = PIXI.filters && PIXI.filters.BulgePinchFilter;
  var TwistFilter = PIXI.filters && PIXI.filters.TwistFilter;
  var AsciiFilter = PIXI.filters && PIXI.filters.AsciiFilter;
  var DotFilter = PIXI.filters && PIXI.filters.DotFilter;
  var EmbossFilter = PIXI.filters && PIXI.filters.EmbossFilter;
  var CrossHatchFilter = PIXI.filters && PIXI.filters.CrossHatchFilter;
  var RadialBlurFilter = PIXI.filters && PIXI.filters.RadialBlurFilter;
  var ReflectionFilter = PIXI.filters && PIXI.filters.ReflectionFilter;
  var MotionBlurFilter = PIXI.filters && PIXI.filters.MotionBlurFilter;
  var AlphaFilter = PIXI.filters && PIXI.filters.AlphaFilter;
  var OldFilmFilter = PIXI.filters && PIXI.filters.OldFilmFilter;
  var GlowFilter = PIXI.filters && PIXI.filters.GlowFilter;
  var GodrayFilter = PIXI.filters && PIXI.filters.GodrayFilter;
  var KawaseBlurFilter = PIXI.filters && PIXI.filters.KawaseBlurFilter;
  var ColorMatrixFilter = PIXI.filters && PIXI.filters.ColorMatrixFilter;
  var BlurXFilter = PIXI.filters && PIXI.filters.BlurXFilter;
  var BlurYFilter = PIXI.filters && PIXI.filters.BlurYFilter;
  var FXAAFilter = PIXI.filters && PIXI.filters.FXAAFilter;
  var effectiveFilters = activeFilters.filter(function(filter) {
    if (!filter || filter.enabled === false) return false;
    if (typeof WindowLayer === 'function' && node instanceof WindowLayer &&
        filter === WindowLayer.voidFilter) return true;
    if (AlphaFilter && filter instanceof AlphaFilter) {
      var filterAlpha = filter.alpha === undefined && filter.uniforms ?
        filter.uniforms.uAlpha : filter.alpha;
      if (filterAlpha === undefined) filterAlpha = 1;
      return Number(filterAlpha) !== 1;
    }
    if (nativeFilterMatches(filter, ColorMatrixFilter, 'ColorMatrixFilter') ||
        nativeFilterMatches(filter, MvToneFilter, 'ToneFilter')) {
      var colorAlpha = filter.alpha === undefined && filter.uniforms ?
        filter.uniforms.uAlpha : filter.alpha;
      if (Number(colorAlpha) === 0) return false;
      var colorValues = filter.matrix || filter.uniforms && filter.uniforms.m;
      return !nativeColorMatrixIsIdentity(colorValues);
    }
    // A zero-slice glitch filter is an identity pass.
    if (nativeFilterMatches(filter, GlitchFilter, 'GlitchFilter')) {
      return Number(filter.slices) > 0;
    }
    if (nativeFilterMatches(filter, NoiseFilter, 'NoiseFilter')) {
      return Number(filter.noise) !== 0;
    }
    if (nativeFilterMatches(filter, DisplacementFilter, 'DisplacementFilter')) {
      return !filter.scale || Number(filter.scale.x) !== 0 ||
        Number(filter.scale.y) !== 0;
    }
    if ((BlurXFilter && filter instanceof BlurXFilter) ||
        (BlurYFilter && filter instanceof BlurYFilter)) {
      return Number(filter.blur) !== 0;
    }
    return true;
  });
  if (!effectiveFilters.length) return { blur: 0, groups: [], unsupported: false };
  var filter = effectiveFilters.length === 1 && effectiveFilters[0];
  var neutralWindowFilter = typeof WindowLayer === 'function' &&
    node instanceof WindowLayer && filter === WindowLayer.voidFilter;
  var neutralStageFilter = typeof Sprite === 'function' &&
    filter === Sprite.voidFilter;
  if (neutralWindowFilter) {
    var windowGroup = nativeRecordCustomFilter(filter, node);
    if (windowGroup) return { blur: 0, groups: [windowGroup], unsupported: false };
    PMJS.compat.hit('render.window-layer', 'isolated filter target is unavailable');
    return { blur: 0, groups: [], unsupported: true };
  }
  if (neutralStageFilter) {
    return { blur: 0, groups: [], unsupported: false };
  }
  if (nativeFilterMatches(filter, MvToneFilter, 'ToneFilter') &&
      node.parent && node.parent._baseSprite === node) {
    var toneMatrix = filter.matrix || filter.uniforms && filter.uniforms.m;
    if (toneMatrix && toneMatrix.length === 20) {
      return { blur: 0, groups: [], unsupported: false,
        colorMatrix: toneMatrix,
        toneAlpha: filter.alpha === undefined ? 1 : Number(filter.alpha) };
    }
  }
  var BlurFilter = PIXI.filters && PIXI.filters.BlurFilter;
  if (effectiveFilters.length <= 4) {
    var groups = [];
    for (var groupIndex = 0; groupIndex < effectiveFilters.length; groupIndex++) {
      var groupFilter = effectiveFilters[groupIndex];
      if (nativeFilterMatches(groupFilter, BlurFilter, 'BlurFilter')) {
        var blurPasses = Math.max(1, Math.ceil(Number(groupFilter.quality) || 1));
        if (blurPasses > 15) {
          groups = null;
          break;
        }
        groups.push({ kind: 0, resource: 0,
          parameters: [Math.max(0, Number(groupFilter.blur) || 0) /
            blurPasses, blurPasses] });
        continue;
      }
      var directionalBlurKind =
        BlurXFilter && groupFilter instanceof BlurXFilter ? 27 :
        BlurYFilter && groupFilter instanceof BlurYFilter ? 28 : -1;
      if (directionalBlurKind >= 0) {
        var directionalPasses = Math.max(1, Math.ceil(Number(groupFilter.passes) || 1));
        if (directionalPasses > 15) {
          groups = null;
          break;
        }
        groups.push({ kind: directionalBlurKind, resource: 0,
          parameters: [Math.abs(Number(groupFilter.blur) || 0) /
            directionalPasses, directionalPasses] });
        continue;
      }
      if (FXAAFilter && groupFilter instanceof FXAAFilter) {
        groups.push({ kind: 29, resource: 0, parameters: [] });
        continue;
      }
      if (KawaseBlurFilter && groupFilter instanceof KawaseBlurFilter) {
        var kawaseKernels = groupFilter.kernels;
        var kawaseBlur = Math.max(0, Number(groupFilter.blur) || 0);
        if (!kawaseKernels || !kawaseKernels.length) kawaseKernels = [kawaseBlur];
        if (kawaseKernels.length > 15) {
          PMJS.compat.hit('render.kawase-kernels',
            String(kawaseKernels.length));
          groups = null;
          break;
        }
        var kawasePixel = groupFilter.pixelSize || { x: 1, y: 1 };
        groups.push({ kind: 24, resource: 0, parameters: [
          kawaseKernels.length,
          Number(kawasePixel.x !== undefined ? kawasePixel.x : kawasePixel[0]) || 1,
          Number(kawasePixel.y !== undefined ? kawasePixel.y : kawasePixel[1]) || 1
        ].concat(Array.prototype.slice.call(kawaseKernels, 0, 15)) });
        continue;
      }
      if (nativeFilterMatches(groupFilter, ColorMatrixFilter,
          'ColorMatrixFilter') ||
          nativeFilterMatches(groupFilter, MvToneFilter, 'ToneFilter')) {
        var groupMatrix = groupFilter.matrix ||
          groupFilter.uniforms && groupFilter.uniforms.m;
        if (!groupMatrix || groupMatrix.length !== 20) {
          groups = null;
          break;
        }
        var groupMatrixAlpha = groupFilter.alpha === undefined &&
          groupFilter.uniforms ? groupFilter.uniforms.uAlpha : groupFilter.alpha;
        if (groupMatrixAlpha === undefined) groupMatrixAlpha = 1;
        if (groupFilter.fragmentSrc && (!Number.isFinite(Math.fround(groupMatrixAlpha)) ||
            Array.prototype.some.call(groupMatrix, function(value) { return !Number.isFinite(Math.fround(value)); }))) {
          var exceptionalGroup = nativeCustomFilterGroup(groupFilter, node);
          if (!exceptionalGroup) return { blur: 0, groups: [], unsupported: true, filters: effectiveFilters };
          groups.push(exceptionalGroup);
          continue;
        }
        groups.push({ kind: 25, resource: 0,
          parameters: Array.prototype.slice.call(groupMatrix).concat(
            Number(groupMatrixAlpha)),
          preservesTransparentBlack: Number(groupMatrix[19]) === 0 });
        continue;
      }
      if (nativeFilterMatches(groupFilter, DisplacementFilter,
          'DisplacementFilter')) {
        var maskSprite = groupFilter.maskSprite;
        var mapTexture = maskSprite && maskSprite.texture;
        var mapSource = mapTexture && mapTexture.baseTexture &&
          mapTexture.baseTexture.source;
        var mapImage = nativeTextureSource(mapSource);
        var mapFrame = mapTexture && (mapTexture._frame || mapTexture.frame);
        var mapWorld = maskSprite && maskSprite.transform ?
          nativeMaskWorldTransform(maskSprite) : nativeIdentityTransform;
        if (!mapImage || !mapFrame || mapFrame.width <= 0 || mapFrame.height <= 0) {
          return { blur: 0, unsupported: true, filters: effectiveFilters };
        }
        groups.push({ kind: 1, resource: mapImage.handle, parameters: [
          Number(mapWorld.tx) || 0, Number(mapWorld.ty) || 0,
          Number(mapFrame.width), Number(mapFrame.height),
          groupFilter.scale ? Number(groupFilter.scale.x) || 0 : 20,
          groupFilter.scale ? Number(groupFilter.scale.y) || 0 : 20
        ] });
        continue;
      }
      if (nativeFilterMatches(groupFilter, NoiseFilter, 'NoiseFilter')) {
        groups.push({ kind: 2, resource: 0, parameters: [
          Math.max(0, Number(groupFilter.noise) || 0),
          Number(groupFilter.seed) || 0, 0, 0
        ] });
        continue;
      }
      if (nativeFilterMatches(groupFilter, GlitchFilter, 'GlitchFilter')) {
        groups.push({ kind: 2, resource: 0, parameters: [
          0, Number(groupFilter.seed) || 0,
          Math.max(0, Number(groupFilter.slices) || 0),
          Number(groupFilter.offset) || 0
        ] });
        continue;
      }
      if (ZoomBlurFilter && groupFilter instanceof ZoomBlurFilter) {
        var zoomCenter = groupFilter.center || { x: 0, y: 0 };
        groups.push({ kind: 4, resource: 0, parameters: [
          Number(zoomCenter.x !== undefined ? zoomCenter.x : zoomCenter[0]) || 0,
          Number(zoomCenter.y !== undefined ? zoomCenter.y : zoomCenter[1]) || 0,
          Number(groupFilter.strength) || 0,
          Math.max(0, Number(groupFilter.innerRadius) || 0),
          groupFilter.radius === undefined ? -1 : Number(groupFilter.radius)
        ] });
        continue;
      }
      if (ShockwaveFilter && groupFilter instanceof ShockwaveFilter) {
        var waveCenter = groupFilter.center || { x: 0, y: 0 };
        groups.push({ kind: 5, resource: 0, parameters: [
          Number(waveCenter.x !== undefined ? waveCenter.x : waveCenter[0]) || 0,
          Number(waveCenter.y !== undefined ? waveCenter.y : waveCenter[1]) || 0,
          Number(groupFilter.amplitude) || 0,
          Math.max(0, Number(groupFilter.wavelength) || 0),
          groupFilter.brightness === undefined ? 1 : Number(groupFilter.brightness),
          Number(groupFilter.time) || 0,
          groupFilter.speed === undefined ? 500 : Number(groupFilter.speed),
          groupFilter.radius === undefined ? -1 : Number(groupFilter.radius)
        ] });
        continue;
      }
      if (AdvancedBloomFilter && groupFilter instanceof AdvancedBloomFilter) {
        var bloomKernels = groupFilter.kernels;
        var bloomBlur = Math.max(0, Number(groupFilter.blur) || 0);
        var bloomQuality = Math.max(1, Math.round(Number(groupFilter.quality) || 4));
        if (!bloomKernels || !bloomKernels.length) {
          bloomKernels = [];
          var bloomStep = bloomBlur / bloomQuality;
          for (var bloomIndex = 0; bloomIndex < bloomQuality; bloomIndex++) {
            bloomKernels.push(bloomBlur - bloomStep * bloomIndex);
          }
        }
        if (bloomKernels.length > 12) {
          PMJS.compat.hit('render.advanced-bloom-kernels',
            String(bloomKernels.length));
          groups = null;
          break;
        }
        var bloomPixel = groupFilter.pixelSize || { x: 1, y: 1 };
        groups.push({ kind: 6, resource: 0, parameters: [
          groupFilter.brightness === undefined ? 1 : Number(groupFilter.brightness),
          Number(groupFilter.bloomScale) || 0,
          groupFilter.threshold === undefined ? 0.5 : Number(groupFilter.threshold),
          bloomKernels.length,
          Number(bloomPixel.x !== undefined ? bloomPixel.x : bloomPixel[0]) || 1,
          Number(bloomPixel.y !== undefined ? bloomPixel.y : bloomPixel[1]) || 1
        ].concat(Array.prototype.slice.call(bloomKernels, 0, 12)) });
        continue;
      }
      if (CRTFilter && groupFilter instanceof CRTFilter) {
        groups.push({ kind: 7, resource: 0, parameters: [
          Number(groupFilter.curvature) || 0,
          Math.max(0, Number(groupFilter.lineWidth) || 0),
          Number(groupFilter.lineContrast) || 0,
          groupFilter.verticalLine ? 1 : 0,
          Math.max(0, Number(groupFilter.noise) || 0),
          Math.max(0, Number(groupFilter.noiseSize) || 0),
          Math.max(0, Number(groupFilter.vignetting) || 0),
          Number(groupFilter.vignettingAlpha) || 0,
          Math.max(0, Number(groupFilter.vignettingBlur) || 0),
          Number(groupFilter.time) || 0
        ] });
        continue;
      }
      if (AdjustmentFilter && groupFilter instanceof AdjustmentFilter) {
        groups.push({ kind: 8, resource: 0, parameters: [
          Number(groupFilter.gamma) || 0.0001,
          Number(groupFilter.contrast) || 0,
          Number(groupFilter.saturation) || 0,
          Number(groupFilter.brightness) || 0,
          Number(groupFilter.red) || 0,
          Number(groupFilter.green) || 0,
          Number(groupFilter.blue) || 0,
          groupFilter.alpha === undefined ? 1 : Number(groupFilter.alpha)
        ] });
        continue;
      }
      if (PixelateFilter && groupFilter instanceof PixelateFilter) {
        var pixelSize = groupFilter.size || groupFilter.pixelSize || 1;
        groups.push({ kind: 9, resource: 0, parameters: [
          Math.max(1, Number(pixelSize.x !== undefined ? pixelSize.x :
            pixelSize[0] !== undefined ? pixelSize[0] : pixelSize) || 1),
          Math.max(1, Number(pixelSize.y !== undefined ? pixelSize.y :
            pixelSize[1] !== undefined ? pixelSize[1] : pixelSize) || 1)
        ] });
        continue;
      }
      if (RGBSplitFilter && groupFilter instanceof RGBSplitFilter) {
        var splitRed = groupFilter.red || [0, 0];
        var splitGreen = groupFilter.green || [0, 0];
        var splitBlue = groupFilter.blue || [0, 0];
        groups.push({ kind: 10, resource: 0, parameters: [
          Number(splitRed.x !== undefined ? splitRed.x : splitRed[0]) || 0,
          Number(splitRed.y !== undefined ? splitRed.y : splitRed[1]) || 0,
          Number(splitGreen.x !== undefined ? splitGreen.x : splitGreen[0]) || 0,
          Number(splitGreen.y !== undefined ? splitGreen.y : splitGreen[1]) || 0,
          Number(splitBlue.x !== undefined ? splitBlue.x : splitBlue[0]) || 0,
          Number(splitBlue.y !== undefined ? splitBlue.y : splitBlue[1]) || 0
        ] });
        continue;
      }
      if (BulgePinchFilter && groupFilter instanceof BulgePinchFilter) {
        var bulgeCenter = groupFilter.center || [0.5, 0.5];
        groups.push({ kind: 11, resource: 0, parameters: [
          Number(bulgeCenter.x !== undefined ? bulgeCenter.x : bulgeCenter[0]) || 0,
          Number(bulgeCenter.y !== undefined ? bulgeCenter.y : bulgeCenter[1]) || 0,
          Math.max(0, Number(groupFilter.radius) || 0),
          Number(groupFilter.strength) || 0
        ] });
        continue;
      }
      if (TwistFilter && groupFilter instanceof TwistFilter) {
        var twistOffset = groupFilter.offset || [0, 0];
        groups.push({ kind: 12, resource: 0, parameters: [
          Number(twistOffset.x !== undefined ? twistOffset.x : twistOffset[0]) || 0,
          Number(twistOffset.y !== undefined ? twistOffset.y : twistOffset[1]) || 0,
          Math.max(0, Number(groupFilter.radius) || 0),
          Number(groupFilter.angle) || 0
        ] });
        continue;
      }
      if (AsciiFilter && groupFilter instanceof AsciiFilter) {
        groups.push({ kind: 13, resource: 0, parameters: [
          Math.max(1, Number(groupFilter.size) || 1)
        ] });
        continue;
      }
      if (DotFilter && groupFilter instanceof DotFilter) {
        groups.push({ kind: 14, resource: 0, parameters: [
          Number(groupFilter.angle) || 0, Number(groupFilter.scale) || 0
        ] });
        continue;
      }
      if (EmbossFilter && groupFilter instanceof EmbossFilter) {
        groups.push({ kind: 15, resource: 0, parameters: [
          Number(groupFilter.strength) || 0
        ] });
        continue;
      }
      if (CrossHatchFilter && groupFilter instanceof CrossHatchFilter) {
        groups.push({ kind: 16, resource: 0, parameters: [] });
        continue;
      }
      if (RadialBlurFilter && groupFilter instanceof RadialBlurFilter) {
        var radialCenter = groupFilter.center || [0, 0];
        var radialKernel = Math.max(1, Math.round(Number(groupFilter.kernelSize) || 5));
        if (radialKernel > 64) {
          PMJS.compat.hit('render.radial-blur-kernel', String(radialKernel));
          groups = null;
          break;
        }
        groups.push({ kind: 17, resource: 0, parameters: [
          Number(groupFilter.angle) || 0,
          Number(radialCenter.x !== undefined ? radialCenter.x : radialCenter[0]) || 0,
          Number(radialCenter.y !== undefined ? radialCenter.y : radialCenter[1]) || 0,
          radialKernel,
          groupFilter.radius === undefined ? -1 : Number(groupFilter.radius)
        ] });
        continue;
      }
      if (ReflectionFilter && groupFilter instanceof ReflectionFilter) {
        var reflectionAmplitude = groupFilter.amplitude || [0, 20];
        var reflectionWave = groupFilter.waveLength || [30, 100];
        var reflectionAlpha = groupFilter.alpha || [1, 1];
        groups.push({ kind: 18, resource: 0, parameters: [
          Number(groupFilter.boundary) || 0,
          groupFilter.mirror ? 1 : 0,
          Number(reflectionAmplitude[0]) || 0, Number(reflectionAmplitude[1]) || 0,
          Number(reflectionWave[0]) || 0, Number(reflectionWave[1]) || 0,
          Number(reflectionAlpha[0]) || 0, Number(reflectionAlpha[1]) || 0,
          Number(groupFilter.time) || 0
        ] });
        continue;
      }
      if (MotionBlurFilter && groupFilter instanceof MotionBlurFilter) {
        var motionVelocity = groupFilter.velocity || [0, 0];
        var motionKernel = Math.max(1, Math.round(Number(groupFilter.kernelSize) || 5));
        if (motionKernel > 64) {
          PMJS.compat.hit('render.motion-blur-kernel', String(motionKernel));
          groups = null;
          break;
        }
        groups.push({ kind: 19, resource: 0, parameters: [
          Number(motionVelocity.x !== undefined ? motionVelocity.x : motionVelocity[0]) || 0,
          Number(motionVelocity.y !== undefined ? motionVelocity.y : motionVelocity[1]) || 0,
          motionKernel, Number(groupFilter.offset) || 0
        ] });
        continue;
      }
      if (AlphaFilter && groupFilter instanceof AlphaFilter) {
        var alphaValue = groupFilter.alpha === undefined && groupFilter.uniforms ?
          groupFilter.uniforms.uAlpha : groupFilter.alpha;
        if (alphaValue === undefined) alphaValue = 1;
        groups.push({ kind: 20, resource: 0, parameters: [
          Math.max(0, Number(alphaValue) || 0)
        ], preservesTransparentBlack: true });
        continue;
      }
      if (OldFilmFilter && groupFilter instanceof OldFilmFilter) {
        groups.push({ kind: 21, resource: 0, parameters: [
          Math.max(0, Number(groupFilter.sepia) || 0),
          Math.max(0, Number(groupFilter.noise) || 0),
          Math.max(0, Number(groupFilter.noiseSize) || 0),
          Number(groupFilter.scratch) || 0,
          Math.max(0, Number(groupFilter.scratchDensity) || 0),
          Math.max(0, Number(groupFilter.scratchWidth) || 0),
          Math.max(0, Number(groupFilter.vignetting) || 0),
          Number(groupFilter.vignettingAlpha) || 0,
          Math.max(0, Number(groupFilter.vignettingBlur) || 0),
          Number(groupFilter.seed) || 0
        ] });
        continue;
      }
      if (GlowFilter && groupFilter instanceof GlowFilter) {
        var glowColor = Number(groupFilter.color) || 0;
        var glowDistance = Math.max(0, Number(groupFilter.distance) || 0);
        // pixi-filters 2.7 bakes 1 / quality / distance into its fragment
        // source; the constructor default quality is 0.1.
        var glowStep = 10 / Math.max(1, glowDistance);
        var glowSource = groupFilter.fragmentSrc || groupFilter.fragmentShader || '';
        var glowStepMatch = String(glowSource).match(/angle\s*\+=\s*([0-9.eE+-]+)/);
        if (glowStepMatch) glowStep = Number(glowStepMatch[1]) || glowStep;
        var glowAngles = glowStep > 0 ? Math.ceil(Math.PI * 2 / glowStep) + 1 : 65;
        if (glowDistance > 32 || glowAngles > 64) {
          PMJS.compat.hit('render.glow-samples',
            glowDistance + 'x' + glowAngles);
          groups = null;
          break;
        }
        groups.push({ kind: 22, resource: 0, parameters: [
          glowDistance, Number(groupFilter.outerStrength) || 0,
          Number(groupFilter.innerStrength) || 0,
          ((glowColor >> 16) & 255) / 255,
          ((glowColor >> 8) & 255) / 255,
          (glowColor & 255) / 255, glowStep
        ] });
        continue;
      }
      if (GodrayFilter && groupFilter instanceof GodrayFilter) {
        var godrayParallel = groupFilter.parallel !== false;
        var godrayLight;
        if (godrayParallel) {
          var godrayAngle = (Number(groupFilter.angle) || 0) * Math.PI / 180;
          godrayLight = [Math.cos(godrayAngle), Math.sin(godrayAngle)];
        } else {
          var godrayCenter = groupFilter.center || [0, 0];
          godrayLight = [
            Number(godrayCenter.x !== undefined ? godrayCenter.x : godrayCenter[0]) || 0,
            Number(godrayCenter.y !== undefined ? godrayCenter.y : godrayCenter[1]) || 0
          ];
        }
        groups.push({ kind: 23, resource: 0, parameters: [
          godrayParallel ? 1 : 0, godrayLight[0], godrayLight[1],
          Number(groupFilter.gain) || 0,
          Number(groupFilter.lacunarity) || 0,
          Number(groupFilter.time) || 0,
          Number(groupFilter.strength) || 0
        ] });
        continue;
      }
      var customGroup = nativeCustomFilterGroup(groupFilter, node);
      if (customGroup) {
        groups.push(customGroup);
        continue;
      }
      groups = null;
      break;
    }
    if (groups) return { blur: 0, unsupported: false, groups: groups };
  }
  return { blur: 0, unsupported: true, filters: effectiveFilters };
}
// END js/pmjs-pixi4/scene-filters.js

// BEGIN js/pmjs-pixi4/scene-packet.js
var nativeSceneEmission = null;
var nativeSceneEncodingDepth = 0;

function writeNativeSceneRectTileLayer(node, parentIndex) {
  var layerHandle = ensureNativeRectTileLayer(node);
  if (!layerHandle) {
    if (node.pointsBuf && node.pointsBuf.length === 0) return;
    PMJS.compat.hit('render.tilemap',
      (node.constructor && node.constructor.name || 'node') + ':layer-unrealized');
    return;
  }
  var layerParent = node.parent || node;
  var layerIndex = nativeSceneRecord(parentIndex, 4, layerHandle,
    layerParent.tint === undefined ? 0xffffff : layerParent.tint,
    layerParent.blendMode || 0, nativeIdentityTransform, 1, null, 0, null);
  var layerValues = layerIndex * nativeSceneValueStride;
  if (PIXI.tilemap.TileRenderer.SCALE_MODE === PIXI.SCALE_MODES.NEAREST)
    nativeSceneMetadata[layerIndex * nativeSceneMetadataStride + 5] |= 8;
  var animation = tileAnimationOffset(layerParent);
  nativeSceneValues[layerValues + 15] = animation[0];
  nativeSceneValues[layerValues + 16] = animation[1];
  nativeTileRects += node.pointsBuf.length / 9;
}

function nativeSceneTraversesChild(kind, node, child) {
  return kind !== 3 || child !== node._graphics;
}

function nativeSceneBlendMode(node) {
  var mode = Number(node && node.blendMode) || 0;
  if (mode >= 0 && mode <= 3) return mode;

  var pictureRenderer = node && (node.pluginName === 'picture' ||
    node.pluginName === 'sprite' && node._isPicture);
  if (pictureRenderer && (mode === 4 || mode === 9)) return 0;
  if (mode >= 4 && mode <= 17) return 0;
  if (mode === 18) return 1;
  if (mode === 19) return 3;
  return -1;
}

function nativeScenePictureBlend(node) {
  var mode = Number(node && node.blendMode) || 0;
  var pictureRenderer = node && (node.pluginName === 'picture' ||
    node.pluginName === 'sprite' && node._isPicture);
  if (!pictureRenderer) return -1;
  if (mode === 4) return 0;
  if (mode === 9) return 1;
  return -1;
}

function nativeIntersectClip(left, right) {
  if (!left) return right;
  if (!right) return left;
  var clipLeft = Math.max(left.left, right.left);
  var clipTop = Math.max(left.top, right.top);
  var clipRight = Math.min(left.right, right.right);
  var clipBottom = Math.min(left.bottom, right.bottom);
  if (clipRight < clipLeft) clipRight = clipLeft;
  if (clipBottom < clipTop) clipBottom = clipTop;
  return { left: clipLeft, top: clipTop, right: clipRight, bottom: clipBottom };
}

function nativeMultiplyTint(left, right) {
  left = left === undefined ? 0xffffff : left;
  right = right === undefined ? 0xffffff : right;
  return Math.round(((left >> 16) & 255) * ((right >> 16) & 255) / 255) << 16 |
    Math.round(((left >> 8) & 255) * ((right >> 8) & 255) / 255) << 8 |
    Math.round((left & 255) * (right & 255) / 255);
}

function nativeSceneNodeRejected(node, particleContext) {
  if (!node) return true;

  if (particleContext) return false;
  return (!node.visible || !node.renderable) ||
    node.alpha <= 0 ||
    typeof node._openness === 'number' && node._openness <= 0;
}

function nativeParticleFrameContext(container) {
  var batchSize = Math.max(1, Number(container._batchSize) || 16384);
  var properties = container.__pmjsParticleProperties;
  if (!properties) {
    properties = container.__pmjsParticleProperties =
      (container._properties || [false, true, false, false, false]).slice(0, 5);
  }
  var revisions = container.__pmjsParticleBufferRevisions;
  if (!revisions) {
    revisions = [];
    container.__pmjsParticleBufferRevisions = revisions;
  }
  // Drop only removed tail snapshots whose static batches were invalidated.
  // Direct children-array edits without Pixi invalidation keep their old cache
  // semantics; ordinary removeChild/removeChildren invalidate the tail.
  var values = container.__pmjsParticleValues;
  if (values && values.length > container.children.length) {
    var tailBatch = Math.floor(container.children.length / batchSize);
    var tailDirty = !container._bufferUpdateIDs &&
      tailBatch >= container._bufferToUpdate;
    if (container._bufferUpdateIDs) {
      for (var tailIndex = 0; tailIndex <= tailBatch; tailIndex++) {
        if ((revisions[tailIndex] || 0) < (container._bufferUpdateIDs[tailIndex] || 0)) {
          tailDirty = true;
          break;
        }
      }
    }
    if (tailDirty) values.length = container.children.length;
  }
  var dirty = [];
  var dirtyFollowing = false;
  var batchCount = Math.ceil(Math.min(container.children.length,
    Math.max(0, Number(container._maxSize) || 0)) / batchSize);
  var legacy = !container._bufferUpdateIDs;
  for (var index = 0; index < batchCount; index++) {
    var requested = legacy ? 0 : container._bufferUpdateIDs[index] || 0;
    dirtyFollowing = legacy ? index >= container._bufferToUpdate :
      dirtyFollowing || (revisions[index] || 0) < requested;
    dirty[index] = dirtyFollowing;
    if (dirtyFollowing) revisions[index] = container._updateID || requested;
  }
  if (legacy && batchCount) container._bufferToUpdate = batchCount;
  var first = container.children[0];
  var firstTexture = first && (first.texture || first._texture);
  return { container: container, properties: properties, dirty: dirty,
    batchSize: batchSize, baseTexture: firstTexture && firstTexture.baseTexture };
}

function nativeParticleValues(context, node, childIndex) {
  var cache = context.container.__pmjsParticleValues;
  if (!cache) {
    cache = [];
    context.container.__pmjsParticleValues = cache;
  }
  var value = cache[childIndex];
  if (!value || value.node !== node) {
    value = { node: node };
    cache[childIndex] = value;
  }
  var refreshStatic = !value.initialized ||
    context.dirty[Math.floor(childIndex / context.batchSize)];
  var dynamic = context.properties;
  if (refreshStatic || dynamic[0]) {
    value.scaleX = node.scale ? node.scale.x : 1;
    value.scaleY = node.scale ? node.scale.y : 1;
    value.anchorX = node.anchor ? node.anchor.x : 0;
    value.anchorY = node.anchor ? node.anchor.y : 0;
  }
  if (refreshStatic || dynamic[1]) {
    value.x = node.position ? node.position.x : 0;
    value.y = node.position ? node.position.y : 0;
  }
  if (refreshStatic || dynamic[2]) value.rotation = Number(node.rotation) || 0;
  if (refreshStatic || dynamic[3]) value.texture = node.texture || node._texture;
  if (refreshStatic || dynamic[4]) {
    value.tint = node.tint === undefined ? 0xffffff : node.tint;
    value.alpha = Number(node.alpha);
    if (!Number.isFinite(value.alpha)) value.alpha = 1;
  }
  value.initialized = true;
  return value;
}

function nativeSpriteVertices(node, nodeIndex, presentation) {
  if (!nativeSceneUsePixiWorldState || node.children && node.children.length ||
      typeof node.calculateVertices !== 'function') return;
  var vertices;
  if (presentation) {
    var world = node.worldTransform;
    var offset = nodeIndex * nativeSceneValueStride;
    var left = nativeSceneValues[offset + 7], top = nativeSceneValues[offset + 8];
    var right = left + nativeSceneEmission.destWidth, bottom = top + nativeSceneEmission.destHeight;
    vertices = new Float32Array([
      world.a * left + world.c * top + world.tx, world.b * left + world.d * top + world.ty,
      world.a * right + world.c * top + world.tx, world.b * right + world.d * top + world.ty,
      world.a * right + world.c * bottom + world.tx, world.b * right + world.d * bottom + world.ty,
      world.a * left + world.c * bottom + world.tx, world.b * left + world.d * bottom + world.ty]);
  } else {
    node.calculateVertices();
    vertices = node.vertexData;
  }
  if (!vertices || vertices.length !== 8) return;
  var offset = nodeIndex * nativeSceneValueStride;
  var drawable = true;
  for (var corner = 0; corner < 4; corner++) {
    var x = vertices[corner * 2], y = vertices[corner * 2 + 1];
    var destination = offset + (corner < 3 ? corner * 2 : 15);
    // Target projection is separate from observable guest world state.
    if (nativeSceneRootTransform !== nativeIdentityTransform) {
      var root = nativeSceneRootTransform;
      nativeSceneValues[destination] = root.a * x + root.c * y + root.tx;
      nativeSceneValues[destination + 1] = root.b * x + root.d * y + root.ty;
    } else {
      nativeSceneValues[destination] = x;
      nativeSceneValues[destination + 1] = y;
    }
    drawable = drawable && Number.isFinite(nativeSceneValues[destination]) &&
      Number.isFinite(nativeSceneValues[destination + 1]);
  }
  if (!drawable) {
    // Nonfinite leaf quads draw no pixels; keep packet values finite without
    // repairing observable guest transforms or disturbing effect scopes.
    for (var corner = 0; corner < 4; corner++) {
      var destination = offset + (corner < 3 ? corner * 2 : 15);
      nativeSceneValues[destination] = 0;
      nativeSceneValues[destination + 1] = 0;
    }
  }
  nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 4096;
}

function nativePackSpriteColor(node, nodeIndex, tint) {
  if (!nativeSceneUsePixiWorldState) return;
  var alpha = Math.min(1, node.worldAlpha);
  // Pixi packs NaN alpha as zero while preserving unpremultiplied tint RGB.
  var red = alpha < 1 ? Math.floor(((tint >>> 16) & 255) * alpha + 0.5) : ((tint >>> 16) & 255);
  var green = alpha < 1 ? Math.floor(((tint >>> 8) & 255) * alpha + 0.5) : ((tint >>> 8) & 255);
  var blue = alpha < 1 ? Math.floor((tint & 255) * alpha + 0.5) : (tint & 255);
  var offset = nodeIndex * nativeSceneMetadataStride;
  nativeSceneMetadata[offset + 3] = ((alpha * 255) << 24) | (red << 16) | (green << 8) | blue;
  nativeSceneMetadata[offset + 5] |= 2048;
}

function nativePreparedWorldRecord(node, nodeIndex, forcedAlpha) {
  if (!nativeSceneUsePixiWorldState ||
      !node.worldTransform) return;
  var world = node.worldTransform;
  if (nativeSceneRootTransform !== nativeIdentityTransform) world = nativeComposeTransform(nativeSceneRootTransform, world);
  var offset = nodeIndex * nativeSceneValueStride;
  nativeSceneValues[offset] = world.a; nativeSceneValues[offset + 1] = world.b;
  nativeSceneValues[offset + 2] = world.c; nativeSceneValues[offset + 3] = world.d;
  nativeSceneValues[offset + 4] = world.tx; nativeSceneValues[offset + 5] = world.ty;
  for (var component = 0; component < 6; component++) {
    if (!Number.isFinite(nativeSceneValues[offset + component])) {
      // Keep the record and descendant scopes without submitting invalid geometry.
      for (var coordinate = 0; coordinate < 6; coordinate++) nativeSceneValues[offset + coordinate] = 0;
      break;
    }
  }
  var alpha = forcedAlpha === undefined ? node.worldAlpha : forcedAlpha;
  nativeSceneValues[offset + 6] = Number.isFinite(Math.fround(alpha)) ? alpha : 1;
  nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 524288;
}

function nativePlainSpriteBinding(node) {
  if (nativeSceneNodeRejected(node, null) || node.children && node.children.length ||
      node._cacheAsBitmap || PMJS.pixi4.bitmapPresentation && PMJS.pixi4.bitmapPresentation.has(node) ||
      node.shader || node.mask ||
      nativeNodeRenderType(node) !== 'sprite' || nativeScenePictureBlend(node) >= 0 ||
      PMJS.pixi4.scenePreparation.forNode(node)) {
    return null;
  }
  var producer = pmjsPixiRenderPreflight.producer(node);
  if (producer.filterAccess !== 'backing' ||
      pmjsPixiRenderPreflight.unsupportedMethod(node, producer)) return null;
  var filters = node._filters;
  // Leave every advanced dispatch to its render turn, including empty arrays.
  if (filters) return null;
  var blendMode = nativeSceneBlendMode(node);
  if (blendMode < 0) return null;
  var texture = node.texture;
  var base = texture && texture.baseTexture;
  var source = base && base.source;
  var nativeImage = nativeTextureSource(source);
  var frame = texture && (texture._frame || texture.frame);
  var rotation = ((Number(texture && texture.rotate) || 0) % 16 + 16) % 16;
  var cpuTinted = node._tintTexture && texture &&
    texture.baseTexture === node._tintTexture;
  var tone = node._colorTone;
  var blend = node._blendColor;
  if (!nativeImage || !frame || frame.width <= 0 || frame.height <= 0 ||
      rotation % 2 || cpuTinted ||
      tone && (tone[0] || tone[1] || tone[2] || tone[3]) ||
      blend && blend[3] > 0) return null;
  var anchor = node.anchor || { x: 0, y: 0 };
  var original = texture.orig || frame;
  var trim = texture.trim;
  return { node: node, texture: texture, base: base, nativeImage: nativeImage,
    frame: frame, rotation: rotation, blendMode: blendMode,
    localX: trim ? trim.x - anchor.x * original.width :
      -anchor.x * original.width,
    localY: trim ? trim.y - anchor.y * original.height :
      -anchor.y * original.height,
    width: trim ? trim.width : original.width,
    height: trim ? trim.height : original.height };
}

function writeNativePlainSpriteSegment(bindings, parentIndex) {
  var boundBases = new Set();
  for (var bindingIndex = 0; bindingIndex < bindings.length; bindingIndex++) {
    var binding = bindings[bindingIndex];
    if (nativeSceneRenderer && !boundBases.has(binding.base)) {
      nativeSceneRenderer.bindTexture(binding.base);
      boundBases.add(binding.base);
    }
    var node = binding.node;
    var transform = node.transform;
    if (!nativeSceneTransformsPrepared && transform && typeof transform.updateLocalTransform === 'function') {
      transform.updateLocalTransform();
    }
    var local = transform && transform.localTransform || nativeIdentityTransform;
    var frame = binding.frame;
    var localX = binding.localX;
    var localY = binding.localY;
    var width = binding.width;
    var height = binding.height;
    var nodeIndex = nativeSceneRecord(parentIndex, 1, binding.nativeImage.handle,
      node.tint === undefined ? 0xffffff : node.tint, binding.blendMode,
      local, node.alpha, null, 0, null);
    nativePreparedWorldRecord(node, nodeIndex);
    nativePackSpriteColor(node, nodeIndex, node.tint === undefined ? 0xffffff : node.tint);
    nativeSpriteVertices(node, nodeIndex);
    var metadataOffset = nodeIndex * nativeSceneMetadataStride;
    var valueOffset = nodeIndex * nativeSceneValueStride;
    nativeSceneValues[valueOffset + 7] = localX;
    nativeSceneValues[valueOffset + 8] = localY;
    nativeSceneMetadata[metadataOffset + 5] |= binding.rotation / 2 << 5;
    if (PIXI.SCALE_MODES && binding.base.scaleMode === PIXI.SCALE_MODES.NEAREST) {
      nativeSceneMetadata[metadataOffset + 5] |= 8;
    }
    if (binding.base.mipmap &&
        !(PIXI.BaseRenderTexture && binding.base instanceof PIXI.BaseRenderTexture)) {
      nativeSceneMetadata[metadataOffset + 5] |= 65536;
    }
    if (nativeSceneRoundPixels) nativeSceneMetadata[metadataOffset + 5] |= 256;
    if (binding.base.__pmjsPremultiplied) nativeSceneMetadata[metadataOffset + 5] |= 1024;
    if (binding.texture.__pmjsStandaloneBitmapRegion) nativeSceneMetadata[metadataOffset + 5] |= 8192;
    var resolution = Math.max(0.000001, Number(binding.base.resolution) || 1);
    nativeSceneValues[valueOffset + 9] = frame.x * resolution;
    nativeSceneValues[valueOffset + 10] = frame.y * resolution;
    nativeSceneValues[valueOffset + 11] = frame.width * resolution;
    nativeSceneValues[valueOffset + 12] = frame.height * resolution;
    nativeSceneValues[valueOffset + 13] = width;
    nativeSceneValues[valueOffset + 14] = height;
  }
}

function writeNativeSceneNode(node, parentIndex, forcedClip, forcedMask,
    particleContext, forcedAlpha) {
  if (!node) return;
  if (nativeIsRectTileLayer(node)) {
    pmjsPixiRenderPreflight.check(node);
    writeNativeSceneRectTileLayer(node, parentIndex);
    return;
  }
  if (nativeSceneNodeRejected(node, particleContext)) return;
  if (!particleContext && node._cacheAsBitmap && PMJS.mv && PMJS.mv.pictureLayerCache) {
    PMJS.mv.pictureLayerCache.validate(node, nativeSceneRenderer);
  }
  if (!particleContext && node._cacheAsBitmap &&
      !node.__pmjsBuildingBitmapCache) {
    var cacheProducer = node.constructor && node.constructor.name || 'node';
    var cachedSprite = node._cacheData && node._cacheData.sprite;
    if (cachedSprite) {
      pmjsPixiRenderPreflight.check(node);
      PMJS.compat.observed('render.cacheAsBitmap', cacheProducer);
      var cachedTransform = node.transform;
      if (cachedTransform && !nativeSceneRootUsesWorldTransform &&
          typeof cachedTransform.updateLocalTransform === 'function') {
        cachedTransform.updateLocalTransform();
      }
      var cachedLocal = cachedTransform &&
        (parentIndex === 0xffffffff && nativeSceneRootUsesWorldTransform ?
          cachedTransform.worldTransform : cachedTransform.localTransform) ||
          nativeIdentityTransform;
      if (parentIndex === 0xffffffff &&
          nativeSceneRootTransform !== nativeIdentityTransform) {
        cachedLocal = nativeComposeTransform(nativeSceneRootTransform,
          cachedLocal);
      }
      var cacheParent = nativeSceneRecord(parentIndex, 0, 0, 0xffffff, 0,
        cachedLocal, parentIndex === 0xffffffff &&
          nativeSceneRootUsesWorldTransform ? node.worldAlpha : node.alpha,
        null, 0, null);
      writeNativeSceneNode(cachedSprite, cacheParent, null, null, null, 1);
      if (PMJS.mv && PMJS.mv.pictureLayerCache) {
        var livePictures = PMJS.mv.pictureLayerCache.tail(node);
        for (var pictureIndex = 0; pictureIndex < livePictures.length; pictureIndex++) {
          writeNativeSceneNode(livePictures[pictureIndex], cacheParent);
        }
      }
      return;
    }
    PMJS.compat.hit('render.cacheAsBitmap',
      cacheProducer + ': uninitialized cache, drawing live children');
  }
  var particleValues = particleContext ?
    nativeParticleValues(particleContext, node, particleContext.childIndex) : null;
  if (parentIndex === 0xffffffff && nativeSceneRootUsesWorldTransform &&
      !particleContext && forcedAlpha === undefined) {
    forcedAlpha = node.worldAlpha;
  }
  var producer = !particleContext && pmjsPixiRenderPreflight.check(node, true);
  if (producer && producer.filterAccess === 'public' && !node.children.length) return;
  if (producer && producer.prepareBeforeFilters) {
    PMJS.pixi4.scenePreparation.prepare(node, nativeSceneFilterResolution, nativeSceneTransformsPrepared);
  }
  if (!particleContext && node.shader) {
    PMJS.compat.hit('render.shader',
      (node.constructor && node.constructor.name || 'node') + ':' +
      (node.shader.constructor && node.shader.constructor.name || 'shader') +
      ':base=' + nativeNodeRenderType(node));
  }
  var blendMode = nativeSceneBlendMode(particleContext ? particleContext.container : node);
  if (blendMode < 0) {
    PMJS.compat.hit('render.blend-mode',
      (node.constructor && node.constructor.name || 'node') + ':blend=' + node.blendMode);
    blendMode = 0;
  }
  var nodeFilters = null;
  if (!particleContext) {
    nodeFilters = pmjsPixiRenderPreflight.filters(node, producer);
  }
  var activeFilters = Array.isArray(nodeFilters) ? nodeFilters : nativeSceneNoFilters;
  var enabledFilterCount = 0;
  if (Array.isArray(nodeFilters) && nodeFilters.length) {
    for (var filterScanIndex = 0;
        filterScanIndex < nodeFilters.length; filterScanIndex++) {
      if (nodeFilters[filterScanIndex] &&
          nodeFilters[filterScanIndex].enabled !== false) enabledFilterCount++;
    }
  }
  if (producer) {
    pmjsPixiRenderPreflight.checkLeaf(node, producer);
    if (!producer.prepareBeforeFilters) {
      PMJS.pixi4.scenePreparation.prepare(node, nativeSceneFilterResolution, nativeSceneTransformsPrepared);
    }
  }
  var pictureBlend = particleContext ? -1 : nativeScenePictureBlend(node);

  var nodeMask = node.mask || null;
  var filterPlan;
  var nativeClip;
  var nativeMask;
  if (nativeNodeNeedsAdvancedEffects(enabledFilterCount, nodeMask,
      forcedMask, pictureBlend)) {
    filterPlan = resolveNativeAdvancedEffects(node, particleContext,
      activeFilters, nodeMask, forcedMask, pictureBlend, forcedClip, parentIndex);
    if (!filterPlan) return;
    nativeClip = filterPlan.clip;
    nativeMask = null;
  } else {

    filterPlan = nativeSceneNoFilterPlan;
    nativeClip = forcedClip;
    nativeMask = null;
  }
  var nativeBlur = filterPlan.blur;
  var transform = node.transform;
  if (!particleContext && !nativeSceneTransformsPrepared && transform &&
      !(parentIndex === 0xffffffff && nativeSceneRootUsesWorldTransform) &&
      typeof transform.updateLocalTransform === 'function') {
    transform.updateLocalTransform();
  }
  var local;
  if (particleValues) {
    var particleCos = Math.cos(particleValues.rotation);
    var particleSin = Math.sin(particleValues.rotation);
    local = { a: particleCos * particleValues.scaleX,
      b: particleSin * particleValues.scaleX,
      c: -particleSin * particleValues.scaleY,
      d: particleCos * particleValues.scaleY,
      tx: particleValues.x, ty: particleValues.y };
  } else {
    local = transform && (parentIndex === 0xffffffff &&
      nativeSceneRootUsesWorldTransform ? transform.worldTransform :
      transform.localTransform) || nativeIdentityTransform;
  }
  if (parentIndex === 0xffffffff && nativeSceneRootTransform !== nativeIdentityTransform) {
    local = nativeComposeTransform(nativeSceneRootTransform, local);
  }
  var tint = particleValues ? particleValues.tint :
    (node.tint === undefined ? 0xffffff : node.tint);
  if (particleContext) {
    tint = nativeMultiplyTint(tint, particleContext.container.tint);
  }

  var pipeType = particleValues ? 'sprite' : nativeNodeRenderType(node);
  var pipeKind = particleValues ? PMJS_SCENE_KIND.SPRITE :
    nativeSceneKindForType(pipeType);
  if (pipeKind === PMJS_SCENE_KIND.CONTAINER &&
      pipeType !== 'container' && pipeType !== 'tilemap') {
    var pluginChildren = node.children && node.children.length || 0;
    PMJS.compat.hit('render.renderer-plugin',
      (node.constructor && node.constructor.name || 'node') + ':renderer=' + pipeType +
      (pluginChildren ? ':children=' + pluginChildren : ':visual-leaf'));
  }

  if (!nativeSceneEmission) nativeSceneEmission = PMJS.pixi4.sceneEncoding.createEmission();
  PMJS.pixi4.sceneEncoding.encode(pipeKind, node, pipeType, particleContext,
    particleValues, nativeSceneEmission, tint);
  var kind = nativeSceneEmission.kind;
  var resource = nativeSceneEmission.resource;
  tint = nativeSceneEmission.tint;
  var texture = nativeSceneEmission.texture;
  var frame = nativeSceneEmission.frame;
  var nativeImage = nativeSceneEmission.nativeImage;
  var source = nativeSceneEmission.source;
  var localX = nativeSceneEmission.localX;
  var localY = nativeSceneEmission.localY;
  var destinationWidth = nativeSceneEmission.destWidth;
  var destinationHeight = nativeSceneEmission.destHeight;
  var tilingResolution = nativeSceneEmission.tilingResolution;
  var sampledBaseTexture = nativeSceneEmission.sampledBaseTexture;

  if (kind === 3) {
    nativeScreenOverlays.push([node._red || 0, node._green || 0, node._blue || 0,
      Math.round(node.alpha * 255)]);
  }
  var filterGroups = filterPlan.groups || [];
  var windowLayer = typeof WindowLayer === 'function' && node instanceof WindowLayer &&
    typeof node._maskWindow === 'function';
  if (windowLayer && !filterGroups.length && nativeWindowLayerHasContent(node)) {
    filterGroups = [{ kind: 20, resource: 0, parameters: [1] }];
  }
  var windowTargetFrame = windowLayer && filterGroups.length && filterGroups[0].frame ||
    windowLayer && node.filterArea || null;
  if (nativeSceneFilterDepth + filterGroups.length > 4) {
    var detail = (node.constructor && node.constructor.name || 'node') + ':filter-depth=' +
      (nativeSceneFilterDepth + filterGroups.length) + ':maximum=4';
    PMJS.compat.hit('render.filter-depth', detail);
    throw new Error('unsupported native capability: render.filter-depth: ' + detail);
  }

  for (var filterIndex = filterGroups.length - 1; filterIndex >= 0; filterIndex--) {
    nativeSceneFilterMarker(6, filterGroups[filterIndex].kind,
      filterGroups[filterIndex].resource, filterGroups[filterIndex].parameters,
      parentIndex, nativeClip);
  }
  nativeSceneFilterDepth += filterGroups.length;

  if (nativeSceneEmission.aborted) {
    var abortedParent = nativeSceneRecord(parentIndex, 0, 0, tint,
      blendMode, local, particleValues ? particleValues.alpha :
        forcedAlpha === undefined ? node.alpha : forcedAlpha,
      nativeClip, nativeBlur, nativeMask);
    var abortedChildren = node.children || [];
    for (var abortedIndex = 0; abortedIndex < abortedChildren.length;
        abortedIndex++) {
      writeNativeSceneNode(abortedChildren[abortedIndex], abortedParent);
    }
    closeNativeSceneFilters(filterGroups.length, parentIndex, nativeClip);
    return;
  }

  if (kind === 1) {
    var textureRotation = ((Number(texture && texture.rotate) || 0) % 16 + 16) % 16;
    if (textureRotation % 2) {
      PMJS.compat.hit('render.texture-rotation', String(textureRotation));
    }
  }
  var nodeIndex = nativeSceneRecord(parentIndex, kind, resource, tint,
    blendMode, local, particleValues ? particleValues.alpha :
      forcedAlpha === undefined ? node.alpha : forcedAlpha,
    nativeClip, nativeBlur, nativeMask);
  if (!particleContext && kind !== 9 && !(forcedAlpha !== undefined && parentIndex !== 0xffffffff)) {
    nativePreparedWorldRecord(node, nodeIndex, forcedAlpha);
  }
  var valueOffset = nodeIndex * nativeSceneValueStride;
  nativeSceneValues[valueOffset + 7] = localX;
  nativeSceneValues[valueOffset + 8] = localY;
  if (kind === 1) {
    if (!particleContext && forcedAlpha === undefined) nativePackSpriteColor(node, nodeIndex, tint);
    if (!particleContext) nativeSpriteVertices(node, nodeIndex, nativeSceneEmission.presentation);
    if (texture && texture.__pmjsStandaloneBitmapRegion) nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 8192;
    textureRotation = ((Number(texture && texture.rotate) || 0) % 16 + 16) % 16;
    nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |=
      textureRotation / 2 << 5;
    if (texture && texture.baseTexture && PIXI.SCALE_MODES &&
        texture.baseTexture.scaleMode === PIXI.SCALE_MODES.NEAREST) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 8;
    }

    if (nativeSceneRoundPixels && !particleContext &&
        nativeSceneEmission.roundPixelsEligible) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 256;
    }
    nativeSceneValues[valueOffset + 9] = frame.x;
    nativeSceneValues[valueOffset + 10] = frame.y;
    var textureBase = texture && texture.baseTexture;
    if (textureBase && textureBase.mipmap &&
        !(PIXI.BaseRenderTexture && textureBase instanceof PIXI.BaseRenderTexture)) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 65536;
    }
    if (textureBase && textureBase.__pmjsPremultiplied) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 1024;
    }
    var spriteResolution = Math.max(0.000001,
      Number(textureBase && textureBase.resolution) || 1);
    var particleSampleX = 1;
    var particleSampleY = 1;
    if (particleContext && sampledBaseTexture && textureBase &&
        sampledBaseTexture !== textureBase) {
      particleSampleX = (Number(sampledBaseTexture.width) || 1) /
        (Number(textureBase.width) || 1);
      particleSampleY = (Number(sampledBaseTexture.height) || 1) /
        (Number(textureBase.height) || 1);
    }
    nativeSceneValues[valueOffset + 9] *= spriteResolution * particleSampleX;
    nativeSceneValues[valueOffset + 10] *= spriteResolution * particleSampleY;
    nativeSceneValues[valueOffset + 11] = frame.width * spriteResolution * particleSampleX;
    nativeSceneValues[valueOffset + 12] = frame.height * spriteResolution * particleSampleY;

    var cpuTinted = node._tintTexture && texture &&
      texture.baseTexture === node._tintTexture;
    if (cpuTinted && typeof nativeMaterializationStats !== 'undefined') {
      nativeMaterializationStats.cpuTintedSprites++;
    }
    var colorTone = cpuTinted ? null : node._colorTone;
    var blendColor = cpuTinted ? null : node._blendColor;
    if ((colorTone && (colorTone[0] || colorTone[1] || colorTone[2] ||
         colorTone[3])) || (blendColor && blendColor[3] > 0)) {
      if (typeof nativeMaterializationStats !== 'undefined') {
        nativeMaterializationStats.shaderToneSprites++;
      }
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 16;
      for (var colorIndex = 0; colorIndex < 4; colorIndex++) {
        nativeSceneValues[valueOffset + 33 + colorIndex] =
          colorTone ? Math.max(-255, Math.min(255,
            Number(colorTone[colorIndex]) || 0)) / 255 : 0;
        nativeSceneValues[valueOffset + 37 + colorIndex] =
          blendColor ? Math.max(0, Math.min(255,
            Number(blendColor[colorIndex]) || 0)) / 255 : 0;
      }
      nativeSceneValues[valueOffset + 36] =
        Math.max(0, nativeSceneValues[valueOffset + 36]);
    }
  } else if (kind === 8) {
    if (texture && texture.baseTexture && PIXI.SCALE_MODES &&
        texture.baseTexture.scaleMode === PIXI.SCALE_MODES.NEAREST) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 8;
    }
    var mvBitmapColor = PMJS.mv && PMJS.mv.bitmapMeshColor && PMJS.mv.bitmapMeshColor(node);
    var meshPostTintOverlayColor = mvBitmapColor || node._pmjsMeshPostTintOverlay;
    if (meshPostTintOverlayColor && meshPostTintOverlayColor[3] > 0) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= mvBitmapColor ? 16384 : 512;
      for (var meshColorIndex = 0; meshColorIndex < 4; meshColorIndex++) {
        nativeSceneValues[valueOffset + 37 + meshColorIndex] =
          Math.max(0, Math.min(255,
            Number(meshPostTintOverlayColor[meshColorIndex]) || 0)) / 255;
      }
    }
  } else if (kind === 2) {
    if (texture && texture.baseTexture && PIXI.SCALE_MODES &&
        texture.baseTexture.scaleMode === PIXI.SCALE_MODES.NEAREST) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 8;
    }
    if (!nativeSceneEmission.tilingSimple) {
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 32768;
    }
    var scaleX = node.tileTransform.localTransform.a;
    var scaleY = node.tileTransform.localTransform.d;
    var tilingSource = nativeTilingSource(node, scaleX, scaleY);
    nativeSceneValues[valueOffset + 9] = tilingSource.x * tilingResolution;
    nativeSceneValues[valueOffset + 10] = tilingSource.y * tilingResolution;
    nativeSceneValues[valueOffset + 11] = tilingSource.width * tilingResolution;
    nativeSceneValues[valueOffset + 12] = tilingSource.height * tilingResolution;
    if (nativeSceneEmission.tilingAtlas) {
      // Keep the normalized quad and inverse tile matrix separate until vertex shading.
      nativeSceneMetadata[nodeIndex * nativeSceneMetadataStride + 5] |= 1048576;
      var PictureType = PIXI.extras && PIXI.extras.PictureTilingSprite;
      var anchorUvs = node.uvRespectAnchor ||
        typeof PictureType === 'function' && node instanceof PictureType;
      nativeSceneValues[valueOffset + 9] = anchorUvs ? -node.anchor.x : 0;
      nativeSceneValues[valueOffset + 10] = anchorUvs ? -node.anchor.y : 0;
      nativeSceneValues[valueOffset + 11] = anchorUvs ? 1 - node.anchor.x : 1;
      nativeSceneValues[valueOffset + 12] = anchorUvs ? 1 - node.anchor.y : 1;
      var tileMatrix = node.tileTransform.localTransform;
      var tileWidth = texture.width, tileHeight = texture.height;
      var a = tileMatrix.a * tileWidth / node.width;
      var d = tileMatrix.d * tileHeight / node.height;
      var determinant = a * d;
      var tilingUvTransform = determinant === 0 ||
        !['a', 'b', 'c', 'd', 'tx', 'ty'].every(function(key) { return Number.isFinite(tileMatrix[key]); }) ? [0, 0, 0, 0] :
        [d / determinant, a / determinant,
          -d * (tileMatrix.tx / node.width) / determinant,
          -a * (tileMatrix.ty / node.height) / determinant];
      var atlasBase = texture.baseTexture;
      var atlasFrame = texture._frame || texture.frame;
      var mapping = [atlasFrame.width / atlasBase.width, atlasFrame.height / atlasBase.height,
        atlasFrame.x / atlasBase.width, atlasFrame.y / atlasBase.height];
      var margin = 0.5 / tilingResolution;
      var bounds = [(atlasFrame.x + margin) / atlasBase.width,
        (atlasFrame.y + margin) / atlasBase.height,
        (atlasFrame.x + atlasFrame.width - margin) / atlasBase.width,
        (atlasFrame.y + atlasFrame.height - margin) / atlasBase.height];
      for (var component = 0; component < 4; component++) {
        nativeSceneValues[valueOffset + 28 + component] = tilingUvTransform[component];
        nativeSceneValues[valueOffset + 32 + component] = mapping[component];
        nativeSceneValues[valueOffset + 36 + component] = bounds[component];
      }
    }
  }
  nativeSceneValues[valueOffset + 13] = destinationWidth;
  nativeSceneValues[valueOffset + 14] = destinationHeight;
  if (particleContext) {
    closeNativeSceneFilters(filterGroups.length, parentIndex, nativeClip);
    return;
  }

  if (!node.children) {
    closeNativeSceneFilters(filterGroups.length, parentIndex, nativeClip);
    return;
  }
  if (typeof WindowLayer === 'function' && node instanceof WindowLayer) {
    for (var windowIndex = 0; windowIndex < node.children.length; windowIndex++) {
      var windowChild = node.children[windowIndex];
      if (windowChild && windowChild._isWindow && windowChild.visible &&
          windowChild.openness > 0) {

        if (windowLayer) {
          if (!filterGroups.length) {
            PMJS.compat.hit('render.window-layer', 'isolated rectangle clear is unavailable');
          } else {
            node._maskWindow(windowChild, {
              x: Math.round(-windowTargetFrame.x), y: Math.round(-windowTargetFrame.y) });
            var rectangle = node._windowRect;
            if (!rectangle) throw new Error('WindowLayer mask did not provide a rectangle');
            var clearIndex = nativeSceneRecord(0xffffffff, 10, 0, 0, 0,
              nativeIdentityTransform, 1, nativeClip, 0, null);
            var clearOffset = clearIndex * nativeSceneValueStride;
            var clearProjection = nativeSceneRootTransform;
            var clearScale = clearProjection.b === 0 && clearProjection.c === 0 &&
              clearProjection.a > 0 && clearProjection.a === clearProjection.d ? clearProjection.a : 1;
            nativeSceneValues[clearOffset + 7] = (rectangle.x + windowTargetFrame.x) * clearScale + clearProjection.tx;
            nativeSceneValues[clearOffset + 8] = (rectangle.y + windowTargetFrame.y) * clearScale + clearProjection.ty;
            nativeSceneValues[clearOffset + 13] = rectangle.width * clearScale;
            nativeSceneValues[clearOffset + 14] = rectangle.height * clearScale;
            var clearRenderer = globalThis.Graphics && Graphics._renderer;
            nativeSceneValues[clearOffset + 33] = (clearRenderer && clearRenderer.resolution || 1) / clearScale;
          }
        }
        writeNativeSceneNode(windowChild, nodeIndex);
      }
    }
    closeNativeSceneFilters(filterGroups.length, parentIndex, nativeClip);
    for (var otherIndex = 0; otherIndex < node.children.length; otherIndex++) {
      var otherChild = node.children[otherIndex];
      if (otherChild && !otherChild._isWindow) {
        writeNativeSceneNode(otherChild, nodeIndex);
      }
    }
    return;
  }
  var particleContainer = PIXI.particles && PIXI.particles.ParticleContainer &&
    node instanceof PIXI.particles.ParticleContainer;
  var childLimit = particleContainer ?
    Math.min(node.children.length, Math.max(0, Number(node._maxSize) || 0)) :
    node.children.length;
  var particleFrame = particleContainer ? nativeParticleFrameContext(node) : null;
  for (var index = 0; index < childLimit; index++) {
    if (nativeSceneTraversesChild(kind, node, node.children[index])) {
      if (nativeScenePlainSpriteSegments && !particleFrame && childLimit - index >= 4 &&
          PMJS.optimizations.isEnabled('scene.plain-sprite-segment')) {
        var segment = [];
        var segmentIndex = index;
        while (segmentIndex < childLimit &&
            nativeSceneTraversesChild(kind, node, node.children[segmentIndex])) {
          var binding = nativePlainSpriteBinding(node.children[segmentIndex]);
          if (!binding) break;
          segment.push(binding);
          segmentIndex++;
        }
        if (segment.length >= 4) {
          writeNativePlainSpriteSegment(segment, nodeIndex);
          index = segmentIndex - 1;
          continue;
        }
      }
      if (particleFrame) particleFrame.childIndex = index;
      writeNativeSceneNode(node.children[index], nodeIndex, null, null,
        particleFrame);
    }
  }
  if (filterPlan.colorMatrix) {
    var toneIndex = nativeSceneRecord(0xffffffff, 5, 0, 0xffffff, 0,
      nativeIdentityTransform, filterPlan.toneAlpha, null, 0, null);
    var toneValues = toneIndex * nativeSceneValueStride;
    nativeSceneValues.set(filterPlan.colorMatrix, toneValues + 7);
  }
  closeNativeSceneFilters(filterGroups.length, parentIndex, nativeClip);
}

function prepareNativeBitmapCache(node, renderer, root) {
  if (!node._cacheAsBitmap) return;
  if (typeof node._initCachedDisplayObject !== 'function') {
    throw new Error('Pixi bitmap cache initializer is unavailable');
  }

  var alpha = 1;
  var ancestor = node;
  while (ancestor) {
    alpha *= ancestor.alpha === undefined ? 1 : ancestor.alpha;
    if (ancestor === root) break;
    ancestor = ancestor.parent;
  }
  node.worldAlpha = alpha;
  node.__pmjsBuildingBitmapCache = true;
  try {
    node._initCachedDisplayObject(renderer);
  } finally {
    node.__pmjsBuildingBitmapCache = false;
  }
}

function prepareNativeDeclaredBitmapCaches(stage, renderer, policy, state) {
  if (policy.valid(stage) !== true) {
    nativeStageBitmapCacheAdmissions.delete(stage);
    state.bitmapCacheAdmission = 'invalid';
    return false;
  }
  var admission = nativeStageBitmapCacheAdmissions.get(stage);
  if (!admission || admission.policy !== policy) {
    function declared(node) {
      if (!node) return true;
      if (node._cacheAsBitmap && policy.nodes.indexOf(node) < 0) return false;
      var children = node.children || [];
      for (var i = 0; i < children.length; i++) if (!declared(children[i])) return false;
      return true;
    }
    admission = { policy: policy, accepted: declared(stage) };
    nativeStageBitmapCacheAdmissions.set(stage, admission);
  }
  state.bitmapCacheAdmission = admission.accepted ? 'accepted' : 'rejected';
  if (!admission.accepted || policy.nodes.length > 1) return false;
  state.bitmapCacheMode = 'declared';
  var node = policy.nodes[0];
  if (!node) return true;
  var ancestor = node;
  while (ancestor) {
    if (nativeSceneNodeRejected(ancestor, null) || ancestor !== node &&
        ancestor._cacheAsBitmap && ancestor._cacheData && ancestor._cacheData.sprite) return true;
    if (ancestor === stage) {
      if (!node._cacheData || !node._cacheData.sprite) prepareNativeBitmapCache(node, renderer, stage);
      return true;
    }
    var parent = ancestor.parent;
    if (!parent || !parent.children || parent.children.indexOf(ancestor) < 0) return true;
    ancestor = parent;
  }
  return true;
}

function prepareNativeBitmapCaches(node, renderer, root, policy) {
  if (!root && node) {
    var state = nativeStageRenderState(node);
    state.bitmapCacheMode = 'full';
    state.bitmapCacheAdmission = policy === false ? 'offscreen' : 'unconfigured';
    if (policy && prepareNativeDeclaredBitmapCaches(node, renderer, policy, state)) return;
  }
  if (!node || nativeSceneNodeRejected(node, null)) return;
  root = root || node;
  if (node._cacheAsBitmap && node._cacheData && node._cacheData.sprite) return;
  var children = node.children;
  if (children) {
    for (var index = 0; index < children.length; index++) {
      prepareNativeBitmapCaches(children[index], renderer, root);
    }
  }
  prepareNativeBitmapCache(node, renderer, root);
}

function encodeNativeScene(stage, backgroundColor = null) {
  var previous = nativeSceneEncodingDepth ? {
    metadata: nativeSceneMetadata, values: nativeSceneValues, capacity: nativeSceneCapacity,
    count: nativeSceneCount, bulkClear: nativeSceneBulkClear, filterDepth: nativeSceneFilterDepth,
    emission: nativeSceneEmission, plans: nativeCustomFilterPlans
  } : null;
  if (previous) {
    nativeSceneMetadata = new Uint32Array(nativeSceneCapacity * nativeSceneMetadataStride);
    nativeSceneValues = new Float32Array(nativeSceneCapacity * nativeSceneValueStride);
    nativeSceneCount = 0;
    nativeSceneEmission = null;
  }
  nativeSceneEncodingDepth++;
  var encoded = false;
  try {
    nativeCustomFilterPlans = [];
    resetNativeSceneRecords();
    nativeSceneFilterDepth = 0;
    if (backgroundColor !== null) {
      nativeSceneRecord(0xffffffff, 3, 0, backgroundColor,
        0, nativeIdentityTransform, 1, null, 0, null);
    }
    writeNativeSceneNode(stage, 0xffffffff);
    var packet = { version: nativeScenePacketVersion,
      metadata: nativeSceneMetadata, values: nativeSceneValues,
      count: nativeSceneCount, customFilterPlans: nativeCustomFilterPlans };
    encoded = true;
    return packet;
  } finally {
    if (!encoded) disposeNativeCustomFilterPlans(nativeCustomFilterPlans);
    nativeSceneEncodingDepth--;
    if (previous) {
      nativeSceneMetadata = previous.metadata;
      nativeSceneValues = previous.values;
      nativeSceneCapacity = previous.capacity;
      nativeSceneCount = previous.count;
      nativeSceneBulkClear = previous.bulkClear;
      nativeSceneFilterDepth = previous.filterDepth;
      nativeSceneEmission = previous.emission;
      nativeCustomFilterPlans = previous.plans;
    }
  }
}

function submitNativeScene(stage, backgroundColor = null) {
  var packet = encodeNativeScene(stage, backgroundColor);
  if (!NativeHost.scene) {
    disposeNativeCustomFilterPlans(packet.customFilterPlans);
    throw new Error('native scene was not rendered: scene service unavailable');
  }
  try {
    NativeHost.scene.submit(packet.version, packet.metadata,
      packet.values, packet.count);
  } catch (error) {
    var resources = [];
    for (var recordIndex = 0; recordIndex < packet.count; recordIndex++) {
      var metadataOffset = recordIndex * nativeSceneMetadataStride;
      var kind = packet.metadata[metadataOffset];
      var resource = packet.metadata[metadataOffset + 2];
      var mask = packet.metadata[metadataOffset + 6];
      if (resource || mask) resources.push({ index: recordIndex, kind: kind,
        resource: resource, mask: mask,
        flags: packet.metadata[metadataOffset + 5] });
    }
    var videos = PMJS.web && PMJS.web.video
      ? PMJS.web.video.diagnostics() : [];
    console.error('[pmjs-scene] submit failed resources=' +
      JSON.stringify(resources) + ' videos=' + JSON.stringify(videos));
    throw error;
  } finally {
    disposeNativeCustomFilterPlans(packet.customFilterPlans);
  }
  return true;
}

function collectNativeTilemaps(node, output) {
  if (!node) return output;
  if (node instanceof Tilemap) output.push(node);
  var children = node.children || [];
  for (var index = 0; index < children.length; index++) {
    collectNativeTilemaps(children[index], output);
  }
  return output;
}

function renderNativeStage(stage, rootTransform, filterResolution, roundPixels,
    skipUpdateTransform, backgroundColor = null, options = {}, bindTarget) {
  var previousContext = {
    worldState: nativeSceneUsePixiWorldState, prepared: nativeSceneTransformsPrepared,
    root: nativeSceneRootTransform, usesWorld: nativeSceneRootUsesWorldTransform,
    resolution: nativeSceneFilterResolution, roundPixels: nativeSceneRoundPixels,
    renderer: nativeSceneRenderer, plainSpriteSegments: nativeScenePlainSpriteSegments
  };
  var parentWorld = nativeTransformParent.transform.worldTransform;
  var previousParentWorld = { a: parentWorld.a, b: parentWorld.b, c: parentWorld.c,
    d: parentWorld.d, tx: parentWorld.tx, ty: parentWorld.ty };
  var enclosingOverlays = nativeSceneEncodingDepth ? nativeScreenOverlays : null;
  var enclosingTileRects = nativeTileRects;
  if (enclosingOverlays) nativeScreenOverlays = [];
  nativeScreenOverlays.length = 0;
  nativeTileRects = 0;
  var localTransforms = !skipUpdateTransform && options.worldState === 'local';
  var parent = stage.parent;
  var parentReplaced = !skipUpdateTransform;
  if (parentReplaced) stage.parent = nativeTransformParent;
  nativeSceneRootTransform = rootTransform &&
    (rootTransform.a !== 1 || rootTransform.b !== 0 || rootTransform.c !== 0 ||
      rootTransform.d !== 1 || rootTransform.tx !== 0 || rootTransform.ty !== 0) ?
    rootTransform : nativeIdentityTransform;
  nativeSceneRootUsesWorldTransform = !!skipUpdateTransform ||
    (!localTransforms && nativeSceneRootTransform !== nativeIdentityTransform);
  nativeSceneFilterResolution = Math.max(0.000001,
    Number(filterResolution) || 1);
  nativeSceneRoundPixels = !!roundPixels;
  nativeScenePlainSpriteSegments = options.plainSpriteSegments !== false;
  nativeSceneRenderer = options.renderer || null;
  if (parentWorld.a !== 1 || parentWorld.b !== 0 || parentWorld.c !== 0 ||
      parentWorld.d !== 1 || parentWorld.tx !== 0 || parentWorld.ty !== 0) {
    // Pixi caches descendants against the parent's world-transform generation.
    nativeTransformParent.transform._worldID++;
  }
  parentWorld.identity();
  var map = globalThis.$gameMap;
  var cameraX = map && map._displayX;
  var cameraY = map && map._displayY;
  var newStage = renderNativeStage._stage !== stage;
  var renderHitsBefore = nativeRenderHitCount();
  try {
    if (NativeHost.scene) {
      if (newStage) renderNativeStage._tilemaps = collectNativeTilemaps(stage, []);
      var plan = !skipUpdateTransform && !localTransforms && options.worldState !== 'pixi' &&
        pmjsPixiRenderPreflight.transformPlan(stage);
      nativeSceneUsePixiWorldState = !!skipUpdateTransform || !localTransforms &&
        (!!plan || options.worldState === 'pixi' || typeof stage.updateTransform === 'function');
      nativeSceneTransformsPrepared = nativeSceneUsePixiWorldState;
      if (!skipUpdateTransform && !localTransforms) {
        if (plan) PMJS.pixi4.scenePreparation.transforms(plan, stage);
        else if (typeof stage.updateTransform === 'function') stage.updateTransform();
      }
      if (!nativeSceneTransformsPrepared && typeof prepareNativeMvWindowTransforms === 'function') {
        prepareNativeMvWindowTransforms(stage);
      }
      if (parentReplaced) {
        stage.parent = parent;
        parentReplaced = false;
      }
      if (PMJS.mv && PMJS.mv.pictureLayerCache) {
        PMJS.mv.pictureLayerCache.prepare(stage, nativeSceneRenderer);
      }
      if (bindTarget) bindTarget();
      submitNativeScene(stage, backgroundColor);
      var state = nativeStageRenderState(stage);
      state.renders++;
      state.worldState = localTransforms ? 'local' : nativeSceneUsePixiWorldState ? 'pixi' : 'native';
      state.skipUpdateTransform = !!skipUpdateTransform;
    }
  } catch (error) {
    renderNativeStage._ready = false;
    throw error;
  } finally {
    nativeSceneUsePixiWorldState = previousContext.worldState;
    nativeSceneTransformsPrepared = previousContext.prepared;
    nativeSceneRootTransform = previousContext.root;
    nativeSceneRootUsesWorldTransform = previousContext.usesWorld;
    nativeSceneFilterResolution = previousContext.resolution;
    nativeSceneRoundPixels = previousContext.roundPixels;
    nativeScenePlainSpriteSegments = previousContext.plainSpriteSegments;
    nativeSceneRenderer = previousContext.renderer;
    if (enclosingOverlays) {
      nativeScreenOverlays = enclosingOverlays;
      nativeTileRects = enclosingTileRects;
    }
    if (parentWorld.a !== previousParentWorld.a || parentWorld.b !== previousParentWorld.b ||
        parentWorld.c !== previousParentWorld.c || parentWorld.d !== previousParentWorld.d ||
        parentWorld.tx !== previousParentWorld.tx || parentWorld.ty !== previousParentWorld.ty) {
      nativeTransformParent.transform._worldID++;
    }
    Object.assign(parentWorld, previousParentWorld);
    if (parentReplaced) stage.parent = parent;
  }
  renderNativeStage._ready = true;
  renderNativeStage._framesTotal = (renderNativeStage._framesTotal || 0) + 1;
  if (nativeRenderHitCount() > renderHitsBefore) {
    renderNativeStage._framesDegraded = (renderNativeStage._framesDegraded || 0) + 1;
  }
  renderNativeStage._stage = stage;
  renderNativeStage._cameraX = cameraX;
  renderNativeStage._cameraY = cameraY;
}
// END js/pmjs-pixi4/scene-packet.js

// BEGIN js/pmjs-pixi4/scene-prepare.js
PMJS.pixi4.scenePreparation = (function() {
var nativeScenePreparationCache = new WeakMap();
function nativeScenePreparationFor(node) {
  if (PIXI.extras && PIXI.extras.BitmapText &&
      node instanceof PIXI.extras.BitmapText) {
    return function(target) {
      if (typeof target.validate === 'function') target.validate();
    };
  }
  if (PIXI.Text && node instanceof PIXI.Text) {
    return function(target, resolution) {
      if (target.resolution !== resolution) {
        target.resolution = resolution;
        target.dirty = true;
      }
      if (typeof target.updateText === 'function') target.updateText(true);
    };
  }
  if (PIXI.mesh && PIXI.mesh.Mesh && node instanceof PIXI.mesh.Mesh) {
    return function(target) {
      if (typeof target.refresh === 'function') target.refresh();
    };
  }
  return null;
}
function nativeScenePreparation(node) {
  var proto = Object.getPrototypeOf(node);
  var preparation = proto && nativeScenePreparationCache.get(proto);
  if (preparation === undefined) {
    preparation = nativeScenePreparationFor(node);
    if (proto) nativeScenePreparationCache.set(proto, preparation);
  }
  return preparation;
}
function prepareNativeSceneNode(node, resolution, transformsPrepared) {
  resolution = typeof resolution === 'number' ? resolution : 1;
  var preparation = nativeScenePreparation(node);
  if (preparation) preparation(node, resolution);
  if (typeof prepareNativeMvSceneNode === 'function') {
    prepareNativeMvSceneNode(node, transformsPrepared);
  }
  if (!transformsPrepared && node.origin && node.tilePosition) {
    node.tilePosition.x = Math.round(-node.origin.x);
    node.tilePosition.y = Math.round(-node.origin.y);
  }
  if (PIXI.extras && node instanceof PIXI.extras.TilingSprite && node.tileTransform &&
      typeof node.tileTransform.updateLocalTransform === 'function') {
    node.tileTransform.updateLocalTransform();
  }
}

function prepareTransforms(plan, stage) {
  function visit(node) {
    var entry = plan.get(node);
    // Callbacks can change the tree. Fall back without repeating earlier updates.
    if (!entry || entry.method !== node.updateTransform || !entry.nativePreparation) {
      node.updateTransform();
      return;
    }
    var equivalent = entry.equivalent;
    if (equivalent.verify && !equivalent.verify(node) ||
        equivalent.verifyRender && !equivalent.verifyRender()) {
      node.updateTransform();
      return;
    }
    if (equivalent.prepare && equivalent.prepare(node) === false) {
      node.updateTransform();
      return;
    }
    if (equivalent.kind === 'Window') {
      node._updateCursor(); node._updateArrows(); node._updatePauseSign(); node._updateContents();
    } else if (equivalent.kind === 'Tilemap' || equivalent.kind === 'ShaderTilemap') {
      prepareNativeMvSceneNode(node, false, equivalent.kind);
    } else if (equivalent.kind === 'MVTilingSprite') {
      node.tilePosition.x = Math.round(-node.origin.x);
      node.tilePosition.y = Math.round(-node.origin.y);
    }
    if (equivalent.kind !== 'leaf') node._boundsID++;
    node.transform.updateTransform(node.parent.transform);
    node.worldAlpha = node.alpha * node.parent.worldAlpha;
    if (equivalent.kind === 'leaf') { node._bounds.updateID++; return; }
    var children = node.children || [];
    for (var index = 0, length = children.length; index < length; index++) {
      var child = node.children[index];
      if (child.visible) visit(child);
    }
    if (equivalent.afterChildren) equivalent.afterChildren(node);
  }
  visit(stage);
}
return { forNode: nativeScenePreparation, prepare: prepareNativeSceneNode,
  transforms: prepareTransforms };
})();
// END js/pmjs-pixi4/scene-prepare.js

// BEGIN js/pmjs-pixi4/scene-classify.js
function nativeNodeRenderType(node) {
  var type = node && node.pluginName;
  if (!type && node && typeof node._pmjsType === 'string') {
    type = node._pmjsType;
  }
  if (type === 'tilingSprite') type = 'tilingsprite';
  if (type) {
    return String(type).toLowerCase();
  }
  if (typeof ScreenSprite === 'function' && node instanceof ScreenSprite) {
    return 'screensprite';
  }
  if (PIXI.extras && PIXI.extras.TilingSprite &&
      node instanceof PIXI.extras.TilingSprite) return 'tilingsprite';
  if (PIXI.mesh && PIXI.mesh.Mesh && node instanceof PIXI.mesh.Mesh) return 'mesh';
  if (PIXI.Graphics && node instanceof PIXI.Graphics) return 'graphics';
  if (PIXI.Sprite && node instanceof PIXI.Sprite) return 'sprite';
  return 'container';
}

var PMJS_SCENE_KIND = {
  CONTAINER: 0,
  SPRITE: 1,
  SCREEN_SPRITE: 2,
  TILING_SPRITE: 3,
  GRAPHICS: 4,
  MESH: 5,
  RECT_TILE_LAYER: 6
};

function nativeSceneKindForType(type) {
  switch (type) {
    case 'sprite':
    case 'picture':
    case 'weathersprite':
      return PMJS_SCENE_KIND.SPRITE;
    case 'screensprite':
      return PMJS_SCENE_KIND.SCREEN_SPRITE;
    case 'tilingsprite':
      return PMJS_SCENE_KIND.TILING_SPRITE;
    case 'graphics':
      return PMJS_SCENE_KIND.GRAPHICS;
    case 'mesh':
      return PMJS_SCENE_KIND.MESH;
    case 'tilemap':
    case 'container':
      return PMJS_SCENE_KIND.CONTAINER;
    default:
      return PMJS_SCENE_KIND.CONTAINER;
  }
}

function nativeSceneKind(node) {

  if (typeof nativeIsRectTileLayer === 'function' && nativeIsRectTileLayer(node)) {
    return PMJS_SCENE_KIND.RECT_TILE_LAYER;
  }
  return nativeSceneKindForType(nativeNodeRenderType(node));
}
// END js/pmjs-pixi4/scene-classify.js

// BEGIN js/pmjs-pixi4/scene-encoders.js
PMJS.pixi4.sceneEncoding = (function() {
function createEmission() {
  return { kind: 0, resource: 0, tint: 0xffffff, texture: null,
  frame: null, nativeImage: null, source: null, localX: 0, localY: 0,
  destWidth: 0, destHeight: 0, tilingResolution: 1, tilingAtlas: false, tilingSimple: false, sampledBaseTexture: null,
  roundPixelsEligible: false, presentation: null, aborted: false };
}

function resetEmission(scratch, tint) {
  scratch.kind = 0;
  scratch.resource = 0;
  scratch.tint = tint;
  scratch.texture = null;
  scratch.frame = null;
  scratch.nativeImage = null;
  scratch.source = null;
  scratch.localX = 0;
  scratch.localY = 0;
  scratch.destWidth = 0;
  scratch.destHeight = 0;
  scratch.tilingResolution = 1;
  scratch.tilingAtlas = false;
  scratch.tilingSimple = false;
  scratch.sampledBaseTexture = null;
  scratch.roundPixelsEligible = false;
  scratch.aborted = false;
  scratch.presentation = null;
}

function writeNativeSceneSprite(node, type, particleContext, particleValues,
    scratch) {

  scratch.roundPixelsEligible = type === 'sprite' || type === 'picture';
  var texture = particleValues ? particleValues.texture : node.texture;
  var presentation = !particleValues && PMJS.pixi4.bitmapPresentation &&
    PMJS.pixi4.bitmapPresentation.get(node);
  if (presentation) texture = presentation.texture;
  scratch.presentation = presentation;
  var sampledBaseTexture = particleContext && particleContext.baseTexture ||
    texture && texture.baseTexture;
  scratch.sampledBaseTexture = sampledBaseTexture;
  var source = sampledBaseTexture && sampledBaseTexture.source;
  scratch.source = source;

  var nativeImage = nativeTextureSource(source);
  var frame = texture && (texture._frame || texture.frame);
  if (nativeImage && frame && frame.width > 0 && frame.height > 0) {
    scratch.kind = 1;
    scratch.resource = nativeImage.handle;
    var anchor = particleValues ?
      { x: particleValues.anchorX, y: particleValues.anchorY } :
      (node.anchor || { x: 0, y: 0 });
    var original = texture.orig || frame;
    var trim = texture.trim;
    scratch.localX = trim ? trim.x - anchor.x * original.width :
      -anchor.x * original.width;
    scratch.localY = trim ? trim.y - anchor.y * original.height :
      -anchor.y * original.height;
    scratch.destWidth = trim ? trim.width : original.width;
    scratch.destHeight = trim ? trim.height : original.height;
    if (nativeSceneRenderer) nativeSceneRenderer.bindTexture(sampledBaseTexture);
    if (presentation) {
      scratch.localX += presentation.offsetX;
      scratch.localY += presentation.offsetY;
    }
  }
  scratch.texture = texture;
  scratch.frame = frame;
  scratch.nativeImage = nativeImage;
}

function writeNativeSceneScreenSprite(node, type, particleContext,
    particleValues, scratch) {
  scratch.kind = 3;
  scratch.tint = ((node._red || 0) << 16) | ((node._green || 0) << 8) |
    (node._blue || 0);

}

function writeNativeSceneTilingSprite(node, type, particleContext,
    particleValues, scratch) {
  var texture = node.texture;
  var matrix = node.tileTransform && node.tileTransform.localTransform;
  var finiteSampling = matrix && ['a', 'b', 'c', 'd', 'tx', 'ty'].every(function(key) {
    return Number.isFinite(matrix[key]);
  });
  if (!matrix) return;
  var resolution = Math.max(0.000001,
    Number(texture && texture.baseTexture && texture.baseTexture.resolution) || 1);
  var sampling = nativeTilingSource(node, matrix.a, matrix.d);
  if (!['x', 'y', 'width', 'height'].every(function(key) {
    return Number.isFinite(Math.fround(sampling[key] * resolution));
  })) return;
  if (finiteSampling && (matrix.b !== 0 || matrix.c !== 0)) {
    PMJS.compat.hit('render.tiling-transform', 'rotated or skewed sampling');
    scratch.aborted = true;
    return;
  }
  var uv = node.uvTransform;
  if (uv && (uv.clampMargin !== 0.5 || uv.clampOffset !== 0)) {
    PMJS.compat.hit('render.tiling-clamp', 'custom clamp parameters');
    scratch.aborted = true;
    return;
  }
  scratch.tilingSimple = !!texture && nativeSimpleTilingTexture(texture, nativeSceneRenderer);
  var tilingRotation = ((Number(texture && texture.rotate) || 0) % 16 + 16) % 16;
  if (tilingRotation % 2) {
    PMJS.compat.hit('render.texture-rotation', String(tilingRotation));
    scratch.aborted = true;
    return;
  }
  scratch.tilingAtlas = !!nativeDirectTilingAtlas(texture);
  var tilingTexture = ensureNativeTilingTexture(texture, scratch.tilingAtlas);
  if (tilingTexture && Number(node.width) !== 0 && Number(node.height) !== 0 &&
      Number.isFinite(Math.fround(node.width)) && Number.isFinite(Math.fround(node.height))) {
    scratch.nativeImage = tilingTexture;
    scratch.tilingResolution = tilingTexture.resolution;
    scratch.kind = 2;
    scratch.resource = tilingTexture.handle;
    var tilingAnchor = node.anchor || { x: 0, y: 0 };
    scratch.localX = -tilingAnchor.x * node.width;
    scratch.localY = -tilingAnchor.y * node.height;
    scratch.destWidth = node.width;
    scratch.destHeight = node.height;
    if (nativeSceneRenderer) nativeSceneRenderer.bindTexture(texture);
  }
  scratch.texture = texture;
}

function writeNativeSceneGraphics(node, type, particleContext, particleValues,
    scratch) {
  var graphicsCanvas = ensureNativeGraphics(node);
  if (graphicsCanvas) {
    var nativeImage = graphicsCanvas._ensureNativeCanvas();
    scratch.kind = 1;
    scratch.resource = nativeImage.handle;
    scratch.nativeImage = nativeImage;
    scratch.localX = graphicsCanvas.__pmjsGraphicsOffsetX;
    scratch.localY = graphicsCanvas.__pmjsGraphicsOffsetY;
    var frame = { x: 0, y: 0, width: graphicsCanvas.width,
      height: graphicsCanvas.height };
    scratch.frame = frame;
    scratch.destWidth = frame.width;
    scratch.destHeight = frame.height;
  } else if (node.__pmjsGraphicsUnsupported) {
    PMJS.compat.hit('render.graphics',
      (node.constructor && node.constructor.name || 'Graphics') + ':graphics');
    scratch.aborted = true;
  }
}

function writeNativeSceneMesh(node, type, particleContext, particleValues,
    scratch) {
  var meshHandle = ensureNativeGpuMesh(node);
  if (!meshHandle) {
    PMJS.compat.hit('render.mesh',
      (node.constructor && node.constructor.name || 'node') + ':mesh');
    scratch.aborted = true;
    return;
  }
  scratch.kind = 8;
  scratch.resource = meshHandle;
  scratch.texture = node.texture;
}

var nativeSceneEncoders = [];
nativeSceneEncoders[PMJS_SCENE_KIND.SPRITE] = writeNativeSceneSprite;
nativeSceneEncoders[PMJS_SCENE_KIND.SCREEN_SPRITE] = writeNativeSceneScreenSprite;
nativeSceneEncoders[PMJS_SCENE_KIND.TILING_SPRITE] = writeNativeSceneTilingSprite;
nativeSceneEncoders[PMJS_SCENE_KIND.GRAPHICS] = writeNativeSceneGraphics;
nativeSceneEncoders[PMJS_SCENE_KIND.MESH] = writeNativeSceneMesh;

function encode(kind, node, type, particleContext, particleValues, scratch, tint) {
  resetEmission(scratch, tint);
  if (kind !== PMJS_SCENE_KIND.CONTAINER) {
    nativeSceneEncoders[kind](node, type, particleContext, particleValues, scratch);
  }
}
return { createEmission: createEmission, encode: encode };
})();
// END js/pmjs-pixi4/scene-encoders.js

// BEGIN js/pmjs-pixi4/scene-effects.js
var nativeSpriteMaskConstructor = PIXI.SpriteMaskFilter;
var nativeSpriteMaskFilters = new WeakMap();

function nativeNodeNeedsAdvancedEffects(enabledFilterCount, nodeMask,
    forcedMask, pictureBlend) {
  return enabledFilterCount !== 0 || !!nodeMask || !!forcedMask ||
    pictureBlend >= 0;
}

function nativeFilterGroupPreservesTransparentBounds(group) {
  return !!group && group.preservesTransparentBlack === true;
}

function nativeSceneAncestorHasMask(parentIndex) {
  while (parentIndex !== undefined && parentIndex !== 0xffffffff) {
    var offset = parentIndex * nativeSceneMetadataStride;
    if (nativeSceneMetadata[offset + 5] & 5) return true;
    parentIndex = nativeSceneMetadata[offset + 1];
  }
  return false;
}

function resolveNativeAdvancedEffects(node, particleContext, activeFilters,
    nodeMask, forcedMask, pictureBlend, forcedClip, parentIndex) {
  var filterPlan = nativeSceneFilter(node, activeFilters);
  if (filterPlan.unsupported) {
    var filterNames = filterPlan.filters.map(function(filter) {
      return filter && filter.constructor && filter.constructor.name || 'filter';
    }).join(',');
    PMJS.compat.hit('render.filter',
      (node.constructor && node.constructor.name || 'node') + ':' + filterNames);
    filterPlan = { blur: 0, groups: [] };
  }

  var scissorClip = null;
  if (!particleContext && nodeMask && nativeSceneUsePixiWorldState &&
      typeof nodeMask.getBounds === 'function') {
    var renderer = globalThis.Graphics && Graphics._renderer;
    var target = renderer && renderer._activeRenderTarget;
    var matrix = nodeMask.worldTransform;
    var rotation = matrix && Math.round(Math.atan2(matrix.b, matrix.a) * 180 / Math.PI);
    // Only root scissor masks refresh bounds; sprite and stencil masks use cached state.
    if (nodeMask.texture) node.filterArea = nodeMask.getBounds(true);
    else if (!nativeSceneFilterDepth && !filterPlan.groups.length &&
        !nativeSceneAncestorHasMask(parentIndex) &&
        (!target || target.root !== false) && typeof nodeMask.isFastRect === 'function' &&
        nodeMask.isFastRect() && rotation % 90 === 0) {
      nodeMask.renderable = true;
      var bounds;
      try { bounds = nodeMask.getBounds(); }
      finally { nodeMask.renderable = false; }
      var size = target && target.size || { x: 0, y: 0,
        width: globalThis.Graphics && Graphics.width || 816,
        height: globalThis.Graphics && Graphics.height || 624 };
      bounds.fit(size);
      var resolution = renderer && renderer.resolution || 1;
      var left = Math.trunc(bounds.x * resolution);
      var height = Math.trunc(bounds.height * resolution);
      var bottom = size.height * resolution -
        Math.trunc((size.height - bounds.y - bounds.height) * resolution);
      scissorClip = { left: left, top: bottom - height,
        right: left + Math.trunc(bounds.width * resolution), bottom: bottom };
    }
  }

  var canKeepRectangleMask = !filterPlan.groups.length ||
    filterPlan.groups.every(nativeFilterGroupPreservesTransparentBounds);
  var maskClip = scissorClip || (!particleContext && nodeMask && canKeepRectangleMask ?
    nativeRectangleMask(nodeMask) : null);
  var nativeClip = nativeIntersectClip(forcedClip, maskClip);
  var spriteMaskGroup = null;
  if (!particleContext && nodeMask && nodeMask.texture && !maskClip &&
      nativeSceneUsePixiWorldState && typeof nativeSpriteMaskConstructor === 'function') {
    var spriteMaskFilter = nativeSpriteMaskFilters.get(nodeMask);
    if (!spriteMaskFilter) {
      spriteMaskFilter = new nativeSpriteMaskConstructor(nodeMask);
      nativeSpriteMaskFilters.set(nodeMask, spriteMaskFilter);
    }
    spriteMaskFilter.resolution = nativeSceneRenderer && nativeSceneRenderer.resolution ||
      nativeSceneFilterResolution;
    spriteMaskGroup = nativeCustomFilterGroup(spriteMaskFilter, node);
    if (!spriteMaskGroup) {
      PMJS.compat.hit('render.mask', 'sprite mask filter could not be encoded');
      return null;
    }
  }
  var nativeMask = !spriteMaskGroup && !particleContext && nodeMask && !maskClip ?
    nativeAlphaMask(nodeMask) : null;
  if (!particleContext && nodeMask && !nativeClip && !nativeMask && !spriteMaskGroup) {

    PMJS.compat.hit('render.mask',
      node.constructor && node.constructor.name || 'node');
    return null;
  }
  if (spriteMaskGroup) filterPlan.groups.unshift(spriteMaskGroup);
  var nativeMasks = [];
  if (nativeMask) nativeMasks.push(nativeMask);
  if (forcedMask) nativeMasks.push(forcedMask);
  for (var nativeMaskIndex = 0; nativeMaskIndex < nativeMasks.length;
      nativeMaskIndex++) {
    var currentMask = nativeMasks[nativeMaskIndex];

    filterPlan.groups.unshift({ kind: 3, resource: currentMask.handle,
      parameters: currentMask.transform.concat(currentMask.frame,
        [currentMask.alpha, currentMask.usesRed ? 1 : 0,
          currentMask.rotation, currentMask.size[0], currentMask.size[1]]) });
  }

  if (pictureBlend >= 0) {
    filterPlan.groups.push({ kind: 26, resource: 0,
      parameters: [pictureBlend] });
  }
  filterPlan.clip = nativeClip;

  return filterPlan;
}
// END js/pmjs-pixi4/scene-effects.js

// BEGIN js/pmjs-pixi4/renderer-managers.js
function NativePrepareTimeLimiter(maxMilliseconds) {
  this.maxMilliseconds = maxMilliseconds;
  this.frameStart = 0;
}
NativePrepareTimeLimiter.prototype.beginFrame = function() {
  this.frameStart = performance.now();
};
NativePrepareTimeLimiter.prototype.allowedToUpload = function() {
  return performance.now() - this.frameStart < this.maxMilliseconds;
};

function NativePrepareCountLimiter(maxItemsPerFrame) {
  this.maxItemsPerFrame = maxItemsPerFrame;
  this.itemsLeft = 0;
}
NativePrepareCountLimiter.prototype.beginFrame = function() {
  this.itemsLeft = this.maxItemsPerFrame;
};
NativePrepareCountLimiter.prototype.allowedToUpload = function() {
  return this.itemsLeft-- > 0;
};

function nativePrepareSources(item, sources, seen, sourceSet) {
  if (!item || seen.has(item)) return;
  seen.add(item);
  if (typeof item.updateText === 'function') item.updateText(true);
  var base = item.baseTexture || item._baseTexture || item.__baseTexture ||
    item.texture && item.texture.baseTexture;
  var source = base && base.source;
  if (source && !sourceSet.has(source)) {
    sourceSet.add(source);
    sources.push(source);
  }
  var children = item.children;
  if (children) {
    for (var index = 0; index < children.length; index++) {
      nativePrepareSources(children[index], sources, seen, sourceSet);
    }
  }
}

function NativePreparePlugin() {
  this.queue = [];
  this.completes = [];
  this.ticking = false;
  this._activeUploads = 0;
  this._uploads = new Set();
  this._destroyed = false;
}
NativePreparePlugin.prototype.add = function(item) {
  if (item && !this._destroyed) this.queue.push(item);
  return this;
};
NativePreparePlugin.prototype.upload = function(item, done) {
  if (this._destroyed) return this;
  if (typeof item === 'function') {
    done = item;
    item = null;
  }
  if (item) this.queue.push(item);
  var queued = this.queue.splice(0);
  var sources = [];
  var sourceSet = new Set();
  var seen = new Set();
  for (var index = 0; index < queued.length; index++) {
    nativePrepareSources(queued[index], sources, seen, sourceSet);
  }
  var plugin = this;
  var complete = typeof done === 'function' ? done : function() {};
  var pending = sources.filter(function(source) { return source.complete === false; });
  var remaining = pending.length;
  var record = { active: true, listeners: [] };
  plugin._uploads.add(record);
  plugin.completes.push(complete);
  plugin._activeUploads++;
  plugin.ticking = true;
  record.cancel = function() {
    record.active = false;
    record.listeners.forEach(function(entry) {
      entry.source.removeEventListener('load', entry.loaded);
      entry.source.removeEventListener('error', entry.loaded);
    });
    record.listeners.length = 0;
  };
  function finish() {
    if (!record.active || remaining > 0) return;
    record.cancel();
    plugin._uploads.delete(record);
    var completeIndex = plugin.completes.indexOf(complete);
    if (completeIndex >= 0) plugin.completes.splice(completeIndex, 1);
    plugin._activeUploads--;
    plugin.ticking = plugin._activeUploads > 0;
    PMJS.tasks.enqueue(function() {
      if (!plugin._destroyed) complete();
    }, { errorMode: 'event' });
  }
  for (index = 0; index < pending.length; index++) {
    (function(pendingSource) {
      var settled = false;
      function loaded() {
        if (settled || !record.active) return;
        settled = true;
        pendingSource.removeEventListener('load', loaded);
        pendingSource.removeEventListener('error', loaded);
        remaining--;
        finish();
      }
      record.listeners.push({ source: pendingSource, loaded: loaded });
      pendingSource.addEventListener('load', loaded);
      pendingSource.addEventListener('error', loaded);
    })(pending[index]);
  }
  finish();
  return this;
};
NativePreparePlugin.prototype.destroy = function() {
  this._destroyed = true;
  this._uploads.forEach(function(record) { record.cancel(); });
  this._uploads.clear();
  this._activeUploads = 0;
  this.queue.length = 0;
  this.completes.length = 0;
  this.ticking = false;
};

PIXI.prepare = PIXI.prepare || {};
PIXI.prepare.TimeLimiter = PIXI.prepare.TimeLimiter || NativePrepareTimeLimiter;
PIXI.prepare.CountLimiter = PIXI.prepare.CountLimiter || NativePrepareCountLimiter;
var nativeRendererContextUid = 0;

function NativeMaskManager(renderer) {
  this.renderer = renderer;
  this.maskStack = [];
  this.scissor = false;
  this.scissorData = null;
  this.scissorRenderTarget = null;
  this.enableScissor = true;
  this.alphaMaskPool = [];
  this.alphaMaskIndex = 0;
}
NativeMaskManager.prototype.pushMask = function(target, maskData) {
  if (maskData && maskData.texture) return this.pushSpriteMask(target, maskData);
  if (this.enableScissor && !this.scissor && maskData &&
      typeof maskData.isFastRect === 'function' && maskData.isFastRect()) {
    return this.pushScissorMask(target, maskData);
  }
  return this.pushStencilMask(maskData);
};
NativeMaskManager.prototype.popMask = function(target, maskData) {
  var entry = this.maskStack[this.maskStack.length - 1];
  if (entry && entry.sprite) return this.popSpriteMask(target, maskData);
  if (entry && entry.scissor) return this.popScissorMask(target, maskData);
  return this.popStencilMask(target, maskData);
};
NativeMaskManager.prototype.pushScissorMask = function(target, maskData) {
  this.maskStack.push({ target: target, mask: maskData, scissor: true });
  this.scissor = true;
  this.scissorData = maskData;
  this.scissorRenderTarget = this.renderer._activeRenderTarget;
};
NativeMaskManager.prototype.popScissorMask = function() {
  var entry = this.maskStack.pop();
  this.scissor = false;
  this.scissorData = null;
  this.scissorRenderTarget = null;
  for (var index = this.maskStack.length - 1; index >= 0; index--) {
    if (this.maskStack[index].scissor) {
      this.scissor = true;
      this.scissorData = this.maskStack[index].mask;
      this.scissorRenderTarget = this.renderer._activeRenderTarget;
      break;
    }
  }
  return entry;
};
NativeMaskManager.prototype.pushSpriteMask = function(target, maskData) {
  this.maskStack.push({ target: target, mask: maskData, sprite: true });
  this.alphaMaskIndex++;
};
NativeMaskManager.prototype.popSpriteMask = function() {
  this.alphaMaskIndex = Math.max(0, this.alphaMaskIndex - 1);
  return this.maskStack.pop();
};
NativeMaskManager.prototype.pushStencilMask = function(maskData) {
  this.maskStack.push({ mask: maskData, stencil: true });
  this.renderer.stencilManager.pushStencil(maskData);
};
NativeMaskManager.prototype.popStencilMask = function() {
  this.renderer.stencilManager.popStencil();
  return this.maskStack.pop();
};
NativeMaskManager.prototype.destroy = function() {
  this.maskStack.length = 0;
  this.renderer = null;
};
NativeMaskManager.prototype.onContextChange = function() {};

function NativeFilterManager(renderer) {
  this.renderer = renderer;
  this.filterData = { index: 0, stack: [] };
  this.pool = {};
  this.shaderCache = {};
  this.gl = renderer.gl;
  this._onPrerender = this.onPrerender.bind(this);
  if (typeof renderer.on === 'function') renderer.on('prerender', this._onPrerender);
}
Object.defineProperty(NativeFilterManager.prototype, 'filterStack', {
  get: function() { return this.filterData.stack; },
  set: function(value) { this.filterData.stack = value; }
});
NativeFilterManager.prototype.pushFilter = function(target, filters) {
  filters = filters || [];
  var sourceFrame = target && target.filterArea;
  if (!sourceFrame && target && typeof target.getBounds === 'function') {
    sourceFrame = target.getBounds(true);
  }
  sourceFrame = sourceFrame || this.renderer.screen;
  sourceFrame = new PIXI.Rectangle(sourceFrame.x || 0, sourceFrame.y || 0,
    sourceFrame.width || 0, sourceFrame.height || 0);
  var resolution = this.renderer.resolution;
  for (var index = 0; index < filters.length; index++) {
    if (filters[index] && Number(filters[index].resolution) > 0) {
      resolution = Math.min(resolution, Number(filters[index].resolution));
    }
  }
  this.filterData.stack.push({ target: target, filters: filters,
    sourceFrame: sourceFrame,
    destinationFrame: new PIXI.Rectangle(sourceFrame.x, sourceFrame.y,
      sourceFrame.width, sourceFrame.height),
    resolution: resolution,
    renderTarget: this.renderer._activeRenderTarget });
  this.filterData.index = this.filterData.stack.length;
};
NativeFilterManager.prototype.popFilter = function() {
  var entry = this.filterData.stack.pop();
  this.filterData.index = this.filterData.stack.length;
  return entry;
};
NativeFilterManager.prototype.getRenderTarget = function(clear, resolution) {
  PMJS.compat.hit('renderer.filter-manager', 'getRenderTarget');
  throw new Error('unsupported native capability: renderer.filter-manager: getRenderTarget');
};
NativeFilterManager.prototype.returnRenderTarget = function(target) {
  PMJS.compat.hit('renderer.filter-manager', 'returnRenderTarget');
  throw new Error('unsupported native capability: renderer.filter-manager: returnRenderTarget');
};
NativeFilterManager.prototype.applyFilter = function(filter) {
  PMJS.compat.hit('renderer.filter-manager',
    filter && filter.constructor && filter.constructor.name || 'Filter');
  throw new Error('unsupported native capability: renderer.filter-manager: applyFilter');
};
NativeFilterManager.prototype.syncUniforms = function(shader, filter) {
  PMJS.compat.hit('renderer.filter-uniforms',
    filter && filter.constructor && filter.constructor.name || 'Filter');
  throw new Error('unsupported native capability: renderer.filter-uniforms: syncUniforms');
};
NativeFilterManager.prototype.getPotRenderTarget = function(gl, width, height,
    resolution) {
  PMJS.compat.hit('renderer.filter-manager', 'getPotRenderTarget');
  throw new Error('unsupported native capability: renderer.filter-manager: getPotRenderTarget');
};
NativeFilterManager.prototype.freePotRenderTarget = function(target) {
  this.returnRenderTarget(target);
};
NativeFilterManager.prototype.onPrerender = function() {
  var width = this.renderer.view.width;
  var height = this.renderer.view.height;
  if (this._screenWidth === width && this._screenHeight === height) return;
  this._screenWidth = width;
  this._screenHeight = height;
  this.emptyPool();
};
NativeFilterManager.prototype.currentState = function() {
  return this.filterData.stack[this.filterData.index] ||
    this.filterData.stack[this.filterData.index - 1] || null;
};
NativeFilterManager.prototype.calculateScreenSpaceMatrix = function(outputMatrix) {
  var state = this.currentState();
  if (!state) return outputMatrix.identity();
  var size = state.renderTarget.size || state.renderTarget;
  return outputMatrix.identity()
    .translate(state.sourceFrame.x / size.width,
      state.sourceFrame.y / size.height)
    .scale(size.width, size.height);
};
NativeFilterManager.prototype.calculateNormalizedScreenSpaceMatrix =
    function(outputMatrix) {
  var state = this.currentState();
  if (!state) return outputMatrix.identity();
  var size = state.renderTarget.size || state.renderTarget;
  return outputMatrix.identity()
    .translate(state.sourceFrame.x / size.width,
      state.sourceFrame.y / size.height)
    .scale(size.width / state.sourceFrame.width,
      size.height / state.sourceFrame.height);
};
NativeFilterManager.prototype.calculateSpriteMatrix = function(outputMatrix, sprite) {
  var state = this.currentState();
  if (!state || !sprite || !sprite._texture) return outputMatrix.identity();
  var size = state.renderTarget.size || state.renderTarget;
  var frame = state.sourceFrame;
  if (/^4\.5\./.test(PIXI.VERSION || '')) {
    var ratio = size.height / size.width;
    var texture = sprite._texture.baseTexture;
    var legacyWorld = sprite.worldTransform.copy(new PIXI.Matrix());
    legacyWorld.tx /= size.width;
    legacyWorld.ty /= size.width;
    outputMatrix.identity().translate(frame.x / size.width, frame.y / size.height)
      .scale(1, ratio).prepend(legacyWorld.invert()).scale(1, 1 / ratio)
      .scale(size.width / texture.width, size.height / texture.height)
      .translate(sprite.anchor.x, sprite.anchor.y);
    return outputMatrix;
  }
  outputMatrix.set(size.width, 0, 0, size.height, frame.x, frame.y);
  var world = sprite.worldTransform.clone ? sprite.worldTransform.clone() :
    sprite.worldTransform.copy(new PIXI.Matrix());
  outputMatrix.prepend(world.invert());
  outputMatrix.scale(1 / sprite._texture.orig.width,
    1 / sprite._texture.orig.height);
  outputMatrix.translate(sprite.anchor.x, sprite.anchor.y);
  return outputMatrix;
};
NativeFilterManager.prototype.emptyPool = function() {
  Object.keys(this.pool).forEach(function(key) {
    var targets = this.pool[key];
    for (var index = 0; index < targets.length; index++) targets[index].destroy(true);
  }, this);
  this.pool = {};
};
NativeFilterManager.prototype.destroy = function() {
  if (this.renderer && typeof this.renderer.off === 'function') {
    this.renderer.off('prerender', this._onPrerender);
  }
  this.emptyPool();
  this.filterData.stack.length = 0;
  this.shaderCache = {};
  this.gl = null;
  this._onPrerender = null;
  this.renderer = null;
};
NativeFilterManager.prototype.onContextChange = function() {};

function NativeRenderTextureManager(renderer) {
  this.renderer = renderer;
}
NativeRenderTextureManager.prototype.bind = function(renderTexture) {
  this.renderer._activeRenderTarget = renderTexture ?
    nativeRenderTargetFor(this.renderer, renderTexture) :
    this.renderer.rootRenderTarget;
};
NativeRenderTextureManager.prototype.clear = function(clearColor) {
  this.renderer.clear(clearColor);
};
NativeRenderTextureManager.prototype.destroy = function() {
  this.renderer = null;
};

function nativeRenderTargetClearFrame(target) {
  if (!target || target.destinationFrame === target.sourceFrame) return null;
  var frame = target.destinationFrame;
  return [frame.x | 0, frame.y | 0,
    frame.width * target.resolution | 0, frame.height * target.resolution | 0];
}

function createNativeRenderTarget(renderer, width, height, resolution, root) {
  var target = {
    renderer: renderer, root: !!root,
    resolution: Math.max(0.000001, Number(resolution) || 1),
    width: width, height: height,
    size: new PIXI.Rectangle(0, 0, width, height),
    defaultFrame: new PIXI.Rectangle(0, 0, width, height),
    destinationFrame: null, sourceFrame: null, frame: null,
    projectionMatrix: new PIXI.Matrix(), transform: null,
    clearColor: [0, 0, 0, 0], stencilMaskStack: [],
    filterData: null, filterPoolKey: '',
    attachStencilBuffer: function() { return this; },
    setFrame: function(destinationFrame, sourceFrame) {
      this.destinationFrame = destinationFrame || this.destinationFrame ||
        this.defaultFrame;
      this.sourceFrame = sourceFrame || this.sourceFrame || this.destinationFrame;
      return this;
    },
    calculateProjection: function(destinationFrame, sourceFrame) {
      destinationFrame = destinationFrame || this.destinationFrame || this.defaultFrame;
      sourceFrame = sourceFrame || destinationFrame;
      var matrix = this.projectionMatrix.identity();
      matrix.a = 2 / destinationFrame.width;
      matrix.d = (this.root ? -2 : 2) / destinationFrame.height;
      matrix.tx = -1 - sourceFrame.x * matrix.a;
      matrix.ty = (this.root ? 1 : -1) - sourceFrame.y * matrix.d;
      return matrix;
    },
    activate: function() {
      this.calculateProjection(this.destinationFrame, this.sourceFrame);
      if (this.transform) this.projectionMatrix.append(this.transform);
      this.renderer.bindRenderTarget(this);
      return this;
    },
    clear: function(clearColor) {
      if (this._pmjsBaseTexture) {
        this.renderer.clearRenderTexture({ baseTexture: this._pmjsBaseTexture,
          width: this.width, height: this.height }, clearColor || this.clearColor);
      } else {
        var previous = this.renderer._activeRenderTarget;
        this.renderer._activeRenderTarget = this;
        try { this.renderer.clear(clearColor || this.clearColor); }
        finally { this.renderer._activeRenderTarget = previous; }
      }
      return this;
    },
    resize: function(nextWidth, nextHeight) {
      this.width = nextWidth | 0;
      this.height = nextHeight | 0;
      this.size.width = this.defaultFrame.width = this.width;
      this.size.height = this.defaultFrame.height = this.height;
      this.calculateProjection(this.destinationFrame || this.defaultFrame,
        this.sourceFrame || this.defaultFrame);
      return this;
    },
    destroy: function() {
      this.renderer = null;
      this.stencilMaskStack.length = 0;
    }
  };
  target.setFrame();
  target.calculateProjection(target.destinationFrame, target.sourceFrame);
  return target;
}

function nativeRenderTargetFor(renderer, renderTexture) {
  var base = renderTexture.baseTexture;
  base._glRenderTargets = base._glRenderTargets || {};
  var target = base._glRenderTargets[renderer.CONTEXT_UID];
  var resolution = Number(base.resolution) || 1;
  if (!target) {
    target = base._glRenderTargets[renderer.CONTEXT_UID] = createNativeRenderTarget(
      renderer, renderTexture.width, renderTexture.height, resolution, false);
  } else if (target.width !== renderTexture.width ||
      target.height !== renderTexture.height || target.resolution !== resolution) {
    target.resolution = resolution;
    target.resize(renderTexture.width, renderTexture.height);
  }
  target._pmjsBaseTexture = base;
  return target;
}

function NativeObjectRenderer(renderer, name) {
  this.renderer = renderer;
  this.name = name;
  this.CONTEXT_UID = renderer.CONTEXT_UID;
  this.tileAnim = [0, 0];
  this.dontUseTransform = false;
}
NativeObjectRenderer.prototype.start = function() {};
NativeObjectRenderer.prototype.onContextChange = function() {};
NativeObjectRenderer.prototype.stop = function() {};
NativeObjectRenderer.prototype.flush = function() {};
NativeObjectRenderer.prototype.render = function(displayObject) {
  PMJS.compat.hit('renderer.object-plugin', this.name);
  throw new Error('native renderer plugin has no direct-call adapter: ' +
    this.name + (displayObject && displayObject.constructor ?
      ' (' + displayObject.constructor.name + ')' : ''));
};
NativeObjectRenderer.prototype.updateGraphics = function(graphics) {
  return ensureNativeGraphics(graphics, false);
};
NativeObjectRenderer.prototype.destroy = function() {
  this.renderer = null;
};

function installNativeRendererPlugins(renderer) {
  var plugins = {
    extract: renderer.extract,
    prepare: new NativePreparePlugin()
  };
  var registered = OriginalPixiWebGLRenderer.__plugins || {};
  Object.keys(registered).forEach(function(name) {

    if (name === 'extract' || name === 'prepare' ||
        name === 'interaction' || name === 'accessibility') return;
    plugins[name] = new NativeObjectRenderer(renderer, name);
  });

  if (!plugins.tilemap) plugins.tilemap = new NativeObjectRenderer(renderer,
    'tilemap');
  return plugins;
}

function NativeTextureGarbageCollector(renderer) {
  this.renderer = renderer;
  this.count = 0;
  this.checkCount = 0;
  this.maxIdle = Number(PIXI.settings && PIXI.settings.GC_MAX_IDLE) || 3600;
  this.canvasMaxIdle = 120;
  this.checkCountMax = Math.min(60,
    Number(PIXI.settings && PIXI.settings.GC_MAX_CHECK_COUNT) || 600);
  this.mode = PIXI.settings && PIXI.settings.GC_MODE;
}
NativeTextureGarbageCollector.prototype.update = function() {
  this.count++;
  if (PIXI.GC_MODES && this.mode === PIXI.GC_MODES.MANUAL) return;
  if (++this.checkCount >= this.checkCountMax) {
    this.checkCount = 0;
    this.run();
  }
};
NativeTextureGarbageCollector.prototype.run = function() {
  var manager = this.renderer.textureManager;
  var textures = manager._managedTextures.slice();
  for (var index = 0; index < textures.length; index++) {
    var texture = textures[index];
    var maxIdle = texture && texture.source instanceof CanvasElement ?
      Math.min(this.canvasMaxIdle, this.maxIdle) : this.maxIdle;
    if (texture && !texture._glRenderTargets &&
        this.count - (Number(texture.touched) || 0) > maxIdle) {
      manager.destroyTexture(texture, true);
    }
  }
};
NativeTextureGarbageCollector.prototype.unload = function(displayObject) {
  if (!displayObject) return;
  if (displayObject._texture && displayObject._texture._glRenderTargets) {
    this.renderer.textureManager.destroyTexture(displayObject._texture, true);
  }
  var children = displayObject.children || [];
  for (var index = children.length - 1; index >= 0; index--) {
    this.unload(children[index]);
  }
};
// END js/pmjs-pixi4/renderer-managers.js

// BEGIN js/pmjs-pixi4/renderer-facade.js
PMJS.pixi4 = PMJS.pixi4 || {};
var nativePixiRenderers = new WeakSet();
PMJS.pixi4.isNativeRenderer = function(renderer) {
  return nativePixiRenderers.has(renderer);
};
PMJS.pixi4.renderStageToCanvas = function(stage, canvas, roundPixels, renderer) {
  renderNativeStage(stage, nativeIdentityTransform, 1, roundPixels, false,
    null, { renderer: renderer }, function() {
      NativeHost.render.setRenderTargetSize(canvas.width, canvas.height);
    });
  NativeHost.render.renderToCanvas(canvas._ensureNativeCanvas().handle);
};

function nativeElementOpacity(element, fallback) {
  if (!element || !element.style) return fallback;
  var rawOpacity = element.style.opacity;
  if (rawOpacity === '' || rawOpacity === undefined || rawOpacity === null) {
    return fallback;
  }
  var opacity = Number(rawOpacity);
  if (!Number.isFinite(opacity)) return fallback;
  return Math.max(0, Math.min(1, opacity));
}

var pmjsVideoTelemetryEnabled = null;
function isPmjsVideoTelemetryEnabled() {
  if (pmjsVideoTelemetryEnabled === null) {
    try {
      pmjsVideoTelemetryEnabled = NativeHost.runtime.env(
        'PMJS_VIDEO_TELEMETRY') === '1';
    } catch (_) {
      pmjsVideoTelemetryEnabled = false;
    }
  }
  return pmjsVideoTelemetryEnabled;
}

function configureNativePixiFragmentPrecision() {
  var authored = typeof PIXI !== 'undefined' && PIXI &&
    PIXI.settings && PIXI.settings.PRECISION_FRAGMENT;
  var precision = authored === 'highp' ? 'highp' :
    authored === 'lowp' ? 'lowp' : 'mediump';
  if (typeof NativeHost !== 'undefined' && NativeHost.render &&
      typeof NativeHost.render.configurePixiFragmentPrecision === 'function') {
    NativeHost.render.configurePixiFragmentPrecision(precision);
  }
}

function createNativePixiRenderer(width, height, options) {
  if (width && typeof width === 'object') {
    options = width;
    width = options.width;
    height = options.height;
  } else {
    options = Object.assign({ width: width, height: height }, options || {});
  }
  options = Object.assign({}, PIXI.settings && PIXI.settings.RENDER_OPTIONS || {
    width: 800, height: 600, resolution: 1, transparent: false,
    autoResize: false, antialias: false, preserveDrawingBuffer: false,
    clearBeforeRender: true, backgroundColor: 0, roundPixels: false,
    legacy: false
  }, options);
  width = Math.max(1, Number(options.width) || 800);
  height = Math.max(1, Number(options.height) || 600);
  options.width = width;
  options.height = height;
  var resolution = Math.max(0.000001, Number(options.resolution) || 1);
  var backingWidth = Math.max(1, Math.floor(width * resolution));
  var backingHeight = Math.max(1, Math.floor(height * resolution));
  var textureUnitCount = 32;
  function publishRendererSize(renderer) {
    if (typeof globalThis.__pmjsCommitLogicalSize === 'function') {
      globalThis.__pmjsCommitLogicalSize(renderer.screen.width, renderer.screen.height);
    }
    NativeHost.render.setScreenRenderSize(renderer.width, renderer.height);
  }

  var renderer = {
    type: PIXI.RENDERER_TYPE.WEBGL,
    options: options,
    width: backingWidth,
    height: backingHeight,
    resolution: resolution,
    CONTEXT_UID: ++nativeRendererContextUid,
    view: options.view || document.createElement('canvas'),
    autoResize: !!options.autoResize,
    blendModes: [],
    preserveDrawingBuffer: !!options.preserveDrawingBuffer,
    antialias: !!options.antialias,
    clearBeforeRender: options.clearBeforeRender !== false,
    transparent: !!options.transparent,
    roundPixels: !!options.roundPixels,
    legacy: !!options.legacy,
    powerPreference: options.powerPreference,
    _backgroundColor: Number(options.backgroundColor) >>> 0 || 0x000000,
    _backgroundColorString: '#000000',
    _backgroundColorRgb: [0, 0, 0],
    _backgroundColorRgba: new Float32Array([0, 0, 0,
      options.transparent ? 0 : 1]),
    _lastObjectRendered: null,
    _tempDisplayObjectParent: PIXI.DisplayObject ? new PIXI.DisplayObject() : null,
    stage: null,
    screen: new PIXI.Rectangle(0, 0, width, height),
    rootRenderTarget: null,
    renderingToScreen: true,

    emptyRenderer: { flush: function() {}, start: function() {},
      stop: function() {} },
    currentRenderer: null,
    _nextTextureLocation: 0,
    _activeShader: null,
    _activeVao: null,
    boundTextures: new Array(textureUnitCount),
    emptyTextures: new Array(textureUnitCount),
    gl: { MAX_VARYING_VECTORS: 36348,
      getParameter: function(parameter) {
        if (parameter === this.MAX_VARYING_VECTORS) {
          return NativeHost.render.graphicsInfo().maxVaryingVectors;
        }
        PMJS.compat.hit('renderer.gl-parameter', String(parameter));
        return null;
      },
      isContextLost: function() { return false; }, flush: function() {},
      getExtension: function() { return null; } },
    setObjectRenderer: function(nextRenderer) {
      if (this.currentRenderer === nextRenderer) return;
      if (this.currentRenderer && typeof this.currentRenderer.stop === 'function') {
        this.currentRenderer.stop();
      }
      this.currentRenderer = nextRenderer || this.emptyRenderer;
      if (this.currentRenderer && typeof this.currentRenderer.start === 'function') {
        this.currentRenderer.start();
      }
    },
    flush: function() {
      if (this.currentRenderer && typeof this.currentRenderer.flush === 'function') {
        this.currentRenderer.flush();
      }
      this.currentRenderer = this.emptyRenderer;
    },
    setBlendMode: function(blendMode) {
      this.state.setBlendMode(blendMode);
      return this;
    },
    setTransform: function(matrix) {
      this.rootRenderTarget.transform = matrix || null;
      return this;
    },
    bindRenderTexture: function(renderTexture, transform) {
      this.renderTexture.bind(renderTexture || null);
      var target = this._activeRenderTarget;
      target.transform = transform || null;
      var targetResolution = Math.max(0.000001,
        Number(target.resolution) || 1);
      NativeHost.render.setRenderTargetSize(
        Math.max(1, Math.ceil(target.size.width * targetResolution)),
        Math.max(1, Math.ceil(target.size.height * targetResolution)));
      return this;
    },
    bindRenderTarget: function(renderTarget) {
      this._activeRenderTarget = renderTarget || this.rootRenderTarget;
      var target = this._activeRenderTarget;
      var targetResolution = Math.max(0.000001,
        Number(target.resolution) || 1);
      var targetSize = target.size || target;
      NativeHost.render.setRenderTargetSize(
        Math.max(1, Math.ceil(targetSize.width * targetResolution)),
        Math.max(1, Math.ceil(targetSize.height * targetResolution)));
      return this;
    },
    clear: function(clearColor) {
      var target = this._activeRenderTarget || this.rootRenderTarget;
      var color = clearColor || (target.root ? this._backgroundColorRgba :
        target.clearColor);
      var frame = nativeRenderTargetClearFrame(target);
      if (target._pmjsBaseTexture) {
        this.clearRenderTexture({ baseTexture: target._pmjsBaseTexture,
          width: target.width, height: target.height }, color);
        return this;
      }
      var rgba = [Number(color[0]) || 0, Number(color[1]) || 0,
        Number(color[2]) || 0,
        color[3] === undefined ? 1 : Number(color[3]) || 0];
      NativeHost.render.clearScene.apply(NativeHost.render,
        frame ? rgba.concat(frame) : rgba);
      return this;
    },
    clearRenderTexture: function(renderTexture, clearColor) {
      if (!renderTexture || !renderTexture.baseTexture) return this;
      var base = renderTexture.baseTexture;
      var renderTarget = nativeRenderTargetFor(this, renderTexture);
      var color = clearColor || renderTarget.clearColor;
      var resolution = Math.max(0.000001, Number(base.resolution) || 1);
      var target = base.__pmjsRenderCanvas;
      if (!target) {
        target = base.__pmjsRenderCanvas = new CanvasElement();
        base.source = target;
      }
      var width = Math.max(1, Math.ceil(base.width * resolution));
      var height = Math.max(1, Math.ceil(base.height * resolution));
      if (target.width !== width) target.width = width;
      if (target.height !== height) target.height = height;
      var frame = nativeRenderTargetClearFrame(renderTarget) ||
        [0, 0, width, height];
      var canvas = target._ensureNativeCanvas();
      NativeHost.canvas.clearRect(canvas.handle, frame[0], frame[1],
        frame[2], frame[3]);
      if (color[3] > 0) {
        var bytes = color.map(function(value) {
          return Math.max(0, Math.min(255, Math.round(value * 255)));
        });
        var packed = (bytes[0] << 24 | bytes[1] << 16 | bytes[2] << 8 |
          bytes[3]) >>> 0;
        NativeHost.canvas.fillRect(canvas.handle, frame[0], frame[1],
          frame[2], frame[3], packed);
      }
      target._pmjsContentChanged();
      return this;
    },
    bindShader: function(shader) {
      this._activeShader = shader || null;
      if (shader) PMJS.compat.hit('renderer.shader-bind',
        shader.constructor && shader.constructor.name || 'Shader');
      return this;
    },
    createVao: function() {
      var renderer = this;
      return {
        addIndex: function() { return this; },
        addAttribute: function() { return this; },
        clear: function() { return this; },
        bind: function() { return this; },
        unbind: function() { return this; },
        draw: function() {
          PMJS.compat.hit('renderer.vao-draw', 'direct');
          return this;
        },
        destroy: function() {
          if (renderer._activeVao === this) renderer._activeVao = null;
        }
      };
    },
    bindVao: function(vao) {
      this._activeVao = vao || null;
      return this;
    },
    reset: function() {
      this.setObjectRenderer(null);
      this._activeShader = null;
      this._activeVao = null;
      this.state.resetToDefault();
      this.renderTexture.bind(null);
      return this;
    },
    _initContext: function() {
      this._activeShader = null;
      this._activeVao = null;
      this._nextTextureLocation = 0;
      this.boundTextures.fill(null);
      this.state.resetToDefault();
      this.bindRenderTarget(this.rootRenderTarget);
      if (typeof this.emit === 'function') this.emit('context', this.gl);
      return this;
    },
    handleContextLost: function(event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
    },
    handleContextRestored: function() {
      this.textureManager.removeAll();
      this.filterManager.emptyPool();
      this._initContext();
    },
    bindTexture: function(texture, location, forceLocation) {
      var base = texture && (texture.baseTexture || texture);
      if (!base) return -1;
      if (this.textureManager) this.textureManager.trackTexture(base);
      if (!forceLocation) {
        var existing = this.boundTextures.indexOf(base);
        if (existing >= 0) location = existing;
        else if (location === undefined || location === null) {
          this._nextTextureLocation++;
          this._nextTextureLocation %= this.boundTextures.length;
          location = this.boundTextures.length - this._nextTextureLocation - 1;
        }
      } else {
        location = location || 0;
      }
      location = Math.max(0, Math.min(textureUnitCount - 1, location | 0));
      this.boundTextures[location] = base;
      base._glTextures = base._glTextures || {};
      var glTexture = base._glTextures[this.CONTEXT_UID];
      if (!glTexture) {
        var source = base.source;
        var nativeSource = nativeTextureSource(source);
        glTexture = base._glTextures[this.CONTEXT_UID] = {
          texture: nativeSource || null,
          touched: this.textureGC.count,
          width: 0,
          height: 0,
          scaleMode: base.scaleMode,
          wrapMode: base.wrapMode,
          enableLinearScaling: function() { this.scaleMode = PIXI.SCALE_MODES.LINEAR; },
          enableNearestScaling: function() { this.scaleMode = PIXI.SCALE_MODES.NEAREST; },
          enableWrapClamp: function() { this.wrapMode = PIXI.WRAP_MODES.CLAMP; },
          enableWrapRepeat: function() { this.wrapMode = PIXI.WRAP_MODES.REPEAT; },
          enableWrapMirrorRepeat: function() {
            this.wrapMode = PIXI.WRAP_MODES.MIRRORED_REPEAT;
          },
          bind: function() { return this; },
          upload: function() { return this; },
          destroy: function() { this.texture = null; }
        };
      }
      var currentSource = base.source;
      glTexture.texture = nativeTextureSource(currentSource);
      glTexture.width = Number(base.realWidth) ||
        (Number(base.width) || 0) * (Number(base.resolution) || 1);
      glTexture.height = Number(base.realHeight) ||
        (Number(base.height) || 0) * (Number(base.resolution) || 1);
      glTexture.scaleMode = base.scaleMode;
      glTexture.wrapMode = base.wrapMode;
      glTexture._updateID = base._updateID;
      glTexture.touched = this.textureGC.count;
      base.touched = this.textureGC.count;
      return location;
    },
    unbindTexture: function(texture) {
      var base = texture && (texture.baseTexture || texture);
      for (var index = 0; index < this.boundTextures.length; index++) {
        if (this.boundTextures[index] === base) this.boundTextures[index] = null;
      }
    },
    render: function(stage, renderTexture, clear, transform,
        skipUpdateTransform) {
      var enclosingRenderer = typeof nativeSceneEncodingDepth !== 'undefined' &&
        nativeSceneEncodingDepth && nativeSceneRenderer;
      var enclosingTarget = enclosingRenderer && enclosingRenderer._activeRenderTarget;
      var enclosingTransform = enclosingTarget && enclosingTarget.transform;
      try {
        if (!this._pmjsPreparingBitmapCache) {
          this._pmjsPreparingBitmapCache = true;
          try {
            var stageOptions = PMJS.pixi4.getStageRenderOptions(stage);
            prepareNativeBitmapCaches(stage, this, null,
              renderTexture ? false : stageOptions && stageOptions.bitmapCacheProducers);
          } finally {
            this._pmjsPreparingBitmapCache = false;
          }
        }
        this.stage = stage;
        this._lastObjectRendered = stage;
        this.renderingToScreen = !renderTexture;
        this._nextTextureLocation = 0;
        if (typeof this.emit === 'function') this.emit('prerender');
        var renderOwner = this;
        var shouldClear = !!(clear === undefined ? this.clearBeforeRender : clear);
        if (renderTexture) {
          var base = renderTexture.baseTexture;
          if (!base || base.width <= 0 || base.height <= 0) {
            throw new Error('native RenderTexture has invalid dimensions');
          }
          var resolution = Math.max(0.000001, Number(base.resolution) || 1);
          var targetWidth = Math.ceil(base.width * resolution);
          var targetHeight = Math.ceil(base.height * resolution);
          var target = base.__pmjsRenderCanvas;
          if (!target) {
            target = new CanvasElement();
            target.width = targetWidth;
            target.height = targetHeight;
            base.__pmjsRenderCanvas = target;
            base.source = target;
          } else if (target.width !== targetWidth || target.height !== targetHeight) {
            target.width = targetWidth;
            target.height = targetHeight;
          }
          var resolutionTransform = { a: resolution, b: 0, c: 0,
            d: resolution, tx: 0, ty: 0 };
          renderNativeStage(stage, transform ?
            nativeComposeTransform(resolutionTransform, transform) :
            resolutionTransform, resolution, this.roundPixels,
            skipUpdateTransform, null, Object.assign({}, PMJS.pixi4.getStageRenderOptions(stage),
              { renderer: this }), function() {
              renderOwner.renderTexture.bind(renderTexture);
              renderOwner._activeRenderTarget.transform = transform || null;
              NativeHost.render.setRenderTargetSize(targetWidth, targetHeight);
              if (!shouldClear) {
                NativeHost.render.image(target._ensureNativeCanvas().handle,
                  1, 0, 0, 1, 0, 0, 0, 0, targetWidth, targetHeight,
                  1, 0xffffff, 0);
              }
            });
          NativeHost.render.renderToCanvas(target._ensureNativeCanvas().handle);
          target._pmjsContentChanged();
          this.textureGC.update();
          if (typeof this.emit === 'function') this.emit('postrender');
          return;
        }
        if (shouldClear) NativeHost.render.setClearColor(0, 0, 0, this.transparent ? 0 : 1);
        var screenWidth = this.width;
        var screenHeight = this.height;
        var screenTransform = { a: this.resolution, b: 0, c: 0,
          d: this.resolution, tx: 0, ty: 0 };
        renderNativeStage(stage, transform ?
          nativeComposeTransform(screenTransform, transform) : screenTransform,
        this.resolution, this.roundPixels, skipUpdateTransform,
        shouldClear && !this.transparent ? this._backgroundColor : null,
        Object.assign({}, PMJS.pixi4.getStageRenderOptions(stage), { renderer: this }), function() {
          renderOwner.renderTexture.bind(null);
          renderOwner._activeRenderTarget.transform = transform || null;
          NativeHost.render.setScreenRenderSize(screenWidth, screenHeight);
        });
        NativeHost.render.setClearBeforeRender(shouldClear);
        this._pmjsScreenStage = stage;
        this._pmjsScreenRenderId = (this._pmjsScreenRenderId || 0) + 1;
        this.textureGC.update();
        if (typeof this.emit === 'function') this.emit('postrender');
      } finally {
        if (enclosingTarget) {
          enclosingTarget.transform = enclosingTransform;
          enclosingRenderer._activeRenderTarget = enclosingTarget;
          var enclosingWidth = Math.ceil(enclosingTarget.size.width * enclosingTarget.resolution);
          var enclosingHeight = Math.ceil(enclosingTarget.size.height * enclosingTarget.resolution);
          if (enclosingTarget.root) NativeHost.render.setScreenRenderSize(enclosingWidth, enclosingHeight);
          else NativeHost.render.setRenderTargetSize(enclosingWidth, enclosingHeight);
        }
      }
    },
    _pmjsSyncPresentation: function() {
      var canvasOpacity = nativeElementOpacity(Graphics._canvas, 1);
      var video = Graphics._video;
      var videoOpacity = nativeElementOpacity(video, 1);
      var videoTexture = video &&
        (typeof video._pmjsNativePresentationSource === 'function' ?
          video._pmjsNativePresentationSource() :
          (video._nativeImage || video._nativeCanvas));
      var videoHandle = videoTexture && videoOpacity > 0 &&
        video.videoWidth > 0 && video.videoHeight > 0 ? videoTexture.handle : 0;
      var upperCanvas = Graphics._upperCanvas;
      var upperCanvasOpacity = nativeElementOpacity(upperCanvas, 1);
      var upperCanvasHandle = upperCanvas && upperCanvasOpacity > 0 &&
        typeof upperCanvas._ensureNativeCanvas === 'function'
        ? upperCanvas._ensureNativeCanvas().handle : 0;
      if (isPmjsVideoTelemetryEnabled()) {
        var sceneName = '';
        try {
          sceneName = SceneManager._scene.constructor.name;
        } catch (_) {}
        var videoLoading = !!(Graphics && Graphics._videoLoading);
        var presentationState = [videoLoading, canvasOpacity, videoOpacity,
          videoHandle, upperCanvasOpacity, upperCanvasHandle, sceneName].join('|');
        if (presentationState !== this._pmjsLastVideoTelemetryState) {
          this._pmjsLastVideoTelemetryState = presentationState;
          console.log('[pmjs-video-lifecycle] ' + JSON.stringify({
            event: 'presentation-state',
            timeMs: performance.now(),
            scene: sceneName,
            videoLoading: videoLoading,
            canvasOpacity: canvasOpacity,
            videoOpacity: videoOpacity,
            videoReady: !!videoHandle,
            upperCanvasOpacity: upperCanvasOpacity,
            upperCanvasReady: !!upperCanvasHandle
          }));
        }
      }
      NativeHost.render.setPresentationLayers(canvasOpacity,
        videoHandle, videoOpacity, upperCanvasHandle, upperCanvasOpacity);
    },
    extract: {
      base64: function(target) {
        return this.canvas(target).toDataURL();
      },
      image: function(target) {
        var canvas = this.canvas(target);
        var image = new Image();
        image._src = canvas.toDataURL();
        image._nativeCanvas = canvas._ensureNativeCanvas();
        image._pmjsCanvasOwner = canvas;
        image.width = image.naturalWidth = canvas.width;
        image.height = image.naturalHeight = canvas.height;
        image.complete = true;
        return image;
      },
      canvas: function(target) {
        var renderCanvas = target && target.baseTexture &&
          target.baseTexture.__pmjsRenderCanvas;
        if (renderCanvas) {
          var renderResolution = Math.max(0.000001,
            Number(target.baseTexture.resolution) || 1);
          var frame = target.frame;
          if (!frame) frame = { x: 0, y: 0,
            width: target.baseTexture.width, height: target.baseTexture.height };
          var cropWidth = Math.ceil(frame.width * renderResolution);
          var cropHeight = Math.ceil(frame.height * renderResolution);
          var croppedCanvas = new CanvasElement();
          croppedCanvas.width = cropWidth;
          croppedCanvas.height = cropHeight;
          NativeHost.canvas.writePremultipliedPixels(croppedCanvas._ensureNativeCanvas().handle,
            0, 0, cropWidth, cropHeight, NativeHost.canvas.readPremultipliedPixels(
              renderCanvas._ensureNativeCanvas().handle,
              Math.floor(frame.x * renderResolution),
              Math.floor(frame.y * renderResolution), cropWidth, cropHeight));
          croppedCanvas._pmjsContentChanged();
          return croppedCanvas;
        }
        if (PIXI.RenderTexture && target instanceof PIXI.RenderTexture) {
          renderCanvas = new CanvasElement();
          var targetResolution = Math.max(0.000001,
            Number(target.baseTexture.resolution) || 1);
          renderCanvas.width = Math.ceil(target.baseTexture.width * targetResolution);
          renderCanvas.height = Math.ceil(target.baseTexture.height * targetResolution);
          target.baseTexture.__pmjsRenderCanvas = renderCanvas;
          target.baseTexture.source = renderCanvas;
          return this.canvas(target);
        }
        if (!target) {
          var screenCanvas = new CanvasElement();
          screenCanvas.width = this.renderer.width;
          screenCanvas.height = this.renderer.height;
          screenCanvas._nativeCanvas = trackNativeResource(
            NativeHost.canvas.captureScene(), 'canvas');
          screenCanvas._pmjsContentChanged();
          return screenCanvas;
        }
        var renderTexture = this.renderer.generateTexture(target);
        var canvas = this.canvas(renderTexture);
        renderTexture.destroy(true);
        return canvas;
      },
      pixels: function(target) {
        if (!target) {
          var capture = NativeHost.canvas.captureScene();
          try {
            return NativeHost.canvas.readPixels(capture.handle, 0, 0,
              this.renderer.width, this.renderer.height);
          } finally {
            if (typeof releaseNativeResource === 'function') {
              releaseNativeResource(capture, 'canvas');
            } else {
              NativeHost.canvas.release(capture.handle);
            }
          }
        }
        var generated = null;
        var renderTexture = target;
        if (PIXI.RenderTexture && target instanceof PIXI.RenderTexture &&
            !target.baseTexture.__pmjsRenderCanvas) {
          this.canvas(target);
        } else if (!target.baseTexture || !target.baseTexture.__pmjsRenderCanvas) {
          generated = this.renderer.generateTexture(target);
          renderTexture = generated;
        }
        var canvas = renderTexture.baseTexture.__pmjsRenderCanvas;
        var resolution = Math.max(0.000001,
          Number(renderTexture.baseTexture.resolution) || 1);
        try {
          return NativeHost.canvas.readPixels(canvas._ensureNativeCanvas().handle,
            Math.floor(renderTexture.frame.x * resolution),
            Math.floor(renderTexture.frame.y * resolution),
            Math.ceil(renderTexture.width * resolution),
            Math.ceil(renderTexture.height * resolution));
        } finally {
          if (generated) generated.destroy(true);
        }
      }
    },
    generateTexture: function(displayObject, scaleMode, resolution, region) {
      region = region || displayObject.getLocalBounds();
      var renderTexture = PIXI.RenderTexture.create(region.width | 0,
        region.height | 0, scaleMode, resolution);
      this.render(displayObject, renderTexture, false,
        { a: 1, b: 0, c: 0, d: 1, tx: -region.x, ty: -region.y });
      return renderTexture;
    },
    generateTextureGpu: function(displayObject, scaleMode, resolution, region, options) {
      resolution = Math.max(0.000001, Number(resolution) || 1);
      region = region || displayObject.getLocalBounds();
      prepareNativeBitmapCaches(displayObject, this, null, false);
      var targetWidth = Math.max(1, Math.ceil(region.width * resolution));
      var targetHeight = Math.max(1, Math.ceil(region.height * resolution));
      this.stage = displayObject;
      this._lastObjectRendered = displayObject;
      this.renderingToScreen = false;
      this._nextTextureLocation = 0;
      if (typeof this.emit === 'function') this.emit('prerender');
      var resolutionTransform = { a: resolution, b: 0, c: 0,
        d: resolution, tx: -region.x * resolution, ty: -region.y * resolution };
      renderNativeStage(displayObject, resolutionTransform, resolution,
        this.roundPixels, false, null, Object.assign({}, PMJS.pixi4.getStageRenderOptions(displayObject), options,
          { renderer: this }), function() {
          NativeHost.render.setRenderTargetSize(targetWidth, targetHeight);
        });
      var resource = NativeHost.render.renderToImage(targetWidth, targetHeight,
        { alphaMode: options && options.alphaMode || 'straight' });
      var source = nativeImageFromResource(resource);
      var baseTexture = new PIXI.BaseTexture(source, scaleMode, resolution);
      baseTexture.__pmjsPremultiplied = !!(options && options.alphaMode === 'premultiplied');
      baseTexture.__pmjsGpuGenerated = true;
      baseTexture.width = region.width;
      baseTexture.height = region.height;
      baseTexture.realWidth = targetWidth;
      baseTexture.realHeight = targetHeight;
      var texture = new PIXI.Texture(baseTexture,
        new PIXI.Rectangle(0, 0, region.width, region.height));
      this.textureGC.update();
      if (typeof this.emit === 'function') this.emit('postrender');
      return texture;
    },
    resize: function(width, height) {
      this.screen.width = Number(width) || 0;
      this.screen.height = Number(height) || 0;
      this.width = Math.max(1, Math.floor(this.screen.width * this.resolution));
      this.height = Math.max(1, Math.floor(this.screen.height * this.resolution));
      if (this.view) {
        this.view.width = this.width;
        this.view.height = this.height;
        if (this.autoResize && this.view.style) {
          this.view.style.width = this.screen.width + 'px';
          this.view.style.height = this.screen.height + 'px';
        }
      }
      this.rootRenderTarget.resolution = this.resolution;
      this.rootRenderTarget.resize(width, height);
      publishRendererSize(this);
    },
    textureGC: null,
    destroy: function(removeView) {
      this.flush();
      Object.keys(this.plugins || {}).forEach(function(name) {
        var plugin = this.plugins[name];
        if (plugin && typeof plugin.destroy === 'function') plugin.destroy();
        this.plugins[name] = null;
      }, this);
      this.maskManager.destroy();
      this.filterManager.destroy();
      this.renderTexture.destroy();
      this.stencilManager.destroy();
      this.textureManager.destroy();
      this.rootRenderTarget.destroy();
      this.state.destroy();
      this.boundTextures.length = 0;
      if (this.view && typeof this.view.removeEventListener === 'function') {
        this.view.removeEventListener('webglcontextlost', this.handleContextLost,
          false);
        this.view.removeEventListener('webglcontextrestored',
          this.handleContextRestored, false);
      }
      if (removeView && this.view && this.view.parentNode) {
        this.view.parentNode.removeChild(this.view);
      }
      if (typeof this.removeAllListeners === 'function') this.removeAllListeners();
      this._lastObjectRendered = null;
      this._pmjsScreenStage = null;
      this._tempDisplayObjectParent = null;
      this.state = null;
      this.view = null;
      this.gl = null;
    }
  };
  renderer.currentRenderer = renderer.emptyRenderer;
  if (PIXI.utils && typeof PIXI.utils.EventEmitter === 'function') {
    PIXI.utils.EventEmitter.call(renderer);
  }
  renderer.rootRenderTarget = createNativeRenderTarget(renderer, width, height,
    resolution, true);
  renderer.rootRenderTarget.clearColor = renderer._backgroundColorRgba;
  renderer.handleContextLost = renderer.handleContextLost.bind(renderer);
  renderer.handleContextRestored = renderer.handleContextRestored.bind(renderer);
  if (renderer.view && typeof renderer.view.addEventListener === 'function') {
    renderer.view.addEventListener('webglcontextlost', renderer.handleContextLost,
      false);
    renderer.view.addEventListener('webglcontextrestored',
      renderer.handleContextRestored, false);
  }
  renderer.state = {
    activeState: new Uint8Array(16),
    defaultState: new Uint8Array(16),
    stackIndex: 0,
    stack: [],
    blendMode: 0,
    blend: true,
    depthTest: false,
    frontFace: false,
    cullFace: false,
    push: function() {
      this.stack[this.stackIndex++] = new Uint8Array(this.activeState);
    },
    pop: function() {
      if (!this.stackIndex) return;
      this.setState(this.stack[--this.stackIndex]);
    },
    setState: function(state) {
      if (!state) return;
      this.setBlend(state[0]);
      this.setDepthTest(state[1]);
      this.setFrontFace(state[2]);
      this.setCullFace(state[3]);
      this.setBlendMode(state[4]);
    },
    set: function(state) { this.setState(state); },
    setBlend: function(value) {
      this.blend = !!value;
      this.activeState[0] = this.blend ? 1 : 0;
    },
    setBlendMode: function(mode) {
      this.blendMode = Number(mode) || 0;
      this.activeState[4] = this.blendMode;
    },
    setDepthTest: function(value) {
      this.depthTest = !!value;
      this.activeState[1] = this.depthTest ? 1 : 0;
    },
    setFrontFace: function(value) {
      this.frontFace = !!value;
      this.activeState[2] = this.frontFace ? 1 : 0;
    },
    setCullFace: function(value) {
      this.cullFace = !!value;
      this.activeState[3] = this.cullFace ? 1 : 0;
    },
    resetAttributes: function() {},
    resetToDefault: function() {
      this.activeState.fill(0);
      this.stackIndex = 0;
      this.blendMode = 0;
      this.setBlend(true);
      this.setDepthTest(false);
      this.setFrontFace(false);
      this.setCullFace(false);
      this.setBlendMode(0);
    },
    destroy: function() {
      this.stack.length = 0;
      this.activeState = null;
      this.defaultState = null;
    }
  };
  renderer.state.defaultState[0] = 1;
  renderer.state.resetToDefault();
  for (var textureIndex = 0; textureIndex < textureUnitCount; textureIndex++) {
    renderer.boundTextures[textureIndex] = null;
    renderer.emptyTextures[textureIndex] = PIXI.Texture.EMPTY &&
      PIXI.Texture.EMPTY.baseTexture || null;
  }
  renderer.textureManager = {
    renderer: renderer,
    gl: renderer.gl,
    _managedTextures: [],
    _managedTextureSet: new Set(),

    bindTexture: function() {},
    getTexture: function() {},
    trackTexture: function(base) {
      if (!base || !this.renderer) return;
      if (!this._managedTextureSet.has(base)) {
        this._managedTextureSet.add(base);
        this._managedTextures.push(base);
      }
      if (typeof base.on === 'function') {
        base.__pmjsTextureDisposeListeners =
          base.__pmjsTextureDisposeListeners || {};
        var contextUid = this.renderer.CONTEXT_UID;
        if (!base.__pmjsTextureDisposeListeners[contextUid]) {
          var manager = this;
          var dispose = function() {
            var listeners = base.__pmjsTextureDisposeListeners;
            if (manager.renderer && listeners && listeners[contextUid] === dispose) {
              manager.destroyTexture(base);
            }
          };
          base.__pmjsTextureDisposeListeners[contextUid] = dispose;
          base.on('dispose', dispose);
        }
      }
    },
    updateTexture: function(texture, location) {
      if (!this.renderer) return;
      var base = texture && (texture.baseTexture || texture);
      this.trackTexture(base);
      return this.renderer.bindTexture(base, location, true);
    },
    destroyTexture: function(texture) {
      if (!this.renderer) return;
      this.renderer.unbindTexture(texture);
      var base = texture && (texture.baseTexture || texture);
      if (base && base._glTextures) {
        var glTexture = base._glTextures[this.renderer.CONTEXT_UID];
        if (glTexture && typeof glTexture.destroy === 'function') glTexture.destroy();
        delete base._glTextures[this.renderer.CONTEXT_UID];
      }
      var listeners = base && base.__pmjsTextureDisposeListeners;
      var listener = listeners && listeners[this.renderer.CONTEXT_UID];
      if (listener && typeof base.off === 'function') base.off('dispose', listener);
      if (listeners) delete listeners[this.renderer.CONTEXT_UID];
      var managedIndex = this._managedTextures.indexOf(base);
      if (managedIndex >= 0) this._managedTextures.splice(managedIndex, 1);
      this._managedTextureSet.delete(base);
    },
    removeAll: function() {
      if (!this.renderer) return;
      var textures = this._managedTextures.slice();
      for (var index = 0; index < textures.length; index++) {
        this.destroyTexture(textures[index]);
      }
      this._managedTextureSet.clear();
      this.renderer.boundTextures.fill(null);
    },
    destroy: function() {
      this.removeAll();
      this.renderer = null;
    }
  };
  renderer.textureManager.managedTextures = renderer.textureManager._managedTextures;
  renderer.textureGC = new NativeTextureGarbageCollector(renderer);
  renderer._activeRenderTarget = renderer.rootRenderTarget;
  renderer.stencilManager = {
    renderer: renderer,
    gl: renderer.gl,
    stencilMaskStack: [],
    pushStencil: function(mask) { this.stencilMaskStack.push(mask); },
    popStencil: function() { return this.stencilMaskStack.pop(); },
    setMaskStack: function(stack) { this.stencilMaskStack = stack || []; },
    _useCurrent: function() { return this.stencilMaskStack.length; },
    _getBitwiseMask: function() {
      return (1 << this.stencilMaskStack.length) - 1;
    },
    onContextChange: function() { this.gl = this.renderer.gl; },
    destroy: function() {
      this.stencilMaskStack.length = 0;
      this.renderer = null;
      this.gl = null;
    }
  };
  renderer.maskManager = new NativeMaskManager(renderer);
  renderer.filterManager = new NativeFilterManager(renderer);
  renderer.renderTexture = new NativeRenderTextureManager(renderer);
  Object.defineProperty(renderer, 'backgroundColor', {
    configurable: true,
    get: function() { return this._backgroundColor; },
    set: function(value) {
      value = Number(value) >>> 0;
      this._backgroundColor = value & 0xffffff;
      this._backgroundColorString = '#' +
        ('000000' + this._backgroundColor.toString(16)).slice(-6);
      this._backgroundColorRgb[0] = (this._backgroundColor >> 16 & 255) / 255;
      this._backgroundColorRgb[1] = (this._backgroundColor >> 8 & 255) / 255;
      this._backgroundColorRgb[2] = (this._backgroundColor & 255) / 255;
      this._backgroundColorRgba[0] = this._backgroundColorRgb[0];
      this._backgroundColorRgba[1] = this._backgroundColorRgb[1];
      this._backgroundColorRgba[2] = this._backgroundColorRgb[2];
      this._backgroundColorRgba[3] = this.transparent ? 0 : 1;
    }
  });
  renderer.backgroundColor = renderer._backgroundColor;
  renderer.extract.renderer = renderer;
  renderer.plugins = installNativeRendererPlugins(renderer);
  renderer.resize(width, height);
  configureNativePixiFragmentPrecision();
  nativePixiRenderers.add(renderer);
  return renderer;
}

var OriginalPixiWebGLRenderer = PIXI.WebGLRenderer;
var NativePixiWebGLRenderer = function(width, height, options) {
  var renderer = createNativePixiRenderer(width, height, options);
  if (Object.setPrototypeOf) Object.setPrototypeOf(renderer,
    NativePixiWebGLRenderer.prototype);
  return renderer;
};
NativePixiWebGLRenderer.prototype = OriginalPixiWebGLRenderer.prototype;
NativePixiWebGLRenderer.prototype.constructor = NativePixiWebGLRenderer;
Object.keys(OriginalPixiWebGLRenderer).forEach(function(key) {
  NativePixiWebGLRenderer[key] = OriginalPixiWebGLRenderer[key];
});
PIXI.WebGLRenderer = NativePixiWebGLRenderer;
PIXI.autoDetectRenderer = function(width, height, options) {
  return new NativePixiWebGLRenderer(width, height, options);
};
// END js/pmjs-pixi4/renderer-facade.js

// BEGIN js/pmjs-mv/renderer.js
function createNativeMvRenderer() {
    this._renderer = createNativePixiRenderer(this._width, this._height, {
      view: this._canvas,
      resolution: 1,
      autoResize: false
    });
}

function renderNativeMvStage(stage) {
    if (stage) {
      this._renderer.render(stage);
      if (this._renderer.gl && this._renderer.gl.flush) this._renderer.gl.flush();
    }
    this._skipCount = 0;
    this._rendered = true;
    this.frameCount++;
}

Graphics._createRenderer = createNativeMvRenderer;

PMJS.methods.wrap({
  key: 'Graphics._createRenderer',
  getTarget: function() { return Graphics; },
  method: '_createRenderer',
  id: 'pmjs.mv.native-renderer-postcondition',
  wrap: function(guestCreateRenderer) {
    return function() {
      var result = guestCreateRenderer.apply(this, arguments);
      if (!PMJS.pixi4.isNativeRenderer(this._renderer)) {
        throw new Error('Graphics._createRenderer must create a PMJS native renderer');
      }
      if (this._canvas) this._canvas._pmjsNativePresentation = true;
      return result;
    };
  }
});

PMJS.methods.own({
  key: 'Graphics.render',
  getTarget: function() {
    return (typeof Graphics !== 'undefined') ? Graphics : null;
  },
  method: 'render',
  id: 'pmjs.mv.native-render',
  replace: function() {
    return renderNativeMvStage;
  }
});
var originalIsOptionValid = Utils.isOptionValid;
Utils.isOptionValid = function(name) {
  return (!globalThis.AudioContext && name === 'noaudio') ||
    originalIsOptionValid.call(this, name);
};

if (typeof PMJS !== 'undefined' && PMJS.optimizations &&
    typeof PMJS.optimizations.register === 'function') {
  PMJS.optimizations.register({
    id: 'sprite.native-tint',
    owner: 'pmjs-mv',
    fallback: 'Stock Canvas 2D Sprite._executeTint pixel passes'
  });
  if (PMJS.phases && typeof PMJS.phases.on === 'function') {
    PMJS.phases.on('afterGuestPlugins', 'pmjs.mv.native-sprite-tint-proof', function() {
      var changed = PMJS.methods.dump().some(function(record) {
        return (record.key === 'Sprite._refresh' ||
          record.key === 'Sprite._executeTint' ||
          record.key === 'Sprite._needsTint') && record.mutations.length > 0;
      });
      if (changed) PMJS.optimizations.refuse('sprite.native-tint',
        'guest changed Sprite tint methods');
    });
  }
}

PMJS.methods.wrap({
  key: 'Sprite._executeTint',
  getTarget: function() {
    return (typeof Sprite !== 'undefined' && Sprite.prototype) || null;
  },
  method: '_executeTint',
  id: 'pmjs.mv.native-sprite-tint-execution-proof',
  wrap: function(stockExecuteTint) { return stockExecuteTint; }
});

PMJS.methods.wrap({
  key: 'Sprite._needsTint',
  getTarget: function() {
    return (typeof Sprite !== 'undefined' && Sprite.prototype) || null;
  },
  method: '_needsTint',
  id: 'pmjs.mv.native-sprite-tint-needs-proof',
  wrap: function(stockNeedsTint) { return stockNeedsTint; }
});

PMJS.methods.wrap({
  key: 'Sprite._refresh',
  getTarget: function() {
    return (typeof Sprite !== 'undefined' && Sprite.prototype) ? Sprite.prototype : null;
  },
  method: '_refresh',
  id: 'pmjs.mv.native-sprite-tint',
  wrap: function(stockRefresh) {
    var neutralTone = [0, 0, 0, 0];
    var neutralBlend = [0, 0, 0, 0];
    var nativeRefresh = function() {
      if (this instanceof Sprite &&
          this._refresh === Sprite.prototype._refresh &&
          this._executeTint === Sprite.prototype._executeTint &&
          this._needsTint === Sprite.prototype._needsTint &&
          this._pmjsNativeSpriteTint !== false &&
          PMJS.optimizations.isEnabled('sprite.native-tint')) {
        var tone = this._colorTone;
        var blend = this._blendColor;
        var hasTone = tone && (tone[0] || tone[1] || tone[2] || tone[3]);
        var hasBlend = blend && blend[3] > 0;
        if ((hasTone || hasBlend) &&
            (!hasTone || Object.getPrototypeOf(this) === Sprite.prototype)) {
          this._colorTone = neutralTone;
          this._blendColor = neutralBlend;
          try {
            return stockRefresh.apply(this, arguments);
          } finally {
            this._colorTone = tone;
            this._blendColor = blend;
          }
        }
        if (hasTone) PMJS.optimizations.reportFallback('sprite.native-tint',
          'sprite subclass requires Canvas tone processing');
      } else if (this._pmjsNativeSpriteTint !== false &&
          PMJS.optimizations.isEnabled('sprite.native-tint')) {
        PMJS.optimizations.reportFallback('sprite.native-tint',
          'sprite instance or tint methods differ from the installed contract');
      }
      return stockRefresh.apply(this, arguments);
    };
    var presentation = PMJS.mv && PMJS.mv.characterPresentation;
    if (presentation) {
      presentation.registerRefreshEquivalent(nativeRefresh, stockRefresh, function() { return true; });
    }
    return nativeRefresh;
  }
});
// END js/pmjs-mv/renderer.js

// BEGIN js/pmjs-mv/picture-layer-cache.js
PMJS.mv = PMJS.mv || {};
PMJS.mv.pictureLayerCache = (function() {
  var current = null;
  var capturing = false;
  var counters = { captures: 0, hits: 0, invalidations: 0, fallbacks: 0, failures: 0 };
  function release(state) {
    if (state && state.owned) {
      var transform = Object.getOwnPropertyDescriptor(state.node, 'updateTransform');
      var render = Object.getOwnPropertyDescriptor(state.node, 'renderWebGL');
      var bounds = state.boundsMethods.map(function(method) {
        return Object.getOwnPropertyDescriptor(state.node, method.name);
      });
      state.node.cacheAsBitmap = false;
      if (transform && transform.value !== state.transform) {
        Object.defineProperty(state.node, 'updateTransform', transform);
      } else if (!state.transformOwn || !transform) delete state.node.updateTransform;
      if (render && render.value !== state.node._renderCachedWebGL) {
        Object.defineProperty(state.node, 'renderWebGL', render);
      } else if (!state.renderOwn || !render) delete state.node.renderWebGL;
      state.boundsMethods.forEach(function(method, index) {
        var descriptor = bounds[index];
        if (descriptor && descriptor.value !== method.original) {
          Object.defineProperty(state.node, method.name, descriptor);
        } else if (!method.own || !descriptor) delete state.node[method.name];
      });
      state.owned = false;
      counters.invalidations++;
    }
  }
  function equal(left, right) {
    return left && right && left.length === right.length &&
      left.every(function(value, index) { return value === right[index]; });
  }
  function equalPrefix(left, right, count) {
    var length = left && left.ends[count - 1];
    if (length === undefined || !right || length !== right.ends[count - 1]) return false;
    for (var index = 0; index < length; index++) if (left[index] !== right[index]) return false;
    return true;
  }
  function rectangle(values, rect) {
    values.push(rect && rect.x, rect && rect.y, rect && rect.width, rect && rect.height);
  }
  function ordinaryWorldState(node) {
    var local = node.transform.localTransform, world = node.worldTransform;
    var parent = node.parent && node.parent.worldTransform;
    if (!world || !local) return false;
    if (node.worldAlpha !== node.alpha * (node.parent ? node.parent.worldAlpha : 1)) return false;
    if (!parent) return world.a === local.a && world.b === local.b &&
      world.c === local.c && world.d === local.d && world.tx === local.tx && world.ty === local.ty;
    return world.a === local.a * parent.a + local.b * parent.c &&
      world.b === local.a * parent.b + local.b * parent.d &&
      world.c === local.c * parent.a + local.d * parent.c &&
      world.d === local.c * parent.b + local.d * parent.d &&
      world.tx === local.tx * parent.a + local.ty * parent.c + parent.tx &&
      world.ty === local.tx * parent.b + local.ty * parent.d + parent.ty;
  }
  function signature(node, renderer, state) {
    if (node.constructor !== Sprite || node.bitmap || node.alpha !== 1 ||
        node.worldAlpha !== 1 || !ordinaryWorldState(node) ||
        node.texture && node.texture.baseTexture && node.texture.baseTexture.source ||
        node.mask || node._filters || node.shader || node.blendMode ||
        node._cacheAsBitmap && !state.owned) return null;
    for (var ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
      if (ancestor.alpha !== 1) return null;
    }
    var layerProducer = pmjsPixiRenderPreflight.producer(node);
    if (state.owned && node.renderWebGL !== node._renderCachedWebGL ||
        (state.owned ? node._cacheData.originalRenderWebGL : node.renderWebGL) !==
        layerProducer.renderWebGL || Sprite.prototype.renderWebGL !== layerProducer.renderWebGL ||
        node._renderWebGL !== layerProducer._renderWebGL) return null;
    var values = [renderer.resolution, renderer.roundPixels, node._openness];
    values.ends = []; values.areas = []; values.images = [];
    var area = 0, images = 0;
    for (var index = 0; index < node.children.length; index++) {
      var child = node.children[index];
      values.push(child, child.visible, child.renderable, child.alpha);
      if (!child.visible || !child.renderable || child.alpha <= 0) {
        values.ends.push(values.length); values.areas.push(area); values.images.push(images);
        continue;
      }
      if (!ordinaryWorldState(child) || child.children.length || child.mask || child._filters || child.shader ||
          child.blendMode || child._cacheAsBitmap ||
          child.pluginName !== 'sprite' && child.pluginName !== 'picture') break;
      var producer = pmjsPixiRenderPreflight.producer(child);
      if (producer.filterAccess !== 'backing' ||
          pmjsPixiRenderPreflight.unsupportedMethod(child, producer)) break;
      var tone = child._colorTone, blend = child._blendColor;
      if (tone && tone.some(function(value) { return value !== 0; }) ||
          blend && blend[3]) break;
      var texture = child.texture, base = texture && texture.baseTexture;
      var frame = texture && texture._frame, source = base && base.source;
      if (!source && frame && !frame.width && !frame.height) {
        values.ends.push(values.length); values.areas.push(area); values.images.push(images);
        continue;
      }
      // Canvas and video contents need a different invalidation contract.
      if (!(source instanceof NativeImage) || !source._nativeImage || source._nativeCanvas ||
          typeof source.getContext === 'function' || !frame ||
          frame.width <= 0 || frame.height <= 0 || texture.rotate) break;
      var image = nativeTextureSource(source);
      if (!image) break;
      if (child.bitmap) child.bitmap.touch();
      renderer.bindTexture(base);
      var transform = child.transform.localTransform;
      values.push(child, child.alpha, child.tint, child._openness, texture, texture._updateID,
        base, base._updateID, base.scaleMode, base.resolution, source, image.handle,
        transform.a, transform.b, transform.c, transform.d, transform.tx, transform.ty,
        child.anchor.x, child.anchor.y);
      rectangle(values, frame); rectangle(values, texture.orig); rectangle(values, texture.trim);
      area += frame.width * frame.height; images++;
      values.ends.push(values.length); values.areas.push(area); values.images.push(images);
    }
    return values;
  }
  function prepare(stage, renderer) {
    if (capturing || !renderer || !renderer.renderingToScreen) return;
    var node = stage && stage._spriteset && stage._spriteset._pictureContainer;
    if (current && current.node !== node) { release(current); current = null; }
    if (!node || !node.visible || !node.renderable || renderer.resolution !== 1) return;
    var state = current || (current = { node: node, owned: false, signature: null, stable: [] });
    if (state.owned && !node._cacheAsBitmap) state.owned = false;
    var next = signature(node, renderer, state);
    var previous = state.signature;
    state.signature = next;
    if (state.owned && equalPrefix(state.captured, next, state.count)) {
      counters.hits++; return;
    }
    release(state);
    if (!next) { state.stable = []; state.failed = false; counters.fallbacks++; return; }
    if (!equal(previous, next)) state.failed = false;
    state.stable = next.ends.map(function(_, index) {
      return equalPrefix(previous, next, index + 1) ? (state.stable[index] || 0) + 1 : 0;
    });
    if (state.failed) return;
    var count = 0;
    for (var index = 0; index < state.stable.length; index++) {
      if (state.stable[index] >= 8 && next.images[index] >= 2 &&
          next.areas[index] >= renderer.screen.width * renderer.screen.height) count = index + 1;
    }
    if (!count) return;
    var children = node.children;
    node.children = children.slice(0, count);
    var bounds;
    try { bounds = node.getLocalBounds(); }
    finally { node.children = children; }
    if (bounds.width <= 0 || bounds.height <= 0 || bounds.width > 2048 ||
        bounds.height > 2048 || bounds.width * bounds.height * 4 > 8 * 1024 * 1024) return;
    state.transformOwn = Object.prototype.hasOwnProperty.call(node, 'updateTransform');
    state.renderOwn = Object.prototype.hasOwnProperty.call(node, 'renderWebGL');
    state.transform = node.updateTransform;
    state.boundsMethods = ['_calculateBounds', 'getLocalBounds'].map(function(name) {
      return { name: name, original: node[name], own: Object.prototype.hasOwnProperty.call(node, name) };
    });
    state.count = count; state.captured = next;
    node.cacheAsBitmap = true;
    state.owned = true;
    capturing = true;
    node.__pmjsBuildingBitmapCache = true;
    try {
      node.children = children.slice(0, count);
      node._initCachedDisplayObject(renderer);
      // Keep guest transform callbacks running even while the pixels are reused.
      node.updateTransform = node._cacheData.originalUpdateTransform;
      if (!state.transformOwn) delete node.updateTransform;
      state.boundsMethods.forEach(function(method) {
        node[method.name] = method.original;
        if (!method.own) delete node[method.name];
      });
      counters.captures++;
    } catch (error) {
      var id = node._cacheData && node._cacheData.textureCacheId;
      var texture = id && PIXI.utils.TextureCache[id];
      var partial = !node._cacheData.sprite;
      release(state);
      if (partial && texture) texture.destroy(true);
      state.failed = true; counters.failures++;
    } finally {
      node.children = children;
      // Snapshot bounds preparation temporarily normalizes descendant world state.
      if (node.parent) node.updateTransform();
      capturing = false;
      node.__pmjsBuildingBitmapCache = false;
    }
  }
  function validate(node, renderer) {
    // Earlier render producers can change a later layer after transform preparation.
    if (!capturing && current && current.node === node && current.owned &&
        !equalPrefix(current.captured, signature(node, renderer, current), current.count)) {
      release(current); current.signature = null; current.stable = [];
    }
  }
  return { prepare: prepare, validate: validate, release: function() { release(current); current = null; },
    tail: function(node) {
      return current && current.node === node && current.owned ? node.children.slice(current.count) : [];
    },
    diagnostics: function() { return Object.assign({ active: !!(current && current.owned),
      cachedChildren: current && current.owned ? current.count : 0 }, counters); } };
})();
// END js/pmjs-mv/picture-layer-cache.js

// BEGIN js/pmjs-mv/window-frame.js
'use strict';

(function() {
  var id = 'mv.native-window-frame';
  PMJS.optimizations.register({ id: id, owner: 'pmjs-mv', fallback: 'ordinary window frame drawing' });
  PMJS.phases.on('afterGuestPlugins', id, function() {
    if (!PMJS.optimizations.isEnabled(id) || typeof Window !== 'function' || typeof Bitmap !== 'function') return;
    var original = Window.prototype._refreshFrame, blt = Bitmap.prototype.blt, dirty = Bitmap.prototype._setDirty;
    var stockBlt = [
      'd62410a33f685b34df420269c3bc88f7f3efba7a91a7252f1d3e684a29d5c50e',
      '8d2e56955db55fa697ade2ae38cb2b5fe089ce4ea6635c1e4448686951a6608a'
    ];
    var rounded = PMJS.methods.matchesSource(blt, [
      '8b54c7f93abf4c9d7667a00106c17de1b28e0f0f0ca8cd1df1f136b09fe1f348',
      '5061cfba9dbffb49af9e77a9d5406eb45a245ac9dec53dc9a2abe020aa7d25ab'
    ]);
    var predecessor = rounded && globalThis.Yanfly && Yanfly.Core && Yanfly.Core.Bitmap_blt;
    var baseBlt = rounded ? predecessor : blt;
    var engineBlt = typeof _Bitmap_blt === 'function' ? _Bitmap_blt : null;
    var nativeBlt = PMJS.methods.matchesSource(baseBlt,
      '68ab7f2fcb76a7f80eb348b7e5694dcc25e986fab28e373a05710b1c27a74f58') &&
      PMJS.methods.matchesSource(engineBlt, stockBlt);
    if (!PMJS.methods.matchesSource(original, [
      '304170bef387f46d3bdf26c7955162f6ef3270d5fed52ad5b0011d02ca1f9026',
      'ea0c5dc44f5d7e266f6e0cadd572d60ac51c5c30154442869077135be0c54cea'
    ]) || !(PMJS.methods.matchesSource(blt, stockBlt) ||
      rounded && PMJS.methods.matchesSource(predecessor, stockBlt) || nativeBlt) ||
      !PMJS.methods.matchesSource(dirty, [
        '4e5d20a25fdb0a359460013d9ad7850ff223be1b59bb14ebc04f710902b82344',
        '8b7c9fbd9c8714cb60e9da230c73c0452c15e63fde3e2832b8c35a72ce01fae6'
      ])) {
      PMJS.optimizations.refuse(id, 'unrecognized window frame drawing'); return;
    }
    var counters = { batches: 0, rectangles: 0, fallbacks: 0 };
    PMJS.mv = PMJS.mv || {};
    PMJS.mv.windowFrame = { diagnostics: function() { return Object.assign({}, counters); } };
    Window.prototype._refreshFrame = function() {
      var w = this._width, h = this._height, skin = this._windowskin;
      if (!Number.isFinite(w) || !Number.isFinite(h) || w < 48 || h < 48 ||
          !skin || skin.width < 192 || skin.height < 96 || Bitmap.prototype.blt !== blt || nativeBlt && _Bitmap_blt !== engineBlt ||
          rounded && (!globalThis.Yanfly || !Yanfly.Core || Yanfly.Core.Bitmap_blt !== predecessor)) {
        counters.fallbacks++; return original.apply(this, arguments);
      }
      var bitmap = new Bitmap(w, h);
      this._windowFrameSprite.bitmap = bitmap;
      this._windowFrameSprite.setFrame(0, 0, w, h);
      var rectangles = [
        120,0,48,24,24,0,w-48,24,
        120,72,48,24,24,h-24,w-48,24,
        96,24,24,48,0,24,24,h-48,
        168,24,24,48,w-24,24,24,h-48,
        96,0,24,24,0,0,24,24,
        168,0,24,24,w-24,0,24,24,
        96,72,24,24,0,h-24,24,24,
        168,72,24,24,w-24,h-24,24,24
      ];
      if (rounded) rectangles = rectangles.map(Math.floor);
      bitmap._context.globalCompositeOperation = 'source-over';
      if (bitmap.blt === blt && bitmap._setDirty === dirty && PMJS.web.canvas.drawImageBatch(bitmap._context, skin._canvas, rectangles)) {
        bitmap._setDirty(); counters.batches++; counters.rectangles += 8; return;
      }
      counters.fallbacks++;
      for (var i = 0; i < rectangles.length; i += 8)
        bitmap.blt.apply(bitmap, [skin].concat(rectangles.slice(i, i + 8)));
    };
  });
})();
// END js/pmjs-mv/window-frame.js

// BEGIN js/pmjs-rpgmaker/native-audio.js
'use strict';

(function() {
['setAudioContextSuspended', 'bindAudioContext', 'audioContextTime'].forEach(function(name) {
  if (!NativeHost.media || typeof NativeHost.media[name] !== 'function') {
    throw new Error('incompatible native audio add-on: missing media.' + name +
      '; install the matching native add-on');
  }
});

function pmjsResolveAudioPath(url) {
  var decoded = decodeResourceUrlPath(String(url || ''));
  var clean = decoded.replace(/^file:\/\/\/game\//, '').replace(/^file:\/\//, '');
  var path = typeof gamePath === 'function'
    ? gamePath(clean)
    : clean.replace(/^\.\//, '').replace(/^\/+/, '');
  return path === '.' ? '' : path;
}

function pmjsIsAudioObjectUrl(url) {
  return typeof globalThis.pmjsIsObjectURL === 'function' &&
    globalThis.pmjsIsObjectURL(url);
}

var trackedAudioBuffers = [];
var nativeAudioFinalizer = typeof FinalizationRegistry === 'function'
  ? new FinalizationRegistry(function(handle) {
      try { NativeHost.media.releaseAudio(handle); } catch (_) {}
    }) : null;

if (globalThis.PMJS && PMJS.optimizations) {
  PMJS.optimizations.register({ id: 'audio.prepared-effects', owner: 'pmjs-rpgmaker',
    fallback: 'independent streaming decoder per audio voice' });
}

function NativeAudioVoice(intent, settings) {
  settings = settings || {};
  this.intent = intent || 'unknown';
  this.handle = 0;
  this.duration = 0;
  this.volume = 1;
  this.pitch = 1;
  this.pan = 0;
  this.equalPowerPan = settings.equalPowerPan === true;
  this.absoluteGain = settings.absoluteGain === undefined ? null : settings.absoluteGain;
  this.gainAutomation = settings.gainAutomation || null;
  this.loop = false;
  this.offset = 0;
  this.autoPlay = false;
  this.pendingFadeIn = null;
  this.wasPlaying = false;
  this.loading = false;
  this.error = false;
  this.loadGeneration = 0;
  this.onInstalled = null;
  this.onLoadError = null;
  this._loadRetryToken = null;
}

NativeAudioVoice.prototype.install = function(loaded, generation) {
  if (generation !== this.loadGeneration) {
    NativeHost.media.releaseAudio(loaded.handle);
    return false;
  }
  if (this.handle) {
    if (nativeAudioFinalizer) nativeAudioFinalizer.unregister(this);
    NativeHost.media.releaseAudio(this.handle);
  }
  this.handle = loaded.handle;
  NativeHost.media.bindAudioContext(this.handle);
  if (this.gainAutomation && this.gainAutomation.handle) {
    NativeHost.media.bindAudioGain(this.handle, this.gainAutomation.handle);
  }
  this.duration = loaded.duration;
  this.loading = false;
  this.error = false;
  if (nativeAudioFinalizer) nativeAudioFinalizer.register(this, this.handle, this);
  if (this.autoPlay) {
    this.applyParameters();
    this.wasPlaying = NativeHost.media.playAudio(this.handle, this.loop, this.offset);
    if (this.absoluteGain !== null) this.setAbsoluteGain(this.absoluteGain);
    if (this.pendingFadeIn !== null) {
      NativeHost.media.fadeAudio(this.handle, 0, this.absoluteGain === null ? 1 : this.volume,
        this.pendingFadeIn, false, this.absoluteGain !== null);
    }
  }
  this.pendingFadeIn = null;
  if (typeof this.onInstalled === 'function') this.onInstalled();
  return true;
};

NativeAudioVoice.prototype.failLoad = function(source, error, generation) {
  if (generation !== undefined && generation !== this.loadGeneration) return;
  this.loading = false;
  this.error = true;
  console.error('[pmjs-media] audio load failed source=' + source +
    ' error=' + (error && error.message || error));
  if (typeof this.onLoadError === 'function') this.onLoadError(error);
};

NativeAudioVoice.prototype.configureLoadRetry = function(retry) {
  var voice = this;
  var token = {};
  this._loadRetryToken = token;
  this.onLoadError = function() {
    if (voice._loadRetryToken !== token) return;
    voice.error = false;
    voice.loading = true;
    retry();
  };
  return function() {
    if (voice._loadRetryToken !== token) return;
    voice.loading = false;
    voice.error = true;
  };
};

NativeAudioVoice.prototype.cancelLoadRetry = function() {
  this._loadRetryToken = null;
  this.onLoadError = null;
};

NativeAudioVoice.prototype.loadOptions = function(identity) {
  var options = { intent: this.intent };
  if (globalThis.PMJS && PMJS.optimizations &&
      !PMJS.optimizations.isEnabled('audio.prepared-effects')) options.intent = 'unknown';
  if (identity) {
    if (identity.resourcePath) options.resourcePath = identity.resourcePath;
    if (identity.resourceIdentity) options.resourceIdentity = identity.resourceIdentity;
  }
  return options;
};

NativeAudioVoice.prototype.loadSource = function(url, encryptedSource) {
  var path = pmjsResolveAudioPath(url);
  if (!NativeHost.media) return false;
  if (pmjsIsAudioObjectUrl(url)) {
    this.loadObjectUrl(url);
  } else if (path) {
    var encrypted = typeof encryptedSource === 'function' ? encryptedSource(path) : null;
    if (encrypted) {
      var loaded = null;
      if (typeof NativeHost.media.loadAudioView === 'function') {
        try { loaded = NativeHost.media.loadAudioView(path, this.loadOptions()); }
        catch (_) { /* An unavailable view retains the engine's encrypted loader. */ }
      }
      if (loaded) this.install(loaded, ++this.loadGeneration);
      else this.fetchEncrypted(encrypted.path, encrypted.decrypt);
    }
    else this.loadPath(path);
  } else {
    return false;
  }
  return true;
};

NativeAudioVoice.prototype.reloadSource = function(url, encryptedSource) {
  this.error = false;
  this.loading = !!NativeHost.media;
  if (!this.loadSource(url, encryptedSource)) this.loading = false;
};

NativeAudioVoice.prototype.loadPath = function(path) {
  var generation = ++this.loadGeneration;
  try { this.install(NativeHost.media.loadAudio(path, this.loadOptions()), generation); }
  catch (error) { this.failLoad(path, error, generation); }
};

NativeAudioVoice.prototype.loadBytes = function(buffer, generation, identity) {
  if (generation === undefined) generation = ++this.loadGeneration;
  if (generation !== this.loadGeneration) return;
  try { this.install(NativeHost.media.loadAudioBytes(buffer, this.loadOptions(identity)), generation); }
  catch (error) { this.failLoad('audio bytes', error, generation); }
};

NativeAudioVoice.prototype.loadObjectUrl = function(url) {
  var generation = ++this.loadGeneration;
  this.loading = true;
  var blob = typeof globalThis.pmjsResolveObjectURL === 'function'
    ? globalThis.pmjsResolveObjectURL(url) : null;
  if (!blob) {
    this.failLoad(url, new Error('object URL is unavailable'), generation);
    return;
  }
  blob.arrayBuffer().then(function(buffer) {
    if (generation !== this.loadGeneration) return;
    this.loadBytes(buffer, generation, { resourceIdentity: url });
  }.bind(this)).catch(function(error) {
    this.failLoad(url, error, generation);
  }.bind(this));
};

NativeAudioVoice.prototype.fetchEncrypted = function(encryptedPath, decryptFn) {
  var generation = ++this.loadGeneration;
  this.loading = true;
  var request = new XMLHttpRequest();
  request.open('GET', encryptedPath);
  request.responseType = 'arraybuffer';
  request.onload = function() {
    try {
      if (request.status >= 400) throw new Error('HTTP status ' + request.status);
      var bytes = decryptFn(request.response);
      if (generation !== this.loadGeneration) return;
      this.loadBytes(bytes, generation, { resourcePath: encryptedPath });
    } catch (error) {
      this.failLoad(encryptedPath, error, generation);
    }
  }.bind(this);
  request.onerror = function() {
    this.failLoad(encryptedPath, new Error('request failed'), generation);
  }.bind(this);
  request.send();
};

NativeAudioVoice.prototype.applyParameters = function() {
  if (this.handle && NativeHost.media) {
    NativeHost.media.setAudioParameters(
      this.handle, this.absoluteGain === null ? this.volume : 1, this.pitch,
      this.equalPowerPan || this.stereoBalance ? 0 : this.pan);
    if (this.stereoBalance) NativeHost.media.setAudioStereoBalance(this.handle, this.pan);
    else if (this.equalPowerPan) NativeHost.media.setAudioEqualPowerPan(this.handle, this.pan);
  }
};

function submitAbsoluteEnvelope(voice, from, to, duration) {
  if (voice.handle && NativeHost.media) {
    NativeHost.media.fadeAudio(voice.handle, from, to, duration, false, true);
  }
}

NativeAudioVoice.prototype.rampAbsoluteGain = function(from, to, duration) {
  var time = Math.max(0, Number(duration) || 0);
  from = Math.max(0, Number(from) || 0);
  to = Math.max(0, Number(to) || 0);
  // Explicit gain ramps use voice volume as a scale for their normalized envelope.
  var scale = Math.max(1, from, to);
  this.volume = scale;
  this.applyParameters();
  submitAbsoluteEnvelope(this, from / scale, to / scale, time);
};

NativeAudioVoice.prototype.setAbsoluteGain = function(value, duration) {
  var target = Math.max(0, Number(value) || 0);
  var time = Math.max(0, Number(duration) || 0);
  this.absoluteGain = target;
  this.applyParameters();
  submitAbsoluteEnvelope(this, time > 0 ? -1 : target, target, time);
};

NativeAudioVoice.prototype.play = function(loop, offset) {
  this.loop = !!loop;
  this.autoPlay = true;
  this.offset = Math.max(0, Number(offset) || 0);
  this.applyParameters();
  this.wasPlaying = !!this.handle && !!NativeHost.media &&
    NativeHost.media.playAudio(this.handle, this.loop, this.offset);
  if (this.absoluteGain !== null && this.handle) this.setAbsoluteGain(this.absoluteGain);
  return this.wasPlaying;
};

NativeAudioVoice.prototype.stop = function() {
  if (this.handle && NativeHost.media) NativeHost.media.stopAudio(this.handle);
  this.wasPlaying = false;
  this.autoPlay = false;
  this.pendingFadeIn = null;
};

NativeAudioVoice.prototype.release = function() {
  this.loadGeneration++;
  this.loading = false;
  if (this.handle) {
    var handle = this.handle;
    this.handle = 0;
    if (nativeAudioFinalizer) {
      try { nativeAudioFinalizer.unregister(this); } catch (_) {}
    }
    if (NativeHost.media) {
      try { NativeHost.media.releaseAudio(handle); } catch (_) {}
    }
  }
};

NativeAudioVoice.prototype.cancelPending = function() {
  this.autoPlay = false;
  this.pendingFadeIn = null;
};

NativeAudioVoice.prototype.resetForReload = function() {
  this.release();
  this.error = false;
};

NativeAudioVoice.prototype.resetForClear = function(defaults) {
  if (this._loadRetryToken) this.cancelLoadRetry();
  this.resetForReload();
  this.volume = 1;
  this.pitch = 1;
  this.pan = 0;
  if (defaults.duration !== undefined) this.duration = defaults.duration;
  if (defaults.offset !== undefined) this.offset = defaults.offset;
  if (defaults.absoluteGain !== undefined) this.absoluteGain = defaults.absoluteGain;
};

NativeAudioVoice.prototype.position = function() {
  return (this.handle && NativeHost.media) ? NativeHost.media.audioPosition(this.handle) : 0;
};

NativeAudioVoice.prototype.nativePlaying = function() {
  return !!this.handle && !!NativeHost.media && NativeHost.media.audioIsPlaying(this.handle);
};

NativeAudioVoice.prototype.fadeIn = function(duration) {
  var time = Math.max(0, Number(duration) || 0);
  if (this.handle && NativeHost.media) {
    NativeHost.media.fadeAudio(this.handle, 0, this.absoluteGain === null ? 1 : this.volume, time, false, this.absoluteGain !== null);
  } else if (this.autoPlay) {
    this.pendingFadeIn = time;
  }
};

NativeAudioVoice.prototype.fadeTo = function(vol, duration, stop) {
  var target = Math.max(0, Math.min(1, Number(vol) || 0));
  var time = Math.max(0, Number(duration) || 0);
  if (this.handle && NativeHost.media) {
    NativeHost.media.fadeAudio(this.handle, -1, target, time, stop === true);
  }
};

NativeAudioVoice.prototype.pollNative = function() {
  if (this.loading) return 'loading';
  var playing = this.nativePlaying();
  if (this.wasPlaying && !playing) {
    this.wasPlaying = false;
    if (this.handle && typeof NativeHost.media.audioError === 'function') {
      var error = NativeHost.media.audioError(this.handle);
      if (error) console.warn('[pmjs-audio] playback failed: ' + error);
    }
    return 'stopped';
  }
  this.wasPlaying = playing;
  return playing ? 'playing' : 'idle';
};

NativeAudioVoice.clock = {
  state: 'running',
  get currentTime() {
    return NativeHost.media.audioContextTime();
  },
  resume: function() {
    if (this.state === 'suspended') {
      NativeHost.media.setAudioContextSuspended(false);
      this.state = 'running';
    }
    return Promise.resolve();
  },
  suspend: function() {
    if (this.state !== 'suspended') {
      NativeHost.media.setAudioContextSuspended(true);
      this.state = 'suspended';
    }
    return Promise.resolve();
  },
  destination: {}
};
NativeAudioVoice.now = function() {
  return NativeAudioVoice.clock.currentTime;
};

var nativeGainFinalizer = typeof FinalizationRegistry === 'function'
  ? new FinalizationRegistry(function(handle) {
      try { NativeHost.media.releaseAudioGain(handle); } catch (_) {}
    }) : null;

function NativeAudioGain(initial) {
  initial = Math.fround(Number(initial));
  this.handle = NativeHost.media ? NativeHost.media.createAudioGain(initial) : 0;
  this.silentValue = initial;
  if (this.handle && nativeGainFinalizer) nativeGainFinalizer.register(this, this.handle);
}
Object.defineProperty(NativeAudioGain.prototype, 'value', {
  get: function() {
    return Math.fround(this.handle ? NativeHost.media.audioGainValue(this.handle) : this.silentValue);
  },
  set: function(value) {
    value = Math.fround(Number(value));
    if (!Number.isFinite(value)) throw new TypeError('invalid gain value');
    if (this.handle) NativeHost.media.scheduleAudioGain(this.handle, false, value, NativeAudioVoice.now(), true);
    else this.silentValue = value;
  }
});
NativeAudioGain.prototype.schedule = function(linear, value, time) {
  value = Math.fround(Number(value));
  time = time === undefined ? NativeAudioVoice.now() : Number(time);
  if (!Number.isFinite(value) || !Number.isFinite(time) || time < 0) {
    throw new TypeError('invalid gain automation event');
  }
  if (this.handle) NativeHost.media.scheduleAudioGain(this.handle, linear, value, time);
  else this.silentValue = value;
};
NativeAudioGain.prototype.cancel = function(time) {
  time = Number(time);
  if (!Number.isFinite(time) || time < 0) throw new TypeError('invalid gain cancellation');
  if (this.handle) NativeHost.media.cancelAudioGain(this.handle, time);
};
NativeAudioVoice.masterVolume = 1;
NativeAudioVoice.setMasterVolume = function(value) {
  var vol = Math.max(0, Math.min(1, Number(value) || 0));
  NativeAudioVoice.masterVolume = vol;
  if (NativeHost.media && typeof NativeHost.media.setMasterVolume === 'function') {
    NativeHost.media.setMasterVolume(vol);
  }
};

globalThis.PMJS = globalThis.PMJS || {};
PMJS.rpgmaker = PMJS.rpgmaker || {};
PMJS.rpgmaker.audio = {
  intentForFolder: function(folder) {
    var kind = folder.replace(/\/$/, '');
    return kind === 'se' ? 'effect' : kind === 'bgm' ? 'music' :
      kind === 'bgs' ? 'ambient' : kind === 'me' ? 'jingle' : 'unknown';
  },
  createVoice: function(intent, settings) {
    return new NativeAudioVoice(intent, settings);
  },
  createGain: function(initial) { return new NativeAudioGain(initial); },
  track: function(buffer) {
    if (trackedAudioBuffers.indexOf(buffer) < 0) trackedAudioBuffers.push(buffer);
  },
  update: function() {
    for (var index = trackedAudioBuffers.length - 1; index >= 0; index--) {
      var buffer = trackedAudioBuffers[index];
      if (!buffer) continue;
      var generation = buffer._playGeneration;
      if (!buffer._poll() && buffer._playGeneration === generation) {
        trackedAudioBuffers.splice(index, 1);
      }
    }
    return trackedAudioBuffers.length;
  },
  now: function() {
    return NativeAudioVoice.now();
  },
  clock: NativeAudioVoice.clock,
  setMasterVolume: function(value) {
    NativeAudioVoice.setMasterVolume(value);
  },
  resolvePath: pmjsResolveAudioPath,
  isObjectUrl: pmjsIsAudioObjectUrl
};
Object.defineProperty(PMJS.rpgmaker.audio, 'masterVolume', {
  get: function() { return NativeAudioVoice.masterVolume; },
  configurable: true
});
})();
// END js/pmjs-rpgmaker/native-audio.js

// BEGIN js/pmjs-mv/audio.js
var pmjsAudio = PMJS.rpgmaker.audio;

function MvNativeWebAudio(url, intent) {
  this._url = String(url || '');
  this._gainAutomation = pmjsAudio.createGain(1);
  this._voice = pmjsAudio.createVoice(intent, {
    equalPowerPan: true, gainAutomation: this._gainAutomation
  });
  this._loadListeners = [];
  this._stopListeners = [];
  this._playGeneration = 0;
  this._volume = 1;
  this._pendingFadeIn = null;
  this._loadEpoch = 0;

  this._gainNode = this;
  this.gain = this;

  var self = this;
  this._voice.onInstalled = function() {
    if (self._voice.autoPlay) {
      if (self._pendingFadeIn !== null) self.fadeIn(self._pendingFadeIn);
      else self.setValueAtTime(self._volume);
    }
    self._onLoad();
  };

  if (typeof ResourceHandler !== 'undefined' && typeof ResourceHandler.createLoader === 'function') {
    var epoch = this._loadEpoch;
    var resign = this._voice.configureLoadRetry(function() { self._loader(); });
    this._loader = ResourceHandler.createLoader(this._url, function() {
      if (epoch === self._loadEpoch) self._load(self._url);
    }, resign);
  }
  this._load(this._url);
}

MvNativeWebAudio.prototype._load = function() {
  this._voice.reloadSource(this._url, function(path) {
    if (NativeHost.assets && typeof NativeHost.assets.hasDecrypted === 'function' &&
        NativeHost.assets.hasDecrypted(path)) return null;
    if (typeof Decrypter === 'undefined' || !Decrypter.hasEncryptedAudio) return null;
    return { path: Decrypter.extToEncryptExt(path), decrypt: function(bytes) {
      return Decrypter.decryptArrayBuffer(bytes);
    } };
  });
};

Object.defineProperties(MvNativeWebAudio.prototype, {
  url: {
    get: function() { return this._url; },
    configurable: true
  },
  volume: {
    get: function() { return this._volume; },
    set: function(value) {
      this._volume = Number(value);
      this.setValueAtTime(this._volume);
    },
    configurable: true
  },
  pitch: {
    get: function() { return this._voice.pitch; },
    set: function(value) {
      var pitch = Number(value);
      if (this._voice.pitch === pitch) return;
      this._voice.pitch = pitch;
      if (this.isPlaying()) this.play(this._voice.loop, 0);
      else this._voice.applyParameters();
    },
    configurable: true
  },
  pan: {
    get: function() { return this._voice.pan; },
    set: function(value) {
      this._voice.pan = Number(value);
      this._voice.applyParameters();
    },
    configurable: true
  },
  value: {
    get: function() { return this._gainAutomation.value; },
    set: function(value) { this._gainAutomation.value = value; },
    configurable: true
  },
  _autoPlay: {
    get: function() { return this._voice.autoPlay; },
    set: function(value) { this._voice.autoPlay = value; },
    configurable: true
  }
});

MvNativeWebAudio.prototype._rampGain = function(from, to, duration) {
  var time = Math.max(0, Number(duration) || 0);
  from = Math.max(0, Number(from) || 0);
  to = Math.max(0, Number(to) || 0);
  var now = pmjsAudio.now();
  this.setValueAtTime(from, now);
  this.linearRampToValueAtTime(to, now + time);
};

MvNativeWebAudio.prototype.setValueAtTime = function(value, time) {
  this._gainAutomation.schedule(false, value, time);
  return this;
};

MvNativeWebAudio.prototype.linearRampToValueAtTime = function(value, endTime) {
  this._gainAutomation.schedule(true, value, Number(endTime));
  return this;
};

MvNativeWebAudio.prototype.cancelScheduledValues = function(time) {
  this._gainAutomation.cancel(time);
  return this;
};

MvNativeWebAudio.prototype.isReady = function() {
  return !this._voice.loading && !this._voice.error &&
    (!!this._voice.handle || !NativeHost.media);
};

MvNativeWebAudio.prototype.isError = function() {
  return this._voice.error;
};

MvNativeWebAudio.prototype.isPlaying = function() {
  return this._voice.nativePlaying();
};

MvNativeWebAudio.prototype.bufferSize = function() {
  return this._voice.handle ? MvNativeWebAudio._cacheSize : 0;
};

MvNativeWebAudio.prototype.play = function(loop, offset) {
  ++this._playGeneration;
  this._voice.play(loop, offset);
  this.setValueAtTime(this._volume);
  pmjsAudio.track(this);
};

MvNativeWebAudio.prototype.stop = function() {
  this._voice.stop();
  this._pendingFadeIn = null;
  this._drainStop();
};

MvNativeWebAudio.prototype.clear = function() {
  this._loadEpoch++;
  this._voice.cancelLoadRetry();
  this.stop();
  this._voice.resetForClear({ duration: 0, offset: 0 });
  this._volume = 1;
  this.cancelScheduledValues(0);
  this.setValueAtTime(1);
  this._loadListeners.length = 0;
  this._stopListeners.length = 0;
};

MvNativeWebAudio.prototype._fadeTo = function(volume, duration) {
  this._rampGain(this.value, volume, duration);
};

MvNativeWebAudio.prototype.seek = function() {
  return this._voice.position();
};

MvNativeWebAudio.prototype.fadeIn = function(duration) {
  if (this.isReady()) {
    this._pendingFadeIn = null;
    this._rampGain(0, this._volume, duration);
  } else if (this._voice.autoPlay) {
    this._pendingFadeIn = duration;
  }
};

MvNativeWebAudio.prototype.fadeOut = function(duration) {
  this._voice.cancelPending();
  this._pendingFadeIn = null;
  this._rampGain(this._volume, 0, duration);
};

MvNativeWebAudio.prototype.addLoadListener = function(listener) {
  if (typeof listener !== 'function') return;
  if (this.isReady() && !this._dispatchingLoad) listener();
  else if (!this._voice.error) this._loadListeners.push(listener);
};

MvNativeWebAudio.prototype.addStopListener = function(listener) {
  if (typeof listener === 'function') this._stopListeners.push(listener);
};

MvNativeWebAudio.prototype._onLoad = function() {
  var dispatching = this._dispatchingLoad;
  this._dispatchingLoad = true;
  try {
    while (this._loadListeners.length) {
      var listener = this._loadListeners.shift();
      try { listener(); }
      catch (error) { pmjsReportEventError(error); }
    }
  } finally {
    this._dispatchingLoad = dispatching;
  }
};

MvNativeWebAudio.prototype._drainStop = function() {
  while (this._stopListeners.length) {
    var listener = this._stopListeners.shift();
    listener();
  }
};

MvNativeWebAudio.prototype._poll = function() {
  var status = this._voice.pollNative();
  if (status === 'loading') return true;
  if (status === 'stopped') {
    this._drainStop();
    return this._voice.nativePlaying();
  }
  return status === 'playing';
};

MvNativeWebAudio._context = pmjsAudio.clock;
MvNativeWebAudio._masterGainNode = {
  gain: {
    setValueAtTime: function() {},
    linearRampToValueAtTime: function() {}
  }
};
MvNativeWebAudio._cacheSize = 48000 * 2 * 4;
Object.defineProperty(MvNativeWebAudio, 'masterVolume', {
  get: function() { return pmjsAudio.masterVolume; },
  set: function(value) { pmjsAudio.setMasterVolume(value); },
  configurable: true
});
Object.defineProperty(MvNativeWebAudio, '_masterVolume', {
  get: function() { return pmjsAudio.masterVolume; },
  set: function(value) { pmjsAudio.setMasterVolume(value); },
  configurable: true
});
MvNativeWebAudio._initialized = true;
MvNativeWebAudio._unlocked = true;
MvNativeWebAudio.initialize = function() { return true; };
MvNativeWebAudio.canPlayOgg = function() { return true; };
MvNativeWebAudio.canPlayM4a = function() { return true; };
MvNativeWebAudio.setMasterVolume = function(value) {
  pmjsAudio.setMasterVolume(value);
};
MvNativeWebAudio._onTouchStart = function() {};
MvNativeWebAudio._onVisibilityChange = function() {};
MvNativeWebAudio._fadeIn = function() {};
MvNativeWebAudio._fadeOut = function() {};

globalThis.WebAudio = MvNativeWebAudio;
AudioManager.createBuffer = function(folder, name) {
  var url = this._path + folder + '/' + encodeURIComponent(name) + this.audioFileExt();
  return new MvNativeWebAudio(url, pmjsAudio.intentForFolder(folder));
};
AudioManager.shouldUseHtml5Audio = function() { return false; };
AudioManager.checkWebAudioError = function(buffer) {
  if (buffer && buffer.isError()) {
    throw new Error('Failed to load: ' + (buffer.url || buffer._url));
  }
};
SceneManager.initAudio = function() {};
AudioManager.isReady = function() { return true; };
// END js/pmjs-mv/audio.js

// BEGIN js/pmjs-rpgmaker/main-loop.js
'use strict';

(function() {

  function updateNativeServices() {
    if (globalThis.PMJS && PMJS.rpgmaker && PMJS.rpgmaker.audio &&
        typeof PMJS.rpgmaker.audio.update === 'function') {
      PMJS.rpgmaker.audio.update();
    }
    if (globalThis.PMJS && PMJS.web && PMJS.web.video) {
      PMJS.web.video.update();
    }
  }

  function runTick(now, afterServices, beforeScheduler) {
    updateNativeServices();
    return PMJS.tasks.invokeRendering(function() {
      if (typeof afterServices === 'function') afterServices(now);
    }).then(function() {
      if (typeof beforeScheduler === 'function') beforeScheduler(now);
      return globalThis.pmjsDrainScheduler(now);
    });
  }

  globalThis.pmjsRunRpgMakerTick = runTick;
})();
// END js/pmjs-rpgmaker/main-loop.js

// BEGIN js/pmjs-mv/main-loop.js
'use strict';

(function() {
  var screenRenderId;
  function afterServices() {
    if (typeof SceneManager !== 'undefined' &&
        SceneManager.ticker &&
        SceneManager.ticker._pmjsHostDriven &&
        typeof SceneManager.ticker.update === 'function') {
      SceneManager.ticker.update(performance.now());
    }
  }

  function pmjsMvTick(now) {
    var renderer = typeof Graphics !== 'undefined' && Graphics._renderer;
    screenRenderId = renderer && renderer._pmjsScreenRenderId;
    return globalThis.pmjsRunRpgMakerTick(now, afterServices);
  }

  function memoryReclamationBoundary() {
    if (typeof SceneManager === 'undefined' || typeof ScreenSprite !== 'function' ||
        typeof Graphics === 'undefined' || !SceneManager.isSceneChanging()) return null;
    var scene = SceneManager._scene, renderer = Graphics._renderer;
    var fade = scene && scene._fadeSprite;
    if (!renderer || renderer._pmjsScreenRenderId === screenRenderId ||
        renderer._pmjsScreenStage !== scene || !fade ||
        Object.getPrototypeOf(fade) !== ScreenSprite.prototype ||
        scene.children[scene.children.length - 1] !== fade ||
        scene.alpha !== 1 || fade.alpha !== 1 ||
        !scene.visible || !scene.renderable || !fade.visible || !fade.renderable ||
        scene._mask || fade._mask || scene._filters || fade._filters ||
        scene.cacheAsBitmap || fade.cacheAsBitmap ||
        fade._red !== 0 || fade._green !== 0 || fade._blue !== 0 ||
        scene._fadeSign !== -1 || scene._fadeDuration !== 0 ||
        Graphics._isVideoVisible()) return null;
    var matrix = fade.worldTransform;
    if (!matrix || matrix.a !== 1 || matrix.b !== 0 || matrix.c !== 0 ||
        matrix.d !== 1 || matrix.tx !== 0 || matrix.ty !== 0) return null;
    return 'scene-fade';
  }

  function pmjsMvRender(now) {
    if (typeof Graphics !== 'undefined' && Graphics._renderer &&
        typeof Graphics._renderer._pmjsSyncPresentation === 'function') {
      Graphics._renderer._pmjsSyncPresentation();
    }
  }

  globalThis.pmjsMvTick = pmjsMvTick;
  globalThis.pmjsMvRender = pmjsMvRender;
  globalThis.__pmjsTick = pmjsMvTick;
  globalThis.__pmjsRender = pmjsMvRender;
  globalThis.__pmjsMemoryReclamationBoundary = memoryReclamationBoundary;
})();
// END js/pmjs-mv/main-loop.js

// BEGIN js/pmjs-mv/boot.js
'use strict';

(function() {
  function pmjsMvLoadEntrypoint() {
    NativeHost.runtime.loadScript('js/main.js');
    if (typeof window.onload !== 'function') {
      throw new Error('main.js did not install boot hook (window.onload)');
    }
    if (typeof nativeBootPhase === 'function') {
      nativeBootPhase('main-loaded');
    }
  }

  function dispatchWindowLoad() {
    globalThis.pmjsPrepareRpgMakerBoot();
    if (typeof window.dispatchEvent === 'function') {
      window.dispatchEvent({ type: 'load', target: window });
    }
    if (typeof window.onload === 'function') {
      window.onload();
    }
  }

  function pmjsMvStart() {
    dispatchWindowLoad();
    globalThis.pmjsRpgMakerBootStarted();
  }

  globalThis.pmjsMvLoadEntrypoint = pmjsMvLoadEntrypoint;
  globalThis.pmjsMvStart = pmjsMvStart;
})();
// END js/pmjs-mv/boot.js

// BEGIN js/pmjs-plugins/yanfly/core-transforms.js
'use strict';

PMJS.phases.on('afterGuestPlugins', 'pmjs.plugins.yanfly.core-transforms', function() {
  if (!globalThis.Yanfly || !Yanfly.Core || typeof Sprite !== 'function') return;
  var predecessor = Yanfly.Core.Sprite_updateTransform;
  var method = Sprite.prototype.updateTransform;
  // Reviewed YEP_CoreEngine 1.31 wrapper.
  var reviewed = ['d90e88e49d2aec7e15ec31fb2d95c0ae9200a283cdc7a63c66c386dda12a064e',
    '866ba21d861bf698e1a5ef3d034a58f8453b55fe618be6596beb29cd6b473429'];
  if (!PMJS.methods.matchesSource(method, reviewed)) return;
  pmjsPixiRenderPreflight.registerTransformEquivalent(method, predecessor, function(node) {
    node.worldTransform.tx = Math.floor(node.worldTransform.tx);
    node.worldTransform.ty = Math.floor(node.worldTransform.ty);
  }, function() { return Yanfly.Core.Sprite_updateTransform === predecessor; }, true);
});
// END js/pmjs-plugins/yanfly/core-transforms.js

// BEGIN js/pmjs-plugins/yanfly/core-character-presentation.js
'use strict';

PMJS.phases.on('afterGuestPlugins', 'pmjs.plugins.yanfly.core-character-presentation', function() {
  var presentation = PMJS.mv && PMJS.mv.characterPresentation;
  if (!presentation || !globalThis.Yanfly || !Yanfly.Core ||
      typeof Sprite_Character !== 'function') return;
  var method = Sprite_Character.prototype.updateHalfBodySprites;
  var predecessor = Yanfly.Core.Sprite_Character_updateHalfBodySprites;
  if (typeof method !== 'function') return;
  // Reviewed YEP_CoreEngine 1.31 wrapper.
  var reviewedHalfBody = ['d303b43f44e422103027d3d55ea6d388b5ed6bc37b0ba65749228e216e127071',
      'dc65b8c8604adc6a5d1af43015c944195f69dfb3e24e39cb19ee2a766a15a9a4'];
  if (!PMJS.methods.matchesSource(method, reviewedHalfBody)) return;
  // Yanfly changes the bush sprites, not the main character frame.
  presentation.registerHalfBodyEquivalent(method, predecessor, function() {
    return Yanfly.Core.Sprite_Character_updateHalfBodySprites === predecessor;
  });
});
// END js/pmjs-plugins/yanfly/core-character-presentation.js

// BEGIN js/pmjs-plugins/yanfly/core-text.js
'use strict';

(function() {
  var id = 'plugins.yanfly.core-native-text';
  PMJS.plugins.registerOptimization('YEP_CoreEngine', {
    id: id, owner: 'pmjs-plugins/yanfly', fallback: 'captured MV Canvas text drawing'
  });

  function matches(fn, expected) {
    return PMJS.methods.matchesSource(fn, expected);
  }

  PMJS.plugins.onLoaded('YEP_CoreEngine', 'pmjs.adapter.yanfly-core-text', function() {
    PMJS.phases.on('afterGuestPlugins', 'pmjs.adapter.yanfly-core-text', function() {
      if (!PMJS.optimizations.isEnabled(id)) return;
      var core = globalThis.Yanfly && Yanfly.Core;
      var bitmap = PMJS.mv && PMJS.mv.bitmap;
      var font = typeof Bitmap !== 'undefined' && Bitmap.prototype._makeFontNameText;
      // MV 1.6.1 font builder and YEP_MessageCore 1.19 bold-font wrapper.
      var stockFontHash = ['50358c83da9dd540dacde12b7c935afcf276d7ed451ea6e21dd1965654de031f',
      'd5b3e2ff852f5ddb1d2cf0f225ff65d89406c63215200153772b03144e5e4237'];
      var boldFontHash = ['60d0028b99682318828497993e2e2c1ba0175c4074e5a911903b12493e7d5443',
      'bedb42165c2f90a3d3060c79b67dcadf46c9619308578463b936805f134b5ede',
      'b72754a5d6ebdfcba8b1c9fd5843ee1a2b52dfac2ae992c19ef311ad0b4a0183'];
      var fontStillValid;
      if (!matches(font, stockFontHash)) {
        var message = globalThis.Yanfly && Yanfly.Message;
        var predecessor = message && message.Bitmap_makeFontNameText;
        if (!matches(font, boldFontHash) || !matches(predecessor, stockFontHash)) {
          PMJS.optimizations.refuse(id, 'unrecognized Bitmap font method composition');
          return;
        }
        fontStillValid = function() {
          return Yanfly.Message === message && message.Bitmap_makeFontNameText === predecessor;
        };
      }
      var draw = core && bitmap && typeof bitmap.createNativeDrawText === 'function' &&
        bitmap.createNativeDrawText(core.Bitmap_drawText, font, fontStillValid, id);
      if (typeof draw !== 'function') {
        PMJS.optimizations.refuse(id, 'unrecognized captured Bitmap text drawing contract');
        return;
      }
      // Keep plugin wrappers and their side effects above the captured MV leaf.
      core.Bitmap_drawText = draw;
    });
  });
})();
// END js/pmjs-plugins/yanfly/core-text.js

// BEGIN js/pmjs-plugins/yanfly/message-core.js
'use strict';

PMJS.plugins.registerOptimization('YEP_MessageCore', {
  id: 'plugins.yanfly.message-word-wrap-measure',
  owner: 'pmjs-plugins/yanfly',
  fallback: 'ordinary YEP word-wrap measurement drawing'
});

(function() {
  var id = 'plugins.yanfly.message-word-wrap-measure';
  var windowProto = typeof Window_Base !== 'undefined' && Window_Base.prototype;
  var bitmapProto = typeof Bitmap !== 'undefined' && Bitmap.prototype;
  var outline = bitmapProto && bitmapProto._drawTextOutline;
  var body = bitmapProto && bitmapProto._drawTextBody;

  PMJS.plugins.onLoaded('YEP_MessageCore', 'pmjs.yanfly.message-core', function() {
    PMJS.phases.on('afterGuestPlugins', 'pmjs.yanfly.message-core', function() {
      if (!PMJS.optimizations.isEnabled(id)) return;
      var measure = windowProto && windowProto.textWidthExCheck;
      // Reviewed YEP_MessageCore 1.19 measurement path.
      var expectedBody = ['7cd834749c5ba4a66d6ae196316e4c7a443f92ba7cbe55b1ab391b24febf7df2',
      '804a24c50bf504ffbd22f3ace97615df230de185b62142f81724943769ced5e5',
      'e3261a21d77d5bc56ec8f2f6c72ba7a7a6323aadd57cb025904111bb4aa7dda5'];
      if (!PMJS.methods.matchesSource(measure, expectedBody) ||
          typeof outline !== 'function' || typeof body !== 'function' ||
          bitmapProto._drawTextOutline !== outline ||
          bitmapProto._drawTextBody !== body) {
        PMJS.optimizations.refuse(id, 'unrecognized YEP measurement or Bitmap drawing methods');
        return;
      }

      // Keep the final drawText wrappers and their font side effects; suppress
      // only the raster leaves for the complete YEP measurement operation.
      windowProto.textWidthExCheck = function() {
        var contents = this.contents;
        if (!contents ||
            contents._drawTextOutline !== outline || contents._drawTextBody !== body) {
          PMJS.optimizations.reportFallback(id, 'message contents or Bitmap text methods unsupported');
          return measure.apply(this, arguments);
        }
        var ownOutline = Object.getOwnPropertyDescriptor(contents, '_drawTextOutline');
        var ownBody = Object.getOwnPropertyDescriptor(contents, '_drawTextBody');
        if ((ownOutline && (!ownOutline.writable || !ownOutline.configurable)) ||
            (ownBody && (!ownBody.writable || !ownBody.configurable)) ||
            !Object.isExtensible(contents)) {
          PMJS.optimizations.reportFallback(id, 'message contents cannot temporarily replace text drawing methods');
          return measure.apply(this, arguments);
        }
        contents._drawTextOutline = contents._drawTextBody = function() {};
        try {
          return measure.apply(this, arguments);
        } finally {
          if (ownOutline) Object.defineProperty(contents, '_drawTextOutline', ownOutline);
          else delete contents._drawTextOutline;
          if (ownBody) Object.defineProperty(contents, '_drawTextBody', ownBody);
          else delete contents._drawTextBody;
        }
      };
    });
  });
})();
// END js/pmjs-plugins/yanfly/message-core.js

// BEGIN js/pmjs-plugins/yanfly/save-core.js
'use strict';

PMJS.plugins.onLoaded('YEP_SaveCore', 'pmjs.adapter.save-core', function() {
  var pending = new WeakMap();
  function cancelPreviews(window) {
    var requests = window && pending.get(window);
    if (!requests) return;
    requests.forEach(function(request) { clearTimeout(request.timer); });
    requests.clear();
    pending.delete(window);
  }
  function previewBitmap(name, args) {
    if (name === 'drawCharacter') return ImageManager.loadCharacter(args[0]);
    if (name === 'drawFace') return ImageManager.loadFace(args[0]);
    return ImageManager.loadSvActor(args[0].battlerName());
  }

  ['updateIndex', 'refresh'].forEach(function(name) {
    var original = Window_SaveInfo.prototype[name];
    if (typeof original !== 'function') return;
    Window_SaveInfo.prototype[name] = function() {
      cancelPreviews(this);
      if (name !== 'refresh') return original.apply(this, arguments);
      try {
        return original.apply(this, arguments);
      } catch (error) {
        cancelPreviews(this);
        this._saveContents = null;
        console.warn('[pmjs] save preview failed for slot ' + this.savefileId() + ': ' + error.message);
        this.contents.clear();
        this.resetFontSettings();
        return this.drawInvalidText(this.drawGameTitle(0));
      }
    };
  });

  ['drawCharacter', 'drawFace', 'drawSvActor'].forEach(function(name) {
    var original = Window_SaveInfo.prototype[name];
    if (typeof original !== 'function') return;
    Window_SaveInfo.prototype[name] = function() {
      var window = this, args = arguments;
      var bitmap = previewBitmap(name, args);
      if (bitmap.width > 0) return original.apply(window, args);
      var scene = SceneManager._scene, parent = window.parent, contents = window.contents;
      if (!scene || !parent || !contents || bitmap.isError && bitmap.isError()) return;
      var slot = window.savefileId(), requests = pending.get(window);
      if (!requests) { requests = new Set(); pending.set(window, requests); }
      var request = { timer: null, attempts: 0 };
      requests.add(request);
      function retry() {
        if (!requests.has(request)) return;
        requests.delete(request);
        if (SceneManager._scene !== scene || SceneManager.isSceneChanging() ||
            window.parent !== parent || window.contents !== contents ||
            window.savefileId() !== slot) return;
        // Completion can evict the old image before this callback runs.
        bitmap = previewBitmap(name, args);
        if (bitmap.isError && bitmap.isError()) return;
        if (bitmap.width > 0) return original.apply(window, args);
        // Each party image owns its budget; another image cannot reset it.
        if (++request.attempts >= 60) {
          console.warn('[pmjs] save preview image retry limit reached');
          return;
        }
        requests.add(request);
        request.timer = setTimeout(retry, 50);
      }
      request.timer = setTimeout(retry, 50);
    };
  });

  Window_SaveInfo.prototype.drawContents = function(y) {
    // StorageManager.load is synchronous: absent contents cannot complete later.
    if (!this._saveContents) return this.drawInvalidText(y);
    if (typeof this._saveContents === 'string') {
      this._saveContents = JsonEx.parse(this._saveContents);
    }
    y = this.drawPartyGraphics(y);
    y = this.drawPartyNames(y);
    y = this.drawPartyLevels(y);
    return this.drawColumnData(y);
  };

  var proto = Scene_File.prototype;
  proto.onConfirmOk = function() {
    this._confirmWindow.deactivate();
    this._confirmWindow.close();
    clearTimeout(this._pmjsSaveActionTimer);
    var symbol = this._actionWindow.currentSymbol();
    var method = { load: 'performActionLoad', save: 'performActionSave',
      delete: 'performActionDelete' }[symbol];
    if (!method) return this.onConfirmCancel();
    var scene = this, id = this.savefileId(), action = this[method];
    var request = this._pmjsSaveActionRequest = {};
    this._pmjsSaveActionTimer = setTimeout(function() {
      if (scene._pmjsSaveActionRequest !== request || SceneManager._scene !== scene ||
          SceneManager.isSceneChanging()) return;
      scene._pmjsSaveActionTimer = null;
      scene._pmjsSaveActionRequest = null;
      // A changed selection cancels confirmation instead of acting on another slot.
      if (scene.savefileId() !== id || scene._actionWindow.currentSymbol() !== symbol) {
        return scene.onActionCancel();
      }
      return action.call(scene);
    }, 200);
  };
  ['onConfirmCancel', 'onActionCancel', 'terminate'].forEach(function(name) {
    var original = proto[name];
    proto[name] = function() {
      if (name === 'terminate') cancelPreviews(this._infoWindow);
      clearTimeout(this._pmjsSaveActionTimer);
      this._pmjsSaveActionTimer = null;
      this._pmjsSaveActionRequest = null;
      return original.apply(this, arguments);
    };
  });
});
// END js/pmjs-plugins/yanfly/save-core.js

// BEGIN ultramode7-flat.js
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
// END ultramode7-flat.js

// BEGIN js/pmjs-mv/bootstrap.js
'use strict';

if (typeof $plugins === 'undefined') pmjsMvLoadPluginManifest();
pmjsMvInitializePlugins();
pmjsMvLoadEntrypoint();
pmjsMvStart();
// END js/pmjs-mv/bootstrap.js
