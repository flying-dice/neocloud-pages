"""Check authorization on the real Luau routes with an unavailable provider."""

from argparse import ArgumentParser
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory


APP = Path(__file__).resolve().parents[1] / "app" / "main.luau"
RUNNER = r"""
local config, route = {}, nil
local modules = {
	["@neocloud/http"] = {
		on_request = function(callback) route = callback end,
		response = function(status, body) return { status = status, body = body } end,
	},
	["@neocloud/env"] = { get = function(name) return config[name] end },
	["@neoc/tracing"] = { warn = function() end },
	["@neoc/hash"] = { hash = function(_, token) return token end },
	["@neoc/hex"] = { encode = function(text) return text end },
	["@neoc/hmac"] = { verify = function(actual, expected) return actual == expected end },
	["@neoc/json"] = {
		object = function() return { set = function(self, key, value) self[key] = value end } end,
		array = function() return {} end,
	},
}
load_app(function(name) return assert(modules[name], name) end)

local browser_path = "/api/workspace/sites"
local agent_path = "/api/sites"
local code = string.rep("1", 64)
local function send(method, path, headers)
	local request = { method = method, path = path, header = function(_, name) return (headers or {})[name] end }
	return route(request)
end

assert(send("GET", agent_path).status == 503, "standalone must require configuration")
config.PAGES_AGENT_TOKEN_SHA256 = code
assert(send("GET", agent_path).status == 401, "standalone requires the bearer")
assert(send("GET", browser_path).status == 200, "workspace can read without a bearer")
assert(send("GET", browser_path, { ["sec-fetch-site"] = "same-site" }).status == 403)
for _, method in { "POST", "DELETE" } do
	assert(send(method, browser_path).status == 403, "write needs the workspace header")
	assert(send(method, browser_path, { ["x-workspace-request"] = "1", ["sec-fetch-site"] = "cross-site" }).status == 403)
	assert(send(method, browser_path, { ["x-workspace-request"] = "1", ["sec-fetch-site"] = "same-origin" }).status == 503,
		"same-origin write reaches the unchanged provider boundary")
end
assert(send("GET", agent_path).status == 401, "agent still needs a bearer")
assert(send("GET", agent_path, { authorization = "Bearer " .. code }).status == 200)
print("Pages route access checks passed")
"""

if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--lute", default="lute")
    args = parser.parse_args()
    with TemporaryDirectory() as isolated:
        test = Path(isolated) / "test.luau"
        test.write_text("local function load_app(require)\n" + APP.read_text(encoding="utf-8")
                        + "\nend\n" + RUNNER, encoding="utf-8")
        subprocess.run([args.lute, "run", str(test)], check=True)
