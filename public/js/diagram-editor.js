(function(global) {
  'use strict';

  var NODE_DEFAULTS = {
    start: { w: 130, h: 52, fill: '#065f46', stroke: '#34d399', text: 'Início', textColor: '#ecfdf5' },
    end: { w: 130, h: 52, fill: '#7f1d1d', stroke: '#f87171', text: 'Fim', textColor: '#fef2f2' },
    process: { w: 170, h: 68, fill: '#1e3a8a', stroke: '#60a5fa', text: 'Processo', textColor: '#eff6ff' },
    decision: { w: 150, h: 110, fill: '#78350f', stroke: '#fbbf24', text: 'Decisão?', textColor: '#fffbeb' },
    data: { w: 170, h: 60, fill: '#581c87', stroke: '#c084fc', text: 'Dados', textColor: '#faf5ff' },
    document: { w: 170, h: 78, fill: '#134e4a', stroke: '#2dd4bf', text: 'Documento', textColor: '#ccfbf1' },
    database: { w: 110, h: 88, fill: '#831843', stroke: '#f472b6', text: 'Banco', textColor: '#fdf2f8' },
    note: { w: 190, h: 110, fill: '#713f12', stroke: '#facc15', text: 'Anotação', textColor: '#fefce8' },
    text: { w: 220, h: 44, fill: 'rgba(30,41,59,0.75)', stroke: '#94a3b8', text: 'Texto livre', textColor: '#f1f5f9' },
    subprocess: { w: 170, h: 68, fill: '#312e81', stroke: '#818cf8', text: 'Subprocesso', textColor: '#eef2ff' }
  };

  var EDGE_COLORS = ['#60a5fa', '#34d399', '#f472b6', '#fbbf24', '#a78bfa', '#22d3ee', '#fb923c'];

  function edgeColorFromNode(node) {
    if (!node) return '#60a5fa';
    return node.stroke || EDGE_COLORS[0];
  }

  var PORTS = ['top', 'right', 'bottom', 'left'];

  function uid(prefix) {
    return prefix + '_' + Math.random().toString(36).slice(2, 10);
  }

  function snap(val, grid, enabled) {
    if (!enabled) return val;
    return Math.round(val / grid) * grid;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function DiagramEditor(container, options) {
    options = options || {};
    this.container = container;
    this.onChange = options.onChange || function() {};
    this.onSelectionChange = options.onSelectionChange || function() {};

    this.state = {
      nodes: [],
      edges: [],
      viewport: { x: 40, y: 40, scale: 1 },
      selected: null,
      selectedEdge: null,
      tool: 'select',
      connecting: null,
      gridSize: 20,
      snapGrid: true,
      showGrid: true,
      readOnly: false
    };

    this.history = [];
    this.historyIndex = -1;
    this.clipboard = null;
    this.spacePan = false;
    this.isPanning = false;
    this.panStart = null;
    this.dragNode = null;
    this.dragOffset = null;
    this.inlineEditor = null;
    this.pendingDrag = null;
    this.clickCandidate = null;
    this.dragMoved = false;
    this.hoveredEdge = null;

    this._build();
    this._bind();
    this.pushHistory(false);
  }

  DiagramEditor.prototype._build = function() {
    this.container.innerHTML = '';
    this.container.classList.add('dg-root');

    this.wrap = document.createElement('div');
    this.wrap.className = 'dg-canvas-wrap';

    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'dg-svg');
    this.svg.setAttribute('tabindex', '0');

    var defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
    var gradDefs = '';
    Object.keys(NODE_DEFAULTS).forEach(function(type) {
      var d = NODE_DEFAULTS[type];
      gradDefs +=
        '<linearGradient id="dg-grad-' + type + '" x1="0%" y1="0%" x2="0%" y2="100%">' +
          '<stop offset="0%" stop-color="' + d.stroke + '" stop-opacity="0.55"/>' +
          '<stop offset="18%" stop-color="' + d.stroke + '" stop-opacity="0.22"/>' +
          '<stop offset="42%" stop-color="' + d.fill + '" stop-opacity="0.98"/>' +
          '<stop offset="100%" stop-color="' + d.fill + '"/>' +
        '</linearGradient>';
    });
    defs.innerHTML = gradDefs +
      '<linearGradient id="dg-shine" x1="0%" y1="0%" x2="0%" y2="100%">' +
        '<stop offset="0%" stop-color="#ffffff" stop-opacity="0.38"/>' +
        '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>' +
      '</linearGradient>' +
      '<pattern id="dg-grid-dots" width="24" height="24" patternUnits="userSpaceOnUse">' +
        '<circle cx="12" cy="12" r="1.1" fill="rgba(148,163,184,0.18)"/>' +
      '</pattern>' +
      '<pattern id="dg-grid-pattern" width="120" height="120" patternUnits="userSpaceOnUse">' +
        '<rect width="120" height="120" fill="url(#dg-grid-dots)"/>' +
        '<path d="M120 0 L0 0 0 120" fill="none" stroke="rgba(79,140,255,0.07)" stroke-width="1"/>' +
      '</pattern>' +
      '<filter id="dg-node-depth" x="-25%" y="-25%" width="150%" height="150%">' +
        '<feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000" flood-opacity="0.55"/>' +
        '<feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#fff" flood-opacity="0.12"/>' +
      '</filter>' +
      '<filter id="dg-node-glow" x="-40%" y="-40%" width="180%" height="180%">' +
        '<feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#000" flood-opacity="0.45"/>' +
        '<feDropShadow dx="0" dy="0" stdDeviation="8" flood-color="#4f8cff" flood-opacity="0.35"/>' +
      '</filter>' +
      '<filter id="dg-edge-glow" x="-30%" y="-30%" width="160%" height="160%">' +
        '<feGaussianBlur stdDeviation="2.5" result="blur"/>' +
        '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>' +
      '</filter>' +
      '<marker id="dg-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">' +
        '<path d="M 0 0 L 10 5 L 0 10 z" fill="context-stroke"/>' +
      '</marker>';

    this.gridLayer = this._g('dg-grid-layer');
    this.gridRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    this.gridRect.setAttribute('fill', 'url(#dg-grid-pattern)');
    this.gridLayer.appendChild(this.gridRect);

    this.edgesLayer = this._g('dg-edges-layer');
    this.nodesLayer = this._g('dg-nodes-layer');
    this.tempLayer = this._g('dg-temp-layer');

    this.viewportG = this._g('dg-viewport');
    this.viewportG.appendChild(this.gridLayer);
    this.viewportG.appendChild(this.edgesLayer);
    this.viewportG.appendChild(this.nodesLayer);
    this.viewportG.appendChild(this.tempLayer);

    this.svg.appendChild(defs);
    this.svg.appendChild(this.viewportG);
    this.wrap.appendChild(this.svg);

    this.minimap = document.createElement('div');
    this.minimap.className = 'dg-minimap hidden';
    this.minimap.innerHTML = '<canvas class="dg-minimap-canvas"></canvas><div class="dg-minimap-viewport"></div>';
    this.minimapBounds = null;

    this.container.appendChild(this.wrap);
    this.container.appendChild(this.minimap);

    this.tempPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    this.tempPath.setAttribute('class', 'dg-temp-edge');
    this.tempPath.setAttribute('fill', 'none');
    this.tempPath.setAttribute('stroke', '#60a5fa');
    this.tempPath.setAttribute('stroke-width', '2.5');
    this.tempPath.setAttribute('stroke-dasharray', '8 6');
    this.tempPath.setAttribute('marker-end', 'url(#dg-arrow)');
    this.tempLayer.appendChild(this.tempPath);

    this._updateViewport();
    this._resizeGrid();
  };

  DiagramEditor.prototype._g = function(cls) {
    var g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', cls);
    return g;
  };

  DiagramEditor.prototype._bind = function() {
    var self = this;

    this.svg.addEventListener('mousedown', function(e) { self._onMouseDown(e); });
    this.svg.addEventListener('mousemove', function(e) { self._onMouseMove(e); });
    this.svg.addEventListener('mouseup', function(e) { self._onMouseUp(e); });
    this.svg.addEventListener('dblclick', function(e) { self._onDblClick(e); });
    this.svg.addEventListener('wheel', function(e) { self._onWheel(e); }, { passive: false });

    window.addEventListener('mouseup', function() {
      self.isPanning = false;
      self.panStart = null;
    });

    document.addEventListener('keydown', function(e) {
      if (!self.container.closest('.page.active')) return;
      if (e.target.matches('input, textarea, select, [contenteditable="true"]')) return;

      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        self.undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
        e.preventDefault();
        self.redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        e.preventDefault();
        self.copySelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        e.preventDefault();
        self.pasteClipboard();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        self.onChange(self.getData(), 'save-request');
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (self.inlineEditor) return;
        e.preventDefault();
        self.deleteSelected();
      } else if (e.key === 'F2' || (e.key === 'Enter' && self.state.selected && !self.inlineEditor)) {
        if (self.state.selected) {
          e.preventDefault();
          self._startInlineEdit(self.state.selected);
        }
      } else if (e.key === 'Escape') {
        if (self.state.connecting) {
          self.state.connecting = null;
          self.tempPath.setAttribute('d', '');
        } else if (self.inlineEditor) {
          self._finishInlineEdit(false);
        } else {
          self.clearSelection();
        }
      } else if (e.key === ' ') {
        self.spacePan = true;
      }
    });

    document.addEventListener('keyup', function(e) {
      if (e.key === ' ') self.spacePan = false;
    });

    window.addEventListener('resize', function() { self._resizeGrid(); });

    this.minimap.addEventListener('mousedown', function(e) { self._onMinimapClick(e); });

    this.edgesLayer.addEventListener('mouseover', function(e) {
      var g = e.target.closest && e.target.closest('.dg-edge');
      if (!g || g === self.hoveredEdge) return;
      if (self.hoveredEdge) self.hoveredEdge.classList.remove('hovered');
      self.hoveredEdge = g;
      g.classList.add('hovered');
    });

    this.edgesLayer.addEventListener('mouseout', function(e) {
      var g = e.target.closest && e.target.closest('.dg-edge');
      if (!g || (e.relatedTarget && g.contains(e.relatedTarget))) return;
      g.classList.remove('hovered');
      if (self.hoveredEdge === g) self.hoveredEdge = null;
    });
  };

  DiagramEditor.prototype._clientToWorld = function(clientX, clientY) {
    var pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    var ctm = this.viewportG.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    var inv = ctm.inverse();
    var p = pt.matrixTransform(inv);
    return { x: p.x, y: p.y };
  };

  DiagramEditor.prototype._portPoint = function(node, port) {
    var cx = node.x + node.w / 2;
    var cy = node.y + node.h / 2;
    switch (port) {
      case 'top': return { x: cx, y: node.y };
      case 'right': return { x: node.x + node.w, y: cy };
      case 'bottom': return { x: cx, y: node.y + node.h };
      default: return { x: node.x, y: cy };
    }
  };

  DiagramEditor.prototype._edgePath = function(x1, y1, x2, y2, fromPort, toPort) {
    var ctrl = this._bezierControlPoints(x1, y1, x2, y2, fromPort, toPort);
    return 'M ' + x1 + ' ' + y1 + ' C ' + ctrl.cx1 + ' ' + ctrl.cy1 + ', ' + ctrl.cx2 + ' ' + ctrl.cy2 + ', ' + x2 + ' ' + y2;
  };

  DiagramEditor.prototype._bestPorts = function(fromNode, toNode) {
    var best = { from: 'right', to: 'left', dist: Infinity };
    PORTS.forEach(function(fp) {
      PORTS.forEach(function(tp) {
        var a = this._portPoint(fromNode, fp);
        var b = this._portPoint(toNode, tp);
        var d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < best.dist) best = { from: fp, to: tp, dist: d };
      }, this);
    }, this);
    return best;
  };

  DiagramEditor.prototype._updateViewport = function() {
    var v = this.state.viewport;
    this.viewportG.setAttribute('transform', 'translate(' + v.x + ',' + v.y + ') scale(' + v.scale + ')');
    this._resizeGrid();
    this._renderMinimap();
  };

  DiagramEditor.prototype._resizeGrid = function() {
    var rect = this.wrap.getBoundingClientRect();
    var v = this.state.viewport;
    var inv = 1 / v.scale;
    this.gridRect.setAttribute('x', -v.x * inv);
    this.gridRect.setAttribute('y', -v.y * inv);
    this.gridRect.setAttribute('width', rect.width * inv + 200);
    this.gridRect.setAttribute('height', rect.height * inv + 200);
    this.gridLayer.style.display = this.state.showGrid ? '' : 'none';
  };

  DiagramEditor.prototype._worldToLocal = function(wx, wy) {
    var v = this.state.viewport;
    return { x: v.x + wx * v.scale, y: v.y + wy * v.scale };
  };

  DiagramEditor.prototype._finishInlineEdit = function(save) {
    if (!this.inlineEditor) return;
    var node = this._node(this.inlineEditor.nodeId);
    if (node && save) {
      var text = this.inlineEditor.el.textContent.replace(/\s+/g, ' ').trim();
      if (text) node.text = text;
    }
    this.inlineEditor.el.remove();
    this.inlineEditor = null;
    this.render();
    if (save) this.pushHistory();
  };

  DiagramEditor.prototype._startInlineEdit = function(nodeId) {
    var self = this;
    if (this.state.readOnly) return;
    var node = this._node(nodeId);
    if (!node) return;

    this._finishInlineEdit(false);

    var pos = this._worldToLocal(node.x, node.y);
    var v = this.state.viewport;
    var w = node.w * v.scale;
    var h = node.h * v.scale;
    var fs = Math.max(11, Math.round((node.fontSize || 14) * v.scale));

    var el = document.createElement('div');
    el.className = 'dg-inline-editor';
    el.contentEditable = 'true';
    el.spellcheck = false;
    el.textContent = node.text || '';
    el.style.left = pos.x + 'px';
    el.style.top = pos.y + 'px';
    el.style.width = w + 'px';
    el.style.minHeight = h + 'px';
    el.style.color = node.textColor || '#e2e8f0';
    el.style.fontSize = fs + 'px';
    el.style.borderColor = node.stroke || '#60a5fa';
    el.style.boxShadow = '0 0 0 3px ' + (node.stroke || '#60a5fa') + '44, 0 12px 32px rgba(0,0,0,0.5)';

    this.wrap.appendChild(el);
    this.inlineEditor = { nodeId: nodeId, el: el };

    requestAnimationFrame(function() {
      el.focus();
      var range = document.createRange();
      range.selectNodeContents(el);
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    });

    el.addEventListener('blur', function() {
      setTimeout(function() { self._finishInlineEdit(true); }, 0);
    });

    el.addEventListener('keydown', function(e) {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        el.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        el.textContent = node.text;
        self._finishInlineEdit(false);
      }
    });

    el.addEventListener('mousedown', function(e) { e.stopPropagation(); });
  };

  DiagramEditor.prototype.setTool = function(tool) {
    this.state.tool = tool;
    this.wrap.classList.toggle('dg-tool-pan', tool === 'pan');
    this.wrap.classList.toggle('dg-tool-connect', tool === 'connect');
    if (tool !== 'connect' && tool !== 'select' && this.state.connecting) {
      this.state.connecting = null;
      this.tempPath.setAttribute('d', '');
    }
  };

  DiagramEditor.prototype.setGrid = function(show, snap) {
    if (show !== undefined) this.state.showGrid = show;
    if (snap !== undefined) this.state.snapGrid = snap;
    this._resizeGrid();
  };

  DiagramEditor.prototype.zoom = function(delta, cx, cy) {
    var v = this.state.viewport;
    var before = this._clientToWorld(cx || this.wrap.clientWidth / 2, cy || this.wrap.clientHeight / 2);
    v.scale = Math.min(2.5, Math.max(0.25, v.scale + delta));
    var after = this._clientToWorld(cx || this.wrap.clientWidth / 2, cy || this.wrap.clientHeight / 2);
    v.x += (after.x - before.x) * v.scale;
    v.y += (after.y - before.y) * v.scale;
    this._updateViewport();
  };

  DiagramEditor.prototype.zoomReset = function() {
    this.state.viewport = { x: 40, y: 40, scale: 1 };
    this._updateViewport();
  };

  DiagramEditor.prototype.fitToContent = function() {
    var bbox = this._fullContentBBox();
    if (!bbox) return;
    var pad = 60;
    var rect = this.wrap.getBoundingClientRect();
    var bw = bbox.w + pad * 2;
    var bh = bbox.h + pad * 2;
    var scale = Math.min(rect.width / bw, rect.height / bh, 1.5);
    this.state.viewport.scale = Math.max(0.4, Math.min(1.5, scale));
    this.state.viewport.x = (rect.width - bw * this.state.viewport.scale) / 2 - (bbox.x - pad) * this.state.viewport.scale;
    this.state.viewport.y = (rect.height - bh * this.state.viewport.scale) / 2 - (bbox.y - pad) * this.state.viewport.scale;
    this._updateViewport();
  };

  DiagramEditor.prototype.addNode = function(type, x, y, props) {
    var def = NODE_DEFAULTS[type] || NODE_DEFAULTS.process;
    props = props || {};
    var node = {
      id: props.id || uid('n'),
      type: type,
      x: snap(x, this.state.gridSize, this.state.snapGrid),
      y: snap(y, this.state.gridSize, this.state.snapGrid),
      w: props.w || def.w,
      h: props.h || def.h,
      text: props.text != null ? props.text : def.text,
      fill: props.fill || def.fill,
      stroke: props.stroke || def.stroke,
      textColor: props.textColor || def.textColor,
      fontSize: props.fontSize || 14
    };
    this.state.nodes.push(node);
    this.render();
    this.selectNode(node.id);
    this.pushHistory();
    if (!props.skipEdit) {
      var self = this;
      setTimeout(function() { self._startInlineEdit(node.id); }, 60);
    }
    return node;
  };

  DiagramEditor.prototype.addEdge = function(fromId, toId, fromPort, toPort, props) {
    if (fromId === toId) return null;
    var exists = this.state.edges.some(function(e) {
      return e.from === fromId && e.to === toId;
    });
    if (exists) return null;

    var fromNode = this._node(fromId);
    var toNode = this._node(toId);
    if (!fromNode || !toNode) return null;

    if (!fromPort || !toPort) {
      var ports = this._bestPorts(fromNode, toNode);
      fromPort = fromPort || ports.from;
      toPort = toPort || ports.to;
    }

    props = props || {};
    var stroke = props.stroke || edgeColorFromNode(fromNode);
    var edge = {
      id: props.id || uid('e'),
      from: fromId,
      to: toId,
      fromPort: fromPort,
      toPort: toPort,
      label: props.label || '',
      stroke: stroke,
      dashed: !!props.dashed
    };
    this.state.edges.push(edge);
    this.render();
    this.pushHistory();
    return edge;
  };

  DiagramEditor.prototype._node = function(id) {
    return this.state.nodes.find(function(n) { return n.id === id; });
  };

  DiagramEditor.prototype._edge = function(id) {
    return this.state.edges.find(function(e) { return e.id === id; });
  };

  DiagramEditor.prototype.selectNode = function(id) {
    this.state.selected = id;
    this.state.selectedEdge = null;
    this.render();
    this.onSelectionChange(this.getSelection());
  };

  DiagramEditor.prototype.selectEdge = function(id) {
    this.state.selectedEdge = id;
    this.state.selected = null;
    this.render();
    this.onSelectionChange(this.getSelection());
  };

  DiagramEditor.prototype.clearSelection = function() {
    this.state.selected = null;
    this.state.selectedEdge = null;
    this.render();
    this.onSelectionChange(null);
  };

  DiagramEditor.prototype.getSelection = function() {
    if (this.state.selected) return { type: 'node', item: this._node(this.state.selected) };
    if (this.state.selectedEdge) return { type: 'edge', item: this._edge(this.state.selectedEdge) };
    return null;
  };

  DiagramEditor.prototype.updateSelected = function(props) {
    var sel = this.getSelection();
    if (!sel) return;
    Object.keys(props).forEach(function(k) { sel.item[k] = props[k]; });
    this.render();
    this.pushHistory();
    this.onSelectionChange(this.getSelection());
  };

  DiagramEditor.prototype.deleteSelected = function() {
    if (this.state.readOnly) return;
    if (this.state.selectedEdge) {
      this.state.edges = this.state.edges.filter(function(e) { return e.id !== this.state.selectedEdge; }, this);
      this.state.selectedEdge = null;
    } else if (this.state.selected) {
      var id = this.state.selected;
      this.state.nodes = this.state.nodes.filter(function(n) { return n.id !== id; });
      this.state.edges = this.state.edges.filter(function(e) { return e.from !== id && e.to !== id; });
      this.state.selected = null;
    }
    this.render();
    this.pushHistory();
    this.onSelectionChange(null);
  };

  DiagramEditor.prototype.copySelected = function() {
    var sel = this.getSelection();
    if (!sel || sel.type !== 'node') return;
    this.clipboard = clone(sel.item);
  };

  DiagramEditor.prototype.pasteClipboard = function() {
    if (!this.clipboard) return;
    var n = clone(this.clipboard);
    n.id = uid('n');
    n.x += 30;
    n.y += 30;
    this.state.nodes.push(n);
    this.selectNode(n.id);
    this.render();
    this.pushHistory();
  };

  DiagramEditor.prototype.getData = function() {
    return {
      nodes: clone(this.state.nodes),
      edges: clone(this.state.edges),
      viewport: clone(this.state.viewport)
    };
  };

  DiagramEditor.prototype.loadData = function(data, silent) {
    data = data || {};
    var self = this;
    this.state.nodes = clone(data.nodes || []);
    this.state.edges = clone(data.edges || []);
    this.state.edges.forEach(function(e) {
      if (!e.stroke || e.stroke === '#94a3b8' || e.stroke === '#64748b') {
        e.stroke = edgeColorFromNode(self._node(e.from));
      }
    });
    this.state.viewport = clone(data.viewport || { x: 40, y: 40, scale: 1 });
    this.clearSelection();
    this.render();
    if (!silent) this.pushHistory(false);
  };

  DiagramEditor.prototype.pushHistory = function(triggerChange) {
    if (triggerChange === undefined) triggerChange = true;
    var snap = clone(this.getData());
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(snap);
    if (this.history.length > 60) {
      this.history.shift();
    } else {
      this.historyIndex++;
    }
    if (triggerChange) this.onChange(this.getData(), 'edit');
  };

  DiagramEditor.prototype.undo = function() {
    if (this.historyIndex <= 0) return;
    this.historyIndex--;
    this.loadData(this.history[this.historyIndex], true);
    this.onChange(this.getData(), 'undo');
  };

  DiagramEditor.prototype.redo = function() {
    if (this.historyIndex >= this.history.length - 1) return;
    this.historyIndex++;
    this.loadData(this.history[this.historyIndex], true);
    this.onChange(this.getData(), 'redo');
  };

  DiagramEditor.prototype.render = function() {
    var self = this;
    this.wrap.classList.toggle('dg-connecting', !!this.state.connecting);
    this.nodesLayer.innerHTML = '';
    this.edgesLayer.innerHTML = '';

    this.state.edges.forEach(function(edge) {
      var from = self._node(edge.from);
      var to = self._node(edge.to);
      if (!from || !to) return;
      var p1 = self._portPoint(from, edge.fromPort || 'right');
      var p2 = self._portPoint(to, edge.toPort || 'left');
      var d = self._edgePath(p1.x, p1.y, p2.x, p2.y, edge.fromPort || 'right', edge.toPort || 'left');
      var color = edge.stroke || edgeColorFromNode(from);
      var selected = self.state.selectedEdge === edge.id;
      var g = self._g('dg-edge' + (selected ? ' selected' : ''));
      g.setAttribute('data-id', edge.id);
      g.setAttribute('data-stroke', color);

      var glow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      glow.setAttribute('d', d);
      glow.setAttribute('fill', 'none');
      glow.setAttribute('stroke', color);
      glow.setAttribute('stroke-width', selected ? '10' : '7');
      glow.setAttribute('stroke-linecap', 'round');
      glow.setAttribute('class', 'dg-edge-glow');
      glow.setAttribute('opacity', '0.22');
      g.appendChild(glow);

      var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', selected ? '3' : '2.5');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('marker-end', 'url(#dg-arrow)');
      path.setAttribute('class', 'dg-edge-main');
      if (edge.dashed) path.setAttribute('stroke-dasharray', '10 7');
      g.appendChild(path);

      if (!edge.dashed) {
        var flow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        flow.setAttribute('d', d);
        flow.setAttribute('fill', 'none');
        flow.setAttribute('stroke', '#ffffff');
        flow.setAttribute('stroke-width', '2');
        flow.setAttribute('stroke-linecap', 'round');
        flow.setAttribute('stroke-dasharray', '4 18');
        flow.setAttribute('class', 'dg-edge-flow');
        flow.setAttribute('opacity', '0.55');
        var anim = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
        anim.setAttribute('attributeName', 'stroke-dashoffset');
        anim.setAttribute('values', '0;-44');
        anim.setAttribute('dur', '1.4s');
        anim.setAttribute('repeatCount', 'indefinite');
        flow.appendChild(anim);
        g.appendChild(flow);
      }

      if (edge.label) {
        var tx = (p1.x + p2.x) / 2;
        var ty = (p1.y + p2.y) / 2 - 10;
        var labelBg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        labelBg.setAttribute('x', tx - 36);
        labelBg.setAttribute('y', ty - 14);
        labelBg.setAttribute('width', 72);
        labelBg.setAttribute('height', 20);
        labelBg.setAttribute('rx', '6');
        labelBg.setAttribute('class', 'dg-edge-label-bg');
        g.appendChild(labelBg);
        var label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', tx);
        label.setAttribute('y', ty);
        label.setAttribute('text-anchor', 'middle');
        label.setAttribute('class', 'dg-edge-label');
        label.textContent = edge.label;
        g.appendChild(label);
      }

      var hit = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      hit.setAttribute('d', d);
      hit.setAttribute('fill', 'none');
      hit.setAttribute('stroke', 'transparent');
      hit.setAttribute('stroke-width', '18');
      hit.setAttribute('class', 'dg-edge-hit');
      g.appendChild(hit);

      self.edgesLayer.appendChild(g);
    });

    this.state.nodes.forEach(function(node) {
      self.nodesLayer.appendChild(self._renderNode(node));
    });

    this._renderMinimap();
  };

  DiagramEditor.prototype._bezierControlPoints = function(x1, y1, x2, y2, fromPort, toPort) {
    var off = Math.max(48, Math.hypot(x2 - x1, y2 - y1) * 0.38);
    var cx1 = x1, cy1 = y1, cx2 = x2, cy2 = y2;
    if (fromPort === 'right') cx1 += off;
    else if (fromPort === 'left') cx1 -= off;
    else if (fromPort === 'bottom') cy1 += off;
    else if (fromPort === 'top') cy1 -= off;
    else cx1 += off * 0.5;
    if (toPort === 'right') cx2 += off;
    else if (toPort === 'left') cx2 -= off;
    else if (toPort === 'bottom') cy2 += off;
    else if (toPort === 'top') cy2 -= off;
    else cx2 -= off * 0.5;
    return { cx1: cx1, cy1: cy1, cx2: cx2, cy2: cy2 };
  };

  DiagramEditor.prototype._expandBounds = function(bounds, x, y, margin) {
    margin = margin || 0;
    bounds.minX = Math.min(bounds.minX, x - margin);
    bounds.minY = Math.min(bounds.minY, y - margin);
    bounds.maxX = Math.max(bounds.maxX, x + margin);
    bounds.maxY = Math.max(bounds.maxY, y + margin);
  };

  DiagramEditor.prototype._fullContentBBox = function() {
    if (!this.state.nodes.length) return null;

    var self = this;
    var bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

    this.state.nodes.forEach(function(n) {
      self._expandBounds(bounds, n.x, n.y, 8);
      self._expandBounds(bounds, n.x + n.w, n.y + n.h, 8);
    });

    this.state.edges.forEach(function(edge) {
      var from = self._node(edge.from);
      var to = self._node(edge.to);
      if (!from || !to) return;
      var fp = edge.fromPort || 'right';
      var tp = edge.toPort || 'left';
      var p1 = self._portPoint(from, fp);
      var p2 = self._portPoint(to, tp);
      var ctrl = self._bezierControlPoints(p1.x, p1.y, p2.x, p2.y, fp, tp);

      self._expandBounds(bounds, p1.x, p1.y, 10);
      self._expandBounds(bounds, p2.x, p2.y, 18);
      self._expandBounds(bounds, ctrl.cx1, ctrl.cy1, 12);
      self._expandBounds(bounds, ctrl.cx2, ctrl.cy2, 12);

      for (var t = 0; t <= 1.001; t += 0.12) {
        var mt = 1 - t;
        var bx = mt * mt * mt * p1.x + 3 * mt * mt * t * ctrl.cx1 + 3 * mt * t * t * ctrl.cx2 + t * t * t * p2.x;
        var by = mt * mt * mt * p1.y + 3 * mt * mt * t * ctrl.cy1 + 3 * mt * t * t * ctrl.cy2 + t * t * t * p2.y;
        self._expandBounds(bounds, bx, by, 8);
      }

      if (edge.label) {
        var tx = (p1.x + p2.x) / 2;
        var ty = (p1.y + p2.y) / 2 - 10;
        self._expandBounds(bounds, tx - 40, ty - 16, 0);
        self._expandBounds(bounds, tx + 40, ty + 8, 0);
      }
    });

    return {
      x: bounds.minX,
      y: bounds.minY,
      w: bounds.maxX - bounds.minX,
      h: bounds.maxY - bounds.minY
    };
  };

  DiagramEditor.prototype._shapeShine = function(node) {
    var x = node.x, y = node.y, w = node.w, h = node.h;
    if (node.type === 'start' || node.type === 'end') {
      return '<ellipse cx="' + (x + w / 2) + '" cy="' + (y + h * 0.28) + '" rx="' + (w * 0.38) + '" ry="' + (h * 0.22) + '" fill="url(#dg-shine)" opacity="0.55" pointer-events="none"/>';
    }
    if (node.type === 'decision') {
      return '<polygon points="' + (x + w / 2) + ',' + (y + 6) + ' ' + (x + w - 10) + ',' + (y + h / 2) + ' ' + (x + w / 2) + ',' + (y + h / 2) + ' ' + x + ',' + (y + h / 2) + '" fill="url(#dg-shine)" opacity="0.4" pointer-events="none"/>';
    }
    if (node.type === 'text') return '';
    return '<rect x="' + (x + 3) + '" y="' + (y + 3) + '" width="' + (w - 6) + '" height="' + Math.max(10, h * 0.38) + '" rx="8" fill="url(#dg-shine)" opacity="0.42" pointer-events="none"/>';
  };

  DiagramEditor.prototype._shapeSvg = function(node) {
    var x = node.x, y = node.y, w = node.w, h = node.h;
    var stroke = node.stroke;
    var fill = 'url(#dg-grad-' + node.type + ')';
    var sw = this.state.selected === node.id ? 3.5 : 2.5;
    var filter = this.state.selected === node.id
      ? ' filter="url(#dg-node-glow)"'
      : ' filter="url(#dg-node-depth)"';
    var shine = this._shapeShine(node);

    switch (node.type) {
      case 'start':
      case 'end':
        return '<ellipse cx="' + (x + w / 2) + '" cy="' + (y + h / 2) + '" rx="' + (w / 2) + '" ry="' + (h / 2) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' + shine;
      case 'decision':
        return '<polygon points="' + (x + w / 2) + ',' + y + ' ' + (x + w) + ',' + (y + h / 2) + ' ' + (x + w / 2) + ',' + (y + h) + ' ' + x + ',' + (y + h / 2) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' + shine;
      case 'data':
        return '<polygon points="' + (x + 18) + ',' + y + ' ' + (x + w) + ',' + y + ' ' + (x + w - 18) + ',' + (y + h) + ' ' + x + ',' + (y + h) + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' + shine;
      case 'document':
        return '<path d="M' + x + ' ' + y + ' h' + w + ' v' + (h - 14) + ' q0 14 -14 14 h-' + (w - 28) + ' q-14 0 -14 -14 z" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' + shine;
      case 'database':
        var rx = w / 2, ry = 12;
        return '<ellipse cx="' + (x + w / 2) + '" cy="' + (y + ry) + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' +
          '<rect x="' + x + '" y="' + (y + ry) + '" width="' + w + '" height="' + (h - ry * 2) + '" fill="' + fill + '" stroke="none"/>' +
          '<ellipse cx="' + (x + w / 2) + '" cy="' + (y + h - ry) + '" rx="' + rx + '" ry="' + ry + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
          '<line x1="' + x + '" y1="' + (y + ry) + '" x2="' + x + '" y2="' + (y + h - ry) + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>' +
          '<line x1="' + (x + w) + '" y1="' + (y + ry) + '" x2="' + (x + w) + '" y2="' + (y + h - ry) + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      case 'note':
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' +
          '<polygon points="' + (x + w - 24) + ',' + (y + h) + ' ' + (x + w) + ',' + (y + h) + ' ' + (x + w) + ',' + (y + h - 24) + '" fill="' + stroke + '" opacity="0.5"/>';
      case 'text':
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.9"' + filter + '/>';
      case 'subprocess':
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="10" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' +
          '<rect x="' + (x + 6) + '" y="' + (y + 6) + '" width="' + (w - 12) + '" height="' + (h - 12) + '" rx="8" fill="none" stroke="' + stroke + '" stroke-width="1" opacity="0.5"/>' + shine;
      default:
        return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="12" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + filter + '/>' + shine;
    }
  };

  DiagramEditor.prototype._renderNode = function(node) {
    var self = this;
    var g = this._g('dg-node' + (this.state.selected === node.id ? ' selected' : ''));
    g.setAttribute('data-id', node.id);
    g.setAttribute('transform', 'translate(0,0)');

    var inner = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    inner.innerHTML = this._shapeSvg(node);

    var text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', node.x + node.w / 2);
    text.setAttribute('y', node.y + node.h / 2);
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('fill', node.textColor || '#e2e8f0');
    text.setAttribute('font-size', node.fontSize || 14);
    text.setAttribute('class', 'dg-node-text');
    text.setAttribute('pointer-events', 'none');
    text.textContent = node.text;

    var hitRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    hitRect.setAttribute('x', node.x);
    hitRect.setAttribute('y', node.y);
    hitRect.setAttribute('width', node.w);
    hitRect.setAttribute('height', node.h);
    hitRect.setAttribute('fill', 'transparent');
    hitRect.setAttribute('class', 'dg-node-hit');

    g.appendChild(inner);
    g.appendChild(text);
    g.appendChild(hitRect);

    PORTS.forEach(function(port) {
      var p = self._portPoint(node, port);
      var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', p.x);
      c.setAttribute('cy', p.y);
      c.setAttribute('r', 7);
      c.setAttribute('class', 'dg-port');
      c.setAttribute('data-node', node.id);
      c.setAttribute('data-port', port);
      c.setAttribute('stroke', node.stroke || '#60a5fa');
      g.appendChild(c);
    });

    return g;
  };

  DiagramEditor.prototype._getMinimapLayout = function() {
    var bbox = this._fullContentBBox();
    if (!bbox) return null;
    var pad = 24;
    var minX = bbox.x - pad;
    var minY = bbox.y - pad;
    var bw = bbox.w + pad * 2;
    var bh = bbox.h + pad * 2;
    var scale = Math.min(160 / bw, 100 / bh);
    return { minX: minX, minY: minY, bw: bw, bh: bh, scale: scale };
  };

  DiagramEditor.prototype._renderMinimap = function() {
    var canvas = this.minimap.querySelector('canvas');
    var viewportEl = this.minimap.querySelector('.dg-minimap-viewport');
    if (!canvas) return;

    var ctx = canvas.getContext('2d');
    canvas.width = 160;
    canvas.height = 100;
    ctx.clearRect(0, 0, 160, 100);

    if (!this.state.nodes.length) {
      this.minimapBounds = null;
      this.minimap.classList.add('hidden');
      if (viewportEl) viewportEl.style.display = 'none';
      return;
    }

    var layout = this._getMinimapLayout();
    if (!layout) return;
    this.minimapBounds = layout;

    ctx.fillStyle = 'rgba(10, 14, 22, 0.95)';
    ctx.fillRect(0, 0, 160, 100);

    this.state.nodes.forEach(function(n) {
      ctx.fillStyle = n.stroke || '#4f8cff';
      ctx.globalAlpha = 0.9;
      ctx.fillRect(
        (n.x - layout.minX) * layout.scale,
        (n.y - layout.minY) * layout.scale,
        Math.max(5, n.w * layout.scale),
        Math.max(4, n.h * layout.scale)
      );
    });
    ctx.globalAlpha = 1;

    if (viewportEl) {
      var rect = this.wrap.getBoundingClientRect();
      var v = this.state.viewport;
      var inv = 1 / v.scale;
      var wx = -v.x * inv;
      var wy = -v.y * inv;
      var ww = rect.width * inv;
      var wh = rect.height * inv;
      viewportEl.style.display = 'block';
      viewportEl.style.left = ((wx - layout.minX) * layout.scale) + 'px';
      viewportEl.style.top = ((wy - layout.minY) * layout.scale) + 'px';
      viewportEl.style.width = Math.max(12, ww * layout.scale) + 'px';
      viewportEl.style.height = Math.max(10, wh * layout.scale) + 'px';
    }

    this.minimap.classList.remove('hidden');
  };

  DiagramEditor.prototype._onMinimapClick = function(e) {
    if (!this.minimapBounds || !this.state.nodes.length) return;
    var layout = this.minimapBounds;
    var rect = this.minimap.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var worldX = layout.minX + mx / layout.scale;
    var worldY = layout.minY + my / layout.scale;
    var panel = this.wrap.getBoundingClientRect();
    var v = this.state.viewport;
    v.x = panel.width / 2 - worldX * v.scale;
    v.y = panel.height / 2 - worldY * v.scale;
    this._updateViewport();
  };

  DiagramEditor.prototype._hitTarget = function(e) {
    var el = e.target;
    if (el.classList && el.classList.contains('dg-port')) {
      return { kind: 'port', nodeId: el.getAttribute('data-node'), port: el.getAttribute('data-port') };
    }
    if (el.classList && el.classList.contains('dg-edge-hit')) {
      return { kind: 'edge', id: el.parentNode.getAttribute('data-id') };
    }
    var nodeG = el.closest ? el.closest('.dg-node') : null;
    if (nodeG) return { kind: 'node', id: nodeG.getAttribute('data-id') };
    return { kind: 'canvas' };
  };

  DiagramEditor.prototype._onMouseDown = function(e) {
    if (this.state.readOnly) return;
    if (this.inlineEditor) return;
    if (e.button === 1 || this.state.tool === 'pan' || this.spacePan) {
      this.isPanning = true;
      this.panStart = { x: e.clientX, y: e.clientY, vx: this.state.viewport.x, vy: this.state.viewport.y };
      e.preventDefault();
      return;
    }

    var hit = this._hitTarget(e);

    if (hit.kind === 'port' && (this.state.tool === 'connect' || this.state.tool === 'select')) {
      if (!this.state.connecting) {
        this.state.connecting = { nodeId: hit.nodeId, port: hit.port };
        this.selectNode(hit.nodeId);
      } else if (this.state.connecting.nodeId !== hit.nodeId) {
        this.addEdge(this.state.connecting.nodeId, hit.nodeId, this.state.connecting.port, hit.port);
        this.state.connecting = null;
        this.tempPath.setAttribute('d', '');
      }
      return;
    }

    if (this.state.tool === 'connect' || (this.state.connecting && hit.kind === 'port')) {
      return;
    }

    if (hit.kind === 'edge') {
      this.selectEdge(hit.id);
      return;
    }

    if (hit.kind === 'node') {
      this.selectNode(hit.id);
      var node = this._node(hit.id);
      var world = this._clientToWorld(e.clientX, e.clientY);
      this.clickCandidate = { nodeId: hit.id, x: e.clientX, y: e.clientY };
      this.dragMoved = false;
      this.pendingDrag = {
        nodeId: hit.id,
        offset: { x: world.x - node.x, y: world.y - node.y }
      };
      return;
    }

    if (hit.kind === 'canvas') {
      if (this.state.connecting) {
        this.state.connecting = null;
        this.tempPath.setAttribute('d', '');
      }
    }
    this.clearSelection();
  };

  DiagramEditor.prototype._onMouseMove = function(e) {
    if (this.isPanning && this.panStart) {
      var v = this.state.viewport;
      v.x = this.panStart.vx + (e.clientX - this.panStart.x);
      v.y = this.panStart.vy + (e.clientY - this.panStart.y);
      this._updateViewport();
      return;
    }

    if (this.pendingDrag && !this.dragNode && this.clickCandidate) {
      var dist = Math.hypot(e.clientX - this.clickCandidate.x, e.clientY - this.clickCandidate.y);
      if (dist > 5) {
        this.dragNode = this.pendingDrag.nodeId;
        this.dragOffset = this.pendingDrag.offset;
        this.dragMoved = true;
      }
    }

    if (this.dragNode) {
      var node = this._node(this.dragNode);
      if (!node) return;
      var world = this._clientToWorld(e.clientX, e.clientY);
      node.x = snap(world.x - this.dragOffset.x, this.state.gridSize, this.state.snapGrid);
      node.y = snap(world.y - this.dragOffset.y, this.state.gridSize, this.state.snapGrid);
      this.render();
      return;
    }

    if (this.state.connecting) {
      var from = this._node(this.state.connecting.nodeId);
      if (!from) return;
      var p1 = this._portPoint(from, this.state.connecting.port);
      var p2 = this._clientToWorld(e.clientX, e.clientY);
      this.tempPath.setAttribute('d', this._edgePath(p1.x, p1.y, p2.x, p2.y, this.state.connecting.port, null));
      return;
    }
  };

  DiagramEditor.prototype._onMouseUp = function(e) {
    this.isPanning = false;
    this.panStart = null;

    if (this.clickCandidate && !this.dragMoved && !this.state.connecting &&
        this.state.tool === 'select' && !this.state.readOnly && !this.inlineEditor) {
      this._startInlineEdit(this.clickCandidate.nodeId);
    }

    if (this.dragNode) {
      this.dragNode = null;
      this.pushHistory();
    }

    this.pendingDrag = null;
    this.clickCandidate = null;
    this.dragMoved = false;
  };

  DiagramEditor.prototype._onDblClick = function(e) {
    var hit = this._hitTarget(e);
    if (hit.kind !== 'node') return;
    e.preventDefault();
    this._startInlineEdit(hit.id);
  };

  DiagramEditor.prototype._onWheel = function(e) {
    e.preventDefault();
    var delta = e.deltaY > 0 ? -0.08 : 0.08;
    this.zoom(delta, e.clientX, e.clientY);
  };

  DiagramEditor.prototype.dropShapeAt = function(type, clientX, clientY) {
    var world = this._clientToWorld(clientX, clientY);
    return this.addNode(type, world.x - (NODE_DEFAULTS[type] || NODE_DEFAULTS.process).w / 2, world.y - (NODE_DEFAULTS[type] || NODE_DEFAULTS.process).h / 2);
  };

  DiagramEditor.prototype.exportSvgElement = function(options) {
    options = options || {};
    var exportScale = options.scale || 2;
    var bbox = this._fullContentBBox() || { x: 0, y: 0, w: 800, h: 600 };
    var pad = Math.max(64, Math.round(Math.max(bbox.w, bbox.h) * 0.06));

    var cloneSvg = this.svg.cloneNode(true);
    var tempLayer = cloneSvg.querySelector('.dg-temp-layer');
    if (tempLayer) tempLayer.innerHTML = '';
    var gridLayer = cloneSvg.querySelector('.dg-grid-layer');
    if (gridLayer) gridLayer.innerHTML = '';

    var viewportG = cloneSvg.querySelector('.dg-viewport');
    if (viewportG) viewportG.setAttribute('transform', 'translate(0,0) scale(1)');

    cloneSvg.querySelectorAll('.dg-port').forEach(function(el) { el.remove(); });
    cloneSvg.querySelectorAll('.dg-node-hit, .dg-edge-hit').forEach(function(el) { el.remove(); });

    var vbX = bbox.x - pad;
    var vbY = bbox.y - pad;
    var vbW = bbox.w + pad * 2;
    var vbH = bbox.h + pad * 2;

    var bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', vbX);
    bg.setAttribute('y', vbY);
    bg.setAttribute('width', vbW);
    bg.setAttribute('height', vbH);
    bg.setAttribute('fill', '#0f1117');
    bg.setAttribute('rx', '12');
    if (viewportG) {
      cloneSvg.insertBefore(bg, viewportG);
    } else {
      cloneSvg.appendChild(bg);
    }

    cloneSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    cloneSvg.setAttribute('viewBox', vbX + ' ' + vbY + ' ' + vbW + ' ' + vbH);
    cloneSvg.setAttribute('width', Math.ceil(vbW * exportScale));
    cloneSvg.setAttribute('height', Math.ceil(vbH * exportScale));
    cloneSvg.removeAttribute('style');
    return cloneSvg;
  };

  DiagramEditor.prototype._contentBBox = function() {
    return this._fullContentBBox() || { x: 0, y: 0, w: 800, h: 600 };
  };

  DiagramEditor.prototype.exportPng = function() {
    var svgEl = this.exportSvgElement({ scale: 2 });
    var serializer = new XMLSerializer();
    var svgStr = '<?xml version="1.0" encoding="UTF-8"?>' + serializer.serializeToString(svgEl);
    return new Promise(function(resolve, reject) {
      var img = new Image();
      var blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      img.onload = function() {
        var canvas = document.createElement('canvas');
        canvas.width = parseInt(svgEl.getAttribute('width'), 10) || 800;
        canvas.height = parseInt(svgEl.getAttribute('height'), 10) || 600;
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#0f1117';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = reject;
      img.src = url;
    });
  };

  DiagramEditor.prototype.exportPdf = function(title) {
    var self = this;
    title = title || 'Diagrama';
    return this.exportPng().then(function(png) {
      if (!global.jspdf || !global.jspdf.jsPDF) {
        throw new Error('Biblioteca PDF não carregada');
      }
      var img = new Image();
      return new Promise(function(resolve, reject) {
        img.onload = function() {
          var pdf = new global.jspdf.jsPDF({
            orientation: img.width > img.height ? 'landscape' : 'portrait',
            unit: 'pt',
            format: 'a4'
          });
          var pageW = pdf.internal.pageSize.getWidth();
          var pageH = pdf.internal.pageSize.getHeight();
          var margin = 36;
          var maxW = pageW - margin * 2;
          var maxH = pageH - margin * 2 - 24;
          var ratio = Math.min(maxW / img.width, maxH / img.height);
          var w = img.width * ratio;
          var h = img.height * ratio;
          pdf.setFontSize(14);
          pdf.text(title, margin, 28);
          pdf.addImage(png, 'PNG', (pageW - w) / 2, 40, w, h);
          pdf.save(title.replace(/[^\w\s\-]/g, '').trim() + '.pdf');
          resolve();
        };
        img.onerror = reject;
        img.src = png;
      });
    });
  };

  DiagramEditor.prototype.setReadOnly = function(ro) {
    this.state.readOnly = ro;
    this.wrap.classList.toggle('dg-readonly', ro);
  };

  global.DiagramEditor = DiagramEditor;
  global.DiagramEditorShapes = Object.keys(NODE_DEFAULTS);
})(window);
