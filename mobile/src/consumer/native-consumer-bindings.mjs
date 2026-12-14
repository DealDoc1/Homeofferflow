import DateTimePicker from '@react-native-community/datetimepicker';
import {createNativeDateInput} from '../representation/native-date-input.mjs';
import {uuid} from 'expo-modules-core';
import {createNativeAddressInput} from '../interview/address-input.mjs';
import {createConsumerInterviewScreen} from './consumer-interview-screen.mjs';
import {createConsumerWorkspace} from './consumer-workspace.mjs';
import {createRepresentationDocumentReviewScreen} from '../representation/representation-document-review-screen.mjs';
import {createNativeConsumerRuntime} from './native-consumer-runtime.mjs';
export function createNativeConsumerBindings(ui) {
  const DateInput = createNativeDateInput({...ui, DateTimePicker});
  const DocumentReviewScreen=createRepresentationDocumentReviewScreen({...ui,documentNoun:'document',editActionLabel:'Edit document terms'});
  const AddressInput = createNativeAddressInput(ui), InterviewScreen = createConsumerInterviewScreen({...ui, AddressInput, DateInput});
  return Object.freeze({AddressInput, DateInput, InterviewScreen, Workspace: createConsumerWorkspace({...ui, InterviewScreen,DocumentReviewScreen}),
    createRuntime: options => createNativeConsumerRuntime({...options, uuid})});
}
