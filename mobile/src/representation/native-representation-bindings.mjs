import {createRepresentationDeliveryScreen} from './representation-delivery-screen.mjs';
// Concrete SDK modules are isolated from the platform-independent test factories.
// This requires a rebuilt native binary; do not OTA it into the older TestFlight.
import DateTimePicker from '@react-native-community/datetimepicker';
import { uuid } from 'expo-modules-core';
import { createNativeDateInput } from './native-date-input.mjs';
import { createNativeClientAddress } from './native-client-address.mjs';
import { createRepresentationInterviewScreen } from './representation-interview-screen.mjs';
import { createNativeRepresentationRuntime } from './native-representation-runtime.mjs';
import {createRepresentationWorkspace} from './representation-workspace.mjs';
import {createRepresentationDocumentReviewScreen} from './representation-document-review-screen.mjs';
export function createNativeRepresentationBindings({
  React,
  SafeAreaView,
  ScrollView,
  View,
  Text,
  TextInput,
  Pressable,
  Modal,
  Platform,
  BackHandler,
  Alert,
  ActivityIndicator,
  colors,
  CompletionPartnerPanel,
  client,
  secureStore,
  addressRuntime
}) {
  const shared = {
    React,
    View,
    Text,
    TextInput,
    Pressable,
    colors
  };
  const DateInput = createNativeDateInput({
    ...shared,
    Modal,
    DateTimePicker,
    Platform
  });
  const AddressInput = createNativeClientAddress(shared);
  const InterviewScreen = createRepresentationInterviewScreen({
    ...shared,
    SafeAreaView,
    ScrollView,
    BackHandler,
    Alert,
    DateInput,
    AddressInput
  });
  const DocumentReviewScreen = createRepresentationDocumentReviewScreen({...shared, SafeAreaView, ScrollView, ActivityIndicator, BackHandler});
  const DeliveryReviewScreen = createRepresentationDeliveryScreen({...shared, CompletionPartnerPanel, SafeAreaView, ScrollView, ActivityIndicator, BackHandler});
  return Object.freeze({
    InterviewScreen,
    DeliveryReviewScreen,
    DocumentReviewScreen,
    Workspace: createRepresentationWorkspace({...shared, SafeAreaView, ScrollView, ActivityIndicator, BackHandler, Alert, InterviewScreen, DocumentReviewScreen, DeliveryReviewScreen}),
    runtime: createNativeRepresentationRuntime({
      client,
      secureStore,
      uuid,
      addressRuntime
    })
  });
}
