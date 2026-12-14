from copy import deepcopy
import unittest
from unittest.mock import AsyncMock,patch
from tests.test_representation_draft_request import API,USER,SOURCE

ID='55555555-5555-4555-8555-555555555555'
def row():
    return {'id':ID,'agent_user_id':USER,'form_code':'TXR-1507','form_source_id':SOURCE,'source_revision':'rev',
            'client_names':['QA Client'],'status':'draft','updated_at':'version','brokerage_id':'private-host',
            'agreement_data':{'market_area':'North Texas','signing_map_revision':'existing','_hof_creation_fingerprint_v1':'a'*64,
            'storage_path':'SECRET','signed_pdf_base64':'SECRET','_hof_signature_delivery':{'SECRET':'SECRET'},'client_email':{'SECRET':'SECRET'}}}
class OwnedRepresentationSourceTests(unittest.IsolatedAsyncioTestCase):
    async def test_selected_packet_projection_is_allowlisted_copied_and_keeps_the_derived_signer_plan(self):
        from tests.test_representation_packet_selection import stored
        value=row();value['agreement_data']['signer_plan']='clients_and_associate';value['agreement_data']['document_package']=stored()
        with patch.object(API,'_get',AsyncMock(return_value=[value])):
            result=await API._owned_representation_source({'id':USER},ID)
        self.assertEqual(result['agreement_data']['document_package'],stored())
        self.assertNotIn('SECRET',str(result))
        result['agreement_data']['document_package']['documents'][0]['additional_notice']='Changed'
        self.assertEqual(value['agreement_data']['document_package']['documents'][0]['additional_notice'],'')
        value['agreement_data']['document_package']['documents'][0]['signer_plan']='consumers_and_broker'
        with patch.object(API,'_get',AsyncMock(return_value=[value])),self.assertRaises(RuntimeError):await API._owned_representation_source({'id':USER},ID)

    async def test_malformed_nested_packet_does_not_expose_raw_storage_or_provider_details(self):
        from tests.test_representation_packet_selection import stored
        value=row();value['agreement_data']['signer_plan']='clients_and_associate';value['agreement_data']['document_package']=stored()
        value['agreement_data']['document_package']['documents'][0]['storage_path']='SECRET'
        with patch.object(API,'_get',AsyncMock(return_value=[value])),self.assertRaisesRegex(RuntimeError,'unavailable'):
            await API._owned_representation_source({'id':USER},ID)

    async def test_owner_and_form_filtered_read_projects_answers_not_private_journals_or_source_paths(self):
        with patch.object(API,'_get',AsyncMock(return_value=[row()])) as get:
            result=await API._owned_representation_source({'id':USER},ID)
        query=get.call_args.args[0]
        self.assertIn('id=eq.'+ID,query);self.assertIn('agent_user_id=eq.'+USER,query);self.assertIn('form_code=in.(TXR-1507,TXR-1501)',query)
        self.assertEqual(result['agreement_data']['market_area'],'North Texas');self.assertEqual(result['agreement_data']['_hof_creation_fingerprint_v1'],'a'*64)
        self.assertNotIn('SECRET',str(result));self.assertNotIn('brokerage_id',result)
    async def test_not_found_does_not_fall_back_to_another_owner_or_document(self):
        with patch.object(API,'_get',AsyncMock(return_value=[])) as get:self.assertIsNone(await API._owned_representation_source({'id':USER},ID))
        self.assertEqual(get.call_count,1)
    async def test_invalid_ids_never_reach_database(self):
        with patch.object(API,'_get',AsyncMock()) as get:
            for user,item in [({'id':'invalid'},ID),({'id':USER},'bad')]:
                with self.assertRaises(ValueError):await API._owned_representation_source(user,item)
        get.assert_not_called()
    async def test_wrong_owner_id_form_or_answer_shape_is_not_returned(self):
        for key,value in [('agent_user_id','other'),('id','other'),('form_code','TXR-1101'),('agreement_data',[])]:
            item=deepcopy(row());item[key]=value
            with self.subTest(key=key),patch.object(API,'_get',AsyncMock(return_value=[item])),self.assertRaises(RuntimeError):
                await API._owned_representation_source({'id':USER},ID)

class RepresentationReadRouteTests(unittest.TestCase):
    def endpoint(self):
        endpoint=object.__new__(API.handler);endpoint.path='/api/admin-dashboard?scope=representation_agreement_source&agreement_id='+ID;endpoint.headers={'authorization':'Bearer fixture'};return endpoint
    def invoke(self,rows,user=None):
        with patch.object(API,'SUPABASE_URL','https://fixture.invalid'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fixture-only'),patch.object(API,'_verified_user',AsyncMock(return_value=user or {'id':USER})),patch.object(API,'_get',AsyncMock(return_value=rows)),patch.object(API,'_json') as output:
            API.handler.do_GET(self.endpoint())
        return output.call_args.args[1:]
    def test_actual_authenticated_get_route_returns_sanitized_owned_source(self):
        status,payload=self.invoke([row()]);self.assertEqual(status,200);self.assertEqual(payload['agreement']['id'],ID);self.assertNotIn('SECRET',str(payload))
    def test_route_returns_404_for_missing_owned_resource_and_503_for_invalid_database_shape(self):
        self.assertEqual(self.invoke([])[0],404);self.assertEqual(self.invoke({'invalid':'shape'})[0],503)
    def test_bad_provider_document_locator_is_never_returned(self):
        value=row();value['signwell_document_id']='https://private.example/SECRET';status,payload=self.invoke([value]);self.assertEqual(status,503);self.assertNotIn('SECRET',str(payload))
    def test_catalog_exposes_protocol_version_without_new_source_owner_restriction(self):
        with patch.object(API,'_get_optional',AsyncMock(return_value=[])):
            import asyncio
            result=asyncio.run(API._brokerage_form_sources_payload({'id':USER},approved_only=True))
        self.assertEqual(result,{'sources':[],'representationDraftRequestVersion':1,'nativeStandaloneDraftVersion':1,'nativeAmendmentDraftVersion':1,'nativeDisclosureDraftVersion':1,'nativeListingDraftVersion':1,'nativeListingSigningReviewVersion':1,'nativeListingDeliveryVersion':1,'nativeListingRecoveryVersion':1,'nativeListingEditVersion':1})
