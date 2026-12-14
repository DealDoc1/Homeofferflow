import React from 'react';
import {createPackageClientDetailsScreen} from '../../src/packages/package-client-details-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../../src/theme/homeofferflow-colors.mjs';
export function packageDetailsHost(model, props = {}, factory = createPackageClientDetailsScreen) {
  let cursor = 0, jobs = [], hardware, closed = 0; const slots = [], effects = new Map(), nodes = [], alerts = [];
  const api = {...React, useState: initial => {const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], next => slots[i] = typeof next === 'function' ? next(slots[i]) : next];},
    useRef: value => {const i = cursor++; return slots[i] || (slots[i] = {current: value});},
    useEffect: (fn, deps) => {const i = cursor++, old = effects.get(i); if (!old || deps.some((value, j) => value !== old.deps[j])) jobs.push(() => {old?.cleanup?.(); effects.set(i, {deps, fn, cleanup: fn()});});}};
  const Component = factory({React: api, colors, Alert: {alert: (...args) => alerts.push(args)},
    AddressInput: 'AddressInput', BackHandler: {addEventListener: (_, fn) => {hardware = fn; return {remove() {}};}},
    ...Object.fromEntries(['SafeAreaView', 'ScrollView', 'View', 'Text', 'TextInput', 'Pressable', 'ActivityIndicator'].map(name => [name, name]))});
  const walk = node => {if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.forEach(walk); nodes.push(node); walk(node.props.children);};
  const ui = {model, nodes, alerts, render(next) {if (next) ui.model = next; cursor = 0; nodes.length = 0;
    ui.tree = Component({...props, model: ui.model, onBack: () => closed++}); walk(ui.tree);
    ui.text = nodes.filter(node => node.type === 'Text').flatMap(node => node.props.children).join(' '); const pending = jobs; jobs = []; pending.forEach(fn => fn()); return ui;},
    button: label => nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === label),
    input: label => nodes.find(node => node.type === 'TextInput' && node.props.accessibilityLabel === label),
    address: () => nodes.find(node => node.type === 'AddressInput'), back: () => hardware?.(), closed: () => closed,
    async flush() {for (let i = 0; i < 8; i++) await new Promise(resolve => setImmediate(resolve)); return ui.render();},
    unmount() {for (const effect of effects.values()) effect.cleanup?.();},
    replay() {for (const effect of effects.values()) effect.cleanup?.(); for (const effect of effects.values()) effect.cleanup = effect.fn();},
  };
  return ui.render();
}
