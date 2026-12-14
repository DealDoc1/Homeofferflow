import {uuid} from 'expo-modules-core';
import {createNativeListingRuntime} from './native-listing-runtime.mjs';
import {createListingWorkspace} from './listing-workspace.mjs';
import {createListingDeliveryScreen} from './listing-delivery-screen.mjs';
import {createRepresentationDocumentReviewScreen} from '../representation/representation-document-review-screen.mjs';
// Requires the rebuilt binary already needed for the representation date picker.
// The factory does no network work; root navigation creates a fixed-account session.
import DateTimePicker from '@react-native-community/datetimepicker';
import {createNativeDateInput} from '../representation/native-date-input.mjs';
import {createNativeAddressInput} from '../interview/address-input.mjs';
import {createListingInterviewScreen} from './listing-interview-screen.mjs';
export function createNativeListingBindings({React,SafeAreaView,ScrollView,View,Text,TextInput,Pressable,Modal,Platform,BackHandler,Alert,ActivityIndicator,colors,CompletionPartnerPanel}){
 const shared={React,View,Text,TextInput,Pressable,colors};
 const DateInput=createNativeDateInput({...shared,Modal,Platform,DateTimePicker});
 const AddressInput=createNativeAddressInput(shared);
 const DocumentReviewScreen=createRepresentationDocumentReviewScreen({...shared,SafeAreaView,ScrollView,ActivityIndicator,BackHandler});
 const InterviewScreen=createListingInterviewScreen({...shared,SafeAreaView,ScrollView,BackHandler,Alert,DateInput,AddressInput});
 const DeliveryReviewScreen=createListingDeliveryScreen({...shared,CompletionPartnerPanel,SafeAreaView,ScrollView,ActivityIndicator,BackHandler});
 return Object.freeze({DateInput,AddressInput,createRuntime:options=>createNativeListingRuntime({...options,uuid}),DocumentReviewScreen,InterviewScreen,DeliveryReviewScreen,Workspace:createListingWorkspace({...shared,SafeAreaView,ScrollView,ActivityIndicator,BackHandler,Alert,InterviewScreen,DocumentReviewScreen,DeliveryReviewScreen})});
}
