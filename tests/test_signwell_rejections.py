import json
from types import SimpleNamespace
import unittest

from lib.signwell_rejections import SigningCreateRejected, rejection_diagnostic, safe_field_path


def response(status=422, errors=None):
    return SimpleNamespace(status_code=status, content=b'{}', json=lambda:{'errors': errors})


class SignWellRejectionTests(unittest.TestCase):
    def test_field_paths_are_preserved_without_error_values(self):
        result = rejection_diagnostic(response(errors={'fields[0][14].height':['secret client data'], 'recipients.0.email':['secret@example.test']}))
        self.assertEqual(result, {'http_status':422,'category':'signature_fields','fields':['fields.0.14.height','recipients.0.email']})
        self.assertNotIn('secret',json.dumps(result))

    def test_unknown_nested_keys_cannot_leak_client_data(self):
        result = rejection_diagnostic(response(errors={'metadata.private@example.test':'private value','secret@example.test':'secret', 'fields.<script>':'raw'}))
        self.assertEqual(result['fields'],['fields','metadata'])
        self.assertNotIn('private',json.dumps(result)); self.assertNotIn('script',json.dumps(result))

    def test_status_and_schema_categories_are_local_constants(self):
        cases=[(401,{},'service_authentication'),(403,{},'service_authentication'),(402,{},'service_account'),
               (413,{},'packet_size'),(429,{},'rate_limit'),(422,{'files.0.file_base64':'private'},'packet_file'),
               (422,{'recipients.0.email':'private'},'signer_details'),(422,{'unknown':'private'},'request_validation'),
               (500,{},'request_rejected')]
        for status,errors,category in cases:
            with self.subTest(status=status,category=category):
                self.assertEqual(rejection_diagnostic(response(status,errors))['category'],category)

    def test_array_error_format_is_supported_without_echoing_messages(self):
        result = rejection_diagnostic(response(errors=[{'field':'recipients[0].email','message':'private'}, {'path':'fields.0.1.page','value':'private'}]))
        self.assertEqual(result['fields'],['fields.0.1.page','recipients.0.email'])
        self.assertNotIn('private',json.dumps(result))

    def test_invalid_keys_retain_only_known_schema_names(self):
        result = rejection_diagnostic(response(400, {
            'message': 'The request contains invalid key values.',
            'invalid_keys': ['checkbox_groups', 'PRIVATE', 'https://private.test/token',
                             {'secret': 'value'}, 'checkbox_groups'],
        }))
        self.assertEqual(result['fields'], ['checkbox_groups', 'message'])
        self.assertNotIn('PRIVATE', json.dumps(result))
        self.assertNotIn('private.test', json.dumps(result))

    def test_malformed_or_large_provider_responses_do_not_leak(self):
        malformed=SimpleNamespace(status_code=422,content=b'not json',json=lambda:(_ for _ in ()).throw(ValueError('private')))
        large=SimpleNamespace(status_code=422,content=b'x'*65537,json=lambda:(_ for _ in ()).throw(AssertionError('Do not parse large body')))
        for r in [malformed,large]:self.assertEqual(rejection_diagnostic(r)['fields'],[])

    def test_customer_message_and_code_never_use_provider_text(self):
        error=SigningCreateRejected(response(errors={'recipients.0.email':['private@example.test']}))
        self.assertEqual(error.code,'signwell_signer_details')
        self.assertIn('Check the names and email addresses',str(error))
        self.assertIn('No invitation was requested',str(error))
        self.assertNotIn('private',str(error))

    def test_message_reasons_are_opt_in_and_require_an_exact_field(self):
        rejected = response(400, [
            {'field': 'files.0.name', 'message': 'is too long (maximum is 255 characters)'},
            {'field': 'message', 'message': "can't be blank"},
            {'path': 'message', 'message': 'is invalid (private@example.test)'},
        ])
        self.assertNotIn('invitation_message_reasons', rejection_diagnostic(rejected))
        private = rejection_diagnostic(rejected, include_invitation_message_reasons=True)
        self.assertEqual(private['invitation_message_reasons'], ['blank'])
        self.assertNotIn('private@example.test', json.dumps(private))

    def test_path_and_output_limits(self):
        self.assertIsNone(safe_field_path('x'*10000))
        result=rejection_diagnostic(response(errors={f'fields.0.{i}.page':'private' for i in range(64)}))
        self.assertLessEqual(len(result['fields']),16)

    def test_nested_error_objects_retain_only_known_schema_paths(self):
        result = rejection_diagnostic(response(errors={
            'fields': [[{'height': ['private geometry value']}]],
            'recipients': [{'email': ['private@example.test']}],
            'files': [{'file_base64': ['private PDF contents']}],
        }))
        self.assertEqual(result['fields'], ['fields.0.0.height', 'files.0.file_base64', 'recipients.0.email'])
        self.assertNotIn('private', json.dumps(result))

    def test_nested_private_keys_and_values_are_not_diagnostic_paths(self):
        result = rejection_diagnostic(response(errors={
            'fields': [{'private@example.test': {'email': 'private value'}}],
            'metadata': {'client private name': 'private value'},
        }))
        self.assertEqual(result['fields'], ['fields', 'metadata'])
        self.assertNotIn('private', json.dumps(result))

    def test_nested_walk_has_bounded_work_and_output(self):
        errors = {'fields': [[{'height': ['private value']}] for _ in range(1000)]}
        result = rejection_diagnostic(response(errors=errors))
        self.assertLessEqual(len(result['fields']), 16)
        self.assertLess(len(json.dumps(result)), 650)
        self.assertNotIn('private', json.dumps(result))


