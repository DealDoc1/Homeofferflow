import {describeGooglePricePhase} from './google-play-plans.mjs';
import {createStorePlansCard} from './store-plans-card.mjs';
export function createGooglePlansCard(adapters){
 return createStorePlansCard({...adapters,storeLabel:'Google Play',restartCode:'google_plans_restart',describePhase:describeGooglePricePhase});
}
