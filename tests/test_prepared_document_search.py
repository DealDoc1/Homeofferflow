import asyncio
import unittest
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs
from lib.prepared_document_search import search_filter
from tests.test_prepared_agreement_history import API, OWNER


class PreparedDocumentSearchTests(unittest.TestCase):
    def test_name_and_compact_form_number_are_conjoined_across_only_summary_fields(self):
        value, expression = search_filter('  José 李 TXR1507  ')
        self.assertEqual(value, 'José 李 TXR1507')
        self.assertEqual(expression.count('or('), 4)
        for term in ['José', '李', 'TXR', '1507']:
            self.assertIn('form_code.ilike.*'+term+'*', expression)
            self.assertIn('client_names->>3.ilike.*'+term+'*', expression)
        self.assertNotIn('agreement_data', expression)

    def test_operators_never_enter_filter_and_limits_fail_before_database_access(self):
        value, expression = search_filter('Smith),or(agent_user_id.eq.any)')
        self.assertNotIn('agent_user_id.eq', expression)
        self.assertNotIn('or(agent_', expression)
        for bad in [None, 1, '', '%_*(),', 'a'*201, 'a'*65, 'a b c d e f g h i', 'line\nname']:
            with self.subTest(value=bad), patch.object(API, '_get', AsyncMock()) as get:
                # None is the intentional legacy no-search contract.
                with self.assertRaises(ValueError):
                    search_filter(bad)
                get.assert_not_awaited()

    def test_server_filters_before_pagination_without_changing_owner_scope_or_exposing_answers(self):
        rows=[{'id':str(i),'form_code':'TXR-1507','client_names':['Fictional QA'],'status':'draft','agreement_data':{'private':'fixture'}} for i in range(101)]
        with patch.object(API, '_get', AsyncMock(return_value=rows)) as get:
            result=asyncio.run(API._standalone_agreement_page({'id':OWNER},100,search='QA TXR1507'))
        params=parse_qs(get.await_args.args[0].split('?',1)[1])
        self.assertEqual(params['agent_user_id'], ['eq.'+OWNER])
        self.assertEqual(params['offset'], ['100'])
        self.assertEqual(params['limit'], ['101'])
        self.assertEqual(params['and'],[search_filter('QA TXR1507')[1]])
        self.assertEqual(result['documentSearchVersion'],1)
        self.assertEqual(result['pagination'],{'hasMore':True,'nextOffset':200})
        self.assertNotIn('agreement_data',result['agreements'][0])

    def test_legacy_page_remains_without_search_claim_and_empty_search_is_rejected(self):
        with patch.object(API, '_get', AsyncMock(return_value=[])) as get:
            result=asyncio.run(API._standalone_agreement_page({'id':OWNER}))
            self.assertNotIn('documentSearchVersion',result)
            self.assertNotIn('&and=',get.await_args.args[0])
            get.reset_mock()
            with self.assertRaises(ValueError):
                asyncio.run(API._standalone_agreement_page({'id':OWNER},search=''))
            get.assert_not_awaited()
