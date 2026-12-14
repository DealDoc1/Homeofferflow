import {listingInterviewHost} from './listing-interview-host.mjs';
import {createConsumerInterviewScreen} from '../../src/consumer/consumer-interview-screen.mjs';
export function consumerInterviewHost(props) {
  return listingInterviewHost(props, {factory: createConsumerInterviewScreen});
}
