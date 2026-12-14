"""Fictional actual-handler discovery responses for native protocol checks."""
from pathlib import Path
import sys
import json
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_native_purchase_eligibility import NativePurchaseEligibilityTests, projection, PENDING, ENV
from lib.agent_subscription import RECOVERABLE_SUBSCRIPTION_STATUSES, INACTIVE_SUBSCRIPTION_STATUSES
fixture=NativePurchaseEligibilityTests()
values={}
for status in (*RECOVERABLE_SUBSCRIPTION_STATUSES,*INACTIVE_SUBSCRIPTION_STATUSES):
    values[status]=fixture.request(snapshot=projection(status),pending=[])[0]['payload']
values['empty']=fixture.request(snapshot=projection(),pending=[])[0]['payload']
values['pending']=fixture.request(snapshot=projection(),pending=[PENDING])[0]['payload']
values['apple_active']=fixture.request(snapshot=projection('active',source='apple'),pending=[])[0]['payload']
values['verification_required']=fixture.request(snapshot=projection(verification=True),pending=[])[0]['payload']
values['stale_ended']=fixture.request(snapshot=projection('canceled',verification=True),pending=[])[0]['payload']
values['apple_recovery']=fixture.request(snapshot=projection(),pending=[],env={**ENV,'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true'})[0]['payload']
values['apple_pending_recovery']=fixture.request(snapshot=projection(),pending=[PENDING],env={**ENV,'ENABLE_NATIVE_APPLE_PURCHASE_RECOVERY':'true','ENABLE_NATIVE_APPLE_PURCHASE_CONFIRMATION':'true'})[0]['payload']
print(json.dumps(values))
