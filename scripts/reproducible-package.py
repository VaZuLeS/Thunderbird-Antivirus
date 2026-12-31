#!/usr/bin/env python3
"""Canonicalize an unsigned build or compare the payload of an ATN download.

Canonicalization runs before testing and creates a new archive exclusively.
Reproducibility includes the Python/zlib toolchain (DEFLATE level 9).
ATN comparison reads both archives and reports any recognized signature metadata.
"""
import hashlib
import io
import json
from pathlib import Path
import stat
import sys
import zipfile
import zlib

TIMESTAMP = (1980, 1, 1, 0, 0, 0)
MAX_BYTES = 4288 * 1024
MAX_ENTRIES = 1024
MAX_SIGNATURE_BYTES = 256 * 1024
SIGNATURE_FILES = {
    'meta-inf/manifest.mf', 'meta-inf/mozilla.sf', 'meta-inf/mozilla.rsa',
    'meta-inf/cose.manifest', 'meta-inf/cose.sig',
}


def read_payload(source, max_bytes, *, atn_download=False):
    entries = {}
    signatures = set()
    payload_bytes = signature_bytes = 0
    with zipfile.ZipFile(source) as archive:
        members = archive.infolist()
        if not members or len(members) > MAX_ENTRIES:
            raise ValueError('Empty or excessive archive entry list')
        seen = set()
        for item in members:
            name = item.orig_filename
            parts = name.rstrip('/').split('/')
            if (not name or '\\' in name or '\x00' in name or ':' in name
                    or any(part in ('', '.', '..') for part in parts)):
                raise ValueError('Unsafe archive path')
            if name in seen or item.flag_bits & 1:
                raise ValueError('Duplicate or encrypted archive entry')
            seen.add(name)
            kind = stat.S_IFMT(item.external_attr >> 16)
            if kind not in (0, stat.S_IFREG, stat.S_IFDIR):
                raise ValueError('Non-regular archive entry')
            if parts[0].lower() == 'meta-inf':
                if not atn_download:
                    raise ValueError('Refusing signature metadata; never rewrite a signed archive')
                if item.is_dir() and len(parts) == 1 and not item.file_size:
                    continue
                signature = name.lower()
                if signature not in SIGNATURE_FILES or signature in signatures:
                    raise ValueError('Unexpected or duplicate archive signature entry')
                signature_bytes += item.file_size
                if signature_bytes > MAX_SIGNATURE_BYTES:
                    raise ValueError('Archive exceeds signature metadata size budget')
                archive.read(item)  # Check the entry CRC without interpreting a signature.
                signatures.add(signature)
                continue
            payload_bytes += item.file_size
            if payload_bytes > max_bytes:
                raise ValueError('Archive exceeds package size budget')
            if item.is_dir():
                continue
            entries[name] = archive.read(item)  # Also validates the original CRC.
    if not entries:
        raise ValueError('Archive contains no files')
    return entries, sorted(signatures)


def canonicalize(source, destination, max_bytes=MAX_BYTES):
    entries, _ = read_payload(source, max_bytes)
    created = False
    try:
        # No in-place mode and no overwrite, even for a caller-selected output.
        with Path(destination).open('xb') as output:
            created = True
            with zipfile.ZipFile(output, 'w', compression=zipfile.ZIP_DEFLATED,
                                 compresslevel=9, allowZip64=False) as archive:
                for name in sorted(entries):
                    item = zipfile.ZipInfo(name, TIMESTAMP)
                    item.create_system = 3
                    item.external_attr = (stat.S_IFREG | 0o644) << 16
                    item.compress_type = zipfile.ZIP_DEFLATED
                    archive.writestr(item, entries[name], compresslevel=9)
        with zipfile.ZipFile(destination) as archive:
            if ({item.filename: archive.read(item) for item in archive.infolist()}
                    != entries):
                raise ValueError('Canonical archive payload mismatch')
    except BaseException:
        if created:
            Path(destination).unlink(missing_ok=True)
        raise
    return {'files': len(entries), 'payloadBytes': sum(map(len, entries.values())),
            'timestamp': TIMESTAMP, 'compression': 'DEFLATE-9',
            'python': sys.version.split()[0], 'zlib': zlib.ZLIB_RUNTIME_VERSION}


def compare_atn(candidate, download, max_bytes=MAX_BYTES):
    if Path(candidate).samefile(download):
        raise ValueError('Provide the submitted candidate and the separate ATN download')
    inspected = []
    archive_limit = 2 * (max_bytes + MAX_SIGNATURE_BYTES)
    for path, atn_download in [(candidate, False), (download, True)]:
        with Path(path).open('rb') as file:
            data = file.read(archive_limit + 1)
        if len(data) > archive_limit:
            raise ValueError('Archive exceeds comparison size budget')
        payload, signatures = read_payload(io.BytesIO(data), max_bytes, atn_download=atn_download)
        inspected.append((payload, signatures, hashlib.sha256(data).hexdigest()))
    (expected, _, candidate_hash), (actual, signatures, download_hash) = inspected
    if expected != actual:
        raise ValueError('ATN archive payload differs from the submitted candidate')
    manifest = json.loads(expected.get('manifest.json', b'{}'))
    settings = manifest.get('browser_specific_settings') if isinstance(manifest, dict) else None
    gecko = settings.get('gecko') if isinstance(settings, dict) else None
    addon_id = gecko.get('id') if isinstance(gecko, dict) else None
    version = manifest.get('version') if isinstance(manifest, dict) else None
    if not isinstance(addon_id, str) or not addon_id or not isinstance(version, str) or not version:
        raise ValueError('Missing candidate add-on ID or version')
    return {'addonId': addon_id, 'version': version, 'payloadMatched': True, 'files': len(expected),
            'signatureMetadata': signatures, 'candidateSha256': candidate_hash, 'downloadSha256': download_hash}


if __name__ == '__main__':
    try:
        args = sys.argv[1:]
        compare = args and args[0] == '--compare-atn'
        if compare:
            args = args[1:]
        if len(args) not in (2, 3):
            sys.exit('Usage: reproducible-package.py FRESH_UNSIGNED_BUILD NEW_CANDIDATE [MAX_BYTES]\n'
                     '       reproducible-package.py --compare-atn SUBMITTED_CANDIDATE ATN_DOWNLOAD [MAX_BYTES]')
        max_bytes = int(args[2]) if len(args) == 3 else MAX_BYTES
        if max_bytes <= 0:
            raise ValueError('Package size budget must be positive')
        operation = compare_atn if compare else canonicalize
        print(json.dumps(operation(args[0], args[1], max_bytes)))
    except (OSError, ValueError, zipfile.BadZipFile, RuntimeError) as error:
        sys.exit(('ATN package comparison rejected: ' if compare else 'Package canonicalization rejected: ') + str(error))
