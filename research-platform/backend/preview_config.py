"""Credential-free validation, not authentication or deployment readiness."""
from dataclasses import dataclass
import ipaddress
import re
from urllib.parse import urlsplit
from .contracts import StartupError


def validate_preview_origin(origin):
    """One canonical HTTPS DNS origin; no wildcard or header inference."""
    try:
        if type(origin) is not str or not origin.isascii():
            raise ValueError
        parsed = urlsplit(origin)
        host = parsed.hostname
        if (parsed.scheme != "https" or not host or parsed.username is not None
                or parsed.password is not None or parsed.port is not None
                or parsed.path or parsed.query or parsed.fragment
                or origin != "https://" + host or len(host) > 253
                or "." not in host or host.endswith((".localhost", ".local"))):
            raise ValueError
        # WHATWG/browser URL parsers treat numeric terminal labels as IPv4,
        # including shortened, octal and hex forms rejected by ipaddress.
        # They can canonicalize to loopback or fail despite looking DNS-like.
        terminal = host.rsplit(".", 1)[-1]
        if terminal.isdigit() or re.fullmatch(r"0x[0-9a-f]*", terminal):
            raise ValueError
        if any(re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", label) is None
               for label in host.split(".")):
            raise ValueError
        try:
            ipaddress.ip_address(host)
        except ValueError:
            pass
        else:
            raise ValueError
    except (ValueError, TypeError):
        raise StartupError("Configure one exact canonical HTTPS Preview DNS origin") from None
    return origin


@dataclass(frozen=True)
class PreviewSettings:
    origin: str

    def __post_init__(self):
        validate_preview_origin(self.origin)

    @classmethod
    def from_mapping(cls, values):
        # No implicit environment access or database credential parsing.
        return cls(origin=values.get("APP_ORIGIN"))
