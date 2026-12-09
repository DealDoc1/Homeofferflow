"""A collected appearance reader must not alias a later continuation import."""
import gc
from io import BytesIO
import weakref
import unittest
from unittest.mock import patch

import pdfplumber
from pypdf import PdfReader, PdfWriter

from lib import txr_1948 as form
from tests.test_txr1948_answer_bounds import SOURCE, sample


class AppraisalReaderCacheTests(unittest.TestCase):
    def test_continuation_import_cannot_reuse_collected_appearance_resources(self):
        readers = []
        checked = []
        append = PdfWriter.append

        def tracked_reader(*args, **kwargs):
            reader = PdfReader(*args, **kwargs)
            readers.append((id(reader), weakref.ref(reader)))
            return reader

        def checked_append(writer, *args, **kwargs):
            gc.collect()
            # Source and overlay are first; the continuation is last. The
            # intervening readers contain the actual editable appearances.
            appearances = readers[2:-1]
            self.assertTrue(appearances)
            stale = [key for key, ref in appearances
                     if ref() is None and key in writer._id_translated]
            self.assertFalse(stale, 'Collected appearance readers remain in the clone cache')
            checked.append(True)
            return append(writer, *args, **kwargs)

        data = {**sample(long=True), '_for_signing': True}
        with patch.object(form, 'PdfReader', side_effect=tracked_reader), \
                patch.object(PdfWriter, 'append', checked_append):
            raw = form.render_txr_1948(SOURCE, data)
        self.assertEqual(checked, [True])
        with pdfplumber.open(BytesIO(raw)) as pdf:
            text = ''.join(''.join((page.extract_text() or '').split())
                           for page in pdf.pages[1:])
            for value in form.answer_layout(data).overflow.values():
                self.assertIn(''.join(value.split()), text)
        gc.collect()
        self.assertTrue(all(ref() is None for _, ref in readers),
                        'Reader lifetime must remain bounded to one render')


if __name__ == '__main__':
    unittest.main()
