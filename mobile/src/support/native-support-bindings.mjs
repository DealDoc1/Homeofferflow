import {uuid} from 'expo-modules-core';
import {createNativeSupportRuntime} from './native-support-runtime.mjs';
import {createNativeSupportScreen} from './native-support-screen.mjs';
export function createNativeSupportBindings({client,secureStore,...ui}){
 return Object.freeze({runtime:createNativeSupportRuntime({client,secureStore,uuid}),Screen:createNativeSupportScreen(ui)});
}
