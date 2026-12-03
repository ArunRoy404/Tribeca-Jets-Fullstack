"""Read a single-use link from the *log-driver API output*, never an API response.
Start the isolated 4100 API with stdout/stderr redirected to a private file and
set POSTMAN_MAIL_LOG to that file. This helper never prints credentials.
"""
from __future__ import annotations
import os
import pathlib
import re
import time


def mail_log():
    path = pathlib.Path(os.environ['POSTMAN_MAIL_LOG'])
    if not path.is_file():
        raise SystemExit('POSTMAN_MAIL_LOG must name the running log-driver API output file')
    return path


def log_position():
    return mail_log().stat().st_size


def read_link(email, since):
    deadline = time.monotonic() + 30
    while time.monotonic() < deadline:
        with mail_log().open('rb') as source:
            source.seek(since)
            text = source.read().decode('utf-8', errors='replace')
        for block in text.split('EMAIL (not actually sent'):
            if re.search(r'To:\s+' + re.escape(email) + r'\s', block):
                match = re.search(r'/set-password\?token=([A-Za-z0-9_-]{43})', block)
                if match:
                    return match.group(1)
        time.sleep(0.1)
    raise SystemExit('No link email found in the log-driver output within 30 seconds')
