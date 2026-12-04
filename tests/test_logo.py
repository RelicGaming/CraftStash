"""The logo: in the top bar, the tab icon and the installed-app icons."""
import re

def test_the_logo_is_a_standalone_svg_and_is_used_in_the_page(amy):
    svg = amy.get("/static/logo.svg")
    assert svg.status_code == 200 and svg.mimetype == "image/svg+xml" and b"<svg" in svg.data
    html = amy.html("/")
    assert re.search(r'<img class="logo" src="[^"]*logo\.svg"', html) and 'rel="icon" type="image/svg+xml"' in html

def test_the_installed_app_icons_are_pngs_of_the_right_size(amy):
    for n in (192, 512):
        r = amy.get(f"/static/icon-{n}.png"); assert r.status_code == 200 and r.data[:8] == b"\x89PNG\r\n\x1a\n"
        assert int.from_bytes(r.data[16:20], "big") == n == int.from_bytes(r.data[20:24], "big")
    icons = amy.get("/manifest.webmanifest").get_json()["icons"]; assert {i["sizes"] for i in icons} == {"192x192", "512x512"}
