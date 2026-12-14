"""Read-only owned input loading; packet accounting/delivery stay elsewhere."""
from urllib.parse import quote
import httpx
from lib.owned_packet_input import OwnedPacketConflict


class OwnedPacketStore:
    def __init__(self, *, url, key, client=None):
        if not url or not key:
            raise RuntimeError('Packet data is unavailable.')
        self.url, self.client = url.rstrip('/'), client or httpx
        self.headers = {'apikey': key, 'Authorization': 'Bearer ' + key}

    def rows(self, table, params):
        response = self.client.get(self.url + '/rest/v1/' + table, params=params, headers=self.headers, timeout=20)
        if response.status_code != 200 or not isinstance(response.json(), list):
            raise RuntimeError('Packet data could not be loaded.')
        return response.json()

    def offer(self, identity, owner):
        rows = self.rows('hof_offers', {'id': 'eq.' + identity, 'user_id': 'eq.' + owner,
            'deleted_at': 'is.null', 'select': 'id,user_id,status,last_updated,generated_at,signwell_document_id,deleted_at,offer_data', 'limit': '1'})
        return rows[0] if len(rows) == 1 else None

    def iabs_metadata(self, owner, expected):
        rows = self.rows('hof_agent_documents', {'user_id': 'eq.' + owner, 'document_type': 'eq.iabs',
            'select': 'id,user_id,document_type,storage_bucket,storage_path,original_filename,mime_type,byte_size,updated_at', 'limit': '1'})
        row = rows[0] if len(rows) == 1 else {}
        if (row.get('user_id') != owner or row.get('id') != expected['id'] or row.get('updated_at') != expected['updated_at']
                or row.get('document_type') != 'iabs' or row.get('storage_bucket') != 'agent-documents'
                or row.get('storage_path') != owner + '/iabs.pdf' or row.get('mime_type') != 'application/pdf'
                or type(row.get('byte_size')) is not int or not 1 <= row['byte_size'] <= 10485760):
            raise OwnedPacketConflict('Your saved IABS changed. Refresh it before including it.')
        return row

    def iabs(self, owner, expected):
        row = self.iabs_metadata(owner, expected)
        response = self.client.get(self.url + '/storage/v1/object/agent-documents/' + quote(owner, safe='') + '/iabs.pdf', headers=self.headers, timeout=20)
        if response.status_code != 200 or not response.content.startswith(b'%PDF-') or len(response.content) != row['byte_size']:
            raise OwnedPacketConflict('Your saved IABS could not be loaded. Refresh it before including it.')
        self.iabs_metadata(owner, expected)
        return response.content, row
