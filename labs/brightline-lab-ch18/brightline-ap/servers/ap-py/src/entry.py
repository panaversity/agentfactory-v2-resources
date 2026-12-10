# Python Worker entry for the Brightline AP connector.
# STATUS: runs under `pywrangler dev` (run by the authors on 10 December 2026, see ports/ch17.md): it builds,
# lists the four tools, answers them from the shipped data and passes the conformance suite against the
# TypeScript Worker. Not yet run: a deploy. Lab 17, Task 18b step 4 deploys it and records the result.
#
# `npm run py-worker:prepare` copies py/brightline_ap into src/ and the data files into assets/ first:
# a Python Worker bundles only what is in src/ and the packages pyproject.toml lists.
from urllib.parse import urlparse

from workers import Response, WorkerEntrypoint, asgi

from brightline_ap.mcp_server import create_app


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
        # Only /mcp answers, as in the TypeScript Worker. Anything else, such as a data file's path, is 404
        # before the key check.
        if urlparse(request.url).path != "/mcp":
            return Response("Not found", status=404)
        origins = [o.strip() for o in (getattr(self.env, "AP_ALLOWED_ORIGINS", "") or "").split(",") if o.strip()]
        # The Worker's own public host name, such as brightline-ap-py-staging.<subdomain>.workers.dev,
        # from AP_PUBLIC_HOSTS (comma-separated), sent with the keys by `wrangler secret bulk`. Without it the SDK's
        # Host check refuses every deployed request with 421.
        hosts = [h.strip() for h in (getattr(self.env, "AP_PUBLIC_HOSTS", "") or "").split(",") if h.strip()]
        # A fresh app per request: nothing is kept between requests.
        app = create_app(token=self.env.AP_MCP_TOKEN, handle_key=self.env.AP_HANDLE_KEY,
                         data=AssetsData(self.env), allowed_origins=origins, allowed_hosts=hosts)
        return await asgi.fetch(app, request, self.env)
