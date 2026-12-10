-- Pages: list, add and remove sites from the workspace and agent API.
-- A sealed app (.app.ntar) that carries its own native HTTP client, `hyper`, at native/hyper.so and reaches it as `@hyper`.
-- The library loads only where the operator granted this app the native module `hyper`; without the grant the app still
-- loads and answers, and every route that needs the provider says so.
--
-- The app holds no filesystem, process or Docker power. Folders and containers belong to the operator's Pages provider
-- (spec/neocloud/a7-pages/provider.py), which decides which folders and ports exist. This app forwards the three agent
-- operations to the one origin the node admin configured and never invents a path, a flag, a command or a URL.
--
-- Node-admin configuration (app secrets, `PUT /api/apps/<app>/secrets/<NAME>`; secrets keep the sealed bytes the same):
--   PAGES_AGENT_TOKEN_SHA256  SHA-256 (hex) of the bearer an agent must send. Unset: every /api/sites route answers 503.
--   PAGES_PROVIDER_URL        exactly http://127.0.0.1:<port>: the provider's origin. Any other URL is refused here.
--   PAGES_PROVIDER_TOKEN      the provider's bearer. Never logged, never returned.
local http = require("@neocloud/http")
local env = require("@neocloud/env")
local hash = require("@neoc/hash")
local hex = require("@neoc/hex")
local hmac = require("@neoc/hmac")
local json = require("@neoc/json")
local tracing = require("@neoc/tracing")

-- Show up on the NeoCloud desktop. The desktop (flying-dice/neocloud-apps) owns the shared `registry` namespace and this
-- app's carried neocloud.json allowlists exactly `kv://apps/registry`. The entry is Pages' stable identity: the key and the
-- URL are constants, never taken from a request, a secret or the node's address, and the entry is written again on every
-- load, so a fresh deployment, a restart and a redeploy leave the one entry. Without the desktop or the resource the app
-- still loads and serves; the failure is logged once per load.
local LAUNCHER_URL = "/apps/pages/index.html"
local registered, why_not = pcall(function()
	require("kv://apps/registry"):put("pages", {
		title = "Pages", url = LAUNCHER_URL, icon = "globe", color = "#5b5bd6",
		description = "Publish operator-approved folders of static files.",
	})
end)
if not registered then
	tracing.warn("Pages could not register itself on the desktop", { error = tostring(why_not) })
end

local NO_STORE = { ["cache-control"] = "no-store" }
local JSON_STORE = { ["cache-control"] = "no-store", ["content-type"] = "application/json" }
local MAX_BODY = 16384
local NOT_GRANTED = "The native HTTP capability (hyper) has not been granted to this app."

local function reply(status, payload)
	return http.response(status, payload, NO_STORE)
end

local function fail(status, message)
	return reply(status, { error = message })
end

-- Required on first use, not at load: an app that was not granted `hyper` still loads; what fails is the call that needs it.
local function load_hyper()
	local ok, found = pcall(require, "@hyper")
	if ok then
		return found
	end
	return nil
end

local function authorize_workspace(req)
	local fetch_site = req:header("sec-fetch-site")
	if fetch_site and fetch_site ~= "same-origin" and fetch_site ~= "none" then
		return fail(403, "Send this change from the Pages workspace.")
	end
	-- The custom header makes cross-origin browser writes require a CORS preflight.
	if req.method ~= "GET" and req.method ~= "HEAD" and req:header("x-workspace-request") ~= "1" then
		return fail(403, "Send this change from the Pages workspace.")
	end
	return nil
end

-- Agents use the bearer configured by the operator.
local function authorize(req)
	local digest = env.get("PAGES_AGENT_TOKEN_SHA256")
	if type(digest) ~= "string" or #digest ~= 64 or not digest:match("^%x+$") then
		return fail(503, "This deployment is waiting for the operator to configure access.")
	end
	local token = (req:header("authorization") or ""):match("^Bearer (%x+)$")
	if not token or #token ~= 64 or not hmac.verify(hex.encode(hash.hash("sha256", token)), digest:lower()) then
		return fail(401, "Enter the application access code.")
	end
	return nil
end

-- The provider: configured, and exactly a loopback origin.
local function provider()
	local url, token = env.get("PAGES_PROVIDER_URL"), env.get("PAGES_PROVIDER_TOKEN")
	if type(url) ~= "string" or type(token) ~= "string" or token == "" then
		return nil, "not-configured"
	end
	if not url:match("^http://127%.0%.0%.1:%d+$") then
		return nil, "not-loopback"
	end
	return { url = url, token = token }, nil
end

