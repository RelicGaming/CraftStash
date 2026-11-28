"""Guided tours: the welcome tour on first sign-in, a ? tour on every page, and selectors that really exist."""
import io, json, re
import pytest
from conftest import seed, png_bytes

def tour_data(html):
    import html as h
    m = re.search(r'<div id="tour-data"[^>]*\bdata-json="([^"]*)"', html)
    return json.loads(h.unescape(m[1])) if m else None

def present(sel, html):
    """Is a simple selector (#id, .cls, tag.cls, tag, [data-tour=x], or 'a b' descendant: checks the last part) on the page?"""
    sel = sel.split()[-1]
    if m := re.fullmatch(r"\[data-tour=([\w-]+)\]", sel): return f'data-tour="{m[1]}"' in html
    if m := re.fullmatch(r"#([\w-]+)", sel): return re.search(rf'\bid="{m[1]}"', html) is not None
    if m := re.fullmatch(r"(\w*)\.([\w-]+)", sel):
        return re.search(rf'<{m[1] or r"[a-z0-9]+"}\b[^>]*\bclass="(?:[^"]*\s)?{m[1] and "" or ""}{m[2]}(?:\s[^"]*)?"', html) is not None
    if re.fullmatch(r"\w+", sel): return re.search(rf"<{sel}\b", html) is not None
    raise AssertionError(f"selector too fancy for the check: {sel}")

@pytest.fixture
def full(env, amy, bob):
    """A user with something on every page: a shared collection, an item, a project with a step, a wish and a pattern."""
    seed(amy)
    amy.post("/collections/1/share", {"username": "bob", "role": "view"})
    amy.post("/types/1/items/new", {"name": "Silk", "qty": "0"})                     # something on the shopping list
    amy.post("/projects/1/assign", {"item_id": "1", "qty": "1"}); amy.post("/projects/1/steps", {"title": "Cast on", "body": "40"})
    amy.post("/wishlist/new", {"name": "Merino rose", "shop": "Wool Shop", "price": "12"})
    amy.post("/patterns/new", {"name": "Heart", "craft": "cross-stitch", "palette": "catalogue:dmc-floss", "width": "20",
                               "photo": (io.BytesIO(png_bytes((40, 40))), "h.png")}, content_type="multipart/form-data")
    return amy

PAGES = {"home": "/", "pool": "/collections/1", "item_new": "/types/1/items/new", "item_edit": "/items/1/edit",
         "catalogue_add": "/types/1/catalogue", "type_fields": "/types/1/fields", "import_csv": "/collections/1/import",
         "activity": "/collections/1/activity", "projects": "/projects", "project": "/projects/1", "finish": "/projects/1/finish",
         "shopping": "/shopping", "wishlist": "/wishlist", "wish": "/wishlist/1", "wish_new": "/wishlist/new", "wish_edit": "/wishlist/1/edit",
         "tools": "/tools", "pattern_new": "/patterns/new", "pattern": "/patterns/1", "link_import": "/import/link",
         "board_import": "/import/board", "search": "/search?q=Merino", "account": "/account", "appearance": "/appearance", "admin": "/admin"}

OPTIONAL = {"account: #sso",        # only there when single sign-on is set up
            "home: [data-tour=shared]"}  # only for someone with collections shared with them (checked for bob below)

def test_every_page_has_a_tour_and_its_steps_point_at_real_things(env, full):
    import tours
    missing = []
    for ep, url in PAGES.items():
        r = full.get(url); assert r.status_code == 200, (ep, r.status_code)
        html = r.get_data(as_text=True); d = tour_data(html)
        assert d and d["pageName"] == ep and 'data-tour-start' in html, ep
        missing += [f"{ep}: {s['el']}" for s in tours.TOURS[ep] if s["el"] and not present(s["el"], html) and f"{ep}: {s['el']}" not in OPTIONAL]
    home = full.html("/")
    missing += [f"welcome: {s['el']}" for s in tours.WELCOME if s["el"] and not present(s["el"], home)]
    assert not missing, "\n".join(missing)

def test_shared_collections_are_in_the_home_tour_for_whoever_has_them(env, full, bob):
    assert present("[data-tour=shared]", bob.html("/"))

