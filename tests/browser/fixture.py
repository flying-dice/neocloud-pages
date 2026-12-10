"""Serve the extracted Pages assets at NeoCloud's app mount."""

from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import re
from threading import Thread
from urllib.parse import urlsplit

MOUNT = "/apps/pages"


@contextmanager
def serve(public_dir, api):
    class Handler(SimpleHTTPRequestHandler):
        def translate_path(self, path):
            return super().translate_path(path.removeprefix(MOUNT))

        def log_message(self, *_):
            pass

        def dispatch(self):
            path = urlsplit(self.path).path
            if self.command == "GET" and path in (MOUNT, f"{MOUNT}/"):
                # The installed app serves both forms directly.
                self.path = f"{MOUNT}/index.html"
                return super().do_GET()
            if path.startswith(f"{MOUNT}/api/"):
                size = int(self.headers.get("Content-Length", "0"))
                data = json.loads(self.rfile.read(size)) if size else None
                status, result = api.reply(self.command, path.removeprefix(MOUNT), data, self.headers)
                body = json.dumps(result).encode("utf-8") if result is not None else b""
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(body)
                return
            if self.command == "GET" and path.startswith(f"{MOUNT}/"):
                return super().do_GET()
            self.send_error(404)

        do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = dispatch

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Handler, directory=public_dir)) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}{MOUNT}"
        finally:
            server.shutdown()
            thread.join()


ACCESS_CODE = "1" * 64


def site(site_id, name, folder, port, problem=None):
    return dict(id=site_id, name=name, folder=folder, port=port, hostnames=[], enabled=True,
                served=problem is None, problem=problem, read_only=True,
                index_matches=problem is None,
                container=dict(name=f"pages-check-site-{site_id}", state="running"))


class Pages:
    """The Alpha.2 app contract with switchable service and publication failures."""

    def __init__(self):
        self.sites = {
            1: site(1, "Design System", "/Sites/design-system", 8081),
            2: site(2, "Handbook", "/Sites/handbook", 8082),
        }
        self.next_id = 3
        self.provider = "reachable"
        self.health_error = None
        self.list_error = None
        self.publish_error = None
        self.remove_error = None
        self.requests = []
        self.unexpected = []

    def server(self):
        if self.provider != "reachable":
            return dict(state="absent", sharedPort=None, problem="The Pages provider is not configured.")
        return dict(state="running" if self.sites else "absent", sharedPort=None, problem=None)

    def reply(self, method, path, data, headers):
        self.requests.append((method, path, data))
        if method == "GET" and path == "/api/health":
            if self.health_error:
                return 503, {"error": self.health_error}
            return 200, dict(status="ok", provider=self.provider)
        workspace = path.startswith("/api/workspace/")
        authorization = headers.get("Authorization")
        if workspace:
            if (headers.get("Sec-Fetch-Site") not in (None, "none", "same-origin")
                    or method != "GET" and headers.get("X-Workspace-Request") != "1"):
                return 403, {"error": "Open Pages from the configured workspace origin."}
            if authorization:
                self.unexpected.append("Unexpected credential on workspace request")
            path = path.replace("/api/workspace/", "/api/", 1)
        site_match = re.fullmatch(r"/api/sites/(\d+)", path)
        if path != "/api/sites" and not site_match:
            self.unexpected.append(f"{method} {path}")
            return 404, {"error": "Unexpected fixture request."}
        if not workspace and authorization != f"Bearer {ACCESS_CODE}":
            return 401, {"error": "Enter the application access code."}
        if method == "GET" and path == "/api/sites":
            if self.list_error:
                return 200, {"sites": [], "server": dict(state="absent", problem=self.list_error)}
            sites = sorted(self.sites.values(), key=lambda row: row["name"].lower())
            return 200, {"sites": sites if self.provider == "reachable" else [], "server": self.server()}
        if method == "POST" and path == "/api/sites":
            if self.publish_error:
                return 422, {"error": self.publish_error}
            if not isinstance(data, dict) or set(data) != {"name", "folder", "port"}:
                self.unexpected.append(f"Invalid publication payload: {data!r}")
                return 422, {"error": "Unexpected publication payload."}
            created = site(self.next_id, **data)
            self.sites[self.next_id] = created
            self.next_id += 1
            return 201, dict(added=True, id=created["id"], site=created, server=self.server())
        if method == "DELETE" and site_match:
            if self.remove_error:
                return 503, {"error": self.remove_error}
            self.sites.pop(int(site_match[1]))
            return 200, dict(removed=1, server=self.server())
        self.unexpected.append(f"{method} {path}")
        return 405, {"error": "Unexpected fixture method."}