class SignWellSendStateDiagnosticTests(unittest.TestCase):
    known = "The document you're trying to send isn't draft"

    def test_exact_support_error_has_safe_opt_in_code(self):
        rejected = response(errors={'send':[self.known]})
        self.assertEqual(rejection_diagnostic(rejected), {
            'http_status':422,'category':'request_validation','fields':['send']})
        self.assertEqual(rejection_diagnostic(rejected, include_send_state_reasons=True), {
            'http_status':422,'category':'request_validation','fields':['send'],
            'send_state_reasons':['document_not_draft']})

    def test_string_and_list_error_shapes_are_supported(self):
        for errors in ({'send':self.known}, [{'field':'send','message':self.known}],
                       [{'path':'send','message':'  '+self.known.upper()+'  '}]):
            with self.subTest(errors=type(errors).__name__):
                diagnostic = rejection_diagnostic(response(errors=errors), include_send_state_reasons=True)
                self.assertEqual(diagnostic['send_state_reasons'],['document_not_draft'])
                self.assertNotIn(self.known,json.dumps(diagnostic))

    def test_unknown_private_and_similar_messages_are_not_retained_or_inferred(self):
        for errors in ({'send':[self.known+' private@example.test']},
                       {'send':[{'message':self.known,'private':'secret'}]},
                       {'send':{'private@example.test':[self.known]}},
                       {'send':['private@example.test']},
                       {'send.state':[self.known]},
                       {'message':[self.known]},
                       [{'field':'message','message':self.known}],
                       {'send':[None,False,1,'x'*10000]}):
            diagnostic = rejection_diagnostic(response(errors=errors), include_send_state_reasons=True)
            self.assertNotIn('send_state_reasons',diagnostic)
            self.assertNotIn('private',json.dumps(diagnostic))
            self.assertNotIn('secret',json.dumps(diagnostic))

    def test_state_code_never_overrides_other_http_failures_or_unbounded_responses(self):
        for status in (200,400,401,403,429,500):
            diagnostic = rejection_diagnostic(response(status,{'send':[self.known]}), include_send_state_reasons=True)
            self.assertNotIn('send_state_reasons',diagnostic)
        oversized = response(errors={'send':[self.known]});oversized.content=b'x'*65537
        self.assertEqual(rejection_diagnostic(oversized,include_send_state_reasons=True)['fields'],[])
        many = {'send':['private']*16+[self.known]}
        self.assertNotIn('send_state_reasons',rejection_diagnostic(response(errors=many),include_send_state_reasons=True))


if __name__=='__main__':unittest.main()