# ---------- when the welcome tour starts ----------
def auto(c, url="/"): return tour_data(c.html(url))["auto"]

def test_welcome_starts_on_first_sign_in_once_per_sign_in_until_finished(env):
    c = env.client().register("newbie")
    assert auto(c) == "welcome" and auto(c) is None                 # once per sign-in, not on every page load
    assert auto(c, "/projects") is None                              # only on the home page
    c.post("/logout"); c.login("newbie"); assert auto(c) == "welcome"  # not finished: back at the next sign-in
    assert c.post("/tours", {"name": "welcome", "status": "later"}).json == {"ok": True}
    c.post("/logout"); c.login("newbie"); assert auto(c) == "welcome"  # "later" (closed) still comes back
    c.post("/tours", {"name": "welcome", "status": "done"})
    c.post("/logout"); c.login("newbie"); assert auto(c) is None
    c.post("/tours", {"name": "welcome", "status": "later"})           # replaying it from ? and closing keeps "done"
    c.post("/logout"); c.login("newbie"); assert auto(c) is None

def test_dont_show_again_stops_it(env):
    c = env.client().register("newbie"); auto(c)
    c.post("/tours", {"name": "welcome", "status": "never"})
    c.post("/logout"); c.login("newbie"); assert auto(c) is None
    assert json.loads(env.db().execute("SELECT tours FROM users").fetchone()[0]) == {"welcome": "never"}

def test_page_tours_are_recorded_and_bad_input_is_refused(env, amy):
    assert amy.post("/tours", {"name": "pool", "status": "done"}).status_code == 200
    assert amy.post("/tours", {"name": "nope", "status": "done"}).status_code == 400
    assert amy.post("/tours", {"name": "pool", "status": "maybe"}).status_code == 400
    assert amy.c.post("/tours", data={"name": "pool", "status": "done"}).status_code == 400          # no CSRF token
    assert env.client().c.post("/tours", data={"name": "pool", "status": "done"}).status_code in (302, 400)   # signed out

def test_the_help_button_and_data_are_on_every_signed_in_page_only(env, amy):
    page = amy.html("/projects")
    assert 'data-tour-start' in page and 'aria-label="How this page works"' in page
    assert "tour-data" not in env.client().html("/login")

def test_tour_data_cannot_break_out_of_its_script_tag(env, amy, monkeypatch):
    import tours
    monkeypatch.setitem(tours.TOURS, "projects", [tours.S(None, "</script><script>alert(1)</script>", "a & b")])
    page = amy.html("/projects")
    assert "<script>alert(1)" not in page and tour_data(page)["page"][0]["title"].startswith("</script>")

def test_people_who_already_use_craft_stash_skip_the_welcome_tour(make_env, tmp_path):
    from conftest import TEST_DB
    if TEST_DB: pytest.skip("SQLite upgrade path")
    import sqlite3
    env = make_env(); env.client().register("amy")
    c = sqlite3.connect(tmp_path / "craft.db")
    c.execute("ALTER TABLE users DROP COLUMN tours"); c.execute("PRAGMA user_version=12"); c.commit(); c.close()
    env = make_env()                                                    # upgrade to v13
    assert json.loads(env.db().execute("SELECT tours FROM users").fetchone()[0]) == {"welcome": "done"}
    c = env.client(); c.login("amy"); assert auto(c) is None
    assert 'data-tour-start' in c.html("/")                             # the ? still works

def test_an_older_server_database_gets_the_column_and_existing_people_skip_the_welcome(make_env):
    from conftest import TEST_DB
    if not TEST_DB: pytest.skip("needs TEST_DATABASE_URL")
    import migrations
    env = make_env(); env.client().register("amy")
    env.db().execute("ALTER TABLE users DROP COLUMN tours")            # one connection a statement: they're autocommit
    env.db().execute("UPDATE schema_version SET version=?", (len(migrations.STEPS) - 1 + len(migrations.SERVER_STEPS) - 1,))
    env = make_env()                                                     # upgrading from the release before
    assert json.loads(env.db().execute("SELECT tours FROM users").fetchone()[0]) == {"welcome": "done"}
    c = env.client().register("newbie"); assert auto(c) == "welcome"       # new accounts still get it
