import React from 'react';
import {createDocumentPackageLibraryScreen} from '../../src/packages/document-package-library-screen.mjs';
import {HOME_OFFER_FLOW_COLORS as colors} from '../../src/theme/homeofferflow-colors.mjs';
export function packageLibraryHost(library, props = {}) {
  let cursor = 0, jobs = [], hardware, closed = 0; const slots = [], effects = new Map(), nodes = [];
  const api = {...React, useState: initial => {const i = cursor++; if (!(i in slots)) slots[i] = typeof initial === 'function' ? initial() : initial; return [slots[i], next => slots[i] = typeof next === 'function' ? next(slots[i]) : next];},
    useRef: value => {const i = cursor++; return slots[i] || (slots[i] = {current: value});},
    useEffect: (fn, deps) => {const i = cursor++, old = effects.get(i); if (!old || deps.some((value, j) => value !== old.deps[j])) jobs.push(() => {old?.cleanup?.(); effects.set(i, {deps, fn, cleanup: fn()});});}};
  const Component = createDocumentPackageLibraryScreen({React: api, colors, BackHandler: {addEventListener: (_, fn) => {hardware = fn; return {remove() {}};}},
    ...Object.fromEntries(['SafeAreaView', 'ScrollView', 'View', 'Text', 'TextInput', 'Pressable', 'ActivityIndicator'].map(name => [name, name]))});
  const walk = node => {if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.forEach(walk); nodes.push(node); walk(node.props.children);};
  const ui = {library, nodes, render(next) {if (next) ui.library = next; cursor = 0; nodes.length = 0; ui.tree = Component({...props, library: ui.library, onBack: () => closed++}); walk(ui.tree);
    ui.text = nodes.filter(node => node.type === 'Text').flatMap(node => node.props.children).join(' '); const pending = jobs; jobs = []; pending.forEach(fn => fn()); return ui;},
    button: label => nodes.find(node => node.type === 'Pressable' && node.props.accessibilityLabel === label),
    checkbox: code => nodes.find(node => node.props.accessibilityRole === 'checkbox' && node.props.accessibilityLabel.startsWith(code + ':')),
    input: () => nodes.find(node => node.type === 'TextInput'), back: () => hardware?.(), closed: () => closed,
    async flush() {await new Promise(resolve => setImmediate(resolve)); return ui.render();},
    unmount() {for (const effect of effects.values()) effect.cleanup?.();},
    replay() {for (const effect of effects.values()) effect.cleanup?.(); for (const effect of effects.values()) effect.cleanup = effect.fn();},
  };
  return ui.render();
}
