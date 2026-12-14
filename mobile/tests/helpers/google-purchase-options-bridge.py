"""Actual v2 billing/Auth discovery handler, fictional intercepted HTTP only."""
from pathlib import Path
import sys,json
sys.path.insert(0,str(Path(__file__).resolve().parents[3]))
from tests.test_native_purchase_eligibility import NativePurchaseEligibilityTests,projection
fixture=NativePurchaseEligibilityTests();settings=fixture.google_v2_settings()
settings.update({flag:'true' for flag in ('ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY','ENABLE_NATIVE_GOOGLE_COMPLETION','ENABLE_NATIVE_GOOGLE_ACKNOWLEDGEMENT')})
path='/api/create-billing-portal?scope=native_purchase_eligibility&nativePurchaseEligibilityVersion=2&store=google'
result={}
for name,snapshot in [('eligible',projection()),('active',projection('active',source='google')),('paused',projection(verification=True))]:
    response,calls=fixture.request(snapshot=snapshot,pending=[],path=path,env=settings)
    assert response['status']==200
    result[name]=response['payload']
response,_=fixture.request(snapshot=projection(),pending=[],path=path,env={**settings,'ENABLE_NATIVE_GOOGLE_PURCHASE_RECOVERY':'false'})
result['disabled']=response['payload']
print(json.dumps(result))
