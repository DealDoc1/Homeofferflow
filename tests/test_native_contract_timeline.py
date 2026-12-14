import asyncio
from copy import deepcopy
from datetime import datetime, timezone
import unittest
from unittest.mock import AsyncMock, patch
from types import SimpleNamespace
from tests.test_agent_contract_timeline_api import API
from lib import agent_contract_timeline as rules
OWNER='11111111-1111-4111-8111-111111111111'
OFFER='22222222-2222-4222-8222-222222222222'


class NativeContractTimelineTests(unittest.TestCase):
    def row(self):
        return {'id':OFFER,'status':'Signed','property_address':'Fictional QA only','offer_data':{'privateAnswer':'PRIVATE'}}

    def load(self,row):
        with patch.object(API,'_get',AsyncMock(return_value=[row])) as get:
            result=asyncio.run(API._native_contract_timeline({'id':OWNER},OFFER))
        self.assertIn('user_id=eq.'+OWNER,get.await_args.args[0]);self.assertIn('deleted_at=is.null',get.await_args.args[0])
        return result

    def test_owned_empty_timeline_does_not_infer_acceptance_or_dates(self):
        result=self.load(self.row())
        self.assertTrue(result['canEdit']);self.assertIsNone(result['tracking'])
        self.assertNotIn('PRIVATE',str(result));self.assertEqual(result['nativeContractTimelineVersion'],1)

    def test_only_canonical_saved_dates_and_confirmation_are_exposed(self):
        row=self.row();tracking=rules.build_tracking({'effectiveDate':'2026-12-10','closingDate':'2027-01-15','milestones':[{'label':'Survey — 李','date':'2026-12-18'}]},7,now=datetime(2026,12,10,tzinfo=timezone.utc));row['offer_data']['transactionTracking']={**tracking,'private':'PRIVATE'}
        self.assertEqual(self.load(row)['tracking'],tracking)
        self.assertEqual(self.load(row)['tracking']['optionDeadline'],'2026-12-17')

    def test_future_or_malformed_saved_tracking_cannot_be_overwritten_as_blank(self):
        row=self.row();valid=rules.build_tracking({'effectiveDate':'2026-12-10','closingDate':'','milestones':[]},0)
        for changes in [{'version':3},{'acceptedContractConfirmed':False},{'effectiveDate':'2026-02-30'},{'updatedAt':'invalid'},{'milestones':[{'private':'PRIVATE'}]}]:
            row['offer_data']['transactionTracking']={**valid,**changes}
            result=self.load(row);self.assertFalse(result['canEdit']);self.assertEqual(result['reason'],'unsupported_tracking');self.assertIsNone(result['tracking'])

    def test_terminal_or_unprepared_offers_are_readonly_and_missing_owner_id_is_rejected(self):
        for status in ['Draft','Declined','Cancelled','Deleted','Expired']:
            row=self.row();row['status']=status
            self.assertFalse(self.load(row)['canEdit'])
        with patch.object(API,'_get',AsyncMock()) as get:
            with self.assertRaises(ValueError):asyncio.run(API._native_contract_timeline({'id':'foreign'},OFFER))
            get.assert_not_awaited()

    def test_eligibility_preserves_previous_save_rules_including_packet_and_terminal_overrides(self):
        for status in ['Generated','Created','Draft - not sent','Awaiting signature','Viewed','Partially signed','Accepted','Completed']:
            self.assertTrue(rules.can_track_offer({'status':status}))
        self.assertTrue(rules.can_track_offer({'status':'Draft','signwell_document_id':'qa-only'}))
        self.assertFalse(rules.can_track_offer({'status':'Cancelled','signwell_document_id':'qa-only'}))

    def test_native_get_route_requires_auth_and_forwards_only_owned_offer_id(self):
        for user in [None, {'id':OWNER}]:
            fake=SimpleNamespace(path='/api/admin-dashboard?scope=native_contract_timeline&offer_id='+OFFER,headers={})
            with patch.object(API,'SUPABASE_URL','https://fixture.invalid'),patch.object(API,'SUPABASE_SERVICE_ROLE_KEY','fixture'),patch.object(API,'_verified_user',AsyncMock(return_value=user)),patch.object(API,'_native_contract_timeline',AsyncMock(return_value={})) as read,patch.object(API,'_json') as output:
                API.handler.do_GET(fake)
            if user:
                read.assert_awaited_once_with(user,OFFER);self.assertEqual(output.call_args.args[1],200)
            else:
                read.assert_not_awaited();self.assertEqual(output.call_args.args[1],401)
