# Python Worker entry for the Brightline AP connector.
# STATUS: runs under `pywrangler dev` (run by the authors on 10 December 2026, see ports/ch17.md): it builds,
# lists the four tools and passes the conformance suite against the TypeScript Worker, with the test
# signing key. Not yet run: a deploy, and checking real tokens against the sign-in server's public keys
# inside a Worker (PyJWKClient fetches them with urllib, which a Python Worker may not offer, and a Worker
# cannot fetch another Worker of the same account by its workers.dev address). Lab 17, Task 18b records it.
#
# `npm run py-worker:prepare` copies py/brightline_ap into src/ and the data files into assets/ first:
# a Python Worker bundles only what is in src/ and the packages pyproject.toml lists.
from urllib.parse import urlparse

from workers import Response, WorkerEntrypoint, asgi

from brightline_ap.mcp_server import create_app


def _is_loopback(url: str) -> bool:
    return (urlparse(url).hostname or "") in ("127.0.0.1", "localhost", "::1")


class AssetsData:
    """Reads the shipped data and policy files through the Worker's ASSETS binding."""

    def __init__(self, env):
        self.env = env

    async def read(self, path: str) -> str:
        response = await self.env.ASSETS.fetch(f"https://assets.local/{path}")
        if not response.ok:
            raise ValueError(f"{path} is missing from the Worker's assets")
        return await response.text()


class Default(WorkerEntrypoint):
    async def fetch(self, request):
        # Only the connector's own addresses answer, as in the TypeScript Worker. Anything else, such as
        # a data file's path, is 404 before any sign-in check.
        path = urlparse(request.url).path
        if path != "/mcp" and not path.startswith("/.well-known/oauth-protected-resource"):
            return Response("Not found", status=404)
        origins = [o.strip() for o in (getattr(self.env, "AP_ALLOWED_ORIGINS", "") or "").split(",") if o.strip()]
        # The Worker's own public host name, such as brightline-ap-py-staging.<subdomain>.workers.dev,
        # from AP_PUBLIC_HOSTS (comma-separated), sent with the keys by `wrangler secret bulk`. Without it the SDK's
        # Host check refuses every deployed request with 421.
        hosts = [h.strip() for h in (getattr(self.env, "AP_PUBLIC_HOSTS", "") or "").split(",") if h.strip()]
        issuer = self.env.AP_ISSUER
        # The test key is trusted only on your computer (F8), with a sign-in server on 127.0.0.1, as in the
        # TypeScript Worker. Never with a deployed issuer.
        trust_test = (getattr(self.env, "AP_TRUST_TEST_ISSUER", "") or "") == "1"
        if trust_test and not _is_loopback(issuer):
            return Response("AP_TRUST_TEST_ISSUER is set with a deployed issuer", status=503)
        test_key = (getattr(self.env, "AP_TEST_SIGNING_KEY", "") or None) if trust_test else None
        # A fresh app per request: nothing is kept between requests.
        # Chapter 18: no shared key. AP_ISSUER and AP_RESOURCE are settings; tokens are checked against
        # the sign-in server's public keys. AP_DATA_TENANTS (wrangler.jsonc): which company's data is in
        # which folder. Unset: no company has data, so every tool says so. Rule 5 here: in-memory limits
        # per isolate.
        from brightline_ap.rate_limit import memory_limits
        app = create_app(handle_key=self.env.AP_HANDLE_KEY, issuer=issuer, resource=self.env.AP_RESOURCE,
                         test_signing_key=test_key, data=AssetsData(self.env), allowed_origins=origins,
                         allowed_hosts=hosts, data_tenants=getattr(self.env, "AP_DATA_TENANTS", "") or "",
                         handle_key_previous=getattr(self.env, "AP_HANDLE_KEY_PREVIOUS", None) or None,
                         limits=memory_limits())
        return await asgi.fetch(app, request, self.env)
