import {createStorePlansCard} from './store-plans-card.mjs';
import {describeApplePricePhase,describeAppleCommitment} from './apple-store-plans.mjs';
export function createApplePlansCard(adapters){
 return createStorePlansCard({...adapters,storeLabel:'App Store',restartCode:'apple_plans_restart',describePhase:describeApplePricePhase,describeCommitment:describeAppleCommitment});
}
