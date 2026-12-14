"""An optional HTTPS listener on the Bluetooth PAN address, sharing the recorder."""
import datetime as dt
import hashlib
import ipaddress
import os
import plistlib
import ssl
import tempfile
import threading
import uuid
from http.server import ThreadingHTTPServer
from pathlib import Path

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID


def identity(folder, address):
    ip = ipaddress.IPv4Address(address)
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f'{ip}.pem'
    now = dt.datetime.now(dt.timezone.utc)
    if path.exists():
        certificates = x509.load_pem_x509_certificates(path.read_bytes().split(b'-----BEGIN PRIVATE KEY-----')[0])
        if len(certificates) == 2 and certificates[0].not_valid_after_utc > now + dt.timedelta(days=1):
            return path, certificates[1].public_bytes(serialization.Encoding.DER)

    # Sign exactly one server certificate. Only the server key is retained.
    signer = ec.generate_private_key(ec.SECP256R1())
    key = ec.generate_private_key(ec.SECP256R1())
    issuer = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, f'Behaviour Record PAN {ip}')])
    subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, str(ip))])
    def builder(name, public_key):
        return (x509.CertificateBuilder().subject_name(name).issuer_name(issuer)
                .public_key(public_key).serial_number(x509.random_serial_number())
                .not_valid_before(now - dt.timedelta(hours=1)).not_valid_after(now + dt.timedelta(days=365)))
    ca = (builder(issuer, signer.public_key())
          .add_extension(x509.BasicConstraints(ca=True, path_length=0), critical=True)
          .add_extension(x509.KeyUsage(False, False, False, False, False, True, True, None, None), critical=True)
          .add_extension(x509.SubjectKeyIdentifier.from_public_key(signer.public_key()), critical=False)
          .sign(signer, hashes.SHA256()))
    leaf = (builder(subject, key.public_key())
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.KeyUsage(True, False, False, False, False, False, False, None, None), critical=True)
            .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
            .add_extension(x509.SubjectAlternativeName([x509.IPAddress(ip)]), critical=False)
            .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(signer.public_key()), critical=False)
            .sign(signer, hashes.SHA256()))
    pem = serialization.Encoding.PEM
    with tempfile.NamedTemporaryFile(dir=folder, delete=False) as tmp:
        temp_path = Path(tmp.name)
        tmp.write(leaf.public_bytes(pem) + ca.public_bytes(pem) +
                  key.private_bytes(pem, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
    try:
        temp_path.replace(path)
    finally:
        temp_path.unlink(missing_ok=True)
    return path, ca.public_bytes(serialization.Encoding.DER)


def ios_profile(certificate):
    fingerprint = hashlib.sha256(certificate).hexdigest()
    identifier = 'org.behaviourrecord.pan.' + fingerprint
    def payload(kind, name):
        key = identifier + '.' + kind
        return {'PayloadIdentifier': key, 'PayloadUUID': str(uuid.uuid5(uuid.NAMESPACE_URL, key)),
                'PayloadVersion': 1, 'PayloadType': kind, 'PayloadDisplayName': name}
    root = payload('com.apple.security.root', 'Behaviour Record PAN')
    root.update(PayloadContent=certificate, PayloadCertificateFileName='Behaviour-Record-PAN.cer')
    profile = payload('Configuration', 'Behaviour Record PAN')
    return plistlib.dumps({**profile, 'PayloadContent': [root]})


class PanCamera:
    def __init__(self):
        self.server = None
        self.info = None
        self.certificate = None
        self.lock = threading.RLock()

    def start(self, address, handler, preferred_port, folder=None):
        with self.lock:
            if self.server and self.server.server_address[0] == address:
                return
            self.close()
            if folder is None:
                folder = Path(os.environ['LOCALAPPDATA']) / 'Behaviour Record' / 'pairing'
            path, certificate = identity(folder, address)
            context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            context.load_cert_chain(path)
            try:
                service = ThreadingHTTPServer((address, preferred_port), handler)
            except OSError:
                service = ThreadingHTTPServer((address, 0), handler)
            try:
                service.socket = context.wrap_socket(service.socket, server_side=True, do_handshake_on_connect=False)
                service.discover_lan = False
                threading.Thread(target=service.serve_forever, daemon=True).start()
            except BaseException:
                service.server_close()
                raise
            self.server = service
            self.certificate = certificate
            fingerprint = hashlib.sha256(certificate).hexdigest().upper()
            self.info = {'origin': f'https://{address}:{service.server_port}', 'fingerprint': fingerprint,
                         'path': f'/pairing/{fingerprint}.cer', 'profile': f'/pairing/{fingerprint}.mobileconfig'}

    def close(self):
        with self.lock:
            if self.server:
                self.server.shutdown()
                self.server.server_close()
            self.server = self.info = self.certificate = None
