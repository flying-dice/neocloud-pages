"""Exercise packaged Pages assets in a touch-enabled Chromium or WebKit context."""

import argparse
from pathlib import Path
import re
import time
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from fixture import Pages, serve, site


class PagesBrowser(unittest.TestCase):
    def setUp(self):
        # A test named test_capable_* runs against the fixture provider that can also switch, edit and serve hostnames.
        self.fixture = Pages(capable=self._testMethodName.startswith("test_capable_"))
        self.url = self.enterContext(serve(options.public_dir, self.fixture))
        self.context = browser.new_context(has_touch=True, reduced_motion="reduce", locale="en-US")
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.errors = []
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("response", self.check_asset)
        origin = re.escape(f"http://{urlsplit(self.url).netloc}/")
        self.context.route(re.compile(rf"^(?!{origin})https?://"), self.reject_external)

    def tearDown(self):
        self.assertEqual([], self.errors)
        self.assertEqual([], self.fixture.unexpected)

    def check_asset(self, response):
        if response.status >= 400 and "/api/" not in response.url:
            self.errors.append(f"{response.status} {response.url}")

    def reject_external(self, route):
        self.errors.append(f"External request: {route.request.url}")
        route.abort()

    def open(self, width=1032, height=1376, theme="light", slashless=False):
        self.page.set_viewport_size(dict(width=width, height=height))
        self.page.emulate_media(color_scheme=theme)
        destination = self.url if slashless else self.url + "/"
        self.page.goto(destination)
        expect(self.page).to_have_url(re.compile(rf"^{re.escape(self.url)}/?$"))
        if self.fixture.provider == "reachable" and not self.fixture.health_error:
            expect(self.target("list-pane")).to_have_attribute("aria-busy", "false")

    def input(self, test_id, scope=None):
        host = self.target(test_id, scope)
        expect(host).to_be_visible()
        if host.evaluate("element => element.matches('input, textarea')"):
            return host
        return host.locator("input, textarea")

    def target(self, test_id, scope=None):
        return (self.page if scope is None else scope).get_by_test_id(test_id).filter(visible=True)

    def row(self, name):
        return self.target("site-row").filter(has_text=name)

    def remove_site(self):
        """Remove Site in the site's actions menu (a Kit menu row has no test id)."""
        return self.page.get_by_role("menu").get_by_text("Remove Site", exact=True)

    def choose_remove(self):
        self.target("site-actions").tap()
        self.remove_site().tap()
        expect(self.target("confirmation")).to_be_visible()
        expect(self.page.get_by_role("menu")).to_have_count(0)

    def open_site(self, name):
        self.target("open-site", self.row(name)).tap()
        expect(self.target("site-detail")).to_contain_text(name)

    def capture(self, name):
        if options.screenshots:
            self.page.evaluate("document.fonts.ready")
            self.page.screenshot(
                path=options.screenshots / f"{options.browser}-{name}.png",
                animations="disabled",
            )

    def assert_toolbar_center(self, test_id):
        control = self.page.get_by_test_id(test_id)
        target = control.bounding_box()
        icon = control.locator('[part="image"], ui-image-view').first.bounding_box()
        self.assertAlmostEqual(target["width"], 44, delta=0.5)
        self.assertAlmostEqual(target["height"], 44, delta=0.5)
        for axis, side in (("x", "width"), ("y", "height")):
            self.assertAlmostEqual(
                target[axis] + target[side] / 2,
                icon[axis] + icon[side] / 2,
                delta=2,
            )

    def no_overflow(self):
        self.assertLessEqual(self.page.evaluate("document.documentElement.scrollWidth"),
                             self.page.viewport_size["width"])
        viewport = self.page.locator('meta[name="viewport"]').get_attribute("content") or ""
        self.assertNotRegex(viewport, r"user-scalable\s*=\s*no|maximum-scale\s*=\s*1\b")

    def assert_hit_area(self, control):
        """A control drawn under 44 pt answers presses across 44 pt, centred on it."""
        box = control.bounding_box()
        self.assertIsNotNone(box)
        x, middle = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        for y in (middle - 21, middle + 21):
            self.assertTrue(control.evaluate(
                "(element, [x, y]) => element.contains(document.elementFromPoint(x, y)) || document.elementFromPoint(x, y) === element",
                [x, y]), f"no hit at {y} for {box}")

    def assert_target_size(self, control):
        box = control.bounding_box()
        self.assertIsNotNone(box)
        self.assertGreaterEqual(box["width"], 44)
        self.assertGreaterEqual(box["height"], 44)

    def test_approved_layouts_in_both_appearances(self):
        for width, height in ((1032, 1376), (834, 1210), (402, 874), (360, 420)):
            backgrounds = {}
            for theme in ("light", "dark"):
                with self.subTest(width=width, theme=theme):
                    self.open(width, height, theme, slashless=theme == "dark")
                    site_list = self.target("site-list")
                    expect(site_list).to_be_visible()
                    expect(self.row("Design System")).to_be_visible()
                    expect(self.row("Handbook")).to_be_visible()
                    if width < 900:
                        self.assert_target_size(self.target("sidebar-toggle"))
                    else:
                        sidebar = self.target("pages-sidebar")
                        expect(sidebar).to_be_visible()
                        self.assertLess(sidebar.bounding_box()["x"], site_list.bounding_box()["x"])
                    self.open_site("Handbook")
                    detail = self.target("site-detail")
                    expect(detail).to_contain_text("/Sites/handbook")
                    if width >= 700:
                        expect(site_list).to_be_visible()
                        self.assertLess(site_list.bounding_box()["x"], detail.bounding_box()["x"])
                    else:
                        expect(site_list).to_have_count(0)
                        self.target("back-to-sites").tap()
                        expect(self.row("Handbook")).to_be_visible()
                    self.no_overflow()
                    backgrounds[theme] = site_list.evaluate(
                        """element => {
                            for (; element; element = element.parentElement) {
                                const color = getComputedStyle(element).backgroundColor;
                                if (color !== "rgba(0, 0, 0, 0)") return color;
                            }
                            return getComputedStyle(document.body).backgroundColor;
                        }"""
                    )
            if len(backgrounds) == 2:
                self.assertNotEqual(backgrounds["light"], backgrounds["dark"])

    def test_reference_workspace_and_toolbar_placement(self):
        release_notes = site(3, "Release Notes", "/Sites/release-notes", 8083)
        release_notes.update(enabled=False, served=False)
        self.fixture.sites[release_notes["id"]] = release_notes
        for name, width, height in (
            ("desktop", 1280, 900), ("ipad", 1032, 1352), ("tablet", 834, 1210),
            ("landscape", 874, 402), ("iphone", 402, 815),
        ):
            for theme in ("light", "dark"):
                with self.subTest(name=name, theme=theme):
                    self.open(width, height, theme, slashless=True)
                    expect(self.target("site-count")).to_have_text("3 sites")
                    if width < 900:
                        self.assert_toolbar_center("sidebar-toggle")
                        self.assert_toolbar_center("compact-add-site")
                    if width >= 700:
                        self.open_site("Handbook")
                    if name == "ipad":
                        sidebar = self.page.get_by_test_id("pages-sidebar").bounding_box()
                        detail = self.target("site-detail").bounding_box()
                        self.assertAlmostEqual(sidebar["width"], 210, delta=2)
                        self.assertAlmostEqual(detail["x"], 531, delta=2)
                    self.no_overflow()
                    self.capture(f"reference-{name}-{theme}")
                    if name == "iphone":
                        self.open_site("Handbook")
                        self.capture(f"reference-iphone-detail-{theme}")

    def test_search_by_name_and_folder(self):
        self.open()
        search = self.target("site-search")
        if not search.count():
            self.target("search-toggle").tap()
        field = self.input("site-search")
        for query in ("HANDBOOK", "/Sites/handbook"):
            with self.subTest(query=query):
                field.fill(query)
                expect(self.row("Handbook")).to_be_visible()
                expect(self.row("Design System")).to_have_count(0)
        self.open_site("Handbook")
        field.fill("Design System")
        expect(self.row("Design System")).to_be_visible()
        expect(self.target("site-detail").get_by_role("heading", name="Handbook")).to_have_count(0)
        field.fill("No such site")
        expect(self.page.get_by_text(re.compile("No site matches", re.I))).to_be_visible()
        field.clear()
        expect(self.row("Design System")).to_be_visible()

    def test_keyboard_can_open_site_and_read_its_address(self):
        self.open()
        row = self.row("Handbook")
        control = self.target("open-site", row)
        self.assert_target_size(control)
        expect(control).to_have_accessible_name(re.compile("Handbook", re.I))
        expect(control).to_have_accessible_description("Site is On")
        for _ in range(30):
            self.page.keyboard.press("Tab")
            if control.evaluate("el => el.matches(':focus-within')"):
                break
        expect(control).to_be_visible()
        self.assertTrue(control.evaluate("el => el.matches(':focus-within')"))
        self.page.keyboard.press("Enter")
        detail = self.target("site-detail")
        expect(detail).to_be_visible()
        link = detail.get_by_role("link", name=re.compile("8082"))
        expect(link).to_have_attribute("href", re.compile(r"^http://127\.0\.0\.1:8082/?$"))
        self.assert_target_size(link)
        expect(detail.get_by_text("Serving", exact=True)).to_be_visible()
        expect(self.target("edit-site", detail)).to_be_disabled()
        self.context.route("http://127.0.0.1:8082/", lambda route: route.fulfill(
            status=200, content_type="text/html", body="<h1>Published Handbook</h1>"
        ))
        with self.page.expect_popup() as opened:
            link.tap()
        expect(opened.value).to_have_url("http://127.0.0.1:8082/")
        expect(opened.value.get_by_role("heading", name="Published Handbook")).to_be_visible()

    def test_site_state_is_read_only_in_list_and_detail(self):
        self.fixture.sites[2].update(enabled=False, served=False)
        self.fixture.sites.update({index: site(index, f"Sample {index}", f"/Sites/sample-{index}", 8080 + index)
                                   for index in range(3, 21)})
        for width, height in ((402, 815), (834, 1210), (1280, 900)):
            with self.subTest(width=width):
                self.open(width, height)
                enabled = self.target("site-state-1")
                disabled = self.target("site-state-2")
                expect(enabled).to_have_text("Site is On")
                expect(disabled).to_have_text("Site is Off")
                list_limits = self.target("list-state-limits")
                expect(list_limits).to_contain_text("can’t turn sites on or off")
                expect(list_limits).to_be_in_viewport()
                self.assertEqual(disabled.evaluate("element => element.tabIndex"), -1)
                disabled.tap()
                detail = self.target("detail-site-state")
                if width < 700:
                    expect(detail).to_have_count(0)
                else:
                    expect(detail).to_have_text("On")
                self.open_site("Handbook")
                expect(detail).to_have_text("Off")
                detail_limits = self.target("detail-state-limits")
                expect(detail_limits).to_contain_text("switching sites on or off are unavailable")
                expect(detail_limits).to_be_in_viewport()
                detail.tap()
                expect(detail).to_have_text("Off")
                self.assertEqual(detail.evaluate("element => element.tabIndex"), -1)
        self.assertTrue(all(method == "GET" for method, _, _ in self.fixture.requests))

    def test_capable_provider_shows_the_approved_switches_hostnames_and_edit(self):
        """NEOC-615: a provider that can switch, edit and serve hostnames gets the card's controls (fixture only)."""
        for width, height in ((1032, 1376), (402, 874)):
            with self.subTest(width=width):
                self.open(width, height)
                expect(self.target("server-status")).to_contain_text("Serving 2 sites")
                expect(self.target("server-status")).to_contain_text("Docker · This Mac")
                expect(self.target("site-count")).to_have_text("3 sites")
                expect(self.target("list-state-limits")).to_have_count(0)
                expect(self.row("Design System")).to_contain_text("design.studio.local")
                expect(self.row("Release Notes")).to_contain_text("Off")
                switch = self.target("site-switch-3")
                expect(switch).to_have_attribute("aria-checked", "false")
                expect(self.target("open-site", self.row("Release Notes"))).to_have_accessible_description("Site is Off")
                self.open_site("Handbook")
                detail = self.target("site-detail")
                for address in ("handbook.studio.local", "studio.local:8082"):
                    expect(detail.get_by_role("link", name=re.compile(re.escape(address)))).to_have_attribute(
                        "href", f"http://{address}/")
                expect(self.target("detail-switch")).to_have_attribute("aria-checked", "true")
                expect(self.target("edit-site")).to_be_enabled()
                expect(self.page.get_by_test_id("refresh-sites")).to_have_count(0)
                # The card's 63 x 28 switch and 34 pt Edit Site capsule, each a 44 pt target (Kit fleet-base).
                for test_id in ("detail-switch", "edit-site") + (("site-switch-1",) if width >= 700 else ()):
                    self.assert_hit_area(self.target(test_id))
                switch = self.target("detail-switch").bounding_box()
                self.assertEqual((round(switch["width"]), round(switch["height"])), (63, 28))
                expect(self.target("detail-state-limits")).to_have_count(0)
                self.no_overflow()
                if width < 700:
                    self.target("back-to-sites").tap()

        # Turning a site on is one change; a refusal puts the switch back and says why.
        self.fixture.switch_error = "Docker did not answer."
        self.target("site-switch-3").tap()
        expect(self.target("site-switch-3")).to_have_attribute("aria-checked", "false")
        self.fixture.switch_error = None
        self.target("site-switch-3").tap()
        expect(self.target("server-status")).to_contain_text("Serving 3 sites")
        expect(self.row("Release Notes")).to_contain_text("release-notes")
        self.assertEqual(self.fixture.sites[3]["enabled"], True)

        # Edit Site keeps the values, offers hostnames and saves only on Save (story 005, decision 010).
        self.open_site("Handbook")
        self.target("edit-site").tap()
        editor = self.target("site-editor")
        expect(editor).to_contain_text("Edit Site")
        expect(self.input("field-hostnames", editor)).to_have_value("handbook.studio.local")
        self.input("field-name", editor).fill("Team Handbook")
        self.target("save-site", editor).tap()
        expect(editor).to_have_count(0)
        expect(self.target("site-detail").get_by_role("heading", name="Team Handbook")).to_be_visible()
        self.assertEqual([("PATCH", "/api/workspace/sites/3", {"enabled": True})] * 2 + [
            ("PATCH", "/api/workspace/sites/2", {"name": "Team Handbook", "folder": "/Sites/handbook", "port": 8082,
                                                 "hostnames": ["handbook.studio.local"]})],
            [entry for entry in self.fixture.requests if entry[0] == "PATCH"])

    def test_remote_app_origin_does_not_link_to_the_viewers_loopback(self):
        fixture_origin = f"http://{urlsplit(self.url).netloc}"
        virtual_origin = "http://pages.example.test"

        def reply(route):
            path = route.request.url.removeprefix(virtual_origin)
            route.fulfill(response=route.fetch(url=f"{fixture_origin}{path}"))

        self.context.route(f"{virtual_origin}/**", reply)
        self.url = self.url.replace(fixture_origin, virtual_origin)
        self.open()
        self.open_site("Handbook")
        address = self.target("site-address", self.target("site-detail"))
        expect(address).to_have_text("127.0.0.1:8082")
        expect(address).not_to_have_attribute("href", re.compile("."))
        expect(self.target("site-detail")).to_contain_text(re.compile("loopback|node", re.I))

    def test_missing_folder_stays_visible_without_counting_as_served(self):
        self.fixture.sites[2].update(served=False, index_matches=False, problem="The folder is not there.")
        self.open()
        expect(self.target("server-status")).to_contain_text("Serving 1 site")
        expect(self.row("Handbook")).to_contain_text("The folder is not there.")
        self.open_site("Handbook")
        expect(self.target("site-detail")).to_contain_text("The folder is not there.")

    def test_workspace_loads_and_publishes_without_a_code(self):
        self.open(402, 874)
        expect(self.row("Handbook")).to_be_visible()
        expect(self.target("access-code")).to_have_count(0)
        self.target(re.compile(r"^(compact-)?add-site$")).tap()
        editor = self.target("site-editor")
        self.input("field-name", editor).fill("Release Notes")
        self.input("field-folder", editor).fill("/Sites/release-notes")
        self.input("field-port", editor).fill("8083")
        self.target("save-site", editor).tap()
        expect(self.target("site-detail")).to_contain_text("Release Notes")
        self.choose_remove()
        self.target("confirm-action").tap()
        # The phone returns to the list once the site is gone; the detail screen alone hides the row.
        expect(self.target("site-list")).to_be_visible()
        expect(self.row("Release Notes")).to_have_count(0)
        self.assertEqual([
            ("POST", "/api/workspace/sites"), ("DELETE", "/api/workspace/sites/3")
        ], [(method, path) for method, path, _ in self.fixture.requests if method != "GET"])

    def test_provider_unavailable_then_retry(self):
        self.fixture.provider = "not-configured"
        self.open()
        expect(self.target("server-status")).to_contain_text("Hosting unavailable")
        expect(self.row("Handbook")).to_have_count(0)
        self.fixture.provider = "reachable"
        self.target("retry-load").tap()
        expect(self.row("Handbook")).to_be_visible()
        expect(self.target("server-status")).to_contain_text("Serving 2 sites")

    def test_stock_log_and_settings_explain_provider_limits(self):
        self.fixture.provider = "not-configured"
        self.open(402, 874)
        expect(self.target("server-status")).to_contain_text("Hosting unavailable")
        expect(self.target("site-row")).to_have_count(0)
        for section, description in (
            ("nav-log", re.compile(r"log.*(unavailable|does not|provider)|no.*log", re.I)),
            ("nav-settings", re.compile(r"operator|approved", re.I)),
        ):
            self.target("sidebar-toggle").tap()
            self.target(section).tap()
            expect(self.page.get_by_text(description).filter(visible=True).first).to_be_visible()

    def test_failed_load_recovers_with_one_try_again(self):
        self.fixture.health_error = "The node did not answer."
        self.open(402, 874)
        retry = self.target("retry-load")
        expect(retry).to_have_count(1)
        expect(self.page.get_by_text("The node did not answer.")).to_be_visible()
        expect(self.row("Handbook")).to_have_count(0)
        self.fixture.health_error = None
        retry.tap()
        expect(self.row("Handbook")).to_be_visible()
        expect(retry).to_have_count(0)

    def test_capable_refresh_on_focus_keeps_every_control_reachable(self):
        """Tabbing out of the page and back refreshes the list without disabling a control or dropping it from Tab."""
        controls = ["add-site", "site-switch-1", "site-switch-2", "site-switch-3", "site-actions", "detail-switch",
                    "edit-site"]
        active = """() => { let el = document.activeElement;
            while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
            for (let node = el; node; node = node.parentNode || node.host) if (node.dataset?.testid) return node.dataset.testid;
            return el?.tagName ?? null; }"""
        reads = lambda: sum(1 for method, path, _ in self.fixture.requests if method == "GET" and path.endswith("/sites"))

        def walk(limit):
            self.page.evaluate("document.activeElement?.blur()")
            reached = []
            for _ in range(limit):
                self.page.keyboard.press("Tab")
                reached.append(self.page.evaluate(active))
                if all(control in reached for control in controls):
                    break
            self.assertEqual([], [control for control in controls if control not in reached], f"Tab reached {reached}")

        self.open()
        self.open_site("Handbook")
        self.fixture.read_delay = 5
        # Tab through the page, out of it and back in (the window's focus starts a slow refresh), then on to every control.
        walk(80)
        # However the engine reports the return, the window's focus starts a read that answers slowly ...
        before = reads()
        self.page.evaluate("window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus'))")
        for _ in range(100):
            if reads() > before:
                break
            self.page.wait_for_timeout(20)
        self.assertGreater(reads(), before, "the window's focus did not start a refresh")
        started = time.monotonic()
        # ... and while it is outstanding every control stays enabled and Tab reaches each one.
        for test_id in controls:
            expect(self.target(test_id)).to_be_enabled(timeout=100)
        expect(self.target("list-pane")).to_have_attribute("aria-busy", "false", timeout=100)
        walk(40)
        self.assertLess(time.monotonic() - started, self.fixture.read_delay, "the walk outlasted the read")
        self.fixture.read_delay = 0
        expect(self.row("Handbook")).to_be_visible()

    def test_failed_refresh_keeps_last_known_sites_and_retry_recovers(self):
        self.open()
        expect(self.row("Handbook")).to_be_visible()
        self.fixture.list_error = "The provider stopped answering."
        # The card draws no Refresh: the list is read again when the window comes back into focus (story 002).
        expect(self.page.get_by_test_id("refresh-sites")).to_have_count(0)
        self.page.evaluate("window.dispatchEvent(new Event('focus'))")
        expect(self.page.get_by_text("The provider stopped answering.")).to_be_visible()
        expect(self.row("Handbook")).to_be_visible()
        retry = self.page.get_by_role("button", name="Try Again", exact=True)
        expect(retry).to_have_count(1)
        self.fixture.list_error = None
        self.fixture.sites.pop(2)
        retry.tap()
        expect(self.row("Handbook")).to_have_count(0)
        expect(self.row("Design System")).to_be_visible()

    def test_publish_refusal_keeps_the_draft_then_adds_once(self):
        self.open(402, 874)
        add = self.target(re.compile(r"^(compact-)?add-site$"))
        add.tap()
        editor = self.target("site-editor")
        save = self.target("save-site", editor)
        expect(editor).to_be_visible()
        expect(save).to_be_disabled()
        self.input("field-name", editor).fill("Release Notes")
        self.input("field-folder", editor).fill("/Sites/release-notes")
        port = self.input("field-port", editor)
        port.fill("65536")
        expect(port).to_have_accessible_name("Port")
        expect(port).to_have_attribute("aria-invalid", "true")
        expect(port).to_have_accessible_description(re.compile("1 to 65535"))
        expect(save).to_be_disabled()
        port.fill("8083")
        self.fixture.publish_error = "The folder is not there."
        save.tap()
        expect(editor.get_by_text("The folder is not there.")).to_be_visible()
        expect(self.input("field-folder", editor)).to_have_attribute("aria-invalid", "true")
        expect(self.input("field-folder", editor)).to_have_accessible_description("The folder is not there.")
        expect(self.input("field-name", editor)).to_have_value("Release Notes")
        expect(self.input("field-folder", editor)).to_have_value("/Sites/release-notes")
        expect(port).to_have_value("8083")
        self.assertEqual([1, 2], list(self.fixture.sites))
        self.fixture.publish_error = None
        save.tap()
        expect(editor).to_have_count(0)
        expect(self.target("site-detail")).to_contain_text("Release Notes")
        self.assertEqual(
            [("POST", "/api/workspace/sites", {"name": "Release Notes", "folder": "/Sites/release-notes", "port": 8083})] * 2,
            [entry for entry in self.fixture.requests if entry[0] == "POST"],
        )
        self.assertEqual(3, len(self.fixture.sites))

    def test_cancel_add_requires_confirmation_only_after_typing(self):
        self.open(360, 420)
        add = self.target(re.compile(r"^(compact-)?add-site$"))
        editor = self.target("site-editor")
        add.tap()
        self.target("cancel-site", editor).tap()
        expect(editor).to_have_count(0)
        expect(self.target("confirmation")).to_have_count(0)

        add.tap()
        name = self.input("field-name", editor)
        name.fill("Unpublished draft")
        self.target("cancel-site", editor).tap()
        expect(self.target("confirmation")).to_contain_text("unsaved changes")
        self.target("cancel-confirmation").tap()
        expect(name).to_have_value("Unpublished draft")
        self.target("cancel-site", editor).tap()
        self.target("confirm-action").tap()
        expect(editor).to_have_count(0)
        self.assertFalse(any(entry[0] == "POST" for entry in self.fixture.requests))

    def test_remove_confirmation_and_retry_preserve_a_refused_site(self):
        self.open()
        self.open_site("Handbook")
        self.choose_remove()
        self.target("cancel-confirmation").tap()
        expect(self.row("Handbook")).to_be_visible()
        self.assertFalse(any(entry[0] == "DELETE" for entry in self.fixture.requests))
        self.choose_remove()
        self.fixture.remove_error = "The Pages provider is unavailable."
        self.target("confirm-action").tap()
        expect(self.page.get_by_text("The Pages provider is unavailable.", exact=True)).to_be_visible()
        expect(self.row("Handbook")).to_be_visible()
        self.assertIn(2, self.fixture.sites)
        self.fixture.remove_error = None
        self.target("retry-load").tap()
        confirm = self.target("confirm-action")
        if not confirm.count():
            self.choose_remove()
        confirm.tap()
        expect(self.row("Handbook")).to_have_count(0)
        self.assertEqual(["/api/workspace/sites/2", "/api/workspace/sites/2"],
                         [path for method, path, _ in self.fixture.requests if method == "DELETE"])
        self.assertIn(1, self.fixture.sites)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--browser-executable", type=Path)
    parser.add_argument("--public-dir", type=Path, required=True)
    parser.add_argument("--screenshots", type=Path)
    parser.add_argument("tests", nargs="*", help="Optional unittest test names")
    options = parser.parse_args()
    if not (options.public_dir / "index.html").is_file():
        parser.error("--public-dir must contain the extracted release's index.html")
    if options.screenshots:
        options.screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = getattr(playwright, options.browser).launch(executable_path=options.browser_executable)
        unittest.main(argv=[__file__, "-v", *options.tests])
