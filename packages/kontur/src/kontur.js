// Kontur design system, vendored from the Thruput Design System bundle (format 4).
// The bundle expects window.React and writes window.Kontur; a local "window" stands in for both.
import React from "react";
const window = { React, Kontur: {} };
/* @ds-bundle: {"format":4,"namespace":"Kontur","components":[{"name":"AppHeader"},{"name":"Button"},{"name":"Icon"},{"name":"Kbd"},{"name":"Input"},{"name":"Switch"},{"name":"Tabs"},{"name":"Badge"},{"name":"Status"},{"name":"Callout"},{"name":"Meter"},{"name":"Card"},{"name":"Table"},{"name":"Stat"},{"name":"Hash"},{"name":"Code"},{"name":"Textarea"},{"name":"Select"},{"name":"Checkbox"},{"name":"RadioGroup"},{"name":"Tooltip"},{"name":"Menu"},{"name":"Dialog"},{"name":"Toast"},{"name":"Banner"},{"name":"Spinner"},{"name":"Skeleton"},{"name":"EmptyState"},{"name":"Steps"},{"name":"Breadcrumbs"},{"name":"Pagination"},{"name":"Sidebar"},{"name":"Accordion"},{"name":"KeyValue"},{"name":"Identicon"},{"name":"Timeline"},{"name":"Tree"},{"name":"BarChart"}]} */
(function () {
  var React = window.React;
  var h = React.createElement;
  var P = "knt-";

  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(" "); }
  function rest(props, omit) {
    var o = {};
    for (var k in props) if (k !== "children" && omit.indexOf(k) < 0) o[k] = props[k];
    return o;
  }

  var ICONS = {
    check: [["path", { d: "M5 12.5l4.5 4.5L19 7" }]],
    x: [["path", { d: "M6.5 6.5l11 11M17.5 6.5l-11 11" }]],
    clock: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M12 7.5V12l3 2" }]],
    info: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M12 11v5.5M12 7.75v.5" }]],
    alert: [["path", { d: "M12 4.2l8.6 15.3H3.4z" }], ["path", { d: "M12 10v4.2M12 16.9v.4" }]],
    slash: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M6.2 17.8L17.8 6.2" }]],
    copy: [["rect", { x: 8.5, y: 8.5, width: 11, height: 11, rx: 2 }], ["path", { d: "M15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" }]],
    search: [["circle", { cx: 11, cy: 11, r: 6.5 }], ["path", { d: "M16 16l4 4" }]],
    arrow: [["path", { d: "M4.5 12h15M13.5 6l6 6-6 6" }]],
    play: [["path", { d: "M7.5 5.5l11 6.5-11 6.5z" }]],
    plus: [["path", { d: "M12 5v14M5 12h14" }]],
    block: [["rect", { x: 4.5, y: 4.5, width: 15, height: 15, rx: 2 }], ["path", { d: "M4.5 9.5h15M9.5 9.5v10" }]],
    terminal: [["path", { d: "M5 7l5 5-5 5M12.5 17h6.5" }]],
    home: [["path", { d: "M4.5 11L12 4.5l7.5 6.5" }], ["path", { d: "M6.5 9.5v10h11v-10" }], ["path", { d: "M10 19.5v-5h4v5" }]]
  };

  function Icon(p) {
    var size = p.size || 16;
    var parts = ICONS[p.name] || [];
    return h("svg", {
      className: cx(P + "icon", p.className), width: size, height: size, viewBox: "0 0 24 24",
      fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round",
      "aria-hidden": p.label ? undefined : true, role: p.label ? "img" : undefined,
      "aria-label": p.label, focusable: "false"
    }, parts.map(function (e, i) { return h(e[0], Object.assign({ key: i }, e[1])); }));
  }
  Icon.names = Object.keys(ICONS);

  function Button(p) {
    var v = p.variant || "primary", s = p.size || "md";
    var o = rest(p, ["variant", "size", "icon", "iconRight", "className"]);
    var iconOnly = !p.children && (p.icon || p.iconRight);
    var isz = s === "lg" ? 18 : s === "sm" ? 14 : 16;
    return h("button", Object.assign({ type: "button" }, o, {
      className: cx(P + "btn", P + "btn--" + v, P + "btn--" + s, iconOnly && P + "btn--icon", p.className)
    }),
      p.icon ? h(Icon, { name: p.icon, size: isz }) : null,
      p.children ? h("span", { className: P + "btn__label" }, p.children) : null,
      p.iconRight ? h(Icon, { name: p.iconRight, size: isz }) : null);
  }

  function Kbd(p) { return h("kbd", { className: cx(P + "kbd", p.className) }, p.children); }

  function Badge(p) {
    var t = p.tone || "neutral";
    return h("span", { className: cx(P + "badge", P + "badge--" + t, p.className) },
      p.dot ? h("span", { className: P + "badge__dot", "aria-hidden": true }) : null, p.children);
  }

  var STATUS = {
    success: { icon: "check", label: "Succeeded" },
    failed: { icon: "x", label: "Failed" },
    pending: { icon: "clock", label: "Pending" },
    excluded: { icon: "slash", label: "Excluded" },
    info: { icon: "info", label: "Info" }
  };
  function Status(p) {
    var s = STATUS[p.state] ? p.state : "info", d = STATUS[s];
    return h("span", { className: cx(P + "status", P + "status--" + s, p.size === "sm" && P + "status--sm", p.className) },
      h("span", { className: P + "status__glyph" }, h(Icon, { name: d.icon, size: p.size === "sm" ? 11 : 13 })),
      h("span", { className: P + "status__text" }, p.children || d.label));
  }

  function Input(p) {
    var id = React.useId();
    var o = rest(p, ["label", "hint", "error", "icon", "mono", "className", "size", "end"]);
    var msgId = id + "-msg";
    return h("div", { className: cx(P + "field", p.error && P + "field--error", p.className) },
      p.label ? h("label", { className: P + "field__label", htmlFor: id }, p.label) : null,
      h("div", { className: cx(P + "field__control", p.size === "sm" && P + "field__control--sm", p.size === "lg" && P + "field__control--lg") },
        p.icon ? h(Icon, { name: p.icon, className: P + "field__icon" }) : null,
        h("input", Object.assign({
          id: id, className: cx(P + "input", p.mono && P + "input--mono"),
          "aria-invalid": p.error ? true : undefined,
          "aria-describedby": (p.error || p.hint) ? msgId : undefined
        }, o)),
        p.end ? h("span", { className: P + "field__end" }, p.end) : null),
      p.error ? h("p", { id: msgId, className: P + "field__error" }, h(Icon, { name: "alert", size: 14 }), h("span", null, p.error))
        : p.hint ? h("p", { id: msgId, className: P + "field__hint" }, p.hint) : null);
  }

  function Switch(p) {
    var st = React.useState(!!p.defaultChecked);
    var on = p.checked != null ? p.checked : st[0];
    var id = React.useId();
    function toggle() {
      if (p.disabled) return;
      if (p.checked == null) st[1](!on);
      if (p.onChange) p.onChange(!on);
    }
    return h("div", { className: cx(P + "switch", p.className) },
      h("button", { type: "button", role: "switch", "aria-checked": on, id: id, disabled: p.disabled, className: P + "switch__track", onClick: toggle },
        h("span", { className: P + "switch__thumb" })),
      p.label ? h("label", { htmlFor: id, className: P + "switch__label" }, p.label,
        p.hint ? h("span", { className: P + "switch__hint" }, p.hint) : null) : null);
  }

  function Tabs(p) {
    var items = p.items || [];
    var st = React.useState(p.defaultValue || (items[0] && items[0].id));
    var val = p.value != null ? p.value : st[0];
    var refs = React.useRef([]);
    function select(id) { if (p.value == null) st[1](id); if (p.onChange) p.onChange(id); }
    function onKey(e, i) {
      var n = items.length;
      var j = e.key === "ArrowRight" ? (i + 1) % n : e.key === "ArrowLeft" ? (i - 1 + n) % n : e.key === "Home" ? 0 : e.key === "End" ? n - 1 : -1;
      if (j < 0) return;
      e.preventDefault(); select(items[j].id);
      if (refs.current[j]) refs.current[j].focus();
    }
    return h("div", { className: cx(P + "tabs", p.className), role: "tablist", "aria-label": p.label },
      items.map(function (it, i) {
        var sel = it.id === val;
        return h("button", {
          key: it.id, ref: function (el) { refs.current[i] = el; }, type: "button", role: "tab",
          "aria-selected": sel, tabIndex: sel ? 0 : -1, className: P + "tab",
          onClick: function () { select(it.id); }, onKeyDown: function (e) { onKey(e, i); }
        }, it.label, it.count != null ? h("span", { className: P + "tab__count" }, it.count) : null);
      }));
  }

  var CALLOUT_ICON = { info: "info", success: "check", warning: "alert", danger: "x" };
  function Callout(p) {
    var t = CALLOUT_ICON[p.tone] ? p.tone : "info";
    return h("div", { className: cx(P + "callout", P + "callout--" + t, p.className), role: t === "danger" ? "alert" : "note" },
      h("span", { className: P + "callout__icon" }, h(Icon, { name: CALLOUT_ICON[t], size: 18 })),
      h("div", { className: P + "callout__content" },
        p.title ? h("p", { className: P + "callout__title" }, p.title) : null,
        p.children ? h("div", { className: P + "callout__body" }, p.children) : null,
        p.actions ? h("div", { className: P + "callout__actions" }, p.actions) : null));
  }

  function Meter(p) {
    var max = p.max || 100, v = Math.max(0, Math.min(max, p.value || 0)), pct = v / max * 100;
    var tone = p.tone || (p.warnAt != null && v >= p.warnAt ? "warning" : "default");
    return h("div", { className: cx(P + "meter", P + "meter--" + tone, p.className) },
      h("div", { className: P + "meter__head" },
        h("span", { className: P + "meter__label" }, p.label),
        h("span", { className: P + "meter__value" }, p.valueText || (Math.round(pct) + "%"))),
      h("div", {
        className: P + "meter__track", role: "meter", "aria-valuemin": 0, "aria-valuemax": max, "aria-valuenow": v,
        "aria-valuetext": p.valueText, "aria-label": typeof p.label === "string" ? p.label : undefined
      }, h("span", { className: P + "meter__fill", style: { width: pct + "%" } })));
  }

  function Card(p) {
    var o = rest(p, ["title", "description", "actions", "footer", "className", "flush"]);
    return h("section", Object.assign({ className: cx(P + "card", p.flush && P + "card--flush", p.className) }, o),
      (p.title || p.actions) ? h("header", { className: P + "card__head" },
        h("div", { className: P + "card__heading" },
          p.title ? h("h3", { className: P + "card__title" }, p.title) : null,
          p.description ? h("p", { className: P + "card__desc" }, p.description) : null),
        p.actions ? h("div", { className: P + "card__actions" }, p.actions) : null) : null,
      p.children ? h("div", { className: P + "card__body" }, p.children) : null,
      p.footer ? h("footer", { className: P + "card__foot" }, p.footer) : null);
  }

  function Table(p) {
    var cols = p.columns || [], rows = p.rows || [];
    return h("div", { className: cx(P + "table-wrap", p.className) },
      h("table", { className: cx(P + "table", p.dense && P + "table--dense") },
        p.caption ? h("caption", null, p.caption) : null,
        h("thead", null, h("tr", null, cols.map(function (c) {
          return h("th", { key: c.key, scope: "col", className: cx(c.align === "right" && P + "num") }, c.label);
        }))),
        h("tbody", null, rows.map(function (r, i) {
          return h("tr", { key: r.key || i, "aria-selected": r.selected ? true : undefined }, cols.map(function (c) {
            var v = c.render ? c.render(r) : r[c.key];
            return h("td", { key: c.key, className: cx(c.align === "right" && P + "num", c.mono && P + "mono", c.muted && P + "muted") }, v);
          }));
        }))));
  }

  function Stat(p) {
    var d = p.delta;
    var dir = p.trend || (typeof d === "string" && /^[-\u2212]/.test(d) ? "down" : d ? "up" : "flat");
    return h("div", { className: cx(P + "stat", p.className) },
      h("div", { className: P + "stat__label" }, p.label),
      h("div", { className: P + "stat__value" }, p.value, p.unit ? h("span", { className: P + "stat__unit" }, p.unit) : null),
      (d || p.hint) ? h("div", { className: P + "stat__foot" },
        d ? h("span", { className: cx(P + "stat__delta", P + "stat__delta--" + dir) }, d) : null,
        p.hint ? h("span", { className: P + "stat__hint" }, p.hint) : null) : null);
  }

  function middle(v, head, tail) {
    if (!v || v.length <= head + tail + 1) return v;
    return v.slice(0, head) + "\u2026" + v.slice(-tail);
  }
  function Hash(p) {
    var head = p.head == null ? 6 : p.head, tail = p.tail == null ? 4 : p.tail;
    var st = React.useState(false);
    function copy() {
      try { navigator.clipboard.writeText(p.value); } catch (e) { /* clipboard unavailable */ }
      st[1](true); setTimeout(function () { st[1](false); }, 1400);
    }
    var text = p.full ? p.value : middle(p.value, head, tail);
    return h("span", { className: cx(P + "hash", p.className) },
      p.label ? h("span", { className: P + "hash__label" }, p.label) : null,
      h(p.href ? "a" : "span", { className: P + "hash__text", href: p.href, title: p.value }, text),
      p.copy === false ? null : h("button", {
        type: "button", className: cx(P + "hash__copy", st[0] && P + "hash__copy--done"), onClick: copy,
        "aria-label": st[0] ? "Copied" : "Copy " + (p.label || "value")
      }, h(Icon, { name: st[0] ? "check" : "copy", size: 14 })));
  }

  function Code(p) {
    if (!p.block) return h("code", { className: cx(P + "code", p.className) }, p.children);
    return h("figure", { className: cx(P + "codeblock", p.className) },
      p.title ? h("figcaption", { className: P + "codeblock__bar" },
        h("span", { className: P + "codeblock__title" }, p.title),
        p.lang ? h("span", { className: P + "codeblock__lang" }, p.lang) : null) : null,
      h("pre", null, h("code", null, p.children)));
  }

  function AppHeader(p) {
    var nav = p.nav || [];
    var style = p.accent ? { "--product-accent": "var(--" + p.accent + ")" } : undefined;
    return h("header", { className: cx(P + "appbar", p.className), style: style },
      h("a", { className: P + "appbar__brand", href: p.href || "#" },
        h("span", { className: P + "appbar__mark", "aria-hidden": true }, p.mark || String(p.product || "").slice(0, 2)),
        h("span", { className: P + "appbar__product" }, p.product)),
      nav.length ? h("nav", { className: P + "appbar__nav", "aria-label": "Main" }, nav.map(function (n, i) {
        return h("a", { key: i, href: n.href || "#", className: P + "appbar__link", "aria-current": n.active ? "page" : undefined }, n.label);
      })) : null,
      p.children ? h("div", { className: P + "appbar__end" }, p.children) : null);
  }

  window.Kontur = Object.assign(window.Kontur || {}, {
    AppHeader: AppHeader, Button: Button, Icon: Icon, Kbd: Kbd, Input: Input, Switch: Switch, Tabs: Tabs,
    Badge: Badge, Status: Status, Callout: Callout, Meter: Meter, Card: Card, Table: Table, Stat: Stat,
    Hash: Hash, Code: Code
  });
  // ---------------------------------------------------------------- Kontur: extended set
  Object.assign(ICONS, {
    minus: [["path", { d: "M6 12h12" }]],
    "chevron-down": [["path", { d: "M6 9.5l6 6 6-6" }]],
    "chevron-right": [["path", { d: "M9.5 6l6 6-6 6" }]],
    "chevron-left": [["path", { d: "M14.5 6l-6 6 6 6" }]],
    more: [["path", { d: "M5.5 12h.01M12 12h.01M18.5 12h.01" }]],
    file: [["path", { d: "M6.5 3.5h7l4 4v13h-11z" }], ["path", { d: "M13.5 3.5v4h4" }]],
    folder: [["path", { d: "M3.5 6.5h6l2 2h9v10h-17z" }]],
    wallet: [["path", { d: "M4 7.5h15.5v11H4z" }], ["path", { d: "M4 7.5l11-3v3" }], ["path", { d: "M15.5 13h.01" }]],
    coin: [["circle", { cx: 12, cy: 12, r: 8.5 }], ["path", { d: "M12 7v10M14.5 9.5h-3.25a1.75 1.75 0 0 0 0 3.5h1.5a1.75 1.75 0 0 1 0 3.5H9.5" }]],
    contract: [["path", { d: "M6.5 3.5h11v17h-11z" }], ["path", { d: "M9.5 8h5M9.5 12h5M9.5 16h2.5" }]],
    external: [["path", { d: "M10 5H5v14h14v-5" }], ["path", { d: "M14 4h6v6M20 4l-9 9" }]],
    refresh: [["path", { d: "M19 12a7 7 0 1 1-2.05-4.95" }], ["path", { d: "M19 4.5v4h-4" }]],
    trash: [["path", { d: "M5 7h14M9.5 7V4.5h5V7M7 7l1 12.5h8L17 7" }]],
    filter: [["path", { d: "M4 5.5h16l-6 7.5v5l-4 1.5V13z" }]],
    settings: [["circle", { cx: 12, cy: 12, r: 3 }], ["path", { d: "M12 3.5v2.5M12 18v2.5M3.5 12H6M18 12h2.5M6 6l1.8 1.8M16.2 16.2L18 18M6 18l1.8-1.8M16.2 7.8L18 6" }]]
  });
  Icon.names = Object.keys(ICONS);

  function fieldMsg(p, msgId) {
    return p.error ? h("p", { id: msgId, className: P + "field__error" }, h(Icon, { name: "alert", size: 14 }), h("span", null, p.error))
      : p.hint ? h("p", { id: msgId, className: P + "field__hint" }, p.hint) : null;
  }

  function Textarea(p) {
    var id = React.useId(), msgId = id + "-msg";
    var o = rest(p, ["label", "hint", "error", "mono", "className"]);
    return h("div", { className: cx(P + "field", p.error && P + "field--error", p.className) },
      p.label ? h("label", { className: P + "field__label", htmlFor: id }, p.label) : null,
      h("div", { className: cx(P + "field__control", P + "field__control--multi") },
        h("textarea", Object.assign({
          id: id, rows: 4, className: cx(P + "input", P + "textarea", p.mono && P + "input--mono"),
          "aria-invalid": p.error ? true : undefined, "aria-describedby": (p.error || p.hint) ? msgId : undefined
        }, o))),
      fieldMsg(p, msgId));
  }

  function Select(p) {
    var id = React.useId(), msgId = id + "-msg";
    var o = rest(p, ["label", "hint", "error", "options", "className", "size"]);
    return h("div", { className: cx(P + "field", p.error && P + "field--error", p.className) },
      p.label ? h("label", { className: P + "field__label", htmlFor: id }, p.label) : null,
      h("div", { className: cx(P + "field__control", P + "field__control--select", p.size === "sm" && P + "field__control--sm") },
        h("select", Object.assign({
          id: id, className: P + "select",
          "aria-invalid": p.error ? true : undefined, "aria-describedby": (p.error || p.hint) ? msgId : undefined
        }, o), (p.options || []).map(function (op) {
          var v = typeof op === "string" ? op : op.value;
          return h("option", { key: v, value: v, disabled: op.disabled }, typeof op === "string" ? op : op.label);
        })),
        h(Icon, { name: "chevron-down", className: P + "field__chevron" })),
      fieldMsg(p, msgId));
  }

  function Checkbox(p) {
    var id = React.useId();
    var ref = React.useRef(null);
    React.useEffect(function () { if (ref.current) ref.current.indeterminate = !!p.indeterminate; }, [p.indeterminate]);
    var o = rest(p, ["label", "hint", "className", "indeterminate"]);
    return h("div", { className: cx(P + "check", p.className) },
      h("span", { className: P + "check__box" },
        h("input", Object.assign({ ref: ref, id: id, type: "checkbox", className: P + "check__input" }, o)),
        h("span", { className: P + "check__mark", "aria-hidden": true }, h(Icon, { name: p.indeterminate ? "minus" : "check", size: 14 }))),
      p.label ? h("label", { htmlFor: id, className: P + "check__label" }, p.label,
        p.hint ? h("span", { className: P + "check__hint" }, p.hint) : null) : null);
  }

  function RadioGroup(p) {
    var base = React.useId();
    var st = React.useState(p.defaultValue);
    var val = p.value != null ? p.value : st[0];
    return h("fieldset", { className: cx(P + "radios", p.className), disabled: p.disabled },
      p.label ? h("legend", { className: P + "field__label" }, p.label) : null,
      (p.options || []).map(function (op) {
        var id = base + "-" + op.value;
        return h("div", { key: op.value, className: P + "check" },
          h("span", { className: cx(P + "check__box", P + "check__box--radio") },
            h("input", {
              id: id, type: "radio", name: p.name || base, value: op.value, checked: val === op.value, disabled: op.disabled,
              className: P + "check__input", onChange: function () { if (p.value == null) st[1](op.value); if (p.onChange) p.onChange(op.value); }
            }),
            h("span", { className: P + "radio__dot", "aria-hidden": true })),
          h("label", { htmlFor: id, className: P + "check__label" }, op.label,
            op.hint ? h("span", { className: P + "check__hint" }, op.hint) : null));
      }));
  }

  function Tooltip(p) {
    var id = React.useId();
    var st = React.useState(false);
    var child = React.isValidElement(p.children) ? React.cloneElement(p.children, { "aria-describedby": id }) : p.children;
    return h("span", {
      className: cx(P + "tip", p.open && P + "tip--open", st[0] && P + "tip--dismissed", P + "tip--" + (p.side || "top"), p.className),
      onKeyDown: function (e) { if (e.key === "Escape") st[1](true); },
      onMouseLeave: function () { st[1](false); }, onBlur: function () { st[1](false); }
    }, child, h("span", { role: "tooltip", id: id, className: P + "tip__bubble" }, p.content));
  }

  function Menu(p) {
    var st = React.useState(!!p.defaultOpen), open = st[0];
    var id = React.useId(), wrap = React.useRef(null), list = React.useRef(null);
    function close(refocus) {
      st[1](false);
      if (refocus && wrap.current) { var b = wrap.current.querySelector("button"); if (b) b.focus(); }
    }
    React.useEffect(function () {
      if (!open) return undefined;
      function onDoc(e) { if (wrap.current && !wrap.current.contains(e.target)) st[1](false); }
      document.addEventListener("mousedown", onDoc);
      return function () { document.removeEventListener("mousedown", onDoc); };
    }, [open]);
    function onKey(e) {
      var items = list.current ? Array.prototype.slice.call(list.current.querySelectorAll('[role="menuitem"]:not(:disabled)')) : [];
      var i = items.indexOf(document.activeElement);
      if (e.key === "Escape" && open) { e.preventDefault(); close(true); }
      else if (e.key === "ArrowDown" && items.length) { e.preventDefault(); (items[i + 1] || items[0]).focus(); }
      else if (e.key === "ArrowUp" && items.length) { e.preventDefault(); (items[i - 1] || items[items.length - 1]).focus(); }
    }
    var trigger = p.label
      ? h(Button, { variant: p.variant || "secondary", size: p.size, icon: p.icon, iconRight: "chevron-down", "aria-haspopup": "menu", "aria-expanded": open, "aria-controls": id, onClick: function () { st[1](!open); } }, p.label)
      : h(Button, { variant: p.variant || "secondary", size: p.size, icon: p.icon || "more", "aria-label": p.ariaLabel || "More actions", "aria-haspopup": "menu", "aria-expanded": open, "aria-controls": id, onClick: function () { st[1](!open); } });
    return h("div", { className: cx(P + "menu", p.className), ref: wrap, onKeyDown: onKey },
      trigger,
      open ? h("div", { id: id, role: "menu", ref: list, className: cx(P + "menu__list", p.align === "end" && P + "menu__list--end") },
        (p.items || []).map(function (it, i) {
          if (it.separator) return h("div", { key: i, role: "separator", className: P + "menu__sep" });
          return h("button", {
            key: i, type: "button", role: "menuitem", disabled: it.disabled, className: cx(P + "menu__item", it.danger && P + "menu__item--danger"),
            onClick: function () { if (it.onSelect) it.onSelect(); close(true); }
          }, it.icon ? h(Icon, { name: it.icon }) : h("span", { className: P + "menu__gap" }),
            h("span", { className: P + "menu__text" }, it.label),
            it.kbd ? h("span", { className: P + "menu__kbd" }, it.kbd) : null);
        })) : null);
  }

  function Dialog(p) {
    var id = React.useId(), panel = React.useRef(null);
    React.useEffect(function () {
      if (!p.open || p.inline) return undefined;
      var prev = document.activeElement, el = panel.current;
      var sel = 'button:not(:disabled), [href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])';
      if (el) { var f = el.querySelector(sel); (f || el).focus(); }
      function onKey(e) {
        if (e.key === "Escape" && p.onClose) { p.onClose(); return; }
        if (e.key !== "Tab" || !el) return;
        var all = Array.prototype.slice.call(el.querySelectorAll(sel));
        if (!all.length) return;
        if (e.shiftKey && document.activeElement === all[0]) { e.preventDefault(); all[all.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === all[all.length - 1]) { e.preventDefault(); all[0].focus(); }
      }
      document.addEventListener("keydown", onKey);
      return function () { document.removeEventListener("keydown", onKey); if (prev && prev.focus) prev.focus(); };
    }, [p.open, p.inline]);
    if (!p.open) return null;
    return h("div", { className: cx(P + "dialog", p.inline && P + "dialog--inline") },
      h("div", { className: P + "dialog__scrim", onClick: p.onClose }),
      h("div", {
        ref: panel, role: p.alert ? "alertdialog" : "dialog", "aria-modal": p.inline ? undefined : true, tabIndex: -1,
        "aria-labelledby": id + "-t", "aria-describedby": p.description ? id + "-d" : undefined,
        className: cx(P + "dialog__panel", p.size && P + "dialog__panel--" + p.size)
      },
        h("header", { className: P + "dialog__head" },
          h("h2", { id: id + "-t", className: P + "dialog__title" }, p.title),
          p.onClose ? h("button", { type: "button", className: P + "dialog__close", "aria-label": "Close", onClick: p.onClose }, h(Icon, { name: "x", size: 18 })) : null),
        p.description ? h("p", { id: id + "-d", className: P + "dialog__desc" }, p.description) : null,
        p.children ? h("div", { className: P + "dialog__body" }, p.children) : null,
        p.footer ? h("footer", { className: P + "dialog__foot" }, p.footer) : null));
  }

  function Toast(p) {
    var t = CALLOUT_ICON[p.tone] ? p.tone : "info";
    return h("div", { className: cx(P + "toast", P + "toast--" + t, p.className), role: t === "danger" ? "alert" : "status" },
      h("span", { className: P + "toast__icon" }, h(Icon, { name: CALLOUT_ICON[t], size: 16 })),
      h("div", { className: P + "toast__content" },
        p.title ? h("p", { className: P + "toast__title" }, p.title) : null,
        p.children ? h("div", { className: P + "toast__body" }, p.children) : null),
      p.action ? h("div", { className: P + "toast__action" }, p.action) : null,
      p.onClose ? h("button", { type: "button", className: P + "toast__close", "aria-label": "Dismiss", onClick: p.onClose }, h(Icon, { name: "x", size: 14 })) : null);
  }

  function Banner(p) {
    var t = CALLOUT_ICON[p.tone] ? p.tone : "info";
    return h("div", { className: cx(P + "banner", P + "banner--" + t, p.className), role: t === "danger" ? "alert" : "status" },
      h(Icon, { name: CALLOUT_ICON[t], size: 18 }),
      h("div", { className: P + "banner__text" }, p.children),
      p.action ? h("div", { className: P + "banner__action" }, p.action) : null,
      p.onClose ? h("button", { type: "button", className: P + "banner__close", "aria-label": "Dismiss", onClick: p.onClose }, h(Icon, { name: "x", size: 16 })) : null);
  }

  function Spinner(p) {
    var s = p.size || 18;
    return h("span", { className: cx(P + "spinner", p.className), role: "status" },
      h("span", { className: P + "spinner__box", "aria-hidden": true, style: { width: s, height: s } }),
      h("span", { className: p.label ? P + "spinner__label" : P + "sr" }, p.label || "Loading"));
  }

  function Skeleton(p) {
    if (p.lines) {
      var arr = [];
      for (var i = 0; i < p.lines; i++) arr.push(h("span", { key: i, className: P + "skeleton", style: { width: i === p.lines - 1 ? "60%" : "100%", height: 12 } }));
      return h("span", { className: cx(P + "skeleton-lines", p.className), "aria-hidden": true }, arr);
    }
    return h("span", { className: cx(P + "skeleton", p.className), "aria-hidden": true, style: { width: p.width || "100%", height: p.height || 16 } });
  }

  function Steps(p) {
    var items = p.items || [], cur = p.current || 0;
    return h("ol", { className: cx(P + "steps", p.vertical && P + "steps--vertical", p.className) }, items.map(function (it, i) {
      var state = it.state || (i < cur ? "done" : i === cur ? "current" : "todo");
      return h("li", { key: i, className: cx(P + "step", P + "step--" + state), "aria-current": state === "current" ? "step" : undefined },
        h("span", { className: P + "step__tile" },
          state === "done" ? h(Icon, { name: "check", size: 14 }) : state === "failed" ? h(Icon, { name: "x", size: 14 }) : String(i + 1)),
        h("span", { className: P + "step__text" },
          h("span", { className: P + "step__label" }, it.label,
            h("span", { className: P + "sr" }, state === "done" ? " (done)" : state === "failed" ? " (failed)" : state === "current" ? " (current)" : "")),
          it.description ? h("span", { className: P + "step__desc" }, it.description) : null));
    }));
  }

  function Breadcrumbs(p) {
    var items = p.items || [];
    return h("nav", { "aria-label": "Breadcrumb", className: cx(P + "crumbs", p.className) },
      h("ol", null, items.map(function (it, i) {
        var last = i === items.length - 1;
        return h("li", { key: i },
          last ? h("span", { "aria-current": "page", className: P + "crumbs__current" }, it.label) : h("a", { href: it.href || "#" }, it.label),
          last ? null : h(Icon, { name: "chevron-right", size: 14, className: P + "crumbs__sep" }));
      })));
  }

  function pagesFor(page, count) {
    var out = [], i;
    if (count <= 7) { for (i = 1; i <= count; i++) out.push(i); return out; }
    out.push(1);
    if (page > 3) out.push("gap-a");
    for (i = Math.max(2, page - 1); i <= Math.min(count - 1, page + 1); i++) out.push(i);
    if (page < count - 2) out.push("gap-b");
    out.push(count);
    return out;
  }
  function Pagination(p) {
    var st = React.useState(p.defaultPage || 1);
    var page = p.page != null ? p.page : st[0];
    function go(n) { if (p.page == null) st[1](n); if (p.onChange) p.onChange(n); }
    if (p.mode === "cursor") {
      return h("nav", { "aria-label": p.label || "Pagination", className: cx(P + "pager", P + "pager--cursor", p.className) },
        h(Button, { variant: "secondary", size: "sm", icon: "chevron-left", disabled: !p.hasNewer, onClick: p.onNewer }, p.newerLabel || "Newer"),
        p.summary ? h("span", { className: P + "pager__summary" }, p.summary) : null,
        h(Button, { variant: "secondary", size: "sm", iconRight: "chevron-right", disabled: !p.hasOlder, onClick: p.onOlder }, p.olderLabel || "Older"));
    }
    var count = p.pageCount || 1;
    return h("nav", { "aria-label": p.label || "Pagination", className: cx(P + "pager", p.className) },
      h("button", { type: "button", className: P + "pager__btn", disabled: page <= 1, onClick: function () { go(page - 1); }, "aria-label": "Previous page" }, h(Icon, { name: "chevron-left" })),
      pagesFor(page, count).map(function (n) {
        return typeof n === "string" ? h("span", { key: n, className: P + "pager__gap", "aria-hidden": true }, "…")
          : h("button", { key: n, type: "button", className: P + "pager__btn", "aria-current": n === page ? "page" : undefined, "aria-label": "Page " + n, onClick: function () { go(n); } }, n.toLocaleString("en-US"));
      }),
      h("button", { type: "button", className: P + "pager__btn", disabled: page >= count, onClick: function () { go(page + 1); }, "aria-label": "Next page" }, h(Icon, { name: "chevron-right" })));
  }

  function Sidebar(p) {
    return h("nav", { "aria-label": p.label || "Sections", className: cx(P + "sidebar", p.className) },
      (p.sections || []).map(function (sec, i) {
        return h("div", { key: i, className: P + "sidebar__section" },
          sec.label ? h("p", { className: P + "sidebar__heading" }, sec.label) : null,
          h("ul", null, (sec.items || []).map(function (it, j) {
            return h("li", { key: j }, h("a", { href: it.href || "#", className: P + "sidebar__item", "aria-current": it.active ? "page" : undefined },
              it.icon ? h(Icon, { name: it.icon }) : null,
              h("span", { className: P + "sidebar__label" }, it.label),
              it.count != null ? h("span", { className: P + "sidebar__count" }, it.count) : null));
          })));
      }));
  }

  function EmptyState(p) {
    return h("div", { className: cx(P + "empty", p.className) },
      p.icon ? h("span", { className: P + "empty__icon" }, h(Icon, { name: p.icon, size: 22 })) : null,
      h("p", { className: P + "empty__title" }, p.title),
      p.children ? h("div", { className: P + "empty__body" }, p.children) : null,
      p.action ? h("div", { className: P + "empty__action" }, p.action) : null);
  }

  function Accordion(p) {
    var items = p.items || [];
    var st = React.useState(p.defaultOpen || []), open = st[0];
    var base = React.useId();
    function toggle(id) {
      var has = open.indexOf(id) >= 0;
      st[1](has ? open.filter(function (x) { return x !== id; }) : (p.single ? [id] : open.concat([id])));
    }
    return h("div", { className: cx(P + "accordion", p.className) }, items.map(function (it) {
      var isOpen = open.indexOf(it.id) >= 0, hid = base + it.id;
      return h("div", { key: it.id, className: cx(P + "accordion__item", isOpen && P + "accordion__item--open") },
        h("h3", { className: P + "accordion__heading" },
          h("button", { type: "button", id: hid + "-b", className: P + "accordion__trigger", "aria-expanded": isOpen, "aria-controls": hid + "-p", onClick: function () { toggle(it.id); } },
            h(Icon, { name: "chevron-right", className: P + "accordion__chev" }),
            h("span", { className: P + "accordion__title" }, it.title),
            it.meta ? h("span", { className: P + "accordion__meta" }, it.meta) : null)),
        isOpen ? h("div", { id: hid + "-p", role: "region", "aria-labelledby": hid + "-b", className: P + "accordion__panel" }, it.content) : null);
    }));
  }

  function KeyValue(p) {
    return h("dl", { className: cx(P + "kv", p.columns === 2 && P + "kv--2", p.className) }, (p.items || []).map(function (it, i) {
      return h("div", { key: i, className: P + "kv__row" },
        h("dt", { className: P + "kv__key" }, it.label),
        h("dd", { className: P + "kv__value" }, it.value, it.hint ? h("span", { className: P + "kv__hint" }, it.hint) : null));
    }));
  }

  var PLATES = ["plate-yellow", "plate-blue", "plate-mint", "plate-coral"];
  function fnv(str) {
    var x = 2166136261;
    for (var i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; }
    return x >>> 0;
  }
  function Identicon(p) {
    var size = p.size || 32, v = String(p.value || ""), seed = fnv(v), bits = fnv(v + "#kontur");
    var cells = [];
    for (var r = 0; r < 5; r++) for (var c = 0; c < 3; c++) {
      if ((bits >>> (r * 3 + c)) & 1) { cells.push([r, c]); if (c < 2) cells.push([r, 4 - c]); }
    }
    return h("svg", {
      className: cx(P + "identicon", p.className), width: size, height: size, viewBox: "-0.5 -0.5 6 6", shapeRendering: "crispEdges",
      role: p.label ? "img" : undefined, "aria-label": p.label, "aria-hidden": p.label ? undefined : true
    },
      h("rect", { x: -0.5, y: -0.5, width: 6, height: 6, style: { fill: "var(--" + PLATES[seed % PLATES.length] + ")" } }),
      cells.map(function (rc, i) { return h("rect", { key: i, x: rc[1], y: rc[0], width: 1, height: 1, className: P + "identicon__cell" }); }));
  }

  function Timeline(p) {
    return h("ol", { className: cx(P + "timeline", p.className) }, (p.items || []).map(function (it, i) {
      var s = STATUS[it.state] ? it.state : "info";
      return h("li", { key: i, className: cx(P + "timeline__item", P + "timeline__item--" + s) },
        h("span", { className: P + "timeline__mark", "aria-hidden": true }, h(Icon, { name: STATUS[s].icon, size: 12 })),
        h("div", { className: P + "timeline__body" },
          h("div", { className: P + "timeline__head" },
            h("span", { className: P + "timeline__title" }, h("span", { className: P + "sr" }, STATUS[s].label + ": "), it.title),
            it.time ? h("span", { className: P + "timeline__time" }, it.time) : null),
          it.detail ? h("div", { className: P + "timeline__detail" }, it.detail) : null));
    }));
  }

  function Tree(p) {
    var initial = [];
    (function walk(ns) {
      (ns || []).forEach(function (n) {
        if (n.children && n.children.length && (p.defaultExpanded === "all" || (p.defaultExpanded || []).indexOf(n.id) >= 0)) initial.push(n.id);
        walk(n.children);
      });
    })(p.nodes);
    var st = React.useState(initial), open = st[0];
    function toggle(id) { st[1](open.indexOf(id) >= 0 ? open.filter(function (x) { return x !== id; }) : open.concat([id])); }
    function render(nodes) {
      return nodes.map(function (n) {
        var has = n.children && n.children.length, isOpen = open.indexOf(n.id) >= 0;
        return h("li", { key: n.id, className: P + "tree__item" },
          h("div", { className: P + "tree__row" },
            has ? h("button", { type: "button", className: P + "tree__toggle", "aria-expanded": isOpen, "aria-label": (isOpen ? "Collapse " : "Expand ") + n.label, onClick: function () { toggle(n.id); } },
              h(Icon, { name: isOpen ? "chevron-down" : "chevron-right", size: 14 })) : h("span", { className: P + "tree__leaf", "aria-hidden": true }),
            n.icon ? h(Icon, { name: n.icon, className: P + "tree__icon" }) : null,
            h("span", { className: P + "tree__label" }, n.label),
            n.meta ? h("span", { className: P + "tree__meta" }, n.meta) : null,
            n.state ? h(Status, { state: n.state, size: "sm" }, n.stateLabel) : null),
          has && isOpen ? h("ul", { className: P + "tree__group" }, render(n.children)) : null);
      });
    }
    return h("ul", { "aria-label": p.label, className: cx(P + "tree", p.className) }, render(p.nodes || []));
  }

  function niceMax(v) {
    if (v <= 0) return 1;
    var e = Math.pow(10, Math.floor(Math.log10(v))), m = v / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * e;
  }
  function fmtNum(v) { return v.toLocaleString("en-US", { maximumFractionDigits: 2 }); }
  function fmtTick(v, max) { return v === 0 ? "0" : max >= 10000 ? (v / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "K" : v.toLocaleString("en-US"); }
  function BarChart(p) {
    var data = p.data || [], H = p.height || 200, fmt = p.format || fmtNum;
    var hs = React.useState(-1), hi = hs[0], setHi = hs[1];
    var ws = React.useState(640), W = ws[0], setW = ws[1];
    var wrap = React.useRef(null);
    React.useEffect(function () {
      if (!wrap.current || typeof ResizeObserver === "undefined") return undefined;
      var ro = new ResizeObserver(function (en) { setW(Math.max(240, Math.floor(en[0].contentRect.width))); });
      ro.observe(wrap.current);
      return function () { ro.disconnect(); };
    }, []);
    var padL = 44, padR = 4, padT = 16, padB = 24, iw = W - padL - padR, ih = H - padT - padB;
    var vals = data.map(function (d) { return d.value; });
    var max = niceMax(Math.max.apply(null, vals.concat([p.reference ? p.reference.value : 0, 0])));
    var ticks = [0, 0.25, 0.5, 0.75, 1].map(function (f) { return f * max; });
    var band = iw / Math.max(1, data.length), bw = Math.min(24, Math.max(2, band - 4));
    function y(v) { return padT + ih - (v / max) * ih; }
    var every = Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(iw / 56))));
    var base = padT + ih;
    function barPath(x, top) {
      var hgt = base - top;
      if (hgt <= 0) return "";
      var r = Math.min(4, hgt, bw / 2);
      return "M" + x + " " + base + "V" + (top + r) + "Q" + x + " " + top + " " + (x + r) + " " + top + "H" + (x + bw - r) + "Q" + (x + bw) + " " + top + " " + (x + bw) + " " + (top + r) + "V" + base + "Z";
    }
    var tipX = hi >= 0 ? padL + band * hi + band / 2 : 0;
    return h("figure", { className: cx(P + "chart", p.className) },
      p.title ? h("figcaption", { className: P + "chart__title" }, p.title, p.subtitle ? h("span", { className: P + "chart__sub" }, p.subtitle) : null) : null,
      h("div", { className: P + "chart__plot", ref: wrap, style: { height: H } },
        h("svg", { width: W, height: H, role: "img", "aria-label": p.ariaLabel || p.title, onMouseLeave: function () { setHi(-1); } },
          ticks.map(function (t, i) {
            return h("g", { key: "t" + i },
              h("line", { x1: padL, x2: W - padR, y1: y(t), y2: y(t), className: i === 0 ? P + "chart__axis" : P + "chart__grid" }),
              h("text", { x: padL - 8, y: y(t), dy: "0.32em", textAnchor: "end", className: P + "chart__tick" }, fmtTick(t, max)));
          }),
          data.map(function (d, i) {
            var x = padL + band * i + (band - bw) / 2;
            return h("path", { key: "b" + i, d: barPath(x, y(d.value)), className: cx(P + "chart__bar", hi >= 0 && hi !== i && P + "chart__bar--dim", d.highlight && P + "chart__bar--accent") });
          }),
          p.reference ? h("g", null,
            h("line", { x1: padL, x2: W - padR, y1: y(p.reference.value), y2: y(p.reference.value), className: P + "chart__ref" }),
            h("text", { x: W - padR, y: y(p.reference.value) - 6, textAnchor: "end", className: P + "chart__reflabel" }, p.reference.label + " " + fmt(p.reference.value))) : null,
          data.map(function (d, i) {
            return i % every === 0 ? h("text", { key: "x" + i, x: padL + band * i + band / 2, y: H - 6, textAnchor: "middle", className: P + "chart__tick" }, d.label) : null;
          }),
          data.map(function (d, i) {
            return h("rect", {
              key: "h" + i, x: padL + band * i, y: padT, width: band, height: ih, className: P + "chart__hit", tabIndex: 0,
              "aria-label": d.label + ": " + fmt(d.value) + (p.unit ? " " + p.unit : ""),
              onMouseEnter: function () { setHi(i); }, onFocus: function () { setHi(i); }, onBlur: function () { setHi(-1); }
            });
          })),
        hi >= 0 ? h("div", { className: P + "chart__tip", style: { left: Math.min(Math.max(tipX, 70), W - 70), top: Math.max(0, y(data[hi].value) - 52) } },
          h("span", { className: P + "chart__tiplabel" }, data[hi].label),
          h("span", { className: P + "chart__tipvalue" }, fmt(data[hi].value) + (p.unit ? " " + p.unit : ""))) : null),
      h("details", { className: P + "chart__table" },
        h("summary", null, "Show as table"),
        h("table", null,
          h("thead", null, h("tr", null, h("th", { scope: "col" }, p.labelHeader || "Label"), h("th", { scope: "col" }, p.valueHeader || "Value"))),
          h("tbody", null, data.map(function (d, i) { return h("tr", { key: i }, h("td", null, d.label), h("td", null, fmt(d.value))); })))));
  }

  var KW = {
    rust: "fn pub let mut impl struct enum use mod self Self return if else match for in while loop const static trait where as crate super true false",
    ts: "const let var function return if else for while import from export default class new type interface extends true false null undefined async await of",
    json: "true false null"
  };
  function highlight(text, lang) {
    var kw = {};
    (KW[lang] || "").split(" ").forEach(function (k) { if (k) kw[k] = 1; });
    var re = lang === "shell"
      ? /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"|'[^'\n]*')|(\b\d[\d_.]*\b)|(-{1,2}[A-Za-z][\w-]*)|([A-Za-z_][\w.\/-]*)|([\s\S])/g
      : /(\/\/[^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|(\b\d[\d_.]*(?:[ui]\d+)?\b)|(#\[[^\]\n]*\])|([A-Za-z_]\w*!?)|([\s\S])/g;
    var out = [], buf = "", m, k = 0, lineStart = true;
    function flush() { if (buf) { out.push(buf); buf = ""; } }
    while ((m = re.exec(text))) {
      var t = m[0], cls = null;
      if (m[1]) cls = "comment";
      else if (m[2]) cls = "string";
      else if (m[3]) cls = "number";
      else if (m[4]) cls = lang === "shell" ? "keyword" : "attr";
      else if (m[5]) {
        if (lang === "shell") cls = lineStart ? "function" : null;
        else if (kw[t]) cls = "keyword";
        else if (/!$/.test(t)) cls = "function";
        else if (/^[A-Z]/.test(t)) cls = "type";
        else if (text.charAt(re.lastIndex) === "(") cls = "function";
      }
      if (t === "\n") lineStart = true; else if (!/^\s$/.test(t)) lineStart = false;
      if (cls) { flush(); out.push(h("span", { key: k++, className: P + "tok-" + cls }, t)); } else buf += t;
    }
    flush();
    return out;
  }
  function CodeHL(p) {
    var cs = React.useState(false);
    if (!p.block) return h("code", { className: cx(P + "code", p.className) }, p.children);
    var src = typeof p.children === "string" ? p.children : null;
    var body = src != null && p.lang && p.highlight !== false ? highlight(src, p.lang) : p.children;
    var lines = src != null ? src.split("\n").length : 0;
    function copy() {
      try { navigator.clipboard.writeText(src || ""); } catch (e) { /* clipboard unavailable */ }
      cs[1](true); setTimeout(function () { cs[1](false); }, 1400);
    }
    var gutter = [];
    for (var i = 1; i <= lines; i++) gutter.push(i + "\n");
    return h("figure", { className: cx(P + "codeblock", p.className) },
      (p.title || p.lang) ? h("figcaption", { className: P + "codeblock__bar" },
        h("span", { className: P + "codeblock__title" }, p.title),
        h("span", { className: P + "codeblock__tools" },
          p.lang ? h("span", { className: P + "codeblock__lang" }, p.lang) : null,
          src != null ? h("button", { type: "button", className: P + "codeblock__copy", onClick: copy, "aria-label": cs[0] ? "Copied" : "Copy code" }, h(Icon, { name: cs[0] ? "check" : "copy", size: 14 })) : null)) : null,
      h("div", { className: P + "codeblock__body" },
        p.lineNumbers && lines ? h("pre", { className: P + "codeblock__gutter", "aria-hidden": true }, gutter.join("")) : null,
        h("pre", null, h("code", null, body))));
  }
  var Code = CodeHL;

  Object.assign(window.Kontur, { Textarea: Textarea, Select: Select, Checkbox: Checkbox, RadioGroup: RadioGroup, Tooltip: Tooltip, Menu: Menu, Dialog: Dialog, Toast: Toast, Banner: Banner, Spinner: Spinner, Skeleton: Skeleton, EmptyState: EmptyState, Steps: Steps, Breadcrumbs: Breadcrumbs, Pagination: Pagination, Sidebar: Sidebar, Accordion: Accordion, KeyValue: KeyValue, Identicon: Identicon, Timeline: Timeline, Tree: Tree, BarChart: BarChart, Code: Code });
})();

export const Kontur = window.Kontur;
export default Kontur;