local PROVIDER_PROBLEM = {
	["not-configured"] = "Pages is waiting for the operator to connect a publication provider.",
	["not-loopback"] = "The publication provider address must be on this machine (http://127.0.0.1:<port>).",
}

local function percent(text)
	return (text:gsub("[^%w%-_%.~]", function(c)
		return string.format("%%%02X", string.byte(c))
	end))
end

-- One call to the provider through the app's own hyper. Returns (response, nil) or (nil, why, kind): why is a plain
-- sentence, kind is "denied" (no grant), "unreachable" or "refused" (the provider rejected the credential).
local function call(p, method, path, body, operation)
	local hyper = load_hyper()
	if hyper == nil then
		tracing.warn("the native hyper module is not granted", { operation = operation })
		return nil, NOT_GRANTED, "denied"
	end
	local headers = { authorization = "Bearer " .. p.token, accept = "application/json" }
	if body ~= nil then
		headers["content-type"] = "application/json"
	end
	local res, err = hyper.request(method, p.url .. path, body, {
		headers = headers,
		timeout = 8,
		connect_timeout = 3,
		follow_redirects = false,
		max_body = 1048576,
	})
	if res == nil then
		tracing.warn("could not reach the publication provider", { error = tostring(err.message), kind = err.kind, operation = operation })
		return nil, "The publication provider is not reachable.", "unreachable"
	end
	if res.status == 401 then
		tracing.warn("the publication provider refused the app's credential", { operation = operation })
		return nil, "The publication provider refused this app's credential.", "refused"
	end
	return res, nil
end

-- The provider's answer, passed on as the text it is.
local function relay(res)
	return http.response(res.status, res.body, JSON_STORE)
end

local function unavailable(why, kind)
	return fail(kind == "denied" and 403 or 503, why)
end

-- `list_sites` when there is nothing to list: the problem is in `server`, `sites` is a real (empty) array.
local function empty_list(problem)
	local out = json.object()
	out:set("server", { state = "absent", problem = problem })
	out:set("sites", json.array())
	return reply(200, out)
end

local function list_sites(p)
	local res, why = call(p, "GET", "/v1/sites", nil, "list_sites")
	if not res then
		-- listing never fails because the provider or Docker is down: the problem is in `server`
		return empty_list(why)
	end
	return relay(res)
end

local function add_site(req, p)
	if req:length() > MAX_BODY then
		return fail(413, "The request is too large.")
	end
	local ok, body = pcall(req.json, req)
	if not ok or type(body) ~= "userdata" then
		return fail(400, "Use a JSON object.")
	end
	local res, why, kind = call(p, "POST", "/v1/sites", req:text(), "add_site")
	if not res then
		return unavailable(why, kind)
	end
	return relay(res)
end

local function remove(p, path)
	local res, why, kind = call(p, "DELETE", path, nil, "remove_site")
	if not res then
		return unavailable(why, kind)
	end
	return relay(res)
end

http.on_request(function(req)
	local path, method = req.path, req.method
	if method == "GET" and path == "/api/health" then
		-- the scaffold's answer, plus whether the operator's provider is there; no credential is needed or sent to a caller
		local p, state = provider()
		if p then
			local res, _, kind = call(p, "GET", "/v1/health", nil, "health")
			state = res and (res.status == 200 and "reachable" or "error") or kind
		end
		return { status = "ok", provider = state }
	end
	local workspace = path == "/api/workspace/sites" or path:match("^/api/workspace/sites/%d+$") ~= nil
	if workspace then
		path = path:gsub("^/api/workspace/", "/api/")
	end
	if path ~= "/api/sites" and not path:match("^/api/sites/%d+$") then
		return fail(404, "Not found")
	end
	local denied
	if workspace then
		denied = authorize_workspace(req)
	else
		denied = authorize(req)
	end
	if denied then
		return denied
	end
	local p, state = provider()
	if not p then
		if method == "GET" and path == "/api/sites" then
			return empty_list(PROVIDER_PROBLEM[state])
		end
		return fail(503, PROVIDER_PROBLEM[state])
	end
	if path == "/api/sites" then
		if method == "GET" then
			return list_sites(p)
		elseif method == "POST" then
			return add_site(req, p)
		elseif method == "DELETE" and not workspace then
			-- `remove_site { name }`: every site with exactly that name; removing by id is the safe form
			local name = req:param("name")
			if not name or name == "" then
				return fail(422, "Give the id or the name of the site to remove.")
			end
			return remove(p, "/v1/sites?name=" .. percent(name))
		end
	else
		local id = path:match("^/api/sites/(%d+)$")
		if method == "DELETE" and #id <= 9 then
			return remove(p, "/v1/sites/" .. id)
		end
	end
	return fail(405, "Method not allowed")
end)
