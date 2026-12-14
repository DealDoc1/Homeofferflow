"""Token confidentiality through actual HTTPX/httpcore HTTPS and DEBUG logging."""
from datetime import datetime,timezone,timedelta
from http.server import BaseHTTPRequestHandler,HTTPServer
from io import StringIO
from ipaddress import ip_address
import importlib.metadata
import json
import logging
from pathlib import Path
import ssl
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.parse import quote

import httpx
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from lib import google_subscription_status as service,google_purchase_acknowledgement as acknowledgement
from tests import test_google_subscription_status as fixtures

REAL_TRANSPORT=httpx.HTTPTransport


class GoogleTransportPrivacyTests(unittest.TestCase):
    def test_official_oauth_and_provider_reader_do_not_create_httpx_token_url_logs(self):
        fixtures.GoogleSubscriptionStatusTests.setUpClass()
        fixture=fixtures.GoogleSubscriptionStatusTests();fixture.setUp()
        try:
            with self.assertNoLogs('httpx',level=logging.DEBUG):
                self.assertTrue(fixture.read().provider_allows_access)
            self.assertEqual(len(fixture.requests),2)
        finally:fixture.doCleanups()

    def test_actual_private_https_hides_url_headers_and_debug_details_without_disabling_other_logs(self):
        self.assertEqual(importlib.metadata.version('httpcore'),'1.0.9')
        self.assertIn('httpcore==1.0.9',Path('requirements.txt').read_text())
        private_path='/androidpublisher/v3/applications/com.homeofferflow.agent/purchases/subscriptionsv2/tokens/'+quote(fixtures.PURCHASE,safe='')
        acknowledgement_path='/androidpublisher/v3/applications/com.homeofferflow.agent/purchases/subscriptions/hof.google.monthly/tokens/'+quote(fixtures.PURCHASE,safe='')+':acknowledge'
        seen=[]
        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                seen.append((self.path,self.headers.get('Authorization')))
                if self.path.startswith('/failure/'):
                    self.connection.sendall(b'PRIVATE-'+quote(fixtures.PURCHASE,safe='').encode()+b'\r\n\r\n')
                    self.close_connection=True
                    return
                data=b'{"ok":true}'
                self.send_response(200)
                self.send_header('Content-Type','application/json');self.send_header('Content-Length',str(len(data)))
                if self.path==private_path:
                    self.send_header('Location','https://example.invalid/'+quote(fixtures.PURCHASE,safe=''))
                    self.send_header('X-Private-Fixture',fixtures.ACCESS)
                self.end_headers();self.wfile.write(data)
            def do_POST(self):
                seen.append((self.path,self.headers.get('Authorization')))
                if self.path.startswith('/failure/'):
                    self.connection.sendall(b'PRIVATE-'+quote(fixtures.PURCHASE,safe='').encode()+b'\r\n\r\n')
                    self.close_connection=True
                    return
                self.send_response(204);self.send_header('Content-Length','0')
                self.send_header('Location','https://example.invalid/'+quote(fixtures.PURCHASE,safe=''))
                self.send_header('X-Private-Fixture',fixtures.ACCESS);self.end_headers()
            def log_message(self,*args):pass
        with tempfile.TemporaryDirectory(prefix='hof-google-https-private-') as directory:
            key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
            subject=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,'localhost')]);now=datetime.now(timezone.utc)
            cert=(x509.CertificateBuilder().subject_name(subject).issuer_name(subject).public_key(key.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now-timedelta(minutes=1)).not_valid_after(now+timedelta(hours=1))
                .add_extension(x509.SubjectAlternativeName([x509.DNSName('localhost'),x509.IPAddress(ip_address('127.0.0.1'))]),False)
                .add_extension(x509.BasicConstraints(ca=True,path_length=0),True).sign(key,hashes.SHA256()))
            pem=Path(directory)/'fixture-key.pem';pem.write_bytes(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()));pem.chmod(0o600)
            ca=Path(directory)/'fixture-cert.pem';ca.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
            server_context=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER);server_context.load_cert_chain(ca,pem)
            context=ssl.create_default_context(cafile=str(ca))
            server=HTTPServer(('127.0.0.1',0),Handler);server.socket=server_context.wrap_socket(server.socket,server_side=True)
            thread=threading.Thread(target=lambda:server.serve_forever(poll_interval=0.01),daemon=True);thread.start()
            output=StringIO();capture=logging.StreamHandler(output);root=logging.getLogger()
            loggers=[root,logging.getLogger('httpx'),logging.getLogger('httpcore')];levels=[logger.level for logger in loggers]
            root.addHandler(capture)
            for logger in loggers:logger.setLevel(logging.DEBUG)
            def transport(**kwargs):
                self.assertEqual(kwargs,{'verify':True,'trust_env':False,'retries':0})
                return REAL_TRANSPORT(verify=context,trust_env=False,retries=0)
            try:
                origin='https://127.0.0.1:'+str(server.server_port)
                with patch.object(service.httpx,'HTTPTransport',side_effect=transport),patch.dict('os.environ',{'HTTPS_PROXY':'https://unused.invalid','SSL_CERT_FILE':'/missing-private-fixture-ca'}):
                    value=service._json_request('GET',origin+private_path,headers={'Authorization':'Bearer '+fixtures.ACCESS},max_bytes=4096)
                    with self.assertRaises(httpx.RemoteProtocolError):
                        service._json_request('GET',origin+'/failure/'+quote(fixtures.PURCHASE,safe=''),headers={'Authorization':'Bearer '+fixtures.ACCESS},max_bytes=4096)
                with patch.object(service.httpx,'HTTPTransport',side_effect=transport):
                    self.assertIsNone(service._request('POST',origin+acknowledgement_path,
                        headers={'Authorization':'Bearer '+fixtures.ACCESS,'Content-Type':'application/json'},body=b'{}',reader=acknowledgement._empty_response))
                    with self.assertRaises(httpx.RemoteProtocolError):
                        service._request('POST',origin+'/failure/'+quote(fixtures.PURCHASE,safe=''),
                            headers={'Authorization':'Bearer '+fixtures.ACCESS},body=b'{}',reader=acknowledgement._empty_response)
                self.assertEqual(value,{'ok':True})
                # An unrelated ordinary client must keep its normal logging.
                with httpx.Client(verify=context,trust_env=False) as client:
                    self.assertEqual(client.get(origin+'/public-probe').status_code,200)
                text=output.getvalue()
                for value in (fixtures.PURCHASE,quote(fixtures.PURCHASE,safe=''),fixtures.ACCESS,private_path):self.assertNotIn(value,text)
                self.assertIn('HTTP Request: GET',text);self.assertIn('/public-probe',text)
                self.assertIn('receive_response_headers',text)
                self.assertIn('receive_response_headers.failed',text)
                self.assertEqual(seen,[(private_path,'Bearer '+fixtures.ACCESS),('/failure/'+quote(fixtures.PURCHASE,safe=''),'Bearer '+fixtures.ACCESS),(acknowledgement_path,'Bearer '+fixtures.ACCESS),('/failure/'+quote(fixtures.PURCHASE,safe=''),'Bearer '+fixtures.ACCESS),('/public-probe',None)])
            finally:
                root.removeHandler(capture)
                for logger,level in zip(loggers,levels):logger.setLevel(level)
                server.shutdown();server.server_close();thread.join(timeout=2)


if __name__=='__main__':unittest.main()
