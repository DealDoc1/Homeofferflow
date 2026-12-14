"""Native upload bytes interoperate with the real production PDF adapter."""
import base64
import io
import json
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch
from pypdf import PdfReader, PdfWriter
from lib import production_adapter as adapter

ROOT = Path(__file__).resolve().parents[1]


def blank_pdf(width, height):
    writer = PdfWriter()
    writer.add_blank_page(width=width, height=height)
    output = io.BytesIO()
    writer.write(output)
    return output.getvalue()


class NativeOfferAttachmentPayloadTests(unittest.TestCase):
    def packet(self, files):
        script = """
import fs from 'node:fs';
import {createOfferAttachments} from './mobile/src/interview/offer-attachments.mjs';
const files=JSON.parse(fs.readFileSync(0,'utf8'));
const registry=createOfferAttachments();
registry.add(files.map(file=>({...file,bytes:new Uint8Array(Buffer.from(file.base64,'base64'))})));
process.stdout.write(JSON.stringify(registry.packet({acknowledged:true})));
"""
        result = subprocess.run(
            ['node', '--input-type=module', '-e', script], cwd=ROOT,
            input=json.dumps(files), capture_output=True, text=True, timeout=30,
        )
        self.assertEqual(result.returncode, 0, result.stderr)
        return json.loads(result.stdout)

    def test_real_adapter_decodes_and_appends_native_uploads_in_order_without_byte_changes(self):
        first, second = blank_pdf(300, 400), blank_pdf(500, 600)
        packet = self.packet([
            {'name': 'QA Survey.pdf', 'mimeType': 'application/pdf', 'base64': base64.b64encode(first).decode()},
            {'name': 'QA HOA.pdf', 'mimeType': 'application/pdf', 'base64': base64.b64encode(second).decode()},
        ])
        offer = {'financing': 'cash', 'uploadedDisclosureDocs': packet}
        decoded = adapter._uploaded_docs(offer)
        self.assertEqual([doc['raw'] for doc in decoded], [first, second])
        self.assertEqual([doc['page_count'] for doc in decoded], [1, 1])
        self.assertEqual([doc['type'] for doc in decoded], ['survey', 'hoa_documents'])
        with patch.object(adapter, 'validate_supported_offer'), \
             patch.object(adapter, '_paragraph4_documents', return_value=[]), \
             patch.object(adapter, '_purchase_addendum_documents', return_value=[]), \
             patch.object(adapter, 'hydrostatic_requested', return_value=False), \
             patch.object(adapter.verified, 'fill_and_merge', return_value=blank_pdf(612, 792)):
            output = adapter.fill_and_merge_20_19(offer)
        pages = PdfReader(io.BytesIO(output)).pages
        self.assertEqual([(float(page.mediabox.width), float(page.mediabox.height)) for page in pages],
                         [(612, 792), (300, 400), (500, 600)])

    def test_real_adapter_rejects_header_only_invalid_pdf_before_packet_generation(self):
        packet = self.packet([{'name': 'QA invalid.pdf', 'mimeType': 'application/pdf',
                               'base64': base64.b64encode(b'%PDF-1.7\nnot a PDF').decode()}])
        with self.assertRaises(ValueError):
            adapter._uploaded_docs({'uploadedDisclosureDocs': packet})
